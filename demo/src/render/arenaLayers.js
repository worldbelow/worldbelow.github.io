(() => {
  'use strict';

  const isNode = typeof module === 'object' && module.exports;
  const { W, H, hash } = isNode ? require('../world.js') : globalThis.WorldBelow.world;
  const { drawPage } = isNode ? require('./artSet.js') : globalThis.WorldBelow.artSet;

  function animationFrame(ticks, stageTick) {
    let remaining = stageTick % ticks.reduce((sum, duration) => sum + duration, 0);
    for (const [frame, duration] of ticks.entries()) {
      if (remaining < duration) return frame;
      remaining -= duration;
    }
  }

  function glow(ctx, x, y, rx, ry, rgb, opacity) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(rx, ry);
    const fill = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    fill.addColorStop(0, `rgba(${rgb},${opacity})`);
    fill.addColorStop(0.5, `rgba(${rgb},${opacity * 0.42})`);
    fill.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = fill;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }

  function drawLights(ctx, { windows }, x, y, tick) {
    for (const [i, [wx, wy, tone]] of windows.entries()) {
      const rgb = tone === 'amber' ? '255,174,95' : '145,179,230';
      const strength = 0.86 + 0.14 * Math.cos(tick * 0.032 + i * 2.7);
      glow(ctx, x + wx, y + wy, 25, 21, rgb, 0.19 * strength);
      ctx.fillStyle = `rgba(${rgb},${0.24 * strength})`;
      ctx.fillRect(x + wx - 1.5, y + wy - 2.5, 3, 5);
    }
  }

  function drawSmoke(ctx, { vents }, x, y, tick) {
    for (const [i, [vx, vy, direction]] of vents.entries()) {
      for (let puff = 0; puff < 4; puff++) {
        const t = ((tick + i * 83 + puff * 79) % 316) / 316;
        const fade = Math.sin(Math.PI * t);
        const drift = direction * (t * 146 + Math.sin(t * 8 + puff) * 7);
        const lift = t * 45 + Math.sin(t * 7 + i) * 5;
        glow(ctx, x + vx + drift, y + vy - lift, 19 + t * 63, 9 + t * 17,
          '156,147,179', 0.21 * fade * (1 - t * 0.55));
      }
    }
  }

  function drawMotes(ctx, { area: [left, top, width, height], count, tone }, x, y, tick) {
    const rgb = tone === 'amber' ? '255,181,81' : '123,221,218';
    for (let i = 0; i < count; i++) {
      const seed = i * 7 + left;
      const rise = (hash(seed) + tick * (0.0018 + hash(seed + 1) * 0.0021)) % 1;
      const drift = Math.sin(rise * 5 + seed) * (9 + hash(seed + 2) * 17) + rise * 17;
      const px = x + left + width * hash(seed + 3) + drift;
      const py = y + top + height * (1 - rise);
      const alpha = Math.sin(Math.PI * rise) ** 2 * (0.42 + hash(seed + 4) * 0.35);
      const radius = 0.9 + hash(seed + 5) * 1.5;
      if (i % 4 === 0) glow(ctx, px, py, radius * 3.8, radius * 3.8, rgb, alpha * 0.55);
      ctx.fillStyle = `rgba(${rgb},${alpha})`;
      ctx.beginPath();
      ctx.arc(px, py, radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawLightning(ctx, { period, delay, strikes }, x, y, tick) {
    const elapsed = tick - delay;
    if (elapsed < 0) return;
    const phase = elapsed % period;
    if (phase >= 20) return;
    const cycle = Math.floor(elapsed / period);
    const [sx, sy] = strikes[cycle % strikes.length];
    const anchorX = x + sx, anchorY = y + sy;
    const intensity = (1 - phase / 20) ** 2;
    glow(ctx, anchorX, anchorY + 28, 222, 125, '160,167,250', 0.27 * intensity);
    if (phase >= 10) return;

    ctx.save();
    ctx.lineWidth = 1.35;
    ctx.strokeStyle = `rgba(200,207,255,${0.69 * (1 - phase / 10)})`;
    ctx.beginPath();
    ctx.moveTo(anchorX - 26, anchorY - 19);
    for (let n = 0; n < 6; n++) {
      const px = anchorX + n * 5 + (hash(cycle * 79 + n) - 0.5) * 29;
      const py = anchorY + n * 13;
      ctx.lineTo(px, py);
      if (n === 2 || n === 4) {
        const dir = n === 2 ? -1 : 1;
        ctx.lineTo(px + dir * 20, py + 11);
        ctx.lineTo(px + dir * 31, py + 23);
        ctx.moveTo(px, py);
      }
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawRain(ctx, { count }, { cx, offsetY, stageTick }) {
    ctx.save();
    ctx.strokeStyle = 'rgba(161, 167, 205, 0.14)';
    ctx.lineWidth = 0.65;
    ctx.beginPath();
    for (let i = 0; i < count; i++) {
      const span = W + 80, height = H + 60;
      const x = ((hash(i + 700) * span - cx * 0.35 - stageTick * 1.9) % span + span) % span - 40;
      const y = (hash(i + 900) * height + stageTick * (7 + hash(i + 1100) * 3)) % height - offsetY - 30;
      ctx.moveTo(x, y);
      ctx.lineTo(x - 3, y + 12);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawArenaPass(ctx, arena, view, front = false) {
    const { cx, stageTick, reducedMotion } = view;
    const { scale, layers, anims, effects } = arena;
    for (const layer of layers) {
      if ((layer.name === 'front') !== front) continue;
      const x = -cx * layer.parallax;
      ctx.drawImage(layer.image, x + layer.originX, layer.originY, layer.width / scale, layer.height / scale);
      for (const anim of anims) {
        if (anim.layer !== layer.name) continue;
        const [w, h] = anim.frame;
        const frame = reducedMotion && !anim.essential ? 0 : animationFrame(anim.ticks, stageTick);
        const sw = w * scale, sh = h * scale, columns = anim.width / sw;
        drawPage(ctx, anim.image, (frame % columns) * sw, Math.floor(frame / columns) * sh, sw, sh,
          x + anim.x, layer.y + anim.y, w, h);
      }
      const motionTick = reducedMotion ? 0 : stageTick;
      for (const effect of effects) {
        if (effect.depth !== layer.name) continue;
        if (effect.kind === 'lights') drawLights(ctx, effect, x, layer.y, motionTick);
        else if (effect.kind === 'smoke') drawSmoke(ctx, effect, x, layer.y, motionTick);
        else if (effect.kind === 'motes') drawMotes(ctx, effect, x, layer.y, motionTick);
        else if (effect.kind === 'lightning' && !reducedMotion) drawLightning(ctx, effect, x, layer.y, stageTick);
        else if (effect.kind === 'rain' && !reducedMotion) drawRain(ctx, effect, view);
      }
    }
  }

  // The arena as one still picture per layer, with its lamps, creatures, lit windows and smoke
  // painted in. Rain, lightning and drifting motes only make sense moving, so they are left out.
  function stillArena(arena, makeCanvas = (width, height) => Object.assign(document.createElement('canvas'), { width, height })) {
    const effects = arena.effects.filter(({ kind }) => kind === 'lights' || kind === 'smoke');
    const layers = arena.layers.map(layer => {
      const canvas = makeCanvas(layer.image.naturalWidth, layer.image.naturalHeight), ctx = canvas.getContext('2d');
      ctx.scale(canvas.width * arena.scale / layer.width, canvas.height * arena.scale / layer.height);
      ctx.translate(-layer.originX, -layer.originY);
      drawArenaPass(ctx, { ...arena, layers: [layer], effects }, { cx: 0, stageTick: 0, reducedMotion: true }, layer.name === 'front');
      return { ...layer, image: canvas };
    });
    return { ...arena, layers, anims: [], effects: [] };
  }

  const api = { drawArenaPass, animationFrame, stillArena };
  if (isNode) module.exports = api;
  else (globalThis.WorldBelow ??= {}).arenaLayers = api;
})();
