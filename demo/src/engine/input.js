(() => {
  'use strict';

  const isNode = typeof module === 'object' && module.exports;
  const { MOVES } = isNode ? require('../data/moves.js') : globalThis.WorldBelow.moves;
  const { CHARS } = isNode ? require('../data/fighters.js') : globalThis.WorldBelow.fighters;

  const BUFFER = 7;          // frames a button press stays valid
  const SPECIAL_WINDOW = 28; // frames to complete a special input
  const BACKSTEP_WINDOW = 14;
  const BTN = ['hp', 'lp', 'hk', 'lk'];
  const ZERO = Object.freeze({ l: 0, r: 0, u: 0, d: 0, hp: 0, lp: 0, hk: 0, lk: 0, bl: 0, run: 0, orb: 0 });

  function relToRaw(f, rel) {
    const o = Object.assign({}, ZERO, rel);
    o.l = f.face > 0 ? (rel.back ? 1 : 0) : (rel.fwd ? 1 : 0);
    o.r = f.face > 0 ? (rel.fwd ? 1 : 0) : (rel.back ? 1 : 0);
    o.u = rel.up ? 1 : 0; o.d = rel.down ? 1 : 0;
    return o;
  }
  function readInput(f, raw, fr, lockedInput) {
    const inp = {
      fwd: f.face > 0 ? raw.r : raw.l, back: f.face > 0 ? raw.l : raw.r, up: raw.u, down: raw.d,
      hp: raw.hp, lp: raw.lp, hk: raw.hk, lk: raw.lk, bl: raw.bl, run: raw.run, orb: raw.orb,
    };
    const p = f.prev;
    f.prev = inp;
    if (lockedInput) {
      // Sample held buttons without buffering presses during the lock.
      f.inp = lockedInput;
      f.buf = null;
      f.hist.length = 0;
      return;
    }
    if (inp.fwd && !p.fwd) f.hist.push({ t: fr, k: 'F' });
    if (inp.back && !p.back) {
      const lastDirection = f.hist.findLast(e => e.k === 'B' || e.k === 'F' || e.k === 'D');
      inp.backstep = lastDirection?.k === 'B' && fr - lastDirection.t <= BACKSTEP_WINDOW;
      // Kept like a button press so a block cancel survives the block's hitstop.
      if (inp.backstep) f.backstepAt = fr;
      f.hist.push({ t: fr, k: 'B' });
    }
    if (inp.down && !p.down) f.hist.push({ t: fr, k: 'D' });
    for (const b of BTN) if (inp[b] && !p[b]) { f.hist.push({ t: fr, k: b }); f.buf = { b, t: fr, down: inp.down }; }
    inp.upPressed = inp.up && !p.up;
    inp.orbPressed = inp.orb && !p.orb;
    if (f.hist.length > 16) f.hist.splice(0, f.hist.length - 16);
    f.inp = inp;
  }
  // A standing shadow occupies its own slot so Arghal can still shoot.
  function ownsProj(g, f, move) {
    const shadow = move?.remote?.kind === 'fireShadow';
    return g.proj.some(p => p.owner === f.i && (!move || (p.kind === 'fireShadow') === shadow));
  }
  function checkSpecial(g, f, b) {
    const fr = g.frame;
    for (const s of CHARS[f.ch].specials) {
      if (s.seq[s.seq.length - 1] !== b || (s.holdDown && !f.buf?.down)) continue;
      let j = s.seq.length - 2, ok = false;
      for (let h = f.hist.length - 2; h >= 0 && !ok; h--) {
        const e = f.hist[h];
        if (fr - e.t > SPECIAL_WINDOW) break;
        if (s.strictDirections && (e.k === 'B' || e.k === 'F' || e.k === 'D') && e.k !== s.seq[j]) break;
        if (e.k === s.seq[j]) { j--; if (j < 0) ok = true; }
      }
      if (!ok) continue;
      const m = MOVES[s.move];
      if ((m.proj || m.remote) && ownsProj(g, f, m)) continue;
      return s.move;
    }
    return null;
  }
  function pickGround(g, f, b) {
    const sp = checkSpecial(g, f, b);
    if (sp) return sp;
    const i = f.inp;
    if (i.down) return b === 'hp' ? 'upper' : (b === 'lp' ? 'clp' : 'clk');
    if (i.back && b === 'lk') return 'sweep';
    if (i.back && b === 'hk') return 'round';
    return b;
  }

  if (isNode) module.exports = { BUFFER, ZERO, relToRaw, readInput, ownsProj, pickGround, checkSpecial };
  else (globalThis.WorldBelow ??= {}).input = { BUFFER, ZERO, relToRaw, readInput, ownsProj, pickGround, checkSpecial };
})();
