(() => {
  'use strict';

  const isNode = typeof module === 'object' && module.exports;

  const W = 960, H = 540, FLOOR = 452, WORLD = 1500;
  // Ticks into a round when FIGHT replaces ROUND n, long enough to say "Round one", and when the fight begins.
  const INTRO = { fight: 90, end: 125 };
  const FIGHTER_SCALE = 1.3;
  const STEP = 1000 / 60;
  const GRAVITY = 0.85;
  // The jump peaks at about 232 units, just over a standing head (224), and falls at the same rate as
  // everything else. `ticks` is its airtime, which the flip art is spread over. `pan` is the share of a
  // fighter's height the camera follows: a full jump then ends just inside the camera's limit.
  const JUMP = { vy: -20.3, vx: 4.7, ticks: 46, pan: 0.32 };

  function hash(n) { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }

  function camX([a, b]) {
    const middle = Math.max(0, Math.min(WORLD - W, (a.x + b.x) / 2 - W / 2));
    // Fire Shadow enters through the pre-teleport viewport. Ease back to
    // tracking after recovery, always keeping both players in view.
    const view = a.edgeView ?? b.edgeView;
    if (!view) return middle;
    const left = middle + (view.left - middle) * view.blend / 24;
    return Math.max(Math.max(a.x, b.x) + 40 - W, Math.min(left, Math.min(a.x, b.x) - 40));
  }

  function combatView(fighters) {
    const [a, b] = fighters;
    const height = Math.max(0, -a.y, -b.y);
    // Follow part of the jump height so the grounded fighter stays in view.
    const offsetY = Math.min(height * JUMP.pan, H - FLOOR - 12);
    return { cx: camX(fighters), offsetY };
  }

  function projectileSpread(p) {
    return p.m.spread ? Math.min(1, p.age / p.m.spread.ticks) : 0;
  }

  if (isNode) module.exports = { W, H, FLOOR, WORLD, STEP, FIGHTER_SCALE, INTRO, GRAVITY, JUMP, hash, camX, combatView, projectileSpread };
  else (globalThis.WorldBelow ??= {}).world = { W, H, FLOOR, WORLD, STEP, FIGHTER_SCALE, INTRO, GRAVITY, JUMP, hash, camX, combatView, projectileSpread };
})();
