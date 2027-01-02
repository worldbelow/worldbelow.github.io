(() => {
  'use strict';

  const isNode = typeof module === 'object' && module.exports;
  const { MOVES } = isNode ? require('../data/moves.js') : globalThis.WorldBelow.moves;
  const { CHARS } = isNode ? require('../data/fighters.js') : globalThis.WorldBelow.fighters;
  const { WORLD, FIGHTER_SCALE } = isNode ? require('../world.js') : globalThis.WorldBelow.world;
  // traits.js loads after this file in the browser, so ask for it when it is needed.
  const cpuPlan = (g, f) => (isNode ? require('./traits.js') : globalThis.WorldBelow.traits).cpuPlan(g, f);
  const { ZERO, relToRaw, ownsProj } = isNode ? require('./input.js') : globalThis.WorldBelow.input;

  // special: multiplier on every special-move roll. air: chance a jump-in uses
  // the fighter's air special. cancel: chance a close combo ends in a special
  // cancel. rise: chance of a quick rise on knockdown, where the fighter has one.
  // guard: chance to play each block rule well, rolled once per attack: the right guard, turning it round,
  // leaving a blast no guard stops, and opening a guard with what beats it.
  // shadowMistake is rolled once when Arghal starts to fade.
  // bonus: fighter traits. use, react: chance to notice its own bonus and the opponent's. care: 0 uses it
  // at once, 1 gets in range first, 2 also not into a guard, 3 also waits for an opening.
  // Deadly only: punish: chance to answer a missed attack at once. juggle: chance a close combo is the long one.
  // orbOpening: the Orb waits for an opponent who is recovering. No level changes damage or health.
  const DIFF = {
    easy:   { block: 0.28, guard: 0.15, shadowMistake: 0.55, think: [14, 28], anti: 0.15, orbChance: 0.15, special: 0.6, air: 0.15, cancel: 0.1,  rise: 0.1,
      bonus: { use: 0.15, react: 0.1, care: 0 } },
    normal: { block: 0.55, guard: 0.4, shadowMistake: 0.35, think: [4, 16],  anti: 0.4,  orbChance: 0.40, special: 1,   air: 0.35, cancel: 0.35, rise: 0.4,
      bonus: { use: 0.45, react: 0.35, care: 1 } },
    hard:   { block: 0.82, guard: 0.7, shadowMistake: 0.15, think: [1, 7],   anti: 0.75, orbChance: 0.75, special: 1.7, air: 0.6,  cancel: 0.7,  rise: 0.8,
      bonus: { use: 0.75, react: 0.7, care: 2 } },
    deadly: { block: 0.92, guard: 0.9, shadowMistake: 0.05, think: [1, 3],   anti: 0.95, orbChance: 0.9,  special: 2,   air: 0.7,  cancel: 0.9,  rise: 0.95,
      punish: 0.9, juggle: 0.7, orbOpening: true, bonus: { use: 0.95, react: 0.9, care: 3 } },
  };

  // Specials that beat a block: which one, and the distances they land from.
  const OPENERS = {
    crimsonPounce: ['stand', 70, 250], raiseBats: ['crouch', 70, 420],
    fireStamp: ['stand', 70, 400], fireShoot: ['both', 180, 420],
    gasVial: ['both', 160, 440], beakHeadbutt: ['crouch', 70, 190],
    kneeJump: ['stand', 70, 150], headDive: ['crouch', 70, 310],
    windClap: ['stand', 70, 420], meditationHands: ['both', 130, 300],
  };
  // The part of a move that hits, and whether a crouching guard is the one that stops it.
  const hitPart = m => m.proj?.mortar?.blast ?? m.proj ?? m.remote ?? m;
  const needsLow = part => part.lvl === 'low' || part.breaks === 'stand';
  const needsHigh = part => part.lvl === 'over' || part.breaks === 'crouch';

  // One random stream per match, independent of audio and rendering.
  function createRandom(seed = Math.floor(Math.random() * 2 ** 32)) {
    return () => {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      return seed / 2 ** 32;
    };
  }

  const PUNCH_REACH = 125; // between two fighters' centres
  // A forward jump lands its attack from these distances on a standing or crouching opponent. Nearer, it goes over their head.
  const JUMP_IN = { stand: 160, crouch: 190, max: 330 };
  function gap(n) { return Array.from({ length: n }, () => ({})); }
  function seqScript(seq) {
    const map = { B: 'back', F: 'fwd', D: 'down' }, fr = [{}], n = seq.length - 1;
    for (let i = 0; i < n; i++) {
      const k = map[seq[i]];
      fr.push({ [k]: 1 });
      fr.push(i < n - 1 ? {} : { [k]: 1, [seq[n]]: 1 });
    }
    fr.push({});
    return fr;
  }
  const SCRIPTS = {
    combo:  () => [{ hp: 1 }, ...gap(9), { hp: 1 }, ...gap(9), { lk: 1 }, ...gap(11), { hk: 1 }, ...gap(4)],
    jabs:   () => [{ lp: 1 }, ...gap(8), { hp: 1 }, ...gap(9), { hp: 1 }, ...gap(4)],
    sweep:  () => [{ back: 1 }, { back: 1, lk: 1 }, {}],
    round:  () => [{ back: 1 }, { back: 1, hk: 1 }, {}],
    upper:  () => [{ down: 1 }, { down: 1, hp: 1 }, { down: 1 }],
    clk:    () => [{ down: 1 }, { down: 1, lk: 1 }, { down: 1 }],
    jumpIn: () => [{ up: 1, fwd: 1 }, ...gap(24), { hk: 1 }, ...gap(3)], // on the way down
  };
  // The high punch chain into its launcher, then an uppercut as they fall. The wait includes the hit pauses.
  function juggleScript() {
    return [{ hp: 1 }, ...gap(9), { hp: 1 }, ...gap(9), { lk: 1 }, ...gap(11), { hk: 1 }, ...gap(47), ...SCRIPTS.upper()];
  }
  // Past the hitting part of an attack: until it ends the fighter can neither block nor move.
  const recovering = o => o.state === 'attack' && o.y === 0 && o.mt > o.move.su + o.move.ac;
  // Forward jump into the fighter's air special (e.g. Forward + High Kick).
  function airScript(ch) {
    const s = CHARS[ch].airSpecial;
    // Gliding rushes connect when started early in the jump; drops wait for the descent.
    const wait = MOVES[s?.move]?.airRush ? 4 : 26;
    return s ? [{ up: 1, fwd: 1 }, ...gap(wait), { [s.hold]: 1, [s.button]: 1 }, ...gap(3)] : null;
  }
  // Normal chain from a plain button to the move that can be special-cancelled.
  function chainPath(target) {
    const queue = ['lp', 'hp', 'lk', 'hk'].map(b => [b, [b]]);
    for (const [id, path] of queue) {
      if (id === target) return path;
      for (const [b, next] of Object.entries(MOVES[id]?.chain ?? {})) if (path.length < 4) queue.push([next, [...path, b]]);
    }
    return null;
  }
  // Each special cancel as a script: the chain's buttons, then the special's
  // motion while the last normal is still connecting.
  const cancelCache = {};
  function cancelScripts(ch) {
    if (!(ch in cancelCache)) {
      const cancels = CHARS[ch].specialCancels ?? {};
      const spec = move => CHARS[ch].specials.find(s => s.move === move);
      // Frames that land `from` as part of a combo: a normal chain, or for a
      // special, the cancel that leads into it followed by a wait for its contact.
      const reach = (from, depth = 0) => {
        const path = chainPath(from);
        if (path) return path.flatMap(b => [{ [b]: 1 }, ...gap(9)]);
        const src = Object.keys(cancels).find(k => cancels[k] === from);
        const before = depth < 2 && src && spec(from) && reach(src, depth + 1);
        return before ? [...before, ...seqScript(spec(from).seq), ...gap(MOVES[from].su)] : null;
      };
      cancelCache[ch] = Object.entries(cancels).map(([from, move]) => {
        const frames = reach(from);
        if (!frames || !spec(move)) return null;
        return () => [...frames, ...seqScript(spec(move).seq)];
      }).filter(Boolean);
    }
    return cancelCache[ch];
  }
  const canQuickRise = ch => (CHARS[ch].commands ?? []).some(c => c.move === 'quickRise');
  // When fooled, use normal approach inputs for at most 0.7 seconds.
  // Losing control, contact or expiry ends the pursuit immediately.
  function shadowInput(g, f, o, random, difficulty) {
    const a = f.ai, step = o.move?.shadowStep;
    const free = !a.q.length && (f.state === 'stand' || f.state === 'crouch');
    if (!free) { a.chaseShadow = null; return null; }
    if (step && o.mt === step.vanish && !g.hitstop && !g.slow) {
      const shadow = g.proj.find(p => p.owner === o.i && p.kind === 'fireShadow' && !p.spent);
      if (shadow && random() < difficulty.shadowMistake) {
        a.chaseShadow = { target: shadow, until: shadow.age + 42 };
        a.hold = {};
        a.cd = 0;
      }
    }
    if (!a.chaseShadow) return null;
    const { target, until } = a.chaseShadow;
    if (target.spent || target.age >= until || !g.proj.includes(target)) {
      a.chaseShadow = null;
      return null;
    }
    const dx = target.x - f.x;
    return relToRaw(f, { fwd: 1, run: Math.abs(dx) > 114 });
  }

  const incoming = (g, f) => g.proj.find(p => {
    if (p.owner === f.i) return false;
    const distance = Math.abs(p.x - f.x);
    if (p.kind === 'fireShadow') return !p.spent && distance < 114;
    return p.remote ? distance < 60 : distance < 240 && Math.sign(p.vx) === Math.sign(f.x - p.x);
  });

  // Keeps a guard up: turns it round when crossed, and changes stance for the attack that is coming.
  function holdInput(g, f, o, random, D) {
    const a = f.ai;
    if (!a.hold.bl || g.hitstop) return relToRaw(f, a.hold);
    if ((o.x - f.x) * f.face >= 0) a.crossed = false;
    else if (!a.crossed) {
      a.crossed = true;
      if (random() < D.guard) return ZERO; // a tick without block turns it
    }
    const start = o.move && g.frame - o.mt;
    if (o.move && a.read !== start) {
      a.read = start;
      const part = hitPart(o.move);
      if ((needsLow(part) || needsHigh(part)) && random() < D.guard) a.hold = { ...a.hold, down: needsLow(part) ? 1 : 0 };
    }
    return relToRaw(f, a.hold);
  }
  // Walks or runs out from under a blast that neither guard stops, once it has had time to see it coming.
  function dodgeInput(g, f, o, random, D) {
    const a = f.ai, ball = g.proj.find(p => p.owner === o.i && p.m.mortar), move = ball ? null : o.move;
    const spot = ball?.m.mortar ?? move?.proj?.mortar ?? move?.remote;
    const ahead = spot?.distance ?? spot?.ahead;
    if (!ahead || (move && o.mt >= move.su)) return null;
    const start = g.frame - (ball ? ball.age + MOVES.fireShoot.su - 1 : o.mt);
    if (g.frame - start < 8 + D.think[0]) return null;
    const x = ball ? ball.originX + ball.dir * ahead * FIGHTER_SCALE : o.x + o.face * ahead * FIGHTER_SCALE;
    const reach = ((spot.blast ?? spot).w / 2 + 34) * FIGHTER_SCALE, from = (f.x - x) * f.face;
    if (Math.abs(from) >= reach) return null;
    if (a.blast?.start !== start) a.blast = { start, yes: random() < D.guard };
    if (!a.blast.yes) return null;
    const cornered = f.face > 0 ? x - reach < 44 : x + reach > WORLD - 44;
    a.cd = 0; a.hold = {};
    // Running forward covers more than twice the ground of walking back.
    return relToRaw(f, cornered || (reach - from) / 7.6 < (reach + from) / 3 ? { fwd: 1, run: 1 } : { back: 1 });
  }

  // One roll each time a bonus appears or changes, then the level's thinking time.
  function notices(g, a, slot, plan, stance, chance, random, think) {
    const key = plan && [stance, ...plan.moves.map(m => m.id)].filter(Boolean).join();
    if (!key) { a[slot] = null; return false; }
    if (a[slot]?.key !== key) a[slot] = { key, yes: random() < chance, at: g.frame + think() };
    return a[slot].yes && g.frame >= a[slot].at;
  }
  // Plays around fighter traits, for any fighter whose trait describes itself (`cpu` in
  // src/engine/traits.js). Returns an input, or null to fight on as usual.
  function bonusInput(g, f, o, random, D, think) {
    const a = f.ai, mine = cpuPlan(g, f), theirs = cpuPlan(g, o), { use, react, care } = D.bonus;
    // How fast something carries the opponent closer, such as Hui's returning wind.
    const closing = a.seen?.at === g.frame - 1 ? (a.seen.x - o.x) * Math.sign(o.x - f.x) : 0;
    a.seen = { at: g.frame, x: o.x };
    const uses = notices(g, a, 'own', mine, mine?.own, use, random, think);
    const reacts = notices(g, a, 'foe', theirs, theirs?.foe, react, random, think);
    if (!uses && !reacts) return null;

    const d = Math.abs(o.x - f.x), late = recovering(o), grounded = o.y === 0 && !['down', 'getup', 'launch'].includes(o.state);
    const threat = !late && ((o.move && d < 190) || (o.state === 'jump' && d < 170) || !!incoming(g, f));
    const cornered = f.face > 0 ? f.x < 140 : f.x > WORLD - 140;
    const go = rel => { a.cd = 0; a.hold = {}; return relToRaw(f, rel); };
    const guard = (rel, n) => { a.cd = n; a.hold = rel; return relToRaw(f, rel); };

    if (reacts) {
      // The boosted move itself. Low guard also ducks high strikes and grabs, unless the move goes through it.
      if (!late && d < 330 && o.move && o.mt >= 8 + D.think[0] && theirs.moves.some(m => m.id === o.moveId)) return guard({ bl: 1, down: needsHigh(hitPart(o.move)) ? 0 : 1 }, 12);
      if (theirs.foe === 'jump' && !threat) return go({ up: 1, back: 1 });
      if (theirs.foe === 'rush' && !threat && d > 115) return go({ fwd: 1, run: 1 });
      if (theirs.foe === 'hold' && !(late && D.punish)) {
        if (a.cd > 0) return null;
        if (threat && random() < D.block) return guard({ bl: 1, down: o.move && needsLow(hitPart(o.move)) ? 1 : 0 }, 16);
        return guard(d < 260 && !cornered ? { back: 1 } : {}, 8);
      }
    }
    if (!uses || (a.cd > 0 && a.hold.bl && !late)) return null;

    if (mine.moves.length && grounded && (!threat || !care)) {
      const inRange = mine.moves.filter(({ id, min, max }) => {
        // Allow for the pull during the input and the startup; bodies stop it at arm's length.
        const at = closing > 0 ? Math.min(d, Math.max(100, d - closing * (6 + MOVES[id].su))) : d;
        return !care || (at >= min && at <= max);
      });
      const beats = m => ['both', o.crouching ? 'crouch' : 'stand'].includes(OPENERS[m]?.[0]);
      const lands = m => (MOVES[m].grab ? !o.crouching : (!o.blocking || beats(m)) && !(MOVES[m].lvl === 'high' && o.crouching));
      const free = inRange.filter(({ id }) => (care < 2 || lands(id)) && !((MOVES[id].proj || MOVES[id].remote) && ownsProj(g, f, MOVES[id])));
      if (free.length && !(care >= 2 && mine.building && !late)) {
        a.own.since ??= g.frame;
        if (care < 3 || late || mine.left < 180 || g.frame - a.own.since > 40) {
          const { id } = free[Math.floor(random() * free.length)];
          a.own.since = undefined; a.own.at = g.frame + 90; // a miss may be tried again, not at once
          a.q = seqScript(CHARS[f.ch].specials.find(s => s.move === id).seq); a.hold = {}; a.cd = think();
          return relToRaw(f, a.q.shift());
        }
      } else if (!inRange.length && !(care >= 2 && mine.building)) {
        return go(mine.moves.some(m => d > m.max) ? { fwd: 1, run: d > 330 ? 1 : 0 } : { back: 1 });
      }
      return null;
    }
    if (mine.own === 'away' && !threat && d < 260 && !cornered) return go({ back: 1 });
    if (mine.own === 'ready' && !threat) return go({});
    return null;
  }

  function aiInput(g, f, o, random) {
    const a = f.ai, D = DIFF[g.cfg.diff] || DIFF.normal;
    if (o.move?.shadowStep || a.chaseShadow) {
      const pursuit = shadowInput(g, f, o, random, D);
      if (pursuit) return pursuit;
    }
    // Knockdown: decide once whether to quick rise, after a short reaction.
    const wasDown = a.lastState === 'down';
    a.lastState = f.state;
    if (f.state === 'down') {
      a.q = [];
      if (!wasDown) a.riseIn = canQuickRise(f.ch) && random() < D.rise ? 2 + Math.floor(random() * 3) : -1;
      return a.riseIn >= 0 && a.riseIn-- === 0 ? relToRaw(f, { up: 1 }) : ZERO;
    }
    const think = () => Math.floor(D.think[0] + random() * (D.think[1] - D.think[0]));
    if (a.q.length && g.traits) { // an attack already planned is dropped once it would only help the opponent
      const theirs = cpuPlan(g, o);
      if (theirs?.foe === 'hold' && notices(g, a, 'foe', theirs, theirs.foe, D.bonus.react, random, think)) a.q = [];
    }
    if (a.q.length) return relToRaw(f, a.q.shift());
    if (f.state === 'blockstun') return holdInput(g, f, o, random, D);
    if (f.state !== 'stand' && f.state !== 'crouch') return ZERO;
    const d = Math.abs(o.x - f.x);
    const dodge = dodgeInput(g, f, o, random, D);
    if (dodge) return dodge;
    const bonus = g.traits && bonusInput(g, f, o, random, D, think);
    if (bonus) return bonus;
    const orbReady = CHARS[f.ch].orbMove && f.orbEnergy >= 100 && !g.orb && !g.latch && !g.hitstop &&
      f.state === 'stand' && f.y === 0 && o.y === 0 && d <= 210;
    const opening = D.punish && recovering(o);
    if (!opening) a.answered = false;
    else if (!a.answered && (d <= PUNCH_REACH || orbReady)) {
      a.answered = true; // one roll for the whole move
      if (random() < D.punish) {
        a.hold = {};
        if (orbReady && random() < D.orbChance) { a.cd = think(); return relToRaw(f, { orb: 1 }); }
        if (d <= PUNCH_REACH) {
          a.q = random() < D.juggle ? juggleScript() : SCRIPTS.combo(); a.cd = think();
          return relToRaw(f, a.q.shift());
        }
      }
    }
    if (a.cd > 0) { a.cd--; return holdInput(g, f, o, random, D); }

    const r = random();
    const near = incoming(g, f);
    const threat = (o.move && o.state !== 'jump' && d < 190) || (o.state === 'jump' && d < 170) || !!near;
    const run = s => { a.q = SCRIPTS[s](); a.hold = {}; a.cd = think(); };
    const script = q => { a.q = q; a.hold = {}; a.cd = think(); };
    const special = (chance, ...tags) => random() < chance * D.special && tags.some(spec);
    const jumpIn = () => {
      const air = airScript(f.ch);
      if (air && random() < D.air) script(air); else run('jumpIn');
    };
    const combo = () => {
      if (D.juggle && random() < D.juggle) return script(juggleScript());
      const cancels = cancelScripts(f.ch);
      if (cancels.length && random() < D.cancel) script(cancels[Math.floor(random() * cancels.length)]());
      else run('combo');
    };
    const hold = (h, n) => { a.hold = h; a.cd = n; };
    const spec = tag => {
      const c = CHARS[f.ch].specials.filter(s => s.ai === tag);
      if (!c.length) return false;
      const s = c[Math.floor(random() * c.length)], m = MOVES[s.move];
      if ((m.proj || m.remote) && ownsProj(g, f, m)) return false;
      a.q = seqScript(s.seq); a.hold = {}; a.cd = think();
      return true;
    };

    // What beats the guard the opponent holds now: a special in range, a low attack or a jump-in.
    const openGuard = () => {
      const guard = o.crouching ? 'crouch' : 'stand';
      const ways = CHARS[f.ch].specials.filter(({ move }) => {
        const [beats, min, max] = OPENERS[move] ?? [];
        return (beats === 'both' || beats === guard) && d >= min && d <= max && !((MOVES[move].proj || MOVES[move].remote) && ownsProj(g, f, MOVES[move]));
      }).map(s => () => script(seqScript(s.seq)));
      // With a wall behind and no room to jump in, a jump goes over the guard instead.
      const walled = f.face > 0 ? f.x < 60 : f.x > WORLD - 60;
      if (o.crouching ? (d >= JUMP_IN.crouch || walled) && d <= JUMP_IN.max : d <= 110) ways.push(() => run(o.crouching ? 'jumpIn' : 'clk'));
      if (!ways.length) { // step to where something reaches
        if (d > 330) return false;
        hold(o.crouching && d < JUMP_IN.crouch ? { back: 1 } : { fwd: 1 }, 6);
        return true;
      }
      ways[Math.floor(random() * ways.length)]();
      return true;
    };

    if (o.state === 'jump' && d < 230 && random() < D.anti) { if (!spec('anti')) run('upper'); }
    else if (threat && r < D.block) {
      if (near?.kind === 'fireShadow') hold({ bl: 1 }, 14);
      else if (near && near.remote) hold({ back: 1 }, 14);
      else if (near && random() < 0.3) run('jumpIn');
      else {
        const low = near?.m.lvl === 'low' || (needsLow(near?.m ?? (o.move ? hitPart(o.move) : {})) && random() < D.guard);
        hold({ bl: 1, down: low ? 1 : 0 }, 16);
      }
    } else if (o.state === 'down' || o.state === 'getup') {
      hold(d > 150 ? { fwd: 1 } : {}, 8);
    } else if (r < D.orbChance && !D.orbOpening && orbReady && !threat && !o.blocking) {
      // Use the standing Orb opener with room for a moving opponent.
      hold({}, think());
      return relToRaw(f, { orb: 1 });
    } else if (o.blocking && random() < D.guard && openGuard()) { /* queued */
    } else if (d > 330) {
      if (special(0.36, 'far')) { /* queued */ }
      else if (r < 0.47) hold({ fwd: 1, run: 1 }, 18);
      else if (r < 0.66) jumpIn();
      else hold({ fwd: 1 }, 14);
    } else if (d > 125) {
      if (special(0.26, 'mid') || special(0.1, 'far')) { /* queued */ }
      else if (r < 0.18 && d >= JUMP_IN.stand) jumpIn();
      else if (r < 0.82) hold({ fwd: 1 }, 9);
      else hold({ back: 1 }, 12);
    } else {
      if (special(0.16, 'close')) { /* queued */ }
      else if (r < 0.29) combo();
      else if (r < 0.4) run('jabs');
      else if (r < 0.5) run('sweep');
      else if (r < 0.6) run('upper');
      else if (r < 0.69) run('clk');
      else if (r < 0.76) run('round');
      else if (r < 0.9) hold({ bl: 1 }, 14);
      else hold({ back: 1 }, 14);
    }
    return ZERO;
  }

  if (isNode) module.exports = { DIFF, OPENERS, aiInput, createRandom, airScript, cancelScripts, juggleScript, seqScript };
  else (globalThis.WorldBelow ??= {}).ai = { DIFF, aiInput, createRandom };
})();
