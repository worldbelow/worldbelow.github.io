(() => {
  'use strict';

  const isNode = typeof module === 'object' && module.exports;
  const { W, H, FLOOR, WORLD } = isNode ? require('../world.js') : globalThis.WorldBelow.world;

  // The closing shot. `anchor` is the winner's distance from the nearer screen edge and
  // `feet` their sole line, in canvas px. The tallest victory pose is 302 px.
  const SHOT = { zoom: 1.55, drift: 0.07, driftTicks: 240, anchor: 270, feet: 506 };
  // `settle` delays the arrival by that many ticks past the pose; `tilt` is in radians.
  const STYLE = {
    mortis: { settle: 46, tilt: 0.042, drift: 0.1, driftTicks: 420 },
  };
  // Widest reach of a victory pose behind the fighter, plus air.
  const REACH = 130;
  // Arena layers extend 16 px beyond the walls.
  const BLEED = 10;

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const ramp = (t, from, to) => clamp((t - from) / (to - from), 0, 1);
  const smooth = u => u * u * u * (u * (6 * u - 15) + 10);

  // -1 puts the winner on the left of the screen, 1 on the right.
  function winnerSide({ x, face }) {
    const room = W - SHOT.anchor;
    if (x * SHOT.zoom < room) return -1;
    if ((WORLD - x) * SHOT.zoom < room) return 1;
    return -face;
  }

  // Everything timed to the deciding win, or null for ordinary play.
  function victoryShot(g, reducedMotion = false) {
    const finish = g.finish;
    if (!finish || reducedMotion) return null;
    const { t, pose } = finish;
    const style = { settle: 3, tilt: 0, ...SHOT, ...STYLE[g.f?.[finish.winner].ch] };
    const start = Math.max(4, pose - 90), end = Math.max(pose + style.settle, start + 56);
    const side = winnerSide(finish);
    // Gentle start; most of the travel falls as the slow motion ends.
    const glide = smooth(ramp(t, start, end) ** 1.3);
    // The wordmark clears before the winner's head reaches it.
    const clear = pose - Math.min(48, pose / 2);
    return {
      winner: finish.winner, side, glide, tilt: style.tilt * side * glide,
      // After a time-up the loser is still standing where the crest lands.
      fade: [0, 1].map(i => (finish.standing && i !== finish.winner ? 1 - glide : 1)),
      zoom: SHOT.zoom + style.drift * (1 - Math.exp(-Math.max(0, t - end) / style.driftTicks)),
      hud: smooth(ramp(t, 8, Math.min(50, pose))),
      cue: 1 - ramp(t, clear, clear + 16),
      titleX: side < 0 ? W - SHOT.anchor : SHOT.anchor,
    };
  }

  // Scene transform (`x`, `y`, `zoom`) plus the camera for the arena and for the fighters.
  function victoryView(shot, f, { cx, offsetY }) {
    const k = shot.glide, zoom = shot.zoom ** k;
    const width = W / zoom;
    const target = shot.side < 0 ? SHOT.anchor : W - SHOT.anchor;
    const wanted = f.x - (f.x - cx + (target - (f.x - cx)) * k) / zoom;
    const low = Math.min(-BLEED, f.x - REACH), high = Math.max(WORLD + BLEED, f.x + REACH) - width;
    const left = k ? clamp(wanted, low, high) : cx;
    // A tilted frame reaches further sideways at its corners.
    const bleed = BLEED - Math.abs(shot.tilt) * H / 2 / zoom;
    const arenaLeft = k ? clamp(left, -bleed, WORLD + bleed - width) : cx;
    // Panning the arena camera itself keeps the parallax between its layers.
    const arenaCx = clamp(arenaLeft + width / 2 - W / 2, 0, WORLD - W);
    const lift = offsetY * (1 - k);
    return {
      zoom, x: (arenaCx - arenaLeft) * zoom,
      y: FLOOR + (SHOT.feet - FLOOR) * k + lift - FLOOR * zoom,
      arenaCx, cx: arenaCx + left - arenaLeft,
    };
  }

  // Darkens the arena and the loser around the winner. Drawn in scene coordinates.
  function drawFocus(ctx, shot, x) {
    if (!shot.glide) return;
    const y = FLOOR - 150;
    const shade = ctx.createRadialGradient(x, y, 90, x, y, 430);
    shade.addColorStop(0, 'rgba(8,5,16,' + 0.12 * shot.glide + ')');
    shade.addColorStop(1, 'rgba(8,5,16,' + 0.68 * shot.glide + ')');
    ctx.fillStyle = shade;
    ctx.fillRect(-W, -H, W * 3, H * 3);
  }

  const api = { SHOT, victoryShot, victoryView, drawFocus };
  if (isNode) module.exports = api;
  else (globalThis.WorldBelow ??= {}).victoryCamera = api;
})();
