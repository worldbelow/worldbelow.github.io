// Each fighter's own finish to the closing shot (see victoryCamera.js). Display only:
// everything follows the winner's animation clock or the match's phase clock.
(() => {
  'use strict';

  const isNode = typeof module === 'object' && module.exports;
  const { drawPage } = isNode ? require('./artSet.js') : globalThis.WorldBelow.artSet;
  const { W, H, FLOOR, FIGHTER_SCALE, hash } = isNode ? require('../world.js') : globalThis.WorldBelow.world;
  const { light, art } = isNode ? require('./arghalFx.js') : globalThis.WorldBelow.arghalFx;

  const { leaf } = isNode ? require('./huiFx.js') : globalThis.WorldBelow.huiFx;
  const { spriteAtlas, framePage } = isNode ? require('./fighters.js') : globalThis.WorldBelow.fighterRender;

  const ramp = (t, from, to) => Math.max(0, Math.min(1, (t - from) / (to - from)));
  const smooth = u => u * u * (3 - 2 * u);
  const mix = (a, b, k) => a + (b - a) * k;

  // ---------- Arghal: his fire becomes the only light ----------
  const PALM = { x: 67 * FIGHTER_SCALE / 2.2071, y: 439 * FIGHTER_SCALE / 2.2071 };
  // Firelight falloff as [distance, r, g, b]; multiplied over the scene.
  const FALLOFF = [[0, 1, 0.96, 0.88], [0.22, 1, 0.8, 0.58], [0.5, 0.62, 0.36, 0.24], [0.78, 0.24, 0.13, 0.12], [1, 0.09, 0.06, 0.09]];
  const flicker = t => 0.6 * Math.sin(t * 0.31) + 0.4 * Math.sin(t * 0.83 + 1.7);

  // The fire starts as hoops around his feet and ends as the ball between his palms.
  function fireAt(f, x) {
    const rise = f.state === 'win' ? smooth(ramp(f.animTicks, 51, 87)) : 0;
    return { x: x + f.face * PALM.x * rise, y: FLOOR + f.y - mix(46, PALM.y, rise) };
  }
  function arghalScene(ctx, f, x) {
    if (f.state !== 'win') return;
    const t = f.animTicks, night = smooth(ramp(t, 4, 78));
    const fire = fireAt(f, x), wave = flicker(t);
    const radius = mix(560, 470, night) * (1 + 0.03 * wave);
    const shade = ctx.createRadialGradient(fire.x, fire.y, 0, fire.x, fire.y, radius);
    for (const [at, ...rgb] of FALLOFF) {
      shade.addColorStop(at, 'rgb(' + rgb.map(c => Math.round(255 * mix(1, c, night))).join() + ')');
    }
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = shade;
    ctx.fillRect(-W, -H, W * 3, H * 3);
    ctx.restore();
    light(ctx, fire.x, fire.y, 330 * (1 + 0.04 * wave), 0.3 * night);
    // The same light pools on the ground below him.
    light(ctx, fire.x, FLOOR + 6, 250, (0.24 + 0.03 * wave) * night, 0.16);
  }

  // He throws the fire: a ball leaves his palms and lights the crest.
  const THROW = { from: 166, to: 200 };
  function arghalThrow(ctx, g, from, to) {
    if (g.phase !== 'ko' || g.pt < THROW.from) return;
    const at = u => {
      const v = u * u * (2 - u), lift = Math.sin(Math.PI * v) * 74;
      return [mix(from.x, to.x, v), mix(from.y, to.y, v) - lift];
    };
    const u = ramp(g.pt, THROW.from, THROW.to);
    for (let i = 15; i >= 0; i--) {
      const back = u - i * 0.028;
      if (back <= 0) continue;
      const [x, y] = at(back), k = 1 - i / 16;
      light(ctx, x, y + i * 0.7, 16 + 34 * k, 0.75 * k);
      if (i % 2) art(ctx, 'ember', x + Math.sin(i * 5 + g.pt * 0.4) * i * 0.9, y + i * 2.1, 9, 12, k);
    }
    const [x, y] = at(u);
    light(ctx, x, y, 88, 0.85);
    art(ctx, 'flare', x, y, 74, 74, 0.8, { rotate: g.pt * 0.2 });
  }

  // The crest in one colour, for glows that keep to its outline.
  const tints = {};
  function tinted(artwork, name, stops) {
    if (typeof document === 'undefined' || !artwork?.naturalWidth) return null;
    if (tints[name]) return tints[name];
    const c = document.createElement('canvas');
    c.width = 1020; c.height = Math.round(1020 * artwork.naturalHeight / artwork.naturalWidth);
    const x = c.getContext('2d');
    x.drawImage(artwork, 0, 0, c.width, c.height);
    x.globalCompositeOperation = 'source-atop';
    const metal = x.createLinearGradient(0, 0, 0, c.height);
    stops.forEach((colour, i) => metal.addColorStop(i / (stops.length - 1), colour));
    x.fillStyle = metal;
    x.fillRect(0, 0, c.width, c.height);
    return tints[name] = c;
  }
  // It arrives white-hot and cools to its painted metal.
  const HOT = ['rgba(255,190,84,0.9)', 'rgba(255,104,20,0.88)', 'rgba(190,34,4,0.9)'];
  function arghalCrestBack(ctx, artwork, pt, x, y, w, h) {
    const heat = 1 - smooth(ramp(pt, 6, 130));
    const cx = x + w / 2, cy = y + h * 0.55;
    light(ctx, cx, cy, w * (0.72 + 0.1 * ramp(pt, 0, 10)), 0.2 + 0.7 * heat, 0.62);
    art(ctx, 'flare', cx, cy, w * 1.5, w * 0.8, 0.9 * (1 - ramp(pt, 0, 16)));
  }
  function arghalCrestFront(ctx, artwork, pt, x, y, w, h) {
    const tile = tinted(artwork, 'hot', HOT), heat = 1 - smooth(ramp(pt, 6, 130));
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    if (tile) {
      // A last glow stays in the metal, breathing with his fire.
      ctx.globalAlpha = Math.min(1, 0.92 * heat + 0.1 + 0.03 * flicker(pt));
      ctx.drawImage(tile, x, y, w, h);
      if (pt < 34) { ctx.globalAlpha = 0.8 * (1 - ramp(pt, 0, 34)); ctx.drawImage(tile, x, y, w, h); }
    }
    ctx.restore();
    for (let i = 0; i < 22; i++) {
      const life = 58 + (i * 17) % 40, age = (pt + (i * 31) % life) % life, u = age / life;
      if (pt < age) continue;
      const px = x + w * (0.06 + 0.88 * ((i * 0.618) % 1)) + Math.sin(age * 0.09 + i) * 9;
      art(ctx, 'ember', px, y + h * 0.42 - u * (54 + (i * 13) % 40), 7, 9, (0.35 + 0.65 * heat) * Math.sin(Math.PI * u));
    }
  }

  // ---------- Mortis: his gas takes the loser and gives up the crest ----------
  // The vial breaks on this tick of his clip, this far in front of him.
  const BREAK = { tick: 38, x: 58 };
  // Soft vapour carries the bank; every third puff has a drawn cloud curling through it.
  const GAS = Array.from({ length: 23 }, (_, i) => (
    { off: -290 + i * 36, seed: i * 13 + 5, w: 230 + 90 * hash(i + 40), h: 84 + 44 * hash(i + 60), drawn: i % 3 === 1 }));
  // The drawn clouds shrunk to a few pixels: stretched back up, they blur into vapour.
  let vapours = null;
  function vapour(atlas, seed) {
    if (typeof document === 'undefined') return null;
    vapours ??= [7, 8, 9, 10].map(n => {
      const c = document.createElement('canvas'), fr = atlas.frames['fx.cloud-' + String(n).padStart(2, '0')];
      c.width = 36; c.height = 30;
      const x = c.getContext('2d');
      x.imageSmoothingQuality = 'high';
      drawPage(x, framePage(atlas, 0, fr), fr[0], fr[1], fr[2], fr[3], 5, 5, 26, 20);
      x.globalCompositeOperation = 'source-atop';
      x.fillStyle = 'rgba(58,92,30,0.35)';
      x.fillRect(0, 0, 36, 30);
      // Smooth it once here, so drawing it is a plain copy.
      const soft = document.createElement('canvas');
      soft.width = 180; soft.height = 150;
      const y = soft.getContext('2d');
      y.imageSmoothingQuality = 'high';
      y.drawImage(c, 0, 0, 180, 150);
      return soft;
    });
    return vapours[seed % 4];
  }
  function mist(ctx, atlas, x, floor, w, h, age, seed, alpha) {
    const tile = vapour(atlas, seed);
    if (!tile || age <= 0 || alpha <= 0) return;
    const grow = smooth(ramp(age, 0, 46)), sway = Math.sin(age * 0.017 + seed) * 16;
    const width = w * mix(0.4, 1, grow) * 1.4, height = h * mix(0.3, 1, grow) * (1.5 + 0.08 * Math.sin(age * 0.03 + seed * 2));
    ctx.save();
    ctx.globalAlpha = Math.min(1, alpha * grow);
    ctx.drawImage(tile, x - width / 2 + sway, floor - height * 0.8, width, height);
    ctx.restore();
  }
  function gasCel(ctx, atlas, key, x, y, w, h, alpha) {
    const fr = atlas.frames['fx.' + key];
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    drawPage(ctx, framePage(atlas, 0, fr), fr[0], fr[1], fr[2], fr[3], x, y, w, h);
  }
  // A rolling cloud standing on `floor`: it builds through six drawings, then churns.
  function cloud(ctx, atlas, x, floor, w, h, age, seed, alpha) {
    if (age <= 0 || alpha <= 0) return;
    const name = n => 'cloud-' + String(n).padStart(2, '0');
    const building = age < 42, phase = building ? age / 7 : (age - 42) / 24, i = Math.floor(phase);
    const drawing = n => (building && n < 6 ? name(1 + n) : name(7 + (seed + (building ? 0 : n)) % 4));
    ctx.save();
    ctx.translate(x + Math.sin(age * 0.021 + seed) * 9, floor);
    if (seed % 2) ctx.scale(-1, 1);
    gasCel(ctx, atlas, drawing(i), -w / 2, -h, w, h, alpha);
    gasCel(ctx, atlas, drawing(i + 1), -w / 2, -h, w, h, alpha * (phase % 1));
    ctx.restore();
  }
  function greenLight(ctx, x, y, r, alpha) {
    if (alpha <= 0) return;
    const pool = ctx.createRadialGradient(x, y, 0, x, y, r);
    pool.addColorStop(0, `rgba(168,214,62,${alpha})`);
    pool.addColorStop(0.45, `rgba(88,146,40,${alpha * 0.4})`);
    pool.addColorStop(1, 'rgba(40,90,30,0)');
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = pool;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
    ctx.restore();
  }
  // Gas is soft, so its many layers are mixed on one small canvas and stretched over the
  // scene once. That costs a fraction of painting each at full size.
  const bowls = {}, GRAIN = 0.7;
  function mixed(ctx, name, x, y, w, h, paint) {
    if (typeof document === 'undefined') return paint(ctx);
    const c = bowls[name] ??= document.createElement('canvas');
    const cw = Math.round(w * GRAIN), ch = Math.round(h * GRAIN);
    if (c.width !== cw || c.height !== ch) { c.width = cw; c.height = ch; }
    const bowl = c.getContext('2d');
    bowl.setTransform(1, 0, 0, 1, 0, 0);
    bowl.clearRect(0, 0, cw, ch);
    bowl.setTransform(cw / w, 0, 0, ch / h, -x * cw / w, -y * ch / h);
    paint(bowl);
    ctx.drawImage(c, x, y, w, h);
  }
  // The tick when the gas front reaches a point `off` px from the broken vial.
  const gasArrives = off => BREAK.tick + 4 + (Math.abs(off) / 470) ** 0.8 * 74;

  // Everything the closing shot can show of the bank, around his feet.
  const GAS_BOX = { reach: 640, up: 190, down: 60 };
  // Low behind his legs, banked up over the body in front of him.
  function mortisGas(ctx, f, x, behind) {
    if (f.state !== 'win') return;
    const atlas = spriteAtlas('mortis'), t = f.animTicks, source = x + f.face * BREAK.x;
    const thick = 1 - 0.62 * smooth(ramp(t, 215, 340));
    if (t <= BREAK.tick) return;
    mixed(ctx, behind ? 'low' : 'high', x - GAS_BOX.reach, FLOOR - GAS_BOX.up, GAS_BOX.reach * 2, GAS_BOX.up + GAS_BOX.down, bowl => {
      for (const p of GAS) {
        if ((p.off < 130) !== behind) continue;
        const bank = smooth(ramp(p.off, 10, 110)), age = t - gasArrives(p.off);
        const at = source + f.face * p.off, floor = FLOOR + 22 + 14 * hash(p.seed), h = p.h * (0.6 + 0.5 * bank);
        // It fades into the dark with distance.
        const far = 1 - 0.45 * ramp(p.off, 160, 480);
        mist(bowl, atlas, at, floor + 18, p.w, h, age, p.seed, (0.42 + 0.2 * bank) * thick * far);
        if (p.drawn) cloud(bowl, atlas, at, floor + 26, p.w * 1.1, h * 1.25, age, p.seed, (0.2 + 0.14 * bank) * thick * far);
      }
    });
  }
  function mortisScene(ctx, f, x) {
    if (f.state !== 'win') return;
    const t = f.animTicks, night = smooth(ramp(t, 10, 110));
    const shade = ctx.createRadialGradient(x, FLOOR - 130, 40, x, FLOOR - 130, 520);
    for (const [at, ...rgb] of [[0, 0.98, 1, 0.92], [0.3, 0.74, 0.86, 0.66], [0.65, 0.34, 0.46, 0.33], [1, 0.1, 0.15, 0.13]]) {
      shade.addColorStop(at, 'rgb(' + rgb.map(c => Math.round(255 * mix(1, c, night))).join() + ')');
    }
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = shade;
    ctx.fillRect(-W, -H, W * 3, H * 3);
    ctx.restore();
    greenLight(ctx, x + f.face * (BREAK.x + 60), FLOOR + 4, 300, 0.2 * ramp(t, BREAK.tick, 90) * (1 - 0.4 * ramp(t, 215, 340)));
    mortisGas(ctx, f, x, false);
  }
  const mortisBehind = (ctx, f, x) => mortisGas(ctx, f, x, true);
  // The loser vanishes under the thickest gas.
  const mortisLoser = f => (f.state === 'win' ? 1 - smooth(ramp(f.animTicks, 122, 156)) : 1);

  // The crest climbs slowly out of the bank.
  const RISE = 78;
  function mortisCrestMotion(pt) {
    const u = 1 - (1 - ramp(pt, 0, RISE)) ** 2.4;
    return { drop: 178 * (1 - u), scale: 1.15, alpha: smooth(ramp(pt, 4, 40)), hint: RISE - 8 };
  }
  function mortisCrestBack(ctx, artwork, pt, x, y, w, h) {
    greenLight(ctx, x + w / 2, y + h * 0.6, w * 0.72, 0.34 * ramp(pt, 0, 30) * (1 - 0.55 * smooth(ramp(pt, 70, 170))));
  }
  const TOXIC = ['rgba(120,170,40,0.7)', 'rgba(70,120,24,0.75)', 'rgba(150,200,50,0.8)'];
  function mortisCrestFront(ctx, artwork, pt, x, y, w, h) {
    const atlas = spriteAtlas('mortis'), alpha = ctx.globalAlpha, tile = tinted(artwork, 'gas', TOXIC);
    ctx.save();
    if (tile) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha * (0.06 + 0.72 * (1 - smooth(ramp(pt, 24, 135))));
      ctx.drawImage(tile, x, y, w, h);
    }
    ctx.restore();
    // Wisps cling to the lower trim and slide off it.
    for (let i = 0; i < 7; i++) {
      const life = 96 + (i * 23) % 50, u = ((pt + i * 37) % life) / life;
      const size = 62 + (i * 17) % 40, dir = i % 2 ? 1 : -1;
      ctx.save();
      ctx.translate(x + w * (0.08 + 0.84 * ((i * 0.618) % 1)) + dir * u * 26, y + h * 0.98 + u * 30);
      ctx.scale(dir, 1);
      gasCel(ctx, atlas, 'floating-' + (1 + Math.floor(u * 2.99)), -size / 2, -size * 0.3, size, size * 0.6,
        alpha * 0.45 * Math.sin(Math.PI * u) * (1 - 0.6 * ramp(pt, 60, 130)));
      ctx.restore();
    }
  }
  // Gas in front of the rising crest, so it surfaces instead of fading in.
  function mortisBank(ctx, g, from, to) {
    const pt = g.phase === 'over' ? g.pt : g.pt - 200;
    const atlas = spriteAtlas('mortis'), alpha = smooth(ramp(pt, -26, 8)) * (1 - smooth(ramp(pt, 44, 118)));
    if (alpha <= 0) return;
    mixed(ctx, 'bank', to.x - 420, 250, 840, 290, bowl => {
      for (let i = 0; i < 9; i++) {
        const x = to.x + (i - 4) * 56, h = 150 + 50 * hash(i + 90) - 17 * Math.abs(i - 4);
        mist(bowl, atlas, x, 552, 230, h, 60 + pt + i * 9, i * 7 + 2, 0.6 * alpha);
        if (i % 3 === 1) cloud(bowl, atlas, x, 552, 300, h * 1.15, 60 + pt + i * 9, i * 7 + 2, 0.36 * alpha);
      }
    });
  }

  // ---------- Destiny: the stomp, and the ring that comes back with the crest ----------
  // Her metal boot lands on this tick of her clip, this far in front of her. The drawn
  // ring leaves through her fist and off the top of the screen by tick 58.
  const STOMP = { tick: 18, x: 45, speed: 25 };
  const PINK = { glow: '#ff109a', tube: '#ff31ad', core: '#ffdcf4' };
  const shake = (t, life, size) => (t < 0 || t >= life ? 0 : size * (1 - t / life) ** 2 * Math.cos(t * 2.3));

  // An energy ring in her palette: soft glow, hot tube, pale core.
  function hoop(ctx, x, y, rx, ry, tube, alpha) {
    if (alpha <= 0.01 || rx <= 0 || ry <= 0) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const [colour, width, opacity] of [[PINK.glow, 4.5, 0.22], [PINK.glow, 2.6, 0.35], [PINK.tube, 1.3, 0.9], [PINK.core, 0.45, 0.9]]) {
      ctx.globalAlpha = Math.min(1, alpha * opacity);
      ctx.strokeStyle = colour;
      ctx.lineWidth = tube * width;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }
  function pinkLight(ctx, x, y, rx, ry, alpha) {
    if (alpha <= 0.005) return;
    const pool = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    pool.addColorStop(0, `rgba(255,120,205,${alpha})`);
    pool.addColorStop(0.35, `rgba(255,30,160,${alpha * 0.45})`);
    pool.addColorStop(1, 'rgba(160,0,120,0)');
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.translate(x, y);
    ctx.scale(rx, ry);
    ctx.fillStyle = pool;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }
  function bolt(ctx, points, width, alpha) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineJoin = 'round';
    for (const [colour, scale, opacity] of [[PINK.glow, 5, 0.28], [PINK.tube, 2, 0.8], [PINK.core, 0.8, 1]]) {
      ctx.globalAlpha = Math.min(1, alpha * opacity);
      ctx.strokeStyle = colour;
      ctx.lineWidth = width * scale;
      ctx.beginPath();
      points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.stroke();
    }
    ctx.restore();
  }
  // Cracks run out along the floor from her boot, flattened into its perspective.
  const CRACKS = Array.from({ length: 9 }, (_, i) => {
    const angle = i / 9 * Math.PI * 2 + hash(i + 7) * 0.5, reach = 90 + 150 * hash(i + 21);
    return Array.from({ length: 7 }, (_, n) => {
      const r = reach * n / 6, bend = n ? (hash(i * 9 + n) - 0.5) * 0.7 : 0;
      return [Math.cos(angle + bend) * r, Math.sin(angle + bend) * r * 0.2];
    });
  });

  function destinyBehind(ctx, f, x) {
    if (f.state !== 'win') return;
    const t = f.animTicks - STOMP.tick, foot = x + f.face * STOMP.x, floor = FLOOR + 3;
    // The arena falls to violet as she lifts her knee; the impact throws light over it.
    const dusk = smooth(ramp(f.animTicks, 0, STOMP.tick)), flash = t < 0 ? 0 : (1 - ramp(t, 0, 46)) ** 2;
    const shade = ctx.createRadialGradient(foot, FLOOR - 120, 60, foot, FLOOR - 120, 560 + 500 * flash);
    for (const [at, ...rgb] of [[0, 0.9, 0.78, 0.98], [0.4, 0.52, 0.38, 0.7], [1, 0.14, 0.08, 0.26]]) {
      const lit = 0.55 * flash;
      shade.addColorStop(at, 'rgb(' + rgb.map(c => Math.round(255 * mix(1, mix(c, 1, lit), dusk))).join() + ')');
    }
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = shade;
    ctx.fillRect(-W, -H, W * 3, H * 3);
    ctx.restore();
    if (t < 0) return;
    const pulse = 0.5 + 0.5 * Math.sin(t * 0.13);
    pinkLight(ctx, foot, floor, 330, 62, 0.75 * flash + (0.13 + 0.05 * pulse) * ramp(t, 0, 8));
    const spread = smooth(ramp(t, 0, 9)), ember = 0.2 + 0.1 * pulse + 0.75 * (1 - ramp(t, 8, 80));
    for (const crack of CRACKS) {
      bolt(ctx, crack.map(([cx, cy]) => [foot + cx * spread, floor + cy * spread]), 1.25, ember);
    }
    for (const [delay, strength] of [[0, 1], [5, 0.55], [11, 0.3]]) {
      const age = t - delay;
      if (age <= 0 || age > 32) continue;
      hoop(ctx, foot, floor, age * STOMP.speed, age * STOMP.speed * 0.115, 3.4, strength * (1 - age / 32) ** 1.2);
    }
  }
  // The shockwave bounces the beaten fighter as it passes.
  function destinyLift(f, other) {
    if (f.state !== 'win') return 0;
    const reached = STOMP.tick + Math.abs(other.x - f.x - f.face * STOMP.x) / STOMP.speed;
    const u = ramp(f.animTicks, reached, reached + 19);
    return -22 * 4 * u * (1 - u);
  }
  function destinyScene(ctx, f, x) {
    const t = f.animTicks - STOMP.tick;
    if (f.state !== 'win' || t < 0) return;
    const foot = x + f.face * STOMP.x;
    // Grit jumps from the floor, then slow motes drift up out of the cracks.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 34 && t < 44; i++) {
      const life = 24 + 18 * hash(i + 3), u = t / life;
      if (u >= 1) continue;
      const dx = (hash(i + 50) - 0.5) * 420, rise = 40 + 110 * hash(i + 80);
      ctx.globalAlpha = (1 - u) * 0.9;
      ctx.fillStyle = i % 3 ? PINK.tube : PINK.core;
      ctx.fillRect(foot + dx * (0.4 + 0.6 * u), FLOOR - rise * 4 * u * (1 - u), 2, 3.2);
    }
    for (let i = 0; i < 26; i++) {
      const life = 70 + 50 * hash(i + 11), age = t - 14 + hash(i + 31) * life;
      if (t < 14 + i) continue;
      const u = (age % life) / life, dx = (hash(i + 61) - 0.5) * 460;
      ctx.globalAlpha = 0.75 * Math.sin(Math.PI * u);
      ctx.fillStyle = i % 4 ? PINK.tube : PINK.core;
      const size = 1.4 + hash(i) * 1.5;
      ctx.fillRect(foot + dx + Math.sin(u * 5 + i) * 7, FLOOR + 6 - u * (60 + 130 * hash(i + 91)), size, size);
    }
    ctx.restore();
    // The charge peaks at her raised fist as the ring forms.
    const peak = Math.max(0, 1 - Math.abs(f.animTicks - 42) / 16);
    pinkLight(ctx, x + f.face * 24, FLOOR - 292, 170, 170, 0.5 * peak);
    if (f.animTicks >= 38 && f.animTicks < 66) {
      const u = (f.animTicks - 38) / 28;
      hoop(ctx, x + f.face * 24, FLOOR - 300, 30 + 330 * u, (30 + 330 * u) * 0.24, 2.6, 0.8 * (1 - u) ** 1.5);
    }
  }
  // One kick on the stomp and one as the crest lands.
  function destinyShake(g, f) {
    if (f.state !== 'win') return 0;
    return shake(f.animTicks - STOMP.tick, 26, 9) + (g.phase === 'over' ? shake(g.pt, 22, 8) : 0);
  }

  // The ring falls back from above and the crest slams in on it.
  const FALL = 16;
  function destinyBurst(ctx, g, from, to) {
    const pt = g.phase === 'over' ? g.pt : g.pt - 200;
    if (pt < -FALL) return;
    if (pt < 0) {
      const u = (pt + FALL) / FALL, y = mix(-70, to.y, u * u);
      // A soft wake with a bright thread at its heart.
      pinkLight(ctx, to.x, y - 90, 58, 210, 0.6);
      pinkLight(ctx, to.x, y - 70, 13, 170, 0.8);
      hoop(ctx, to.x, y, 62, 17, 5, 1);
      return;
    }
    pinkLight(ctx, to.x, to.y, 520, 330, 0.7 * (1 - ramp(pt, 0, 20)) ** 2);
    for (const [delay, strength, flat] of [[0, 1, 0.5], [4, 0.7, 0.62], [9, 0.45, 0.42]]) {
      const u = ramp(pt, delay, delay + 34);
      if (pt >= delay && u < 1) hoop(ctx, to.x, to.y, 120 + 820 * u, (120 + 820 * u) * flat, 5 - 3 * u, strength * (1 - u) ** 1.4);
    }
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = PINK.core;
    for (let i = 0; i < 30; i++) {
      const u = pt / (18 + 14 * hash(i + 5));
      if (u >= 1) continue;
      const a = i / 30 * Math.PI * 2 + hash(i) * 0.2, r = 150 + (170 + 210 * hash(i + 9)) * (1 - (1 - u) ** 2), length = 34 * (1 - u);
      ctx.globalAlpha = 0.85 * (1 - u);
      ctx.lineWidth = 1 + hash(i + 2) * 1.4;
      ctx.beginPath();
      ctx.moveTo(to.x + Math.cos(a) * r, to.y + Math.sin(a) * r * 0.6);
      ctx.lineTo(to.x + Math.cos(a) * (r + length), to.y + Math.sin(a) * (r + length) * 0.6);
      ctx.stroke();
    }
    ctx.restore();
  }
  function destinyCrestMotion(pt) {
    // It shrinks onto the ring about its own centre, 74 px below its top edge.
    const extra = 0.5 * (1 - ramp(pt, 0, 6)) ** 2;
    return { drop: shake(pt - 5, 20, 7) - extra * 74, scale: 1.15 + extra, alpha: ramp(pt, -1, 3), hint: 24 };
  }
  function destinyCrestBack(ctx, artwork, pt, x, y, w, h) {
    pinkLight(ctx, x + w / 2, y + h * 0.58, w * 0.85, h * 1.25, 0.16 + 0.5 * (1 - smooth(ramp(pt, 4, 110))));
  }
  const CHARGED = ['rgba(255,170,226,0.9)', 'rgba(255,34,160,0.85)', 'rgba(150,10,150,0.9)'];
  function destinyCrestFront(ctx, artwork, pt, x, y, w, h) {
    const tile = tinted(artwork, 'charged', CHARGED), charge = 1 - smooth(ramp(pt, 4, 105)), alpha = ctx.globalAlpha;
    if (tile) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha * (0.05 + 0.9 * charge);
      ctx.drawImage(tile, x, y, w, h);
      ctx.restore();
    }
    // Leftover current jumps along the metal, less and less often.
    for (let i = 0; i < 4; i++) {
      const beat = Math.floor(pt / 5) + i * 17;
      if (hash(beat * 3 + i) > 0.16 + 0.75 * charge) continue;
      const top = i % 2, from = 0.06 + 0.66 * hash(beat + i * 5), span = 0.12 + 0.14 * hash(beat + 40);
      bolt(ctx, Array.from({ length: 7 }, (_, n) => [
        x + w * (from + span * n / 6),
        y + h * (top ? 0.36 : 0.95) + (hash(beat * 7 + n) - 0.5) * 15,
      ]), 0.8, alpha * (0.35 + 0.6 * charge));
    }
  }

  // ---------- Hope: the colour drains from everything but him ----------
  // He touches his shades on this tick; the drain spreads from them.
  const SHADES = { tick: 33, x: 14, y: 212 };
  const drained = t => smooth(ramp(t, SHADES.tick, SHADES.tick + 34));
  // Grey in the saturation blend takes the colour out and leaves the light alone.
  function drain(ctx, paint, x, y, w, h) {
    ctx.save();
    ctx.globalCompositeOperation = 'saturation';
    ctx.fillStyle = paint;
    ctx.fillRect(x, y, w, h);
    ctx.restore();
  }
  function hopeBehind(ctx, f, x) {
    if (f.state !== 'win') return;
    const t = f.animTicks, u = drained(t), eyes = { x: x + f.face * SHADES.x, y: FLOOR - SHADES.y };
    if (t > SHADES.tick) {
      let paint = '#808080';
      if (u < 1) {
        const r = 40 + 1150 * u;
        paint = ctx.createRadialGradient(eyes.x, eyes.y, r * 0.72, eyes.x, eyes.y, r);
        paint.addColorStop(0, 'rgba(128,128,128,1)');
        paint.addColorStop(1, 'rgba(128,128,128,0)');
      }
      drain(ctx, paint, -W, -H, W * 3, H * 3);
    }
    // Hard noir light: a pale pool around him, black at the edges.
    const night = smooth(ramp(t, 8, SHADES.tick + 40));
    const shade = ctx.createRadialGradient(x + f.face * 60, FLOOR - 150, 50, x + f.face * 60, FLOOR - 150, 620);
    for (const [at, c] of [[0, 0.95], [0.35, 0.62], [0.7, 0.3], [1, 0.1]]) {
      const v = Math.round(255 * mix(1, c, night));
      shade.addColorStop(at, `rgb(${v},${v},${v})`);
    }
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = shade;
    ctx.fillRect(-W, -H, W * 3, H * 3);
    // Moonlight on the open side, for the bats to cross.
    const mx = x + f.face * 330, my = FLOOR - 240, moon = ctx.createRadialGradient(mx, my, 0, mx, my, 330);
    const glow = 0.3 * smooth(ramp(t, 60, 150));
    moon.addColorStop(0, `rgba(214,220,232,${glow})`);
    moon.addColorStop(0.4, `rgba(150,156,170,${glow * 0.45})`);
    moon.addColorStop(1, 'rgba(90,96,110,0)');
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = moon;
    ctx.fillRect(mx - 330, my - 330, 660, 660);
    ctx.restore();
  }

  const WINGS = ['bat-up', 'bat-open', 'bat-down', 'bat-fold'];
  // `size` is the width of the widest drawing, in px.
  function bat(ctx, atlas, x, y, size, beat, face, tilt, alpha) {
    if (alpha <= 0) return;
    const fr = atlas.frames['fx.' + WINGS[Math.floor(beat) % 4]], [sx, sy, w, h, ax, ay] = fr;
    const k = size / 657;
    ctx.save();
    ctx.globalAlpha = Math.min(1, alpha);
    ctx.translate(x, y);
    ctx.rotate(tilt);
    ctx.scale(face * k, k);
    drawPage(ctx, framePage(atlas, 0, fr), sx, sy, w, h, -ax, -ay, w, h);
    ctx.restore();
  }
  // Each bat flies in from his side of the screen, over or under him, packs together
  // where the crest will be, and scatters off the far side. `meet` is when it gets there.
  const SWARM = Array.from({ length: 58 }, (_, i) => {
    const near = i / 57, high = hash(i + 3) < 0.5;
    return {
      meet: -1 + (hash(i + 17) - 0.5) * 22, pace: 26 + 12 * hash(i + 29),
      from: high ? -260 + 130 * hash(i + 41) : 430 + 190 * hash(i + 41),
      dx: (hash(i + 53) - 0.5) * 380, dy: (hash(i + 67) - 0.5) * 150,
      out: -160 + 760 * hash(i + 79), size: 84 + 110 * near, seed: i,
    };
  });
  function hopeSwarm(ctx, g, from, to) {
    const w = g.f[g.finish.winner];
    if (w.state !== 'win') return;
    const atlas = spriteAtlas('hope'), pt = g.phase === 'over' ? g.pt : g.pt - 200, side = to.x > from.x ? 1 : -1;
    if (g.phase !== 'over') {
      // "Hope wins" loses its gold with everything else.
      const u = drained(w.animTicks);
      if (u > 0) drain(ctx, `rgba(128,128,128,${u})`, to.x - 215, 175, 430, 85);
    }
    if (pt < -60 || pt > 70) return;
    const edge = side > 0 ? -130 : W + 130, exit = side > 0 ? W + 170 : -170;
    for (const b of SWARM) {
      const s = (pt - b.meet) / b.pace;
      if (s < -1.2 || s > 1.2) continue;
      const mx = to.x + b.dx, my = to.y + 6 + b.dy, k = Math.abs(s) ** 1.35;
      const x = mix(mx, s < 0 ? edge : exit, k), y = mix(my, s < 0 ? b.from : b.out, s < 0 ? k : k * k) + Math.sin(pt * 0.24 + b.seed) * 7;
      bat(ctx, atlas, x, y, b.size, pt / 3 + 60 + b.seed * 1.7, side, side * (b.out < 200 ? -0.2 : 0.12) * ramp(s, -1, 1), 1);
    }
  }
  function hopeCrestMotion(pt) {
    return { drop: 0, scale: 1.15 + 0.06 * (1 - smooth(ramp(pt, 0, 40))), alpha: ramp(pt, 0, 4), hint: 44 };
  }
  function redLight(ctx, x, y, r, alpha) {
    const pool = ctx.createRadialGradient(x, y, 0, x, y, r);
    pool.addColorStop(0, `rgba(196,12,30,${alpha})`);
    pool.addColorStop(0.5, `rgba(120,4,18,${alpha * 0.4})`);
    pool.addColorStop(1, 'rgba(70,0,10,0)');
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = pool;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
    ctx.restore();
  }
  const CRIMSON = ['rgb(112,4,16)', 'rgb(66,0,8)', 'rgb(84,1,11)', 'rgb(132,5,20)'];
  // Blood from Hope's chapter of the site (site/descent.js): a rivulet that wanders as it
  // runs and swells into a heavy bead, dark at the edges with a broken wet highlight.
  function bloodDrip(ctx, x, top, head, width, alpha, seed) {
    if (alpha <= 0 || head <= top + 1) return;
    const r = width * 1.25, length = head - top, steps = Math.max(6, Math.min(16, Math.round(length / 9)));
    const left = [], right = [], middle = [];
    for (let i = 0; i <= steps; i++) {
      const u = i / steps, y = top + length * u;
      const wander = u * width * (0.6 * Math.sin(y * 0.042 + seed * 7) + 0.3 * Math.sin(y * 0.11 + seed * 3));
      const flare = 0.9 * Math.max(0, 1 - (y - top) / (width * 3)) ** 2;
      const half = width * (0.5 - 0.22 * u + 0.1 * Math.sin(y * 0.08 + seed * 11) + flare) + r * 0.6 * Math.max(0, u - 0.82) / 0.18;
      middle.push([x + wander, y]); left.push([x + wander - half, y]); right.push([x + wander + half, y]);
    }
    const tip = middle[steps][0];
    ctx.save();
    ctx.globalAlpha = alpha;
    const body = ctx.createLinearGradient(0, top, 0, head + r);
    body.addColorStop(0, '#5c0209'); body.addColorStop(0.6, '#74000c'); body.addColorStop(1, '#8e0210');
    ctx.fillStyle = body;
    ctx.strokeStyle = 'rgba(20,0,2,0.75)';
    ctx.lineWidth = Math.max(0.6, width * 0.18);
    ctx.beginPath();
    ctx.moveTo(...left[0]);
    for (const point of left) ctx.lineTo(...point);
    ctx.arc(tip, head, r, Math.PI, 0, true);
    for (const point of right.reverse()) ctx.lineTo(...point);
    ctx.fill();
    ctx.stroke();
    const core = ctx.createRadialGradient(tip + r * 0.15, head + r * 0.1, 0, tip, head, r * 1.1);
    core.addColorStop(0, 'rgba(196,12,30,0.95)'); core.addColorStop(1, 'rgba(170,6,22,0)');
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(tip, head, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,150,150,0.45)';
    ctx.lineWidth = Math.max(0.5, width * 0.15);
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 1; i < steps - 1; i++) {
      if ((i + Math.floor(seed * 5)) % 4 === 3) continue;
      ctx.moveTo(middle[i][0] - width * 0.18, middle[i][1]);
      ctx.lineTo(middle[i + 1][0] - width * 0.18, middle[i + 1][1]);
    }
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,215,215,0.8)';
    ctx.beginPath();
    ctx.ellipse(tip - r * 0.4, head - r * 0.05, r * 0.17, r * 0.32, 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  // A bead that has let go, stretched by its speed.
  function bloodFall(ctx, x, y, size, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#8e0210';
    ctx.beginPath();
    ctx.moveTo(x, y - size * 3);
    ctx.quadraticCurveTo(x + size, y - size * 0.6, x, y + size);
    ctx.quadraticCurveTo(x - size, y - size * 0.6, x, y - size * 3);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,200,200,0.7)';
    ctx.beginPath();
    ctx.arc(x - size * 0.35, y - size * 0.1, size * 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  // The lower trim of the crest artwork, as fractions of its size.
  const TRIM = { left: 0.13, right: 0.87, y: 0.965 };
  const SPILL = 66;
  const DRIPS = Array.from({ length: 11 }, (_, i) => (
    { x: (i + 0.5 + 0.7 * (hash(i + 90) - 0.5)) / 11, seed: hash(i + 5), depth: hash(i * 7 + 2), start: SPILL + 2 + ((i * 5) % 11) * 11 }));
  // It gathers along the trim, then runs, hangs, lets go and starts again further along.
  function crestBlood(ctx, pt, x, y, w, h) {
    const lip = y + h * TRIM.y, from = x + w * TRIM.left, span = w * (TRIM.right - TRIM.left), wet = smooth(ramp(pt, SPILL - 10, SPILL + 50));
    if (wet <= 0) return;
    for (const d of DRIPS) {
      const age = pt - d.start, period = 300 + 210 * d.depth;
      if (age < 0) continue;
      const lap = Math.floor(age / period), t = age / period - lap;
      const run = 1 - (1 - ramp(t, 0.1, 0.72)) ** 2, bulb = ramp(t, 0, 0.1), drop = ramp(t, 0.78, 0.92);
      const size = 1.7 + 3.1 * d.depth, px = from + span * ((d.x + lap * 0.371) % 1);
      const head = lip + 3 + size * bulb + run * (10 + 104 * d.depth ** 1.5);
      bloodDrip(ctx, px, lip - 1, head, size * (0.5 + 0.5 * bulb) * (1 - 0.35 * drop), 1 - ramp(t, 0.84, 1), d.seed);
      if (drop > 0 && drop < 1) bloodFall(ctx, px, head + drop * drop * 230, size * 0.95, 1 - ramp(drop, 0.8, 1));
    }
    // The wet lip they hang from: uneven, heavier where it gathers.
    ctx.save();
    ctx.globalAlpha = wet;
    ctx.fillStyle = '#5c0209';
    ctx.beginPath();
    ctx.moveTo(from, lip - 2.5);
    for (let i = 0; i <= 60; i++) {
      const u = i / 60, px = from + span * u, taper = Math.min(1, u * 9, (1 - u) * 9);
      ctx.lineTo(px, lip - 2.5 + taper * wet * (5 + 2.4 * Math.sin(px * 0.09) + 1.8 * Math.sin(px * 0.23 + 2)));
    }
    ctx.lineTo(from + span, lip - 2.5);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,140,140,0.35)';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(from + 8, lip - 1.4);
    ctx.lineTo(from + span - 8, lip - 1.4);
    ctx.stroke();
    ctx.restore();
  }
  // Silver, until blood runs down through it and over the lower trim.
  function hopeCrestFront(ctx, artwork, pt, x, y, w, h) {
    const alpha = ctx.globalAlpha, tile = tinted(artwork, 'crimson', CRIMSON);
    drain(ctx, '#808080', x - 6, y - 14, w + 12, h + 20);
    ctx.save();
    ctx.globalAlpha = 1;
    redLight(ctx, x + w / 2, y + h * 0.62, w * 0.62, alpha * 0.22 * smooth(ramp(pt, 14, 80)));
    const soak = ramp(pt, 12, SPILL + 4);
    if (tile && soak > 0) {
      // Lightening keeps the silver trim and lettering, and floods the dark metal.
      ctx.globalCompositeOperation = 'lighten';
      ctx.globalAlpha = alpha * (0.9 + 0.1 * Math.sin(pt * 0.05));
      // It comes down in lobes, some well ahead of the rest.
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let i = 0; i <= 96; i++) {
        // Round below and narrow between, as runs of liquid are.
        const u = i / 96, lobe = 0.62 * Math.sqrt(Math.abs(Math.sin(u * 15 + 0.6))) + 0.38 * Math.sqrt(Math.abs(Math.sin(u * 8.3 + 2)));
        ctx.lineTo(x + w * u, y + h * (1.75 * soak - 0.7 * (1 - lobe)));
      }
      ctx.lineTo(x + w, y);
      ctx.clip();
      ctx.drawImage(tile, x, y, w, h);
    }
    ctx.restore();
    crestBlood(ctx, pt, x, y, w, h);
    // Stragglers wheel around the crest.
    const atlas = spriteAtlas('hope');
    for (let i = 0; i < 4; i++) {
      const a = pt * (0.017 + 0.004 * i) + i * 1.9, depth = Math.sin(a);
      bat(ctx, atlas, x + w / 2 + Math.cos(a) * w * (0.5 + 0.05 * i), y + h * 0.1 + depth * (20 + 6 * i) - 16 * (i % 2),
        24 + 7 * depth + 3 * i, pt / 4 + i * 1.3, Math.sin(a) > 0 ? -1 : 1, 0, alpha * 0.9 * ramp(pt, 40, 70));
    }
  }

  // ---------- Hui: the leaves carry the crest in, stop dead, and let go ----------
  // Ticks before the crest: the leaves climb his wind, cross the screen, take the crest's
  // outline and stop. The bell sounds in the stillness (LEAVES_STOP in src/engine/match.js).
  const LEAVES = { rise: 128, cross: 84, hold: 34, fall: 30 };
  // The crest's outline around its top centre, in canvas px.
  const OUTLINE = [[-150, 37], [-96, 37], [-60, 55], [-36, 22], [0, 6], [36, 22], [60, 55], [96, 37], [150, 37],
    [131, 68], [106, 93], [0, 93], [-106, 93], [-131, 68]].map(([x, y]) => [x * 1.227, 162 + y * 1.227]);
  function huiLeaves(ctx, g, from, to) {
    const pt = g.phase === 'over' ? g.pt : g.pt - 200, atlas = spriteAtlas('hui');
    if (pt < -LEAVES.rise || pt >= LEAVES.fall) return;
    const total = OUTLINE.length * 4, zoom = 1.55, dir = Math.sign(to.x - from.x) || 1;
    ctx.save();
    for (let n = 0; n < total; n++) {
      const a = OUTLINE[Math.floor(n / 4)], b = OUTLINE[(Math.floor(n / 4) + 1) % OUTLINE.length], f = n % 4 / 4;
      const u = ramp(pt, -LEAVES.rise + (n % 12) * 1.6, -LEAVES.rise + 62 + (n % 12) * 1.6);
      if (u <= 0) continue;
      const join = smooth(ramp(pt, -LEAVES.cross + (n % 9) * 2, -LEAVES.hold - 8 + n % 9));
      const turn = u * 11 + n * 2.4, drop = Math.max(0, pt - n % 3);
      const x = mix(from.x + dir * Math.sin(turn) * (59 + 46 * u) * zoom, to.x + mix(a[0], b[0], f), join);
      const y = mix(from.y - 294 * u * zoom, mix(a[1], b[1], f), join) + drop * drop * 0.9 - 46 * Math.sin(Math.PI * join);
      // On the far half of each turn he hides the leaf, as he does the ribbon.
      const hidden = Math.cos(turn) < 0 && join < 0.15 && Math.abs(Math.sin(turn)) < 0.75;
      ctx.globalAlpha = hidden ? 0 : Math.min(1, u * 6);
      leaf(ctx, atlas, n, x, y, n * 2.4 + 9 * u + 4 * join + drop * 0.16, 17 + n % 8);
    }
    ctx.restore();
  }
  // It was behind the leaves all along: it shows as they drop.
  const huiCrestMotion = pt => ({ drop: 0, scale: 1.15, alpha: smooth(ramp(pt, 0, 9)), hint: LEAVES.fall });
  function huiCrestBack(ctx, artwork, pt, x, y, w, h) {
    const strength = 0.12 + 0.4 * (1 - smooth(ramp(pt, 4, 90)));
    const pool = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    pool.addColorStop(0, `rgba(214,240,226,${strength})`);
    pool.addColorStop(0.5, `rgba(130,180,156,${strength * 0.4})`);
    pool.addColorStop(1, 'rgba(60,100,84,0)');
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.translate(x + w / 2, y + h * 0.55);
    ctx.scale(w * 0.8, h * 1.15);
    ctx.fillStyle = pool;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }

  // behind:     between the beaten fighter and the winner, in scene coordinates
  // scene:      over the fighters, in scene coordinates
  // between:    over the HUD, from the winner's effect to the title, in canvas px
  // loser:      opacity of the beaten fighter
  // lift:       how far the beaten fighter is thrown up, in world px
  // shake:      vertical camera kick, in canvas px
  // crestMotion: how the crest arrives, by ticks since the match ended; hint: when the buttons may show
  // crestBack / crestFront: around the crest artwork, in its own coordinates
  const ENDINGS = {
    hope: { behind: hopeBehind, between: hopeSwarm, crestMotion: hopeCrestMotion, crestFront: hopeCrestFront, blood: crestBlood },
    arghal: { scene: arghalScene, source: fireAt, between: arghalThrow, crestBack: arghalCrestBack, crestFront: arghalCrestFront },
    mortis: { behind: mortisBehind, scene: mortisScene, loser: mortisLoser, between: mortisBank, crestMotion: mortisCrestMotion, crestBack: mortisCrestBack, crestFront: mortisCrestFront },
    destiny: { behind: destinyBehind, scene: destinyScene, lift: destinyLift, shake: destinyShake, between: destinyBurst, crestMotion: destinyCrestMotion, crestBack: destinyCrestBack, crestFront: destinyCrestFront },
    hui: { between: huiLeaves, crestMotion: huiCrestMotion, crestBack: huiCrestBack },
  };

  // An ending is lit by the fighter's own effects, so it waits for their atlas.
  const endingFor = (g, ch) => (g.cfg.tex && ENDINGS[ch] && spriteAtlas(ch) ? ENDINGS[ch] : null);

  const api = { ENDINGS, endingFor };
  if (isNode) module.exports = api;
  else (globalThis.WorldBelow ??= {}).victoryEndings = api;
})();
