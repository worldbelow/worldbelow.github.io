// The bar under a fighter's name that shows their trait (src/engine/traits.js). The bronze
// frames are painted (tools/pack_trait_bars.py); everything inside the slot is drawn here:
// a moving fluid with a bright, uneven surface, coloured for each fighter.
(() => {
  'use strict';

  const isNode = typeof module === 'object' && module.exports;
  const { hash } = isNode ? require('../world.js') : globalThis.WorldBelow.world;
  const { traitView } = isNode ? require('../engine/traits.js') : globalThis.WorldBelow.traits;
  const { edition } = isNode ? {} : globalThis.WorldBelow;

  const TAU = 2 * Math.PI;
  // Atlas rows and their slots, in atlas px. A row is 752 × 123 and drawn WIDTH units wide.
  const ROW = { w: 752, h: 123 }, WIDTH = 150, K = WIDTH / ROW.w;
  const SLOT = { x: 135, w: 589, y: 45, h: 33.5 };
  // deep, body, bright: the fluid from its depths to its crests. glint: reflections.
  // `swirl` stretches the currents along the slot, `speed` is in strip px a tick.
  const FLUIDS = {
    hope:    { row: 0, deep: [96, 0, 12],  body: [206, 6, 26],   bright: [255, 40, 48],   glint: [255, 176, 160], swirl: 4, speed: 1.1, glow: '#ff3040' },
    arghal:  { row: 1, deep: [150, 16, 0], body: [240, 70, 0],   bright: [255, 150, 16],  glint: [255, 244, 170], swirl: 7, speed: 1.5, glow: '#ff8a20' },
    destiny: { row: 2, deep: [124, 6, 104], body: [234, 30, 158], bright: [255, 104, 204], glint: [255, 226, 250], swirl: 5, speed: 0.9, glow: '#ff70d0' },
    hui:     { row: 3, deep: [6, 82, 82],  body: [40, 176, 150], bright: [150, 246, 212], glint: [255, 255, 255], swirl: 3, speed: 2.6, glow: '#a0f0d0' },
    mortis:  { row: 4, deep: [22, 78, 4],  body: [74, 176, 12],  bright: [164, 240, 40],  glint: [240, 255, 160], swirl: 5, speed: 0.6, glow: '#b0f040' },
  };

  let artwork = null;
  if (!isNode && edition?.traits && typeof Image !== 'undefined') {
    artwork = new Image();
    artwork.src = 'assets/ui/hud/trait-bars.webp';
  }

  // One seamless strip for each fluid, baked at first use.
  const STRIP = { w: 640, h: 32 }, strips = {};
  function fluidStrip(ch) {
    const { deep, body, bright, glint, swirl } = FLUIDS[ch];
    const canvas = document.createElement('canvas');
    canvas.width = STRIP.w * 2; canvas.height = STRIP.h;
    const ctx = canvas.getContext('2d'), image = ctx.createImageData(STRIP.w, STRIP.h);
    const long = ch === 'hui' ? 2.4 : 1; // wind runs in long streaks
    for (let y = 0; y < STRIP.h; y++) for (let x = 0; x < STRIP.w; x++) {
      const u = TAU * x / STRIP.w, v = y / STRIP.h;
      const bend = Math.sin(swirl * u + 4 * v) + 0.5 * Math.sin((2 * swirl + 1) * u - 6 * v);
      const wave = 6.5 * long * v + 1.6 * Math.sin((swirl + 2) * u + 1.3 * bend) + 0.7 * bend;
      const crest = 0.5 + 0.5 * Math.sin(wave);
      const shine = Math.pow(crest, 14) * (0.55 + 0.45 * Math.cos((3 * swirl - 1) * u + bend));
      const [from, to, k] = crest < 0.5 ? [deep, body, crest * 2] : [body, bright, crest * 2 - 1];
      const at = (y * STRIP.w + x) * 4;
      for (let c = 0; c < 3; c++) {
        const base = from[c] + (to[c] - from[c]) * k;
        image.data[at + c] = base + (glint[c] - base) * shine * 0.75;
      }
      image.data[at + 3] = 255;
    }
    ctx.putImageData(image, 0, 0);
    ctx.putImageData(image, STRIP.w, 0);
    return canvas;
  }

  // The outline of the fluid from the ornament to its surface, which laps at the end.
  function fluidPath(ctx, x, y, h, end, tick, swell) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let n = 0; n <= 8; n++) {
      const v = n / 8;
      ctx.lineTo(end + swell * (Math.sin(v * 4 + tick * 0.13) + 0.6 * Math.sin(v * 7 - tick * 0.21)), y + h * v);
    }
    ctx.lineTo(x, y + h);
    ctx.closePath();
  }

  // Small things carried by the fluid. Every position is a function of the tick.
  function drawBubbles(ctx, x, y, w, h, tick, colour) {
    ctx.strokeStyle = colour; ctx.lineWidth = 0.4;
    for (let n = 0; n < 11; n++) {
      const life = 50 + 60 * hash(n * 7 + 1), k = (tick + 90 * hash(n)) / life, u = k % 1;
      const bx = x + w * hash(n * 13 + Math.floor(k) * 5), r = (0.5 + 0.9 * hash(n + 40)) * (0.5 + u / 2);
      ctx.globalAlpha = Math.min(1, 4 * (1 - u)) * 0.85;
      ctx.beginPath(); ctx.arc(bx + Math.sin(u * 9 + n) * 0.7, y + h - u * h, r, 0, TAU); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  function drawLeaves(ctx, x, y, w, h, tick, back) {
    const drift = tick * 0.55 * (back ? -1 : 1);
    for (let n = 0; n < 6; n++) {
      const span = w + 16, at = (((n * span / 6 + 9 * hash(n) + drift) % span) + span) % span - 8;
      ctx.save();
      ctx.translate(x + at, y + h * (0.5 + 0.3 * Math.sin(tick * 0.09 + n * 2)));
      ctx.rotate(tick * 0.12 + n);
      ctx.fillStyle = n % 2 ? '#c8321e' : '#8e1c18';
      ctx.beginPath(); ctx.ellipse(0, 0, 2.1, 0.95, 0, 0, TAU); ctx.fill();
      ctx.restore();
    }
  }
  // Embers thrown up by the burning end of the fuse.
  function drawSparks(ctx, x, y, h, tick) {
    for (let n = 0; n < 7; n++) {
      const k = (tick + 5 * n) / (16 + 10 * hash(n)), u = k % 1, turn = hash(n * 3 + Math.floor(k) * 11);
      ctx.fillStyle = u < 0.4 ? '#fff2b0' : '#ff9a30';
      ctx.globalAlpha = 1 - u;
      ctx.beginPath(); ctx.arc(x + (turn - 0.35) * 13 * u, y + h * 0.5 - (3 + 8 * hash(n + 20)) * u, 0.75 * (1 - u / 2), 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawFluid(ctx, f, view, level, tick, pulse) {
    const fluid = FLUIDS[f.ch], x = SLOT.x * K, y = SLOT.y * K, w = SLOT.w * K, h = SLOT.h * K;
    const well = ctx.createLinearGradient(0, y, 0, y + h);
    well.addColorStop(0, '#050307'); well.addColorStop(1, '#1b111f');
    ctx.save();
    if (view.ready) { ctx.shadowColor = fluid.glow; ctx.shadowBlur = 8 + 14 * pulse; }
    ctx.fillStyle = well; ctx.fillRect(x, y, w, h);
    ctx.restore();
    if (level <= 0.002) return;
    const end = x + w * level, full = level > 0.995;
    ctx.save();
    ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    fluidPath(ctx, x, y, h, full ? end + 3 : end, tick, 0.7);
    ctx.save();
    ctx.clip();
    if (typeof document !== 'undefined') {
      // Two currents at different speeds, as in the life bar.
      const strip = strips[f.ch] ??= fluidStrip(f.ch), way = view.back ? 1 : -1, size = h / STRIP.h;
      const shift = (speed, start) => (((way * tick * speed + start) % STRIP.w) + STRIP.w) % STRIP.w;
      const span = w / size;
      ctx.drawImage(strip, shift(fluid.speed, 0), 0, span, STRIP.h, x, y, w, h);
      ctx.globalAlpha = 0.3;
      ctx.save();
      ctx.translate(0, 2 * y + h); ctx.scale(1, -1);
      ctx.drawImage(strip, shift(fluid.speed * 1.9, 211), 0, span * 0.8, STRIP.h, x, y, w, h);
      ctx.restore();
      ctx.globalAlpha = 1;
    } else { ctx.fillStyle = fluid.glow; ctx.fillRect(x, y, w, h); }
    if (view.dull) { ctx.fillStyle = 'rgba(18,20,10,0.5)'; ctx.fillRect(x, y, w, h); }
    if (f.ch === 'mortis') drawBubbles(ctx, x, y, end - x, h, tick, '#f4ffc4');
    if (f.ch === 'hui') drawLeaves(ctx, x, y, w, h, tick, view.back);
    // Depth along the slot: dark at the ornament, hot at the surface.
    const depth = ctx.createLinearGradient(x, 0, end, 0);
    depth.addColorStop(0, 'rgba(0,0,0,0.38)'); depth.addColorStop(0.5, 'rgba(0,0,0,0)'); depth.addColorStop(1, 'rgba(255,255,255,0.12)');
    ctx.fillStyle = depth; ctx.fillRect(x, y, end - x + 3, h);
    // Roundness across it: a wet highlight above the middle, shade below.
    const round = ctx.createLinearGradient(0, y, 0, y + h);
    round.addColorStop(0, 'rgba(0,0,0,0.3)'); round.addColorStop(0.22, 'rgba(255,255,255,0.04)'); round.addColorStop(0.32, 'rgba(255,255,255,0.3)');
    round.addColorStop(0.44, 'rgba(255,255,255,0)'); round.addColorStop(1, 'rgba(0,0,0,0.42)');
    ctx.fillStyle = round; ctx.fillRect(x, y, w, h);
    const flash = view.ending ? 0.45 * pulse : view.ready ? 0.1 * pulse : 0;
    if (flash) { ctx.fillStyle = 'rgba(255,255,255,' + flash + ')'; ctx.fillRect(x, y, w, h); }
    ctx.restore();
    if (!full) {
      // The surface glows into the empty slot.
      const glow = ctx.createRadialGradient(end, y + h / 2, 0, end, y + h / 2, h * 1.5);
      const [r, g, b] = view.dull ? fluid.body : fluid.bright;
      glow.addColorStop(0, 'rgba(' + [r, g, b] + ',0.75)'); glow.addColorStop(1, 'rgba(' + [r, g, b] + ',0)');
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = glow; ctx.fillRect(end - h * 1.5, y, h * 3, h);
    }
    ctx.restore();
  }

  // Bars fade in and out, and a new level pours in. Kept outside the match state.
  const shown = new WeakMap();
  function stepShown(f, view, tick, still) {
    let s = shown.get(f);
    if (!s) shown.set(f, s = { view: null, alpha: 0, level: 0, tick });
    const dt = Math.max(0, tick - s.tick);
    s.tick = tick;
    if (view) {
      if (!s.alpha) s.level = f.ch === 'destiny' ? 0 : view.level;
      s.view = view;
      const rest = view.level - s.level;
      s.level = still || Math.abs(rest) < 0.002 ? view.level : s.level + rest * (1 - 0.86 ** dt);
    }
    s.alpha = still ? +!!view : Math.max(0, Math.min(1, s.alpha + (view ? dt / 8 : -dt / 16)));
    return s;
  }

  // `x` is where the name starts (Player 1) or ends (Player 2); the bar hangs below it.
  function drawTraitBar(ctx, g, f, x, y, { tick, flowTick, still, text, art = artwork }) {
    if (!g.traits || !FLUIDS[f.ch]) return;
    const s = stepShown(f, traitView(g, f), tick, still);
    if (!s.alpha || !s.view) return;
    const { view, level } = s, right = f.i === 1;
    const pulse = 0.5 + 0.5 * Math.sin(flowTick * (view.ending ? 0.42 : 0.14));
    ctx.save();
    ctx.globalAlpha = s.alpha;
    ctx.save();
    ctx.translate(x, y);
    if (right) ctx.scale(-1, 1);
    // Fading as one piece needs no layer: the fluid appears with the frame.
    if (s.alpha === 1) drawFluid(ctx, f, view, level, flowTick, pulse);
    if (art?.complete && art.naturalWidth === ROW.w) {
      ctx.drawImage(art, 0, FLUIDS[f.ch].row * ROW.h, ROW.w, ROW.h, 0, 0, WIDTH, ROW.h * K);
    } else {
      ctx.strokeStyle = '#d89452'; ctx.lineWidth = 1;
      ctx.strokeRect(SLOT.x * K, SLOT.y * K, SLOT.w * K, SLOT.h * K);
    }
    if (f.ch === 'destiny') {
      // Strengthen the thin painted dividers between the three charges.
      ctx.fillStyle = '#e0a466';
      for (const at of [330, 522]) ctx.fillRect(at * K - 0.4, SLOT.y * K, 0.8, SLOT.h * K);
    }
    if (f.ch === 'arghal' && s.alpha === 1 && level < 0.99) drawSparks(ctx, (SLOT.x + SLOT.w * level) * K, SLOT.y * K, SLOT.h * K, flowTick);
    ctx.restore();
    const edge = SLOT.x * K;
    text(ctx, view.caption, right ? x - edge : x + edge, y + 26.5, 8.5, view.ready ? '#fff0d8' : '#c9b6b0', right ? 'right' : 'left', 2.6, 0.3);
    ctx.restore();
  }

  // The name of a bonus that paid off: it slams in, holds, then drifts away.
  const CALLOUT = { slam: 9, hold: 80, life: 100 };
  function drawCallout(ctx, g, f, x, y, { still, text }) {
    const c = g.callouts?.[f.i], age = c ? g.stageTick - c.at : -1;
    if (age < 0 || age >= CALLOUT.life) return;
    const fluid = FLUIDS[f.ch], side = f.i ? 'right' : 'left', out = f.i ? 1 : -1;
    const u = Math.min(1, age / CALLOUT.slam), gone = Math.max(0, (age - CALLOUT.hold) / (CALLOUT.life - CALLOUT.hold));
    // Past its size and back, as a stamp lands.
    const size = still ? 1 : 1 + 0.9 * (1 - u) ** 3 - 0.12 * Math.sin(Math.PI * u);
    ctx.save();
    ctx.globalAlpha = Math.min(1, (age + 2) / 5) * (1 - gone);
    ctx.translate(x + (still ? 0 : out * (60 * (1 - u) ** 3 + 24 * gone * gone)), y);
    ctx.save();
    ctx.scale(size, size);
    const fill = ctx.createLinearGradient(0, -22, 0, 2);
    fill.addColorStop(0, '#fff6e2'); fill.addColorStop(0.45, 'rgb(' + fluid.bright + ')'); fill.addColorStop(1, 'rgb(' + fluid.body + ')');
    ctx.shadowColor = fluid.glow; ctx.shadowBlur = 14 + (still ? 0 : 26 * Math.max(0, 1 - age / 24));
    text(ctx, c.title.toUpperCase(), 0, 0, 27, fill, side, 5, 1);
    ctx.restore();
    ctx.globalAlpha *= still ? 1 : Math.max(0, Math.min(1, (age - 5) / 6));
    text(ctx, c.detail, 0, 19, 13.5, '#fff0d8', side, 3.5, 0.5);
    ctx.restore();
  }

  const api = { drawTraitBar, drawCallout, FLUIDS };
  if (isNode) module.exports = api;
  else (globalThis.WorldBelow ??= {}).traitBar = api;
})();
