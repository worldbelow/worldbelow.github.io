// Hui's wind. The reviewed pictures (gusts, ribbons, giant hands, light, maple leaves) and
// the tick layers that place them are packed by tools/pack_hui.py, still in the 640 px
// coordinates of his cels. They are drawn with him from simulation ticks, behind or in
// front as reviewed. Wind Clap's gust travels as the projectile. The stage of his Orb
// attack is here too: the dark arena, the leaves that stop in the air, the two black
// figures and the white screen. Display only: nothing here changes the simulation.
(() => {
  'use strict';

  const isNode = typeof module === 'object' && module.exports;
  const { drawPage } = isNode ? require('./artSet.js') : globalThis.WorldBelow.artSet;
  const { W, H, FLOOR, FIGHTER_SCALE } = isNode ? require('../world.js') : globalThis.WorldBelow.world;
  const { spriteAtlas, framePage, spriteKey, spriteScale } = isNode ? require('./fighters.js') : globalThis.WorldBelow.fighterRender;

  const { TRAITS } = isNode ? require('../engine/traits.js') : globalThis.WorldBelow.traits;

  // Screen px per pixel of his 640 px cels, whose feet stand at (320, 550).
  const sizeOf = atlas => FIGHTER_SCALE / atlas.scale;
  const ORIGIN = { x: 320, y: 550 };
  const PROJECTILES = new Set(['windGust', 'windHands']);
  const clamp01 = u => Math.max(0, Math.min(1, u));

  // The victory ribbon runs once at full strength, then faintly with each sway of the hold.
  const VICTORY = { hold: 41, end: 95, from: 25, length: 29, faint: 0.46 };

  // What to draw for a fighter: its layers, their tick and strength, or null.
  function effectFor(f, effects) {
    if (!effects) return null;
    if (f.state === 'win') {
      const t = f.animTicks, { hold, end, from, length, faint } = VICTORY;
      return t < end ? { layers: effects.win, tick: t, alpha: 1 }
        : { layers: effects.win, tick: from + (t - hold) % (end - hold) * length / (end - hold), alpha: faint };
    }
    if (f.state === 'orbCombo' && f.moveId === 'huiOrbCombo') return { layers: effects.huiOrbCombo, tick: f.mt, alpha: 1 };
    if (f.state === 'attack' && f.move?.special && effects[f.moveId]) return { layers: effects[f.moveId], tick: f.mt, alpha: 1 };
    return null;
  }
  // Shock rings that mark a struck opponent wait for the contact. Great Palm shows no
  // wind at all unless it lands. The claps of the two wind attacks always ring.
  function shows(f, layer) {
    if (f.moveId === 'greatPalm') return !!f.hitConfirmed;
    return !layer.sprite.startsWith('shock-') || f.moveId === 'windClap' || f.moveId === 'meditationHands' || !!f.contact;
  }
  // The burned triangle lies on the floor, under both fighters.
  const onFloor = layer => /^(sigil|burn)-/.test(layer.sprite);
  const isBehind = layer => !!layer.behind || layer.sprite.startsWith('burn-');
  // The layers visible now on one side of the fighter. Exported for tests.
  function activeLayers(f, effects, behind) {
    const active = effectFor(f, effects);
    if (!active?.layers) return [];
    return active.layers.filter(l => active.tick >= l.start && active.tick < l.end && isBehind(l) === behind && (f.state !== 'attack' || shows(f, l)))
      .map(layer => ({ layer, tick: active.tick, alpha: active.alpha }));
  }

  // A packed picture, untrimmed size [7, 8], with its top left corner at (x, y).
  function picture(ctx, atlas, name, x = 0, y = 0) {
    const fr = atlas.frames['fx.' + name];
    drawPage(ctx, framePage(atlas, 0, fr), fr[0], fr[1], fr[2], fr[3], x - fr[4], y - fr[5], fr[2], fr[3]);
  }
  // A reviewed layer, as tools/animations/viewer.js plays it.
  function drawLayer(ctx, atlas, layer, tick, alpha) {
    const k = (tick - layer.start) / (layer.end - layer.start);
    ctx.save();
    ctx.globalAlpha = clamp01((layer.alpha ?? 1) * (layer.fade ? 1 - k : 1) * alpha);
    ctx.translate(layer.x + (layer.dx ?? 0) * k, layer.y + (layer.dy ?? 0) * k);
    if (layer.width) {
      const fr = atlas.frames['fx.' + layer.sprite], [w, h] = [fr[7], fr[8]];
      const width = layer.width + ((layer.expand ?? layer.width) - layer.width) * (1 - (1 - k) ** 2), size = width / w;
      ctx.rotate((layer.angle ?? 0) * Math.PI / 180);
      if (!layer.sprite.startsWith('burn-')) ctx.globalCompositeOperation = 'lighter';
      ctx.scale(size, size);
      picture(ctx, atlas, layer.sprite, -w * (layer.anchor ?? 0.5), -h / 2);
    } else picture(ctx, atlas, layer.sprite);
    ctx.restore();
  }
  function drawLayers(ctx, f, cx, atlas, behind) {
    const layers = activeLayers(f, atlas.effects, behind);
    if (!layers.length) return;
    ctx.save();
    ctx.translate(f.x - cx, FLOOR + f.y);
    ctx.scale(f.face * sizeOf(atlas), sizeOf(atlas));
    // His standing poses are shown a little smaller, and his wind and light with them. The
    // triangle on the floor belongs to the opponent and keeps its size.
    const body = spriteScale(atlas, spriteKey(f)) / sizeOf(atlas);
    if (f.state === 'win' && !behind) {
      // The front ribbon passes around his face, not over it.
      ctx.beginPath();
      ctx.rect(-960, -1190, 1920, 1920);
      ctx.ellipse(0, -342 * body, 46 * body, 71 * body, 0, 0, Math.PI * 2, true);
      ctx.clip('evenodd');
    }
    for (const { layer, tick, alpha } of layers) {
      const k = onFloor(layer) ? 1 : body;
      ctx.save();
      ctx.scale(k, k);
      ctx.translate(-ORIGIN.x, -ORIGIN.y);
      drawLayer(ctx, atlas, layer, tick, alpha);
      ctx.restore();
    }
    ctx.restore();
  }

  // The gust in cel px around the projectile's centre: its back edge drags while it widens.
  const GUST = { left: [-111, -137, -157, -176], top: -145, ticks: 3 };
  function drawGust(ctx, atlas, x, y, dir, age, alpha = 1) {
    const i = Math.floor(age / GUST.ticks) % 4;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(dir * sizeOf(atlas), sizeOf(atlas));
    drawLayer(ctx, atlas, { sprite: 'wake-' + (2 + Math.floor(age / 4) % 2), start: 0, end: 1, x: -80, y: -11, width: 430, alpha: 0.9 }, 0, alpha);
    ctx.globalAlpha = 0.87 * alpha;
    picture(ctx, atlas, 'gust-' + i, GUST.left[i], GUST.top);
    ctx.restore();
  }
  // It breaks on the opponent: rings of pressure, then the last of the wind goes over them.
  const BURST = [
    { sprite: 'shock-0', start: 0, end: 3, x: 0, y: 0, width: 70, expand: 176 },
    { sprite: 'shock-1', start: 1, end: 4, x: 0, y: 0, width: 156, expand: 283 },
    { sprite: 'shock-2', start: 4, end: 6, x: 0, y: 0, alpha: 0.76, width: 275, expand: 354, fade: true },
    { sprite: 'shock-3', start: 6, end: 9, x: 0, y: 0, alpha: 0.58, width: 345, expand: 444, fade: true },
    { sprite: 'gust-4', start: 0, end: 5, x: -161, y: -135, dx: 60, alpha: 0.67 },
    { sprite: 'gust-5', start: 5, end: 10, x: -100, y: -100, dx: 60, alpha: 0.47 },
    { sprite: 'gust-6', start: 10, end: 15, x: -18, y: -22, dx: 60, alpha: 0.26 },
  ];
  function drawBurst(ctx, atlas, e, cx) {
    ctx.save();
    ctx.translate(e.x - cx, FLOOR + e.y);
    ctx.scale(e.dir * sizeOf(atlas), sizeOf(atlas));
    for (const layer of BURST) if (e.t >= layer.start && e.t < layer.end) drawLayer(ctx, atlas, layer, e.t, 1);
    ctx.restore();
  }
  // Without textures: three pale strokes the size of the gust's hit area.
  function drawPlainGust(ctx, p, cx) {
    ctx.save();
    ctx.strokeStyle = 'rgba(207,232,216,0.8)';
    ctx.lineWidth = 5;
    for (const dy of [-55, 0, 55]) {
      ctx.beginPath();
      ctx.arc(p.x - cx - p.dir * 40, FLOOR + p.y + dy, 60, p.dir > 0 ? -0.6 : Math.PI - 0.6, p.dir > 0 ? 0.6 : Math.PI + 0.6);
      ctx.stroke();
    }
    ctx.restore();
  }

  function leaf(ctx, atlas, n, x, y, angle, size) {
    const name = 'leaves-' + n % 4, fr = atlas.frames['fx.' + name], k = size / fr[7];
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(k, k);
    picture(ctx, atlas, name, -fr[7] / 2, -fr[8] / 2);
    ctx.restore();
  }

  // ---------- Leaves in his specials ----------
  // The wind of each special carries maple leaves its own way. Every leaf is a function of
  // the move's tick, so it keeps time with the drawing and hangs still in a hit freeze.
  // Positions are cel px from his feet, x forward and y up negative. `back`: behind him.
  const TAU = Math.PI * 2;
  // 0-1, steady per leaf and scattered, so the leaves never line up in rows.
  const vary = (n, k) => { const h = Math.sin(n * 127.1 + k * 311.7) * 43758.5453; return h - Math.floor(h); };
  const leafSize = n => 17 + 25 * vary(n, 5) ** 2;               // mostly small, a few close and large
  const easeOut = u => 1 - (1 - clamp01(u)) ** 2;
  const mix = (a, b, u) => a + (b - a) * u;
  // A ring seen at an angle: its far half passes behind him.
  const ring = (x, y, rx, ry, a) => ({ x: x + Math.cos(a) * rx, y: y + Math.sin(a) * ry, back: Math.sin(a) < 0 });

  const LEAVES = {
    // Drawn in to his hands, then thrown out with the clap. More ride in the gust itself.
    windClap: { count: 32, ticks: 52, at(n, t) {
      const r = vary(n, 1), a = vary(n, 6) * TAU, v = Math.max(0, t - 23), u = clamp01(t / 23) ** 2;
      const reach = (170 + 150 * r) * (1 - 0.86 * u), out = easeOut(v / 29);
      return { x: 157 + Math.cos(a + 3.5 * u) * reach + (200 + 400 * r) * out,
        y: -190 + Math.sin(a + 3.5 * u) * reach * (1 + 1.6 * out) + 0.1 * v * v, back: n % 3 === 0 };
    } },
    // Carried round with his heels, then flung off the circle to the floor.
    windCartwheel: { count: 32, ticks: 47, at(n, t) {
      const r = vary(n, 1), wheel = Math.min(t, 29), v = Math.max(0, t - 29), radius = 90 + 150 * r + 1.5 * wheel;
      const a = vary(n, 6) * TAU + Math.max(0, wheel - 6) * 0.27, fling = radius * 0.8 * easeOut(v / 18);
      return { x: 60 + Math.cos(a) * radius - Math.sin(a) * fling,
        y: -200 + Math.sin(a) * radius + Math.cos(a) * fling + 0.5 * v * v, back: n % 2 === 0 };
    } },
    // Sucked off the floor into a rising column, then raining down around his landing.
    backflipKick: { count: 36, ticks: 60, at(n, t) {
      const r = vary(n, 1), v = Math.max(0, t - 5 - 5 * vary(n, 2)), fall = Math.max(0, v - 24);
      const up = easeOut(v / 24), at = ring(20, 0, 170 - 70 * up + 60 * r + fall * 3, 26, vary(n, 6) * TAU + v * 0.3 - fall * 0.22);
      return { ...at, y: at.y - (170 + 350 * vary(n, 3)) * up + fall * (4 + 5 * r) };
    } },
    // A flat wheel round his spinning body, and a tail streaming behind his flight.
    spinningKick: { count: 38, ticks: 67, at(n, t) {
      const r = vary(n, 1), up = easeOut((t - 4) / 11), v = Math.max(0, t - 47);
      if (n % 3 === 2) {
        const k = (t * 0.05 + r) % 1;
        return { x: -70 - 330 * k, y: mix(-20, -215 + 110 * (vary(n, 2) - 0.5), up) + Math.sin(t * 0.25 + n) * 14 + 0.4 * v * v, back: false, alpha: Math.sin(k * Math.PI) };
      }
      const at = ring(10, 0, 130 + 110 * r + 9 * v, 34, vary(n, 6) * TAU + t * 0.34);
      return { ...at, y: at.y + mix(-12, -205 + 150 * (vary(n, 2) - 0.5), up) + 0.45 * v * v, back: at.back || v > 0 };
    } },
    // Lifted off the floor around the target, swept together by the two hands, crushed, and
    // thrown in every direction by the clap.
    meditationHands: { count: 42, ticks: 71, at(n, t) {
      const r = vary(n, 1), side = n % 2 ? 1 : -1, lift = easeOut((t - 4) / 16), close = clamp01((t - 19) / 16) ** 3;
      const v = Math.max(0, t - 35), a = vary(n, 6) * TAU, out = easeOut(v / 22) * (130 + 230 * r);
      const x = 315 + side * mix(90 + 190 * r, 40 * vary(n, 6), close) + Math.cos(a) * out;
      return { x, y: mix(mix(-8, -60 - 270 * vary(n, 2), lift), -190 + 90 * (vary(n, 2) - 0.5), close) + Math.sin(a) * out * 0.9 + 0.22 * v * v, back: x < 100 };
    } },
    // Streaming to the open palm. If it lands they go with the blast; if not they just drop.
    greatPalm: { count: 34, ticks: 51, at(n, t, landed) {
      const r = vary(n, 1), u = clamp01(t / 15) ** 1.6, v = Math.max(0, t - 15), spread = vary(n, 2) - 0.5;
      const x = mix(-230 + 330 * r, 258 + 60 * (vary(n, 6) - 0.5), u), y = mix(-30 - 330 * vary(n, 3), -200 + 90 * spread, u) - Math.sin(u * Math.PI) * 30;
      return landed ? { x: x + (160 + 520 * r) * easeOut(v / 30), y: y + spread * 260 * easeOut(v / 30) + 0.06 * v * v, back: false }
        : { x: x + (20 + 170 * r) * easeOut(v / 24) + Math.sin(v * 0.25 + n) * 12, y: y + spread * 120 * easeOut(v / 16) + (0.08 + 0.22 * r) * v * v, back: false };
    } },
  };
  // The leaves of a special on one side of the fighter. Exported for tests.
  function specialLeaves(f, behind) {
    const set = f.state === 'attack' && LEAVES[f.moveId];
    if (!set) return [];
    const out = [], fade = clamp01(f.mt / 6) * clamp01((set.ticks - f.mt) / 12);
    for (let n = 0; n < set.count && fade; n++) {
      const p = set.at(n, f.mt, !!f.hitConfirmed);
      if (p.back === behind) out.push({ n, x: p.x, y: Math.min(-5, p.y), angle: n * 2.1 + f.mt * (0.12 + 0.14 * vary(n, 4)), size: leafSize(n), alpha: fade * (p.alpha ?? 1) });
    }
    return out;
  }
  function drawLeaves(ctx, atlas, leaves, alpha = 1) {
    for (const l of leaves) {
      ctx.globalAlpha = clamp01(l.alpha * alpha);
      leaf(ctx, atlas, l.n, l.x, l.y, l.angle, l.size);
    }
  }
  function drawSpecialLeaves(ctx, f, cx, atlas, behind) {
    const leaves = specialLeaves(f, behind);
    if (!leaves.length) return;
    ctx.save();
    ctx.translate(f.x - cx, FLOOR + f.y);
    ctx.scale(f.face * sizeOf(atlas), sizeOf(atlas));
    drawLeaves(ctx, atlas, leaves);
    ctx.restore();
  }
  // Tumbling in the travelling gust, and scattered over the opponent where it breaks.
  // `y` is the gust's height above the floor, in screen px like the projectile's.
  function gustLeaves(ctx, atlas, x, y, dir, alpha, place) {
    const k = sizeOf(atlas), floor = -y / k - 5;
    ctx.save();
    ctx.translate(x, FLOOR + y);
    ctx.scale(dir * k, k);
    drawLeaves(ctx, atlas, Array.from({ length: 22 }, (_, n) => {
      const p = place(n, vary(n, 1));
      return { n, x: p.x, y: Math.min(floor, p.y), angle: p.angle, size: leafSize(n), alpha: 1 };
    }), alpha);
    ctx.restore();
  }
  const drawGustLeaves = (ctx, atlas, p, cx) => gustLeaves(ctx, atlas, p.x - cx, p.y, p.dir, clamp01((p.age + 1) / 4), (n, r) => ({
    x: 60 - 230 * vary(n, 2) + Math.cos(p.age * 0.3 + vary(n, 6) * TAU) * 34, y: Math.sin(p.age * 0.3 + vary(n, 6) * TAU) * (50 + 80 * r), angle: n + p.age * 0.3 }));
  const drawBurstLeaves = (ctx, atlas, e, cx) => gustLeaves(ctx, atlas, e.x - cx, e.y, e.dir, clamp01((18 - e.t) / 9), (n, r) => {
    const out = 30 + (120 + 170 * r) * easeOut(e.t / 18), a = vary(n, 6) * TAU;
    return { x: Math.cos(a) * out + 5 * e.t, y: Math.sin(a) * out * 0.9 + 0.3 * e.t * e.t, angle: n + e.t * 0.3 };
  });

  // ---------- The Orb attack ----------
  const DARK = { alpha: 0.84, ticks: 46 };
  // How the screen is lit: `dark` arena 0-1, `silhouette`, `white` 0-1. Reduced motion
  // keeps the dark, which lifts slowly, and leaves out the black figures and the white.
  function orbStage(g, reducedMotion = false) {
    const owner = g.orb?.phase === 'combo' ? g.f[g.orb.owner] : null, flash = owner?.move?.orb?.flash;
    if (!flash) return null;
    const t = owner.mt, { start, white, reveal, clear } = flash;
    const dusk = DARK.alpha * clamp01(t / DARK.ticks);
    if (reducedMotion) return { owner, t, dark: dusk * (1 - clamp01((t - white) / (clear - white))), silhouette: false, white: 0 };
    return { owner, t, dark: t < start ? dusk : 0, silhouette: t >= start && t < white,
      white: t < white ? 0 : 1 - clamp01((t - reveal) / (clear - reveal)) };
  }
  // Over the arena, under the fighters and their shadows.
  function drawOrbArena(ctx, stage) {
    if (!stage || (!stage.dark && !stage.silhouette)) return;
    ctx.fillStyle = stage.silhouette ? '#ffffff' : 'rgba(3,6,8,' + stage.dark + ')';
    ctx.fillRect(-W, -H, W * 3, H * 3);
  }
  // Leaves that were drifting past hang still from the touch. When he lets go they are
  // blown away from the opponent and fall.
  function drawOrbLeaves(ctx, stage, cx, reducedMotion) {
    const atlas = spriteAtlas('hui');
    if (!stage || !atlas || reducedMotion || stage.silhouette) return;
    const { owner, t } = stage, { reveal, clear } = owner.move.orb.flash;
    if (t >= clear) return;
    const drop = Math.max(0, t - reveal), target = owner.move.orb.gap / sizeOf(atlas);
    ctx.save();
    ctx.globalAlpha = clamp01(t / 10);
    ctx.translate(owner.x - cx, FLOOR);
    ctx.scale(owner.face * sizeOf(atlas), sizeOf(atlas));
    for (let n = 0; n < 38; n++) {
      const y = 64 + (n * 153) % 410 + drop * drop * 0.69;
      const x = 93 + (n * 277) % 790 - ORIGIN.x;
      if (Math.abs(x) < 80) continue; // none hangs over his face or body
      const blown = Math.sign(x - target) * drop * (6 + n % 5 * 2);
      if (y < ORIGIN.y) leaf(ctx, atlas, n, x + blown, y - ORIGIN.y, n + drop * 0.18, 18 + n % 10);
    }
    ctx.restore();
  }
  // `draw` paints the fighters; only their outline reaches the screen, in black.
  let cutout = null;
  function drawSilhouettes(ctx, draw) {
    if (typeof document === 'undefined') return draw(ctx);
    cutout ??= document.createElement('canvas');
    const { width, height } = ctx.canvas;
    if (cutout.width !== width || cutout.height !== height) { cutout.width = width; cutout.height = height; }
    const c = cutout.getContext('2d');
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'source-over';
    c.clearRect(0, 0, width, height);
    c.setTransform(ctx.getTransform());
    draw(c);
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'source-in';
    c.fillStyle = '#000000';
    c.fillRect(0, 0, width, height);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(cutout, 0, 0);
    ctx.restore();
  }
  // Over everything, the HUD too.
  function drawOrbWhite(ctx, stage) {
    if (!stage?.white) return;
    ctx.fillStyle = 'rgba(255,255,255,' + stage.white + ')';
    ctx.fillRect(0, 0, W, H);
  }

  // Reduced motion leaves the flying leaves out, as in his Orb attack.
  function drawHuiBack(ctx, g, cx, reducedMotion = false) {
    const atlas = g.cfg.tex && spriteAtlas('hui');
    if (atlas) for (const f of g.f) if (f.ch === 'hui') {
      if (!reducedMotion) drawSpecialLeaves(ctx, f, cx, atlas, true);
      drawLayers(ctx, f, cx, atlas, true);
    }
  }
  function drawHuiFront(ctx, g, cx, reducedMotion = false) {
    const atlas = g.cfg.tex && spriteAtlas('hui');
    const leaves = atlas && !reducedMotion;
    if (atlas) for (const f of g.f) if (f.ch === 'hui') {
      drawLayers(ctx, f, cx, atlas, false);
      if (leaves) drawSpecialLeaves(ctx, f, cx, atlas, false);
    }
    for (const p of g.proj) {
      if (p.kind !== 'windGust') continue;    // the hands are layers of his own clip
      if (atlas) drawGust(ctx, atlas, p.x - cx, FLOOR + p.y, p.dir, p.age, clamp01((p.age + 1) / 3));
      else drawPlainGust(ctx, p, cx);
      if (leaves) drawGustLeaves(ctx, atlas, p, cx);
    }
    // Returning Wind: the gust drags the opponent back to him (src/engine/traits.js).
    for (const f of g.f) if (f.ch === 'hui' && f.trait?.phase === 'drag') {
      const o = g.f[1 - f.i], age = TRAITS.hui.drag - f.trait.t, dir = Math.sign(f.x - o.x) || -f.face;
      const alpha = clamp01(Math.min((age + 1) / 8, f.trait.t / 12)) * 0.8, p = { x: o.x, y: -87, dir, age };
      if (atlas) drawGust(ctx, atlas, p.x - cx, FLOOR + p.y, dir, age, alpha);
      else drawPlainGust(ctx, p, cx);
      if (leaves) drawGustLeaves(ctx, atlas, p, cx);
    }
    if (atlas) for (const e of g.fx) if (e.type === 'windBurst') {
      drawBurst(ctx, atlas, e, cx);
      if (leaves) drawBurstLeaves(ctx, atlas, e, cx);
    }
  }

  const api = { PROJECTILES, activeLayers, specialLeaves, orbStage, leaf, drawHuiBack, drawHuiFront, drawOrbArena, drawOrbLeaves, drawSilhouettes, drawOrbWhite };
  if (isNode) module.exports = api;
  else (globalThis.WorldBelow ??= {}).huiFx = api;
})();
