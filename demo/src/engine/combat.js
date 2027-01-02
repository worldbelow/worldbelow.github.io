(() => {
  'use strict';

  const isNode = typeof module === 'object' && module.exports;
  const { W, WORLD, FIGHTER_SCALE, GRAVITY, JUMP, hash, camX, projectileSpread } = isNode ? require('../world.js') : globalThis.WorldBelow.world;
  const { CHARS, elOf } = isNode ? require('../data/fighters.js') : globalThis.WorldBelow.fighters;
  const { MOVES } = isNode ? require('../data/moves.js') : globalThis.WorldBelow.moves;
  const { BUFFER, pickGround, checkSpecial } = isNode ? require('./input.js') : globalThis.WorldBelow.input;

  const traits = isNode ? require('./traits.js') : globalThis.WorldBelow.traits;

  const WALK_F = 3.6, WALK_B = 3.0, RUN_SPD = 7.6;
  const MAX_GAP = W - 150;
  const BODY_SPACING = 54 * FIGHTER_SCALE;
  const HITSTUN_DRAG = 0.82;
  const KNOCKDOWN_TICKS = 34, QUICK_RISE_WINDOW = 7;

  function grantOrb(f, amount) {
    if (CHARS[f.ch].orbMove) f.orbEnergy = Math.min(100, f.orbEnergy + amount);
  }

  function startMove(g, f, id, playSound) {
    const m = MOVES[id];
    f.move = m; f.moveId = id; f.mt = 0; f.hitDone = false; f.hitN = 0; f.contact = false; f.buf = null; f.armorUsed = false; f.orbBlock = false;
    f.hitConfirmed = false;
    if (m.orb?.sideSwitch && g.orb?.owner === f.i) g.orb.openerX = f.x;
    if (m.shadowStep) {
      f.vx = 0;
      f.shadowOrigin = f.x;
    }
    if (m.special) { g.stats.specials++; f.hist.length = 0; g.dim = 16; playSound(m.sfx); }
    else playSound(m.orb ? 'lunge' : m.launch || m.dmg >= 9 ? 'whoosh_heavy' : 'whoosh');
    if (id === 'coatSlip' || id === 'stepInElbow') f.hist.length = 0;
    if (id === 'coatSlip' || m.pounce || m.dive || m.poisonVial || m.smokeRush) f.vx = 0;
    if (!m.air) { f.state = 'attack'; f.crouching = !!m.crouch; }
  }

  // A display-only effect placed relative to a fighter's feet (move units).
  function pushFx(g, f, { type, x = 0, y = 0, life, size = 1 }) {
    g.fx.push({ type, x: f.x + f.face * x * FIGHTER_SCALE, y: f.y + y * FIGHTER_SCALE, dir: f.face, t: 0, life, size, seed: g.frame });
  }

  function quickRise(f, playSound) {
    playSound('get_up');
    f.state = 'getup'; f.moveId = 'quickRise'; f.t = MOVES.quickRise.rc; f.vx = 0; f.buf = null;
  }

  function emitRushTrail(g, f, trail) {
    for (const [back, height] of trail.trailOffsets) {
      g.fx.push({ type: 'rushSmoke', x: f.x - f.face * back, y: f.y - height,
        dir: f.face, seed: g.frame + height, t: 0, life: trail.trailLife });
    }
  }

  function stepRush(g, f, o, rush, spacing = BODY_SPACING) {
    const moving = f.mt >= rush.start && f.mt <= rush.end;
    const space = Math.max(0, (o.x - f.x) * f.face - spacing);
    const speed = rush.slide !== undefined && f.mt >= rush.slide ? rush.slideSpeed : rush.speed;
    f.vx = moving ? f.face * Math.min(speed, space) : 0;
    // A glide started high dives until it is low enough to reach a standing opponent, then levels out over a crouching one.
    if (moving && rush.glideFall !== undefined) f.vy = (rush.dive && f.y < -rush.dive.above ? rush.dive.fall : rush.glideFall) - GRAVITY;
    if (f.vx && (f.mt - rush.start) % rush.trailInterval === 0) {
      emitRushTrail(g, f, rush);
    }
  }

  function stepFireShadow(g, f, o, step) {
    if (f.mt > f.move.su && f.mt <= step.vanish) {
      const room = MAX_GAP - Math.abs(f.x - o.x);
      f.vx = -f.face * Math.max(0, Math.min(step.speed, room));
    } else f.vx = 0;
    if (f.mt !== step.cross) return;
    // Use the visible boundary before crossing. Keep a cornered opponent
    // inside the frame and leave space for two grounded pushboxes.
    const left = camX(g.f), side = Math.sign(o.x - f.x) || f.face;
    const edge = side > 0 ? left + W : left;
    f.x = edge - side * step.inset;
    if ((f.x - o.x) * side < BODY_SPACING) {
      const pushedX = f.x - side * BODY_SPACING;
      g.fx.push({ type: 'smokeWallPush', fighter: o.i, dx: o.x - pushedX, t: 0, life: 6 });
      o.x = pushedX;
      if (o.vx * side > 0) o.vx = 0;
    }
    f.face = -side;
    f.edgeView = { left, hold: f.move.rc + f.move.su - step.cross, blend: 24 };
  }

  /* ---------- Fighter state machine ---------- */
  function stepFighter(g, f, o, playSound) {
    if (f.edgeView) {
      if (f.edgeView.hold > 0) f.edgeView.hold--;
      else if (--f.edgeView.blend === 0) f.edgeView = null;
    }
    const i = f.inp, spd = CHARS[f.ch].speed || 1;
    const bufOK = f.buf && g.frame - f.buf.t <= BUFFER;
    const guardHeld = f.guardHeld && !!i.bl;
    f.blocking = false; f.running = false; f.guardHeld = false;
    if (f.flash > 0) f.flash--;
    if (f.strikeT > 0) f.strikeT--;
    if (f.poison > 0) {
      f.poison--;
      if (f.poison % 30 === 0 && f.hp > 1 && g.phase === 'fight') { f.hp--; f.tookHit = true; grantOrb(f, 1.25); playSound('poison'); }
      if (f.poison % 12 === 0) g.fx.push({ type: 'bubble', x: f.x + (hash(g.frame) - 0.5) * 40, y: f.y - 150 - hash(g.frame + 3) * 30, t: 0, life: 26 });
    }

    switch (f.state) {
      case 'stand': case 'crouch': {
        // A fooled CPU keeps facing the decoy through the side switch.
        const target = f.ai?.chaseShadow?.target ?? o;
        // A guard keeps the direction it was raised in until block is let go or an attack starts.
        if (!guardHeld || bufOK) f.face = target.x >= f.x ? 1 : -1;
        f.idle++;
        if (f.comboHits) { f.comboHits = 0; f.juggle = 0; }
        if (bufOK) { startMove(g, f, pickGround(g, f, f.buf.b), playSound); f.idle = 0; break; }
        if (i.bl) { f.blocking = f.guardHeld = true; f.crouching = !!i.down; f.state = i.down ? 'crouch' : 'stand'; f.vx = 0; break; }
        if (i.up) {
          f.state = 'jump'; f.vy = JUMP.vy; f.y = -0.01; f.airUsed = false; f.crouching = false;
          f.jumpDirection = i.fwd ? 1 : i.back ? -1 : 0;
          f.vx = f.jumpDirection * JUMP.vx * f.face; playSound('jump'); break;
        }
        if (f.ch === 'hope' && f.state === 'stand' && !i.down && i.backstep) {
          startMove(g, f, 'coatSlip', playSound); break;
        }
        if (i.down) { f.state = 'crouch'; f.crouching = true; f.vx = 0; break; }
        f.state = 'stand'; f.crouching = false;
        // Running has no stamina: hold Run with forward to keep running.
        if (i.run && i.fwd) { f.running = true; f.vx = RUN_SPD * spd * f.face; }
        else if (i.fwd) f.vx = WALK_F * spd * f.face;
        else if (i.back) f.vx = -WALK_B * spd * f.face;
        else f.vx = 0;
        break;
      }
      case 'attack': {
        const m = f.move; f.mt++;
        const smoke = m.smokeTeleport;
        const vial = m.poisonVial;
        if (vial && f.mt === vial.releaseTick && g.phase === 'fight') {
          const x = Math.max(40, Math.min(WORLD - 40, f.x + f.face * vial.distance));
          g.clouds.push({ ...vial, owner: f.i, originX: f.x, x, face: f.face,
            age: -vial.flightTicks, spent: false });
        }
        const active = f.mt > m.su && f.mt <= m.su + m.ac;
        const rush = m.smokeRush;
        const leap = m.dive ?? m.pounce ?? m.orb?.leap;
        if (m.shadowStep) {
          stepFireShadow(g, f, o, m.shadowStep);
        } else if (rush) {
          stepRush(g, f, o, rush, m.orb?.sideSwitch?.gap);
        } else if (leap && f.mt >= leap.leapTick && f.mt <= (leap.endTick ?? m.su + m.ac)) {
          const space = (o.x - f.x) * f.face - BODY_SPACING;
          f.vx = f.face * (o.y >= 0 ? Math.min(leap.speed, Math.max(0, space)) : leap.speed);
          if (f.mt === leap.leapTick) { f.vy = leap.lift; f.y = -0.01; if (leap.leapSfx) playSound(leap.leapSfx); }
        } else if (m.adv && f.mt >= (m.advStart ?? 1) && f.mt <= m.su) f.vx = m.adv * f.face;
        else if (m.dash && f.mt > m.su - 3 && f.mt <= m.su + m.ac) f.vx = m.dash * f.face;
        else f.vx *= 0.8;
        if (m.slipTrail && f.mt <= m.su && f.mt % 3 === 1 &&
            f.x + f.vx > 40 && f.x + f.vx < WORLD - 40) {
          addSmudge(g, f, true);
        }
        if (m.smudgeAt && f.mt >= m.smudgeAt && f.mt <= m.su && (f.mt - m.smudgeAt) % 3 === 0) {
          addSmudge(g, f);
        }
        if (m.beam && active) g.dim = 16;
        if (f.mt === m.su) {
          if (m.sfx2) playSound(m.sfx2);
          if (m.releaseFx) pushFx(g, f, m.releaseFx);
          if (m.slam) { g.shake = Math.max(g.shake, 9); for (const dx of m.slam) g.fx.push({ type: 'dust', x: f.x + f.face * dx, y: 0, t: 0, life: 22 }); }
          if (m.proj) spawnProj(g, f, m);
          if (m.remote) spawnRemote(g, f, o, m);
          if (m.hop) { f.vy = m.hop; f.y = -0.01; }
          if (m.tele) {
            const side = Math.sign(o.x - f.x) || f.face;
            let nx = o.x + side * 92;
            if (nx > WORLD - 44 || nx < 44) nx = o.x - side * 92;
            g.fx.push({ type: 'flashring', x: f.x, y: -90, t: 0, life: 16, col: elOf(f)[0] });
            f.x = nx; f.face = o.x >= f.x ? 1 : -1;
            g.fx.push({ type: 'flashring', x: f.x, y: -90, t: 0, life: 16, col: elOf(f)[1] });
          }
          if (smoke) {
            const behind = -o.face;
            f.x = Math.max(40, Math.min(WORLD - 40, o.x + behind * smoke.exitDistance));
            if ((f.x - o.x) * behind < BODY_SPACING) {
              const pushedX = f.x - behind * BODY_SPACING;
              g.fx.push({ type: 'smokeWallPush', fighter: o.i, dx: o.x - pushedX, t: 0, life: 8 });
              o.x = pushedX;
              if (o.vx * behind > 0) o.vx = 0;
            }
            f.face = o.x >= f.x ? 1 : -1;
          }
        }
        if (m.multi && active) {
          const iv = Math.floor(m.ac / m.multi), k = f.mt - m.su - 1;
          if (k > 0 && k % iv === 0) f.hitDone = false;
        }
        if (m.trail && active && f.mt % 2 === 0) g.fx.push({ type: 'puff', x: f.x - f.face * 10, y: f.y - (m.low ? 20 : 100), t: 0, life: 14, col: elOf(f)[0] });
        const slip = CHARS[f.ch].blockCancel;
        if (slip && f.contact && !f.hitConfirmed && f.mt > m.su && slip.from.includes(f.moveId) &&
            f.backstepAt != null && g.frame - f.backstepAt <= BUFFER) {
          f.backstepAt = null;
          startMove(g, f, slip.move, playSound); break;
        }
        if (f.contact && bufOK && f.mt > m.su) {
          const special = CHARS[f.ch].specialCancels?.[f.moveId];
          const next = f.hitConfirmed && special && checkSpecial(g, f, f.buf.b) === special
            ? special : m.chain?.[f.buf.b];
          if (next) { startMove(g, f, next, playSound); break; }
        }
        if (f.mt >= m.su + m.ac + m.rc && f.y >= 0) {
          f.move = null; f.state = (m.crouch && i.down) ? 'crouch' : 'stand'; f.crouching = f.state === 'crouch';
        }
        break;
      }
      case 'jump': {
        if (f.move) {
          f.mt++;
          if (f.move.airRush) {
            stepRush(g, f, o, f.move.airRush);
            if (f.mt === f.move.su && f.move.sfx2) playSound(f.move.sfx2);
          }
          if (f.move.fallSpeed && f.mt === f.move.su + 1) f.vy = Math.max(f.vy, f.move.fallSpeed);
        } else if (bufOK && !f.airUsed) {
          const b = f.buf.b;
          const special = CHARS[f.ch].airSpecial;
          const move = special?.button === b && i[special.hold] ? special.move
            : b === 'hp' || b === 'lp' ? 'jp' : 'jk';
          startMove(g, f, move, playSound); f.airUsed = true;
        }
        break;
      }
      case 'hitstun':
        f.stun--; f.vx *= HITSTUN_DRAG;
        if (f.stun <= 0) f.state = 'stand';
        break;
      case 'blockstun':
        f.stun--; f.vx *= 0.82; f.blocking = true; f.guardHeld = guardHeld;
        if (i.bl) f.crouching = !!i.down;
        if (f.stun <= 0) f.state = f.crouching ? 'crouch' : 'stand';
        break;
      case 'launch': break;
      case 'down':
        if (f.ch === 'hope' && i.upPressed && f.t > KNOCKDOWN_TICKS - QUICK_RISE_WINDOW) {
          quickRise(f, playSound); break;
        }
        f.t--; f.vx *= 0.7;
        if (f.t <= 0) { f.state = 'getup'; f.moveId = ''; f.t = 16; playSound('get_up'); }
        break;
      case 'getup':
        f.t--; f.vx = 0;
        // A held block guards from the first tick up.
        if (f.t <= 0) { f.face = o.x >= f.x ? 1 : -1; f.blocking = f.guardHeld = !!i.bl; f.crouching = !!i.down; f.state = i.down ? 'crouch' : 'stand'; }
        break;
      case 'ko': f.vx *= 0.8; break;
      case 'win': f.vx = 0; break;
    }
  }

  function physics(g, f, playSound) {
    if (f.y < 0 || f.vy < 0) {
      f.vy += GRAVITY * (f.state === 'launch' ? 1 + 0.12 * f.juggle : 1);
      f.y += f.vy; f.x += f.vx;
      if (f.y >= 0) {
        f.y = 0; f.vy = 0;
        if (f.state === 'launch') {
          if (f.hp <= 0) f.state = 'ko';
          else if (f.ch === 'hope' && f.inp.upPressed) quickRise(f, playSound);
          else { f.state = 'down'; f.t = KNOCKDOWN_TICKS; }
          f.vx *= 0.4; g.shake = Math.max(g.shake, 4);
          g.fx.push({ type: 'dust', x: f.x, y: 0, t: 0, life: 18 }); playSound('land');
        } else if (f.state === 'jump') {
          f.vx = 0;
          if (f.move?.airRush) {
            f.state = 'attack'; f.mt = f.move.airRush.landingTick;
          } else if (f.move?.fallSpeed) {
            f.state = 'attack'; f.mt = f.move.su + f.move.ac + 1;
          } else { f.state = 'stand'; f.move = null; f.landingTicks = 5; }
        } else if (f.move?.pounce || f.move?.dive || f.move?.orb?.leap) {
          if (f.move.dive) f.vx = 0;
          g.fx.push({ type: 'dust', x: f.x, y: 0, t: 0, life: 18 });
          playSound('land');
        }
      }
    } else f.x += f.vx;
    f.x = Math.max(40, Math.min(WORLD - 40, f.x));
  }
  function separate(a, b) {
    const soft = f => f.state === 'launch' || f.state === 'down' || f.state === 'ko' || f.state === 'getup' || (f.move && f.move.tele);
    if (!soft(a) && !soft(b) && Math.abs(a.y - b.y) < 100 * FIGHTER_SCALE) {
      const dx = b.x - a.x, min = BODY_SPACING;
      if (Math.abs(dx) < min) {
        const dir = dx === 0 ? a.face : Math.sign(dx), push = (min - Math.abs(dx)) / 2;
        a.x -= dir * push; b.x += dir * push;
        if (a.x < 40) { b.x += 40 - a.x; a.x = 40; }
        if (b.x < 40) { a.x += 40 - b.x; b.x = 40; }
        if (a.x > WORLD - 40) { b.x -= a.x - (WORLD - 40); a.x = WORLD - 40; }
        if (b.x > WORLD - 40) { a.x -= b.x - (WORLD - 40); b.x = WORLD - 40; }
      }
    }
    const gap = Math.abs(a.x - b.x);
    if (gap > MAX_GAP) {
      const ex = (gap - MAX_GAP) / 2, dir = Math.sign(b.x - a.x);
      a.x += dir * ex; b.x -= dir * ex;
    }
  }

  /* ---------- Boxes and hits ---------- */
  function fighterBox(f, halfWidth, top, height) {
    return [f.x - halfWidth * FIGHTER_SCALE, f.y - top * FIGHTER_SCALE,
      halfWidth * 2 * FIGHTER_SCALE, height * FIGHTER_SCALE];
  }
  function hurtBox(f) {
    const s = f.state, m = f.move;
    if (s === 'down' || s === 'getup' || s === 'ko' || s === 'win' || s === 'latch' || s === 'grabbed' ||
        s === 'orbCombo' || s === 'orbCaught') return null;
    if (s === 'attack' && m) {
      if (m.shadowStep && f.mt >= m.shadowStep.vanish && f.mt < m.shadowStep.vulnerable) return null;
      if (m.invul && f.mt <= m.invul) return null;
      if (m.tele && f.mt >= 3 && f.mt <= m.su + 4) return null;
      if (m.smokeTeleport && f.mt >= m.smokeTeleport.hiddenTick && f.mt < m.su) return null;
      if (m.low) return fighterBox(f, 36, 66, 66);
    }
    if (f.y < 0 || s === 'launch') return fighterBox(f, 28, 165, 135);
    if (f.crouching) return fighterBox(f, 30, 108, 108);
    return fighterBox(f, 28, 172, 172);
  }
  function hitBox(f) {
    const m = f.move;
    if (!m || !m.box || f.hitDone) return null;
    if (f.state !== 'attack' && f.state !== 'jump') return null;
    if (f.mt <= m.su || f.mt > m.su + m.ac) return null;
    // Keep multi-hit travel and rearming intact during the tucked poses.
    let box = CHARS[f.ch]?.hitBoxes?.[f.moveId] ?? m.box;
    if (m.contacts) {
      const interval = Math.floor(m.ac / m.multi), elapsed = f.mt - m.su - 1;
      const contact = m.contacts[Math.floor(elapsed / interval)];
      if (!contact || elapsed % interval >= contact.ticks) return null;
      box = [box[0], box[1], contact.reach - box[0], box[3]];
    }
    const [x, y, w, h] = box.map(n => n * FIGHTER_SCALE);
    return [f.face > 0 ? f.x + x : f.x - x - w, f.y + y, w, h];
  }
  function overlap(a, b) { return a && b && a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3]; }

  function applyPoison(g, f, duration) {
    f.poison = Math.max(f.poison, duration);
    g.stats.poisons++;
    g.fx.push({ type: 'label', x: f.x, y: -210, t: 0, life: 50, str: 'POISONED' });
  }

  function stepPoisonClouds(g, playSound) {
    if (!g.clouds.length) return;
    if (g.phase !== 'fight') { g.clouds = []; return; }
    for (const cloud of g.clouds) {
      const defender = g.f[1 - cloud.owner];
      const area = [cloud.x - cloud.halfWidth, -cloud.height, cloud.halfWidth * 2, cloud.height];
      if (cloud.age === 0) playSound(cloud.impactSfx);
      if (cloud.age >= cloud.grow && !cloud.spent && overlap(area, hurtBox(defender))) {
        cloud.spent = true;
        applyPoison(g, defender, cloud.poison);
        traits.poisoned(g, g.f[cloud.owner], defender);
      }
      cloud.age++;
    }
    g.clouds = g.clouds.filter(cloud => cloud.age < cloud.grow + cloud.life);
  }

  // Whether `def` is hit from behind. A shot, or a blast that breaks a block, comes from where it was
  // sent; any other blast from its centre; a strike from where the attacker stands.
  function fromBehind(att, def, m, dirx, proj) {
    if (proj) return (m.breaks ? proj.dir : dirx) === def.face;
    return (att.x - def.x) * def.face < 0;
  }
  // How a raised guard meets a hit: 'block', or the label for why it fails. Null if there is no guard.
  function guardAgainst(att, def, m, dirx, proj) {
    if (m.grab || !def.blocking || def.y < 0 || !['stand', 'crouch', 'blockstun'].includes(def.state)) return null;
    if (fromBehind(att, def, m, dirx, proj)) return 'FROM BEHIND';
    if (m.lvl === 'low' && !def.crouching) return 'LOW';
    if (m.lvl === 'over' && def.crouching) return 'OVERHEAD';
    if (m.breaks === 'both' || m.breaks === (def.crouching ? 'crouch' : 'stand')) return 'GUARD BREAK';
    return 'block';
  }

  function applyHit(g, att, def, m, dirx, px, py, isProj, playSound) {
    // Mirror stance: a melee hit that lands on it is reversed
    const dm = def.move;
    if (!isProj && !m.beam && !m.grab && def.state === 'attack' && dm && dm.counter && def.mt > dm.su && def.mt <= dm.su + dm.ac) {
      def.face = att.x >= def.x ? 1 : -1; def.mt = dm.su + dm.ac; def.strikeT = 14;
      g.fx.push({ type: 'flashring', x: px, y: py, t: 0, life: 18, col: '#ffffff' });
      g.fx.push({ type: 'label', x: def.x, y: -210, t: 0, life: 50, str: 'REVERSED' });
      g.stats.counters++; playSound('counter');
      applyHit(g, def, att, dm.counter, def.face, px, py, false, playSound);
      return;
    }
    if (!m.grab && def.state === 'attack' && dm && dm.armor && !def.armorUsed && def.mt <= dm.su + dm.ac) {
      const ad = Math.max(1, Math.round(m.dmg * (CHARS[att.ch].power || 1)));
      if (def.hp - ad > 0) { // armoured: takes the damage but keeps going
        def.armorUsed = true; def.hp -= ad; def.tookHit = true; def.flash = 5; g.hitstop = 5;
        if (!m.orb) grantOrb(def, ad * 1.25);
        g.fx.push({ type: 'block', x: px, y: py, t: 0, life: 14 });
        g.fx.push({ type: 'label', x: def.x, y: -220, t: 0, life: 40, str: 'ARMOUR' });
        playSound('hit');
        return;
      }
    }
    const guard = guardAgainst(att, def, m, dirx, isProj);
    const atWall = (dirx > 0 && def.x >= WORLD - 44) || (dirx < 0 && def.x <= 44);
    if (guard === 'block') {
      def.state = 'blockstun'; def.stun = m.bs; def.vx = dirx * m.push * 0.9;
      const hp = def.hp;
      if (m.chip) { def.hp = Math.max(1, def.hp - m.chip); def.tookHit = true; }
      const source = isProj || att;
      traits.touched(g, def, { counts: !source.orbBlock, blocked: true, blockedLow: def.crouching });
      traits.blocked(g, att, m);
      if (!m.orb) {
        grantOrb(def, (hp - def.hp) * 1.25 + (source.orbBlock ? 0 : 5));
        source.orbBlock = true;
      }
      if (atWall && !isProj && !m.beam) att.vx = -dirx * m.push;
      g.hitstop = 5;
      g.fx.push({ type: 'block', x: px, y: py, t: 0, life: 14 });
      const strong = m.dmg >= 9 || (m.launch && (!m.multi || isProj || att.hitN >= m.multi)); // it would have landed as a heavy hit
      playSound(strong ? 'block_heavy' : 'block');
      return;
    }
    if (guard) g.fx.push({ type: 'label', x: def.x, y: -210, t: 0, life: 50, str: guard });
    if (m.orb) {
      traits.touched(g, def, { counts: true });
      beginOrbCombo(g, att, def, px, py, playSound);
      return;
    }
    if (!isProj && att.move === m) att.hitConfirmed = true;
    const inCombo = def.state === 'hitstun' || def.state === 'launch';
    if (!inCombo) { def.comboDmg = 0; def.juggle = 0; def.comboHits = 0; }
    def.comboHits++;
    const scale = Math.max(0.3, 1 - 0.1 * (def.comboHits - 1));
    const damage = boost => Math.max(1, Math.round(m.dmg * scale * (CHARS[att.ch].power || 1) * boost * (guard === 'GUARD BREAK' ? 0.5 : 1)));
    const dmg = damage(traits.hitBoost(g, att, m)) + traits.hitBonus(g, att, m);
    traits.touched(g, def, { counts: !inCombo });
    traits.landed(g, att, m, dmg - damage(1));
    grantOrb(def, Math.min(def.hp, dmg) * 1.25);
    if (def.comboHits > 1) grantOrb(att, 3);
    def.hp = Math.max(0, def.hp - dmg); def.comboDmg += dmg; def.tookHit = true;
    const air = def.y < 0 || def.state === 'launch';
    def.move = null; def.crouching = false; def.blocking = false; def.idle = 0;
    const close = m.closeLaunch && Math.abs(def.x - att.x) <= m.closeLaunch.gap && m.closeLaunch.launch;
    let L = close || ((m.launch && (!att.move || !att.move.multi || isProj || att.hitN >= att.move.multi)) ? m.launch : (air ? [3, -8.5] : null));
    if (def.hp <= 0 && !L) L = [4, -9];
    if (L) {
      if (air) def.juggle++;
      def.state = 'launch'; def.vx = dirx * L[0]; def.vy = L[1]; def.y = Math.min(def.y, -1);
    } else {
      def.state = 'hitstun'; def.stun = m.hs;
      // Hitstun applies drag before each movement tick.
      const push = m.hitPushDistance === undefined ? m.push
        : m.hitPushDistance * (1 - HITSTUN_DRAG) / (HITSTUN_DRAG * (1 - HITSTUN_DRAG ** m.hs));
      def.vx = dirx * push;
      if (atWall && !isProj && !m.beam) att.vx = -dirx * m.push;
    }
    if (m.poison) applyPoison(g, def, m.poison);
    if (m.heal) att.hp = Math.min(100, att.hp + m.heal);
    if (m.grab) g.stats.grabs++;
    def.flash = 6;
    g.hitstop = m.hitstop || (L ? 9 : 7);
    g.shake = Math.max(g.shake, m.shake || (L ? 5 : 2));
    const hopeStrike = m === MOVES.stepInElbow || m === MOVES.crimsonDive || m === MOVES.airHeelDrop;
    const style = att.ch === 'hope' && (isProj || hopeStrike) ? (isProj ? m.kind : att.moveId) : null;
    if (style) {
      g.shake = Math.max(g.shake, m.dive || m.smudgeAt ? 7 : 4);
      g.dim = Math.max(g.dim, 8);
    }
    g.fx.push({ type: 'hit', x: px, y: py, t: 0, life: 16, big: !!L, seed: g.frame, style, dir: dirx });
    if (g.cfg.blood) g.fx.push({ type: 'blood', x: px, y: py, t: 0, life: 34, n: style ? 26 : L ? 11 : 6, spray: !!style, dir: dirx, seed: g.frame * 7 + 1 });
    playSound(m.hitSfx ?? (L || dmg >= 9 ? 'heavy' : 'hit'));
    showCombo(g, att, def);
  }
  function showCombo(g, att, def) {
    if (def.comboHits >= 2) {
      g.combo[att.i] = { hits: def.comboHits, dmg: def.comboDmg, t: 100 };
      if (def.comboHits === 2) g.stats.combos++;
      g.stats.maxCombo = Math.max(g.stats.maxCombo, def.comboHits);
    }
  }
  function orbImpact(g, att, def, beat, x, y, playSound) {
    g.orb.lethal ||= def.hp <= beat.dmg;
    const hp = Math.max(1, def.hp - beat.dmg);
    def.comboDmg += def.hp - hp;
    def.comboHits++;
    def.hp = hp;
    def.tookHit = true;
    if (beat.quiet) { // no blow lands: only the damage, its sound and any shake
      g.shake = Math.max(g.shake, beat.shake ?? 0);
      showCombo(g, att, def);
      playSound(beat.sfx);
      return;
    }
    def.flash = 5;
    g.shake = Math.max(g.shake, 5);
    const style = att.ch === 'hope' ? beat.clip : null;
    if (style) {
      const final = beat === att.move.orb.beats.at(-1);
      g.dim = Math.max(g.dim, final ? 16 : 11);
      g.shake = Math.max(g.shake, final ? 9 : 6);
    }
    g.fx.push({ type: 'hit', x, y, t: 0, life: 16, big: true, seed: g.frame, style, dir: att.face });
    if (att.move.orb.flight) addSmudge(g, att);
    if (att.move.orb.sideSwitch) emitRushTrail(g, att, att.move.orb.sideSwitch.trail);
    if (att.move.orb.knock) startOrbKnock(g, att, def, att.move.orb);
    if (att.move.orb.hitFx) g.fx.push({ type: att.move.orb.hitFx, x, y, dir: att.face, t: 0, life: 18, seed: g.frame });
    if (g.cfg.blood && !att.move.orb.bloodless) g.fx.push({ type: 'blood', x, y, t: 0, life: 28, n: style ? 34 : 10, spray: !!style, downward: style === 'orbDownPunch', dir: att.face, seed: g.frame * 7 });
    showCombo(g, att, def);
    playSound(att.move.orb.hitSfx ?? 'heavy');
  }
  // Slide the defender away from the kick, leaving room for the next teleport
  // exit on that side. Accounts for the corner shift still to come.
  function startOrbKnock(g, att, def, orb) {
    const { distance, ticks } = orb.knock, dir = att.face;
    const margin = Math.max(g.orb.exitGap ?? 0, BODY_SPACING + 5);
    const shiftLeft = orb.sideSwitch && att.mt < orb.sideSwitch.ticks[0] ? g.orb.wallShift * (orb.sideSwitch.ticks[0] - 1 - att.mt) : 0;
    const settled = def.x + shiftLeft;
    const target = Math.max(40 + margin, Math.min(WORLD - 40 - margin, settled + dir * distance));
    g.orb.knock = { start: att.mt, ticks, distance: Math.max(0, (target - settled) * dir) * dir, done: 0 };
  }
  function stepOrbKnock(g, att, def) {
    const knock = g.orb.knock;
    if (!knock) return;
    const t = Math.min(1, (att.mt - knock.start) / knock.ticks);
    const eased = 1 - (1 - t) ** 3;
    const next = knock.distance * eased;
    def.x += next - knock.done;
    knock.done = next;
    if (t >= 1) g.orb.knock = null;
  }
  function addSmudge(g, f, retreat = false) {
    g.fx.push({ type: 'slipTrail', x: retreat ? f.x : f.x - f.face * 16, y: f.y,
      t: 0, life: 14, dir: retreat ? f.face : -f.face, col: elOf(f)[0], smudge: !retreat,
      moveId: f.moveId, mt: f.mt, state: f.state, face: f.face });
  }

  // Constant acceleration between contacts. Start at the actual knee hit,
  // including a late catch or an already airborne opponent.
  function orbHeight(g, f, arcs, tick, startY) {
    let start = g.orb.flightStart[0], y = startY;
    for (const [end, target, lift, floorX] of arcs) {
      if (tick <= end) {
        if (floorX !== undefined && tick === end) {
          g.fx.push({ type: 'orbLanding', x: f.x + f.face * floorX, y: 0, t: 0, life: 17, seed: g.frame });
          g.shake = Math.max(g.shake, f.state === 'orbCaught' ? 6 : 3);
        }
        const u = (tick - start) / (end - start);
        return y + (target - y) * u - 4 * lift * u * (1 - u);
      }
      start = end;
      y = target;
    }
    return y;
  }
  function beginOrbCombo(g, att, def, x, y, playSound) {
    const aerial = att.move.orb.flight;
    const switchSides = att.move.orb.sideSwitch;
    if (aerial) {
      const room = att.face > 0 ? WORLD - 40 - def.x : def.x - 40;
      g.orb.flightScale = Math.min(1, room / aerial.at(-1)[2]);
      g.orb.flightStart = [att.mt, Math.abs(def.x - att.x), 0, 0];
      g.orb.chaseY = att.y;
      g.orb.recoilY = def.y;
      g.orb.targetX = def.x;
    } else {
      const spacing = switchSides?.gap ?? att.move.orb.gap ?? BODY_SPACING + 5;
      const approachGap = switchSides ? Math.max(spacing, Math.abs(def.x - att.x)) : spacing;
      const min = 40 + (switchSides || att.face > 0 ? spacing : 0);
      const max = WORLD - 40 - (switchSides || att.face < 0 ? spacing : 0);
      def.x = Math.max(min, Math.min(max, def.x));
      if (switchSides) {
        const exitGap = switchSides.contactGap + Math.abs(att.x - g.orb.openerX);
        const margin = Math.max(exitGap, approachGap);
        const alignedX = Math.max(40 + margin, Math.min(WORLD - 40 - margin, def.x));
        g.orb.exitGap = exitGap;
        g.orb.wallShift = (alignedX - def.x) / (switchSides.ticks[0] - 1);
      }
      att.x = Math.max(40, Math.min(WORLD - 40, def.x - att.face * approachGap));
      att.y = def.y = 0;
      att.mt = 0;
    }
    att.state = 'orbCombo';
    def.state = 'orbCaught';
    def.move = null;
    def.face = -att.face;
    def.comboHits = def.comboDmg = def.juggle = 0;
    for (const f of [att, def]) {
      f.vx = f.vy = 0;
      f.blocking = f.crouching = f.running = false;
      f.buf = null;
      f.hist.length = 0;
    }
    g.orb.phase = 'combo';
    g.orb.lethal = false;
    g.hitstop = 6;
    orbImpact(g, att, def, att.move.orb.beats[0], x, y, playSound);
  }
  function stepOrbSideSwitch(g, att, def, orb, playSound) {
    const { ticks, contactGap, windup, dissolve, trail } = orb.sideSwitch;
    const { exitGap, wallShift } = g.orb;
    if (att.mt < ticks[0]) {
      att.x += wallShift;
      def.x += wallShift;
    }
    if (ticks.includes(att.mt + dissolve)) emitRushTrail(g, att, trail);
    const switching = ticks.includes(att.mt);
    if (switching) {
      att.face = -att.face;
      def.face = -att.face;
    }
    if (switching) {
      att.x = Math.max(40, Math.min(WORLD - 40, def.x - att.face * exitGap));
      emitRushTrail(g, att, trail);
      playSound('lunge');
    }
    const kick = orb.beats.find(beat => beat.hit >= att.mt);
    if (kick && kick.hit - att.mt < windup) {
      const progress = 1 - (kick.hit - att.mt) / windup;
      att.x = def.x - att.face * (exitGap + (contactGap - exitGap) * progress);
      if (att.mt !== kick.hit && att.mt % trail.trailInterval === 0) emitRushTrail(g, att, trail);
    }
  }

  function stepOrbCombo(g, playSound) {
    const { owner } = g.orb, att = g.f[owner], def = g.f[1 - owner];
    const m = att.move;
    for (const f of [att, def]) {
      f.buf = null;
      f.hist.length = 0;
      if (f.flash > 0) f.flash--;
    }
    att.mt++;
    const beat = m.orb.beats.find(b => b.hit === att.mt);
    if (m.orb.flight) {
      const next = m.orb.flight.findIndex(([tick]) => tick >= att.mt);
      const from = m.orb.flight[next - 1] ?? g.orb.flightStart;
      const to = m.orb.flight[next];
      const fraction = (att.mt - from[0]) / (to[0] - from[0]);
      const [, baseGap, travel, separation] = from.map((value, i) => value + (to[i] - value) * fraction);
      const gap = baseGap + separation * g.orb.flightScale;
      const min = 40 + (att.face > 0 ? gap : 0), max = WORLD - 40 - (att.face < 0 ? gap : 0);
      const targetX = Math.max(min, Math.min(max, g.orb.targetX + travel * g.orb.flightScale * att.face));
      const hopeX = targetX - gap * att.face;
      if (!beat && (hopeX - att.x) * att.face >= 2 && att.mt % 3 === 0) addSmudge(g, att);
      att.x = hopeX;
      att.y = orbHeight(g, att, m.orb.chase, att.mt, g.orb.chaseY);
      def.vx = targetX - def.x;
      def.x = targetX;
      const targetY = orbHeight(g, def, m.orb.recoil, att.mt, g.orb.recoilY);
      def.vy = targetY - def.y;
      def.y = targetY;
    } else if (m.orb.sideSwitch) {
      stepOrbKnock(g, att, def);
      stepOrbSideSwitch(g, att, def, m.orb, playSound);
    }
    const fire = m.orb.groundFire;
    if (fire && att.mt === fire.tick) {
      // The finisher's stamp releases the ground flame; its arrival is the last beat.
      g.fx.push({ type: 'stampFire', x: att.x + att.face * fire.x * FIGHTER_SCALE, dir: att.face, t: 0, life: 37, seed: g.frame });
      pushFx(g, att, { type: 'stampShock', x: fire.x, life: 34, size: 1.3 });
      g.shake = Math.max(g.shake, 6);
      playSound('arghal_fire_stamp');
    }
    if (beat) orbImpact(g, att, def, beat, def.x - att.face * 18, def.y - (beat.impactHeight ?? 145) * FIGHTER_SCALE, playSound);
    // The white screen hides the change from standing to lying (Hui's Orb).
    if (m.orb.flash && att.mt === m.orb.flash.white) { def.state = 'down'; def.t = KNOCKDOWN_TICKS; }
    if (att.mt < m.orb.duration) return;
    const training = g.mode === 'dummy' || g.mode === 'blockdummy';
    if (g.orb.lethal && !training) {
      g.combo[owner].dmg += def.hp;
      def.hp = 0;
    }
    if (m.orb.flash) {
      if (def.hp <= 0) def.state = 'ko';
    } else {
      def.state = 'launch';
      def.y = Math.min(def.y, -1);
      const [launchX, launchY] = m.orb.endLaunch ?? (m.orb.flight ? [8, -3] : [5, -9]);
      def.vx = att.face * launchX;
      def.vy = launchY;
    }
    g.orb = null;
    att.state = 'stand';
    att.move = null;
  }
  function beginPounce(g, att, def) {
    const p = att.move.pounce, dir = att.face;
    const min = 40 + (dir > 0 ? p.offset : 0);
    const max = WORLD - 40 - (dir < 0 ? p.offset : 0);
    def.x = Math.max(min, Math.min(max, def.x));
    def.face = -dir;
    att.x = def.x - dir * p.offset;
    att.y = -p.height;
    att.state = 'latch';
    att.mt = 0;
    def.state = 'grabbed';
    def.move = null;
    def.comboHits = def.comboDmg = def.juggle = 0;
    for (const f of [att, def]) {
      f.vx = f.vy = 0;
      f.blocking = f.crouching = f.running = false;
      f.strikeT = f.landingTicks = f.idle = 0;
      f.ai.q.length = 0;
      f.ai.hold = {};
    }
    g.latch = { owner: att.i, lethal: false, boost: traits.hitBoost(g, att, att.move) };
    traits.touched(g, def, { counts: true });
    const plain = p.bites.length * p.biteDamage;
    traits.used(g, att, Math.round(plain * g.latch.boost) - plain);
    g.stats.grabs++;
    g.hitstop = 5;
  }
  function stepPounce(g, playSound) {
    const lock = g.latch, att = g.f[lock.owner], def = g.f[1 - lock.owner];
    const m = att.move, p = m.pounce, dir = att.face;
    for (const f of [att, def]) {
      f.buf = null;
      f.hist.length = 0;
      if (f.flash > 0) f.flash--;
    }
    att.mt++;
    if (p.bites.includes(att.mt)) {
      // Whole health points whose sum over the bites is the boosted total.
      const bite = p.bites.indexOf(att.mt), total = n => Math.round(n * p.biteDamage * lock.boost);
      const damage = total(bite + 1) - total(bite);
      lock.lethal ||= def.hp <= damage;
      const remaining = Math.max(1, def.hp - damage);
      grantOrb(def, (def.hp - remaining) * 1.25);
      if (def.comboHits) grantOrb(att, 3);
      def.comboDmg += def.hp - remaining;
      def.comboHits++;
      def.hp = remaining;
      showCombo(g, att, def);
      def.tookHit = true;
      g.shake = Math.max(g.shake, 5);
      if (g.cfg.blood) {
        const x = def.x - dir * 18, y = att.y - 108 * FIGHTER_SCALE;
        g.fx.push({ type: 'biteSpray', x, y, t: 0, life: 29, dir, rear: true, seed: g.frame * 7 });
        g.fx.push({ type: 'biteSpray', x, y, t: 0, life: 25, dir, rear: false, seed: g.frame * 7 + 1 });
      }
      playSound(p.biteSfx ?? 'heavy');
    }
    if (att.mt < p.hold) return;
    g.latch = null;
    att.state = 'attack';
    att.mt = m.su + m.ac + 1;
    att.vx = -dir * 5;
    att.vy = -2;
    if (lock.lethal && g.mode !== 'dummy' && g.mode !== 'blockdummy') {
      if (g.combo[att.i]) g.combo[att.i].dmg += def.hp;
      def.hp = 0;
      def.state = 'launch';
      def.vx = dir * 4;
      def.vy = -8;
      def.y = -1;
    } else {
      def.state = 'hitstun';
      def.stun = 18;
      def.vx = dir * 3.5;
    }
  }
  function meleeHits(g, att, def, playSound) {
    const hb = hitBox(att), ub = hurtBox(def);
    if (!overlap(hb, ub)) return;
    const m = att.move;
    if (m.dive && def.crouching) return;
    if (m.grab && !(def.y >= 0 && (def.state === 'stand' || def.state === 'crouch' || def.state === 'attack'))) return;
    if (m.pounce && (def.crouching || att.y >= 0)) return;
    att.hitDone = true; att.contact = true; att.hitN++;
    if (m.smudgeAt) addSmudge(g, att);
    if (m.pounce) { beginPounce(g, att, def); return; }
    const px = Math.max(hb[0], ub[0]) / 2 + Math.min(hb[0] + hb[2], ub[0] + ub[2]) / 2;
    const py = Math.max(hb[1], ub[1]) / 2 + Math.min(hb[1] + hb[3], ub[1] + ub[3]) / 2;
    applyHit(g, att, def, m, att.face, px, py, false, playSound);
    if (m.hitFx) g.fx.push({ type: m.hitFx, x: px, y: py, dir: att.face, t: 0, life: 18, seed: g.frame });
  }
  function spawnProj(g, f, m) {
    const p = m.proj;
    const x = f.x + f.face * (p.x ?? 60) * FIGHTER_SCALE, y = f.y + (p.y ?? -118) * FIGHTER_SCALE;
    g.proj.push({ owner: f.i, kind: p.kind, x, y, vx: (p.spd ?? 0) * f.face, vy: p.vy || 0, m: p, age: 0, col: elOf(f),
      dir: f.face, ...(p.mortar && { originX: x, originY: y }) });
  }
  // Fire Shoot: rise straight up offscreen, stay hidden, then crash down at a fixed
  // distance ahead of the release point. The fireball cannot hit; its landing spawns
  // a ground blast (a remote area hit) and the explosion effect.
  function mortarPhase(p) {
    const { rise, hidden, drop } = p.m.mortar;
    if (p.age < rise) return 'rise';
    if (p.age < rise + hidden) return 'hidden';
    return p.age <= rise + hidden + drop ? 'drop' : 'done';
  }
  function stepMortar(g, p, playSound) {
    const { rise, top, hidden, drop, distance, blast } = p.m.mortar;
    const phase = mortarPhase(p);
    if (phase === 'rise') {
      p.x = p.originX;
      p.y = p.originY + (top * FIGHTER_SCALE - p.originY) * p.age / rise;
    } else if (phase === 'hidden') {
      p.y = top * FIGHTER_SCALE;
    } else if (phase === 'drop') {
      const k = (p.age - rise - hidden) / drop, fall = k * (0.45 + 0.55 * k);
      if (p.age === rise + hidden && p.m.dropSfx) playSound(p.m.dropSfx);
      p.x = p.originX + p.dir * distance * FIGHTER_SCALE;
      p.y = top * FIGHTER_SCALE * (1 - fall);
    } else {
      p.dead = true;
      const x = Math.max(60, Math.min(WORLD - 60, p.x));
      g.proj.push({ owner: p.owner, kind: blast.kind, x, y: 0, vx: 0, vy: 0, m: blast, age: 0, col: p.col, remote: true, dir: p.dir });
      g.fx.push({ ...blast.fx, x, y: 0, dir: p.dir, t: 0, seed: g.frame });
    }
  }
  function spawnRemote(g, f, o, m) {
    // `ahead`: a fixed spot in front of the caster. Otherwise it finds the opponent.
    const x = m.shadowStep ? f.shadowOrigin : m.remote.ahead ? f.x + f.face * m.remote.ahead * FIGHTER_SCALE : Math.max(60, Math.min(WORLD - 60, o.x + o.vx * 6));
    g.proj.push({ owner: f.i, kind: m.remote.kind, x, y: 0, vx: 0, vy: 0, m: m.remote,
      age: 0, col: elOf(f), remote: true, dir: f.face });
  }
  function projBox(p) {
    if (p.spent) return null;
    const m = p.m;
    if (m.mortar) return null;
    if (m.hitLife && p.age > m.hitLife) return null;
    if (p.remote) return (p.age > m.warm && p.age <= m.warm + m.live)
      ? [p.x - m.w * FIGHTER_SCALE / 2, -m.h * FIGHTER_SCALE, m.w * FIGHTER_SCALE, m.h * FIGHTER_SCALE] : null;
    const spread = projectileSpread(p);
    const w = ((m.w || 36) + (m.spread?.w ?? 0) * spread) * FIGHTER_SCALE;
    const h = ((m.h || 28) + (m.spread?.h ?? 0) * spread) * FIGHTER_SCALE;
    const x = p.x - (p.dir ?? Math.sign(p.vx)) * (m.back ?? 0) * FIGHTER_SCALE;
    return [x - w / 2, p.y - h / 2, w, h];
  }
  function stepProj(g, playSound) {
    for (const p of g.proj) {
      p.age++;
      if (p.m.mortar) { stepMortar(g, p, playSound); continue; }
      // A ground flame stops at the end of its run and fades where it is.
      if (p.m.hitLife && p.age > p.m.hitLife) p.vx = 0;
      p.x += p.vx;
      // A travelling ground flame leaves burning flames behind it (display only).
      const trail = p.m.trail;
      if (trail && p.age <= p.m.hitLife && p.age % trail.every === 0) {
        g.fx.push({ type: 'stampTrail', x: p.x - p.dir * 14, y: 0, dir: p.dir, t: 0, life: trail.life, seed: p.age + p.owner * 97 });
      }
      if (p.kind === 'arc') p.vy += p.m.g;
      p.y += p.vy;
      if (p.kind === 'arc' && p.y >= -4) {
        p.dead = true;
        g.fx.push({ type: 'puff', x: p.x, y: -6, t: 0, life: 16, col: p.col[0] });
      }
      if (p.m.life && p.age > p.m.life) p.dead = true;
      if (p.remote) {
        if (p.age === p.m.warm + 1) { g.shake = Math.max(g.shake, p.m.shake ?? 4); playSound(p.m.sfx ?? 'water'); }
        if (p.age > p.m.warm + p.m.live + 8) p.dead = true;
      }
    }
    if (g.phase === 'fight') {
      for (const p of g.proj) {
        if (p.dead || p.spent) continue;
        if (!p.remote) for (const q of g.proj) {
          if (q !== p && !q.dead && !q.remote && q.owner !== p.owner && overlap(projBox(p), projBox(q))) {
            p.dead = q.dead = true;
            g.fx.push({ type: 'block', x: (p.x + q.x) / 2, y: (p.y + q.y) / 2, t: 0, life: 14 });
          }
        }
        if (p.dead) continue;
        const def = g.f[1 - p.owner], att = g.f[p.owner], pb = projBox(p), ub = hurtBox(def);
        if (overlap(pb, ub)) {
          if (p.remote || p.m.passThrough) p.spent = true;
          else p.dead = true;

          // A radial blast throws the defender away from its centre.
          const dir = p.remote ? (p.m.radial ? Math.sign(def.x - p.x) || p.dir : Math.sign(def.x - att.x) || 1)
            : (p.dir ?? Math.sign(p.vx));
          let px = p.remote ? def.x : p.x, py = p.remote ? def.y - 80 : p.y;
          if (p.m.passThrough) {
            px = (Math.max(pb[0], ub[0]) + Math.min(pb[0] + pb[2], ub[0] + ub[2])) / 2;
            py = (Math.max(pb[1], ub[1]) + Math.min(pb[1] + pb[3], ub[1] + ub[3])) / 2;
          }
          applyHit(g, att, def, p.m, dir, px, py, p, playSound);
          // `age` lets an impact effect continue the projectile's own animation.
          if (p.m.impactFx) g.fx.push({ type: p.m.impactFx, x: px, y: py, dir, t: 0, life: 18, seed: g.frame, age: p.age });
        }
      }
    }
    const cx = camX(g.f);
    g.proj = g.proj.filter(p => !p.dead && (p.remote || p.m.mortar || (p.x > cx - 70 && p.x < cx + W + 70)));
  }

  const api = { startMove, stepFighter, physics, separate, meleeHits, stepProj, stepPounce, stepOrbCombo, stepPoisonClouds, hurtBox, hitBox, projBox };
  if (isNode) module.exports = api;
  else (globalThis.WorldBelow ??= {}).combat = api;
})();
