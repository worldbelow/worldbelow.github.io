// Fighter traits: what each fighter earns by landing (or taking) certain hits, and what it
// boosts. Only editions with `traits` use them (src/data/edition.js). A fighter's live state
// is `f.trait`, null while nothing is running. The bar is drawn by src/render/traitBar.js.
(() => {
  'use strict';

  const isNode = typeof module === 'object' && module.exports;
  const { WORLD } = isNode ? require('../world.js') : globalThis.WorldBelow.world;
  const { MOVES } = isNode ? require('../data/moves.js') : globalThis.WorldBelow.moves;

  // Times are in ticks (60 a second). `boost` multiplies a move's damage.
  // `cpu` is all the CPU knows about a bonus (src/engine/ai.js plays any fighter by it):
  //   range: for each move that uses the bonus, how far apart the fighters may stand for it to land.
  //   now(trait, opponent): `moves` that can use it now and the ticks `left`; `building` if it is
  //   worth more later; what suits its owner meanwhile (`own`: 'away' keeps out of reach, 'ready'
  //   stands still) and the opponent (`foe`: 'rush' in, 'jump', or 'hold' back from attacking).
  const TRAITS = {
    // Hunger: each shot that draws blood makes one special stronger for five seconds.
    hope: { window: 300, feeds: { bloodSpit: 'crimsonPounce', silverBullet: 'crimsonDive' }, boost: { crimsonPounce: 1.2, crimsonDive: 1.25 },
      cpu: { range: { crimsonPounce: [60, 240], crimsonDive: [60, 300] }, now: t => ({ moves: [t.move], left: t.t }) } },
    // Burning: one health a second, until it runs out or Arghal is touched. Fire Stamp
    // readies the fist, whose burn lasts twice as long.
    arghal: { every: 60, burn: 300, doubleBurn: 600, window: 300, light: 'fireShoot', ready: 'fireStamp', fist: 'fireFistJump',
      cpu: { range: { fireFistJump: [60, 225] },
        now: t => ({ moves: t.stoke ? ['fireFistJump'] : [], left: t.stoke, own: t.burn ? 'away' : null, foe: t.burn ? 'rush' : null }) } },
    // Payback: attacks taken or blocked standing are stored and returned by one kick.
    destiny: { max: 3, damage: 2, moves: ['kneeJump', 'spiralKick'],
      cpu: { range: { kneeJump: [60, 165], spiralKick: [60, 240] },
        now: t => ({ moves: ['kneeJump', 'spiralKick'], left: Infinity, building: t.charges < 2 }) } },
    // Returning Wind: the clap comes back and drags the opponent to Hui.
    hui: { clap: 'windClap', wait: 180, drag: 90, speed: 4.6, stop: 112, boost: { greatPalm: 1.25, meditationHands: 1.25 },
      cpu: { range: { greatPalm: [60, 215], meditationHands: [125, 300] },
        now: t => (t.phase === 'drag' ? { moves: ['greatPalm', 'meditationHands'], left: t.t, foe: 'jump' } : { moves: [], left: t.t, own: t.t < 45 ? 'ready' : null }) } },
    // Doctor's Orders: a poisoned opponent keeps still or gets worse.
    mortis: { extra: 120, boost: { beakHeadbutt: 1.5 }, harmless: ['coatSlip'],
      cpu: { range: { beakHeadbutt: [60, 190] },
        now: (t, o) => (t.attacked ? { moves: [], left: o.poison } : { moves: ['beakHeadbutt'], left: o.poison, foe: 'hold' }) } },
  };

  // A hit arrives as a move, its projectile, its blast or its remote strike: name the move.
  const sources = new Map();
  for (const [id, m] of Object.entries(MOVES)) for (const part of [m, m.proj, m.proj?.mortar?.blast, m.remote]) if (part) sources.set(part, id);

  // A bonus paid off: its name pops in on the fighter's side of the screen (src/render/traitBar.js).
  // `at` is a stage tick, which also runs through hit pauses.
  const callout = (g, f, title, detail) => { g.callouts[f.i] = { title, detail, at: g.stageTick }; };
  const NAMES = { hope: 'Hunger', destiny: 'Payback', hui: 'Returning Wind', mortis: 'Doctor’s Orders' };
  const used = (g, f, extra) => { if (extra > 0) callout(g, f, NAMES[f.ch], '+' + extra + ' damage'); };
  const has = (g, f, ch) => g.traits && f.ch === ch;

  // The multiplier for a move that lands now.
  function boostOf(g, att, id) {
    if (!g.traits || !att.trait) return 1;
    const t = att.trait, boost = TRAITS[att.ch].boost?.[id] ?? 1;
    if (att.ch === 'hope') return t.move === id ? boost : 1;
    if (att.ch === 'hui') return t.phase === 'drag' ? boost : 1;
    if (att.ch === 'mortis') return !t.attacked && g.f[1 - att.i].poison > 0 ? boost : 1;
    return 1;
  }
  const hitBoost = (g, att, m) => boostOf(g, att, sources.get(m));
  // Payback is added whole to the first hit that lands, whatever the combo scaling.
  function hitBonus(g, att, m) {
    if (!has(g, att, 'destiny') || !att.trait || !TRAITS.destiny.moves.includes(sources.get(m))) return 0;
    return att.trait.charges * TRAITS.destiny.damage;
  }

  // `f` was touched. `counts`: a new attack, not the next hit of the same one.
  function touched(g, f, { counts, blockedLow = false, blocked = false }) {
    if (!g.traits) return;
    if (f.ch === 'arghal' && f.trait) {
      f.trait.burn = 0;
      if (!f.trait.stoke) f.trait = null;
    } else if (f.ch === 'hui' && !blocked) f.trait = null;
    else if (f.ch === 'destiny') {
      if (f.trait) f.trait.armed = null; // interrupted, so not a miss
      if (counts && !blockedLow) {
        f.trait ??= { charges: 0, armed: null };
        f.trait.charges = Math.min(TRAITS.destiny.max, f.trait.charges + 1);
      }
    }
  }

  function burn(g, att, ticks) {
    const t = att.trait ??= { burn: 0, burnMax: 0, stoke: 0 };
    if (ticks > t.burn) { t.burn = ticks; t.burnMax = ticks; }
    callout(g, att, ticks === TRAITS.arghal.doubleBurn ? 'Double burn' : 'Burning', ticks / TRAITS.arghal.every + ' damage over ' + ticks / 60 + ' seconds');
  }

  // An unblocked hit by `att` landed, `extra` of its damage from the trait.
  function landed(g, att, m, extra) {
    if (!g.traits) return;
    used(g, att, extra);
    const id = sources.get(m), T = TRAITS[att.ch];
    if (att.ch === 'hope' && T.feeds[id]) att.trait = { move: T.feeds[id], t: T.window };
    else if (att.ch === 'arghal') {
      if (id === T.light) burn(g, att, T.burn);
      else if (id === T.ready) (att.trait ??= { burn: 0, burnMax: 0, stoke: 0 }).stoke = T.window;
      else if (id === T.fist && att.trait?.stoke) { att.trait.stoke = 0; burn(g, att, T.doubleBurn); }
    } else if (att.ch === 'destiny' && att.trait && T.moves.includes(id)) {
      att.trait = null;
    } else if (att.ch === 'hui') {
      if (id === T.clap) att.trait = { phase: 'wait', t: T.wait };
      else if (att.trait?.phase === 'drag' && T.boost[id]) att.trait = null;
    }
  }
  function blocked(g, att, m) {
    if (has(g, att, 'destiny') && TRAITS.destiny.moves.includes(sources.get(m))) att.trait = null;
  }
  function poisoned(g, att, def) {
    if (has(g, att, 'mortis')) att.trait = { attacked: false, busy: def.move ? def.moveId : null, max: def.poison };
  }

  const STEP = {
    hope(g, f) { if (--f.trait.t <= 0) f.trait = null; },
    arghal(g, f, o) {
      const t = f.trait;
      if (t.stoke) t.stoke--;
      if (t.burn && --t.burn % TRAITS.arghal.every === 0 && o.hp > 1) {
        o.hp--; o.tookHit = true;
        o.orbEnergy = Math.min(100, o.orbEnergy + 1.25); // as any other damage taken
      }
      if (t.burn && t.burn % 14 === 0 && o.y >= 0) g.fx.push({ type: 'stampTrail', x: o.x - 22 + t.burn % 4 * 20, y: 0, dir: o.face, t: 0, life: 26, seed: t.burn });
      if (!t.burn && !t.stoke) f.trait = null;
    },
    destiny(g, f) {
      const t = f.trait, id = f.move && TRAITS.destiny.moves.includes(f.moveId) ? f.moveId : null;
      if (t.armed && t.armed !== id) f.trait = null; // the kick ended without landing
      else t.armed = id;
    },
    hui(g, f, o) {
      const t = f.trait, T = TRAITS.hui;
      if (t.phase === 'wait') { if (--t.t <= 0) { t.phase = 'drag'; t.t = T.drag; } return; }
      if (o.state === 'jump' || --t.t <= 0) { f.trait = null; return; }
      const gap = Math.abs(o.x - f.x) - T.stop;
      if (o.y >= 0 && gap > 0) o.x = Math.max(40, Math.min(WORLD - 40, o.x + Math.sign(f.x - o.x) * Math.min(T.speed, gap)));
    },
    mortis(g, f, o) {
      const t = f.trait;
      if (o.poison <= 0) { f.trait = null; return; }
      if (!o.move) t.busy = null;
      else if (!t.attacked && o.moveId !== t.busy && !TRAITS.mortis.harmless.includes(o.moveId)) {
        t.attacked = true;
        o.poison += TRAITS.mortis.extra;
        t.max = Math.max(t.max, o.poison);
        callout(g, f, NAMES.mortis, 'Poison worsens, +' + TRAITS.mortis.extra / 30 + ' damage');
      }
    },
  };
  // Once per combat tick, after the hits. Throws and Orb combos hold every timer.
  function stepTraits(g) {
    if (!g.traits || g.phase !== 'fight' || g.latch || g.orb?.phase === 'combo') return;
    for (const f of g.f) if (f.trait) STEP[f.ch](g, f, g.f[1 - f.i]);
  }

  // What the CPU can plan with: `f`'s running bonus as its description puts it, or null.
  function cpuPlan(g, f) {
    const cpu = g.traits && f.trait ? TRAITS[f.ch]?.cpu : null;
    if (!cpu) return null;
    const { moves, left, building = false, own = null, foe = null } = cpu.now(f.trait, g.f[1 - f.i]);
    return { moves: moves.map(id => ({ id, min: cpu.range[id][0], max: cpu.range[id][1] })), left, building, own, foe };
  }

  // What the bar shows: how full, whether the bonus can be used now, and with which move.
  const percent = (ch, id) => MOVES[id].label + ' +' + Math.round((TRAITS[ch].boost[id] - 1) * 100) + '%';
  function traitView(g, f) {
    const t = f.trait, T = TRAITS[f.ch];
    if (!g.traits || !t || g.phase !== 'fight') return null;
    switch (f.ch) {
      case 'hope': return { level: t.t / T.window, ready: true, ending: t.t < 60, caption: percent('hope', t.move) };
      case 'arghal':
        if (t.stoke) return { level: t.stoke / T.window, ready: true, ending: t.stoke < 60, caption: MOVES[T.fist].label + ': double burn' };
        return { level: t.burn / t.burnMax, ready: false, caption: t.burnMax > T.burn ? 'Double burn' : 'Burning' };
      case 'destiny': return { level: t.charges / T.max, ready: t.charges === T.max, caption: 'Knee Jump or Spiral Kick +' + t.charges * T.damage };
      case 'hui':
        if (t.phase === 'wait') return { level: 1 - t.t / T.wait, ready: false, caption: 'The wind returns' };
        return { level: t.t / T.drag, ready: true, back: true, caption: 'Great Palm or Meditation Hands +25%' };
      case 'mortis': {
        const level = g.f[1 - f.i].poison / t.max;
        return t.attacked ? { level, ready: false, dull: true, caption: 'Poison worsens' } : { level, ready: true, caption: percent('mortis', 'beakHeadbutt') };
      }
    }
    return null;
  }

  const api = { TRAITS, hitBoost, hitBonus, used, touched, landed, blocked, poisoned, stepTraits, traitView, cpuPlan };
  if (isNode) module.exports = api;
  else (globalThis.WorldBelow ??= {}).traits = api;
})();
