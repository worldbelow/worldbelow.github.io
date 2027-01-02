// Arghal's atlas fire and screen lighting use simulation ticks and seeded
// hashes only. Rendering never advances effects or changes combat state.
(() => {
  'use strict';

  const isNode = typeof module === 'object' && module.exports;
  const { drawPage } = isNode ? require('./artSet.js') : globalThis.WorldBelow.artSet;
  const { FLOOR, FIGHTER_SCALE, hash } = isNode ? require('../world.js') : globalThis.WorldBelow.world;
  const { spriteAtlas, framePage, spriteKey } = isNode ? require('./fighters.js') : globalThis.WorldBelow.fighterRender;

  // ---------- Vector sprites ----------
  const ART = {};
  const NAMES = ['flare', 'ring', 'scorch', 'ember'];
  if (!isNode && typeof Image !== 'undefined') {
    for (const name of NAMES) {
      const img = new Image();
      img.onload = () => {
        // Rasterise once: drawing a canvas is cheaper than re-rendering the SVG.
        const c = document.createElement('canvas');
        c.width = img.naturalWidth || img.width; c.height = img.naturalHeight || img.height;
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        ART[name] = c;
      };
      img.src = 'assets/fx/' + name + '.svg';
    }
  }
  // Draw a vector sprite centred on (x, y), w × h screen pixels.
  function art(ctx, name, x, y, w, h, alpha = 1, { rotate = 0, add = true, flip = 1 } = {}) {
    const image = ART[name];
    if (!image || alpha <= 0 || w <= 0 || h <= 0) return;
    ctx.save();
    ctx.globalAlpha = Math.min(1, alpha);
    if (add) ctx.globalCompositeOperation = 'lighter';
    ctx.translate(x, y);
    if (rotate) ctx.rotate(rotate);
    ctx.scale(flip, 1);
    ctx.drawImage(image, -w / 2, -h / 2, w, h);
    ctx.restore();
  }
  // An atlas cel at (x, y) about its registered origin, scaled on top of the fighter scale.
  function cel(ctx, atlas, key, x, y, direction, scale = 1, alpha = 1, add = false) {
    const frame = atlas.frames['fx.' + key];
    if (!frame || alpha <= 0) return;
    ctx.save();
    ctx.globalAlpha = Math.min(1, alpha);
    if (add) ctx.globalCompositeOperation = 'lighter';
    ctx.translate(x, y);
    const k = FIGHTER_SCALE / atlas.scale * scale;
    ctx.scale(direction * k, k);
    drawPage(ctx, framePage(atlas, 0, frame), ...frame.slice(0, 4), -frame[4], -frame[5], frame[2], frame[3]);
    ctx.restore();
  }
  const ease = k => 1 - (1 - k) ** 3;

  // Fire has a saturated core over a pool of light. Only the light adds to
  // neighbouring textures, keeping detail over bright stages and pale costumes.
  function light(ctx, x, y, radius, intensity, flatten = 1) {
    if (intensity <= 0 || radius <= 0) return;
    if (!ART.heat) ART.heat = heatTile();
    art(ctx, 'heat', x, y, radius * 2, radius * 2 * flatten, intensity);
  }
  function heatTile() {
    const tile = document.createElement('canvas');
    tile.width = tile.height = 256;
    const brush = tile.getContext('2d');
    const glow = brush.createRadialGradient(128, 128, 0, 128, 128, 128);
    glow.addColorStop(0, '#ff9a37');
    glow.addColorStop(0.32, '#ff590db0');
    glow.addColorStop(0.68, '#ff350033');
    glow.addColorStop(1, '#ff380000');
    brush.fillStyle = glow;
    brush.fillRect(0, 0, 256, 256);
    return tile;
  }

  // Length is measured from the hot core to the end of the wake.
  function comet(ctx, atlas, x, y, angle, length, t, alpha = 1) {
    const phase = [1, 2, 1, 0][Math.floor(t / 2) % 4];
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    cel(ctx, atlas, 'comet-' + phase, 0, 0, 1, length / 205, alpha);
    ctx.restore();
  }

  // Ballistic sparks stretch along the tangent and cool as they fall.
  function sparks(ctx, x, y, seed, k, count, reach, ground = false) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (let i = 0; i < count; i++) {
      const n = seed + i * 7;
      const u = k * (1 + hash(n) * 0.8);
      if (u >= 1) continue;
      const a = (ground ? -Math.PI : 0) + hash(n + 1) * Math.PI * (ground ? 1 : 2);
      const v = reach * (0.45 + 0.75 * hash(n + 2));
      const dx = Math.cos(a) * v, dy = Math.sin(a) * v;
      const px = x + dx * u, py = y + dy * u + reach * 0.42 * u * u;
      if (ground && py > FLOOR) continue;
      ctx.globalAlpha = 1 - u * u;
      ctx.strokeStyle = u < 0.35 ? '#ffdc78' : '#ff7417';
      ctx.lineWidth = 0.7 + hash(n + 3) * 1.6;
      const streak = 0.09 * (1 - u);
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px - dx * streak, py - (dy + reach * 0.84 * u) * streak);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Stagger phases along the path. Each tongue grows, burns and decays
  // about its own root so the floor stays still throughout the cycle.
  function plume(ctx, atlas, x, d, t, scale, opacity) {
    if (scale <= 0 || opacity <= 0) return;
    const phase = [0, 1, 2, 1][Math.floor(t / 4) % 4];
    cel(ctx, atlas, 'plume-' + phase, x, FLOOR, d, scale * [0.66, 0.61, 0.56][phase], opacity);
  }
  function leadFlame(ctx, atlas, age, life, x, d, size = 1) {
    const fade = Math.min(1, Math.max(0, (life - age - 1) / (life - 31)));
    const root = x - d * 40 * size;
    light(ctx, root, FLOOR, 138 * size, fade * 0.65, 0.21);
    light(ctx, root, FLOOR - 39, 122 * size, fade * 0.46);
    plume(ctx, atlas, root, d, age, size * (0.55 + 0.45 * Math.min(1, age / 5)), fade);
    comet(ctx, atlas, x - d * 14, FLOOR - 16, d > 0 ? 0 : Math.PI, 112 * size, age, fade);
    sparks(ctx, root, FLOOR - 9, 371, age % 14 / 14, 14, 132 * size, true);
  }
  function trailFlame(ctx, atlas, e, x, size = 1) {
    const k = e.t / e.life;
    const scale = size * (0.46 + hash(e.seed) * 0.48) * Math.min(1, e.t / 4) * (1 - k * 0.65);
    plume(ctx, atlas, x, hash(e.seed + 2) < 0.5 ? e.dir : -e.dir, e.t + hash(e.seed + 1) * 16, scale, 1 - k);
    light(ctx, x, FLOOR + 3, 74 * scale, 0.33 * (1 - k), 0.24);
  }
  function embers(ctx, x, y, seed, t, life, count, spread, lift) {
    for (let i = 0; i < count; i++) {
      const k = (t + hash(seed + i) * life * 0.5) / life;
      if (k >= 1) continue;
      const px = x + (hash(seed + i * 3) - 0.5) * spread + Math.sin(t * 0.2 + i) * 6;
      const py = y - lift * k * (0.6 + 0.8 * hash(seed + i * 5));
      const r = 2 + 4 * hash(seed + i * 9);
      art(ctx, 'ember', px, py, r * 2, r * 2, 1 - k);
    }
  }

  // ---------- Projectiles ----------
  const PROJECTILES = new Set(['fireArrow', 'stampFire', 'fireShoot', 'fireBlast', 'fireShadow']);
  const ARROW = ['release', 'burn', 'trail'];
  function drawProjectile(ctx, p, cx, atlas) {
    const x = p.x - cx, y = FLOOR + p.y, d = p.dir ?? (Math.sign(p.vx) || 1);
    if (p.kind === 'fireBlast') return;              // drawn by its fireBlast effect
    if (p.kind === 'fireArrow') {
      light(ctx, x + d * 31, y, 93, 0.52, 0.47);
      comet(ctx, atlas, x + d * 34, y, d > 0 ? 0 : Math.PI, 126, p.age, 0.85);
      cel(ctx, atlas, 'arrow-' + ARROW[Math.floor(p.age / 2) % 3], x, y, d);
    } else if (p.kind === 'stampFire') {
      leadFlame(ctx, atlas, p.age - 1, p.m.life, x, d);
    } else if (p.kind === 'fireShoot') {
      const { rise, hidden, drop } = p.m.mortar;
      if (p.age >= rise && p.age < rise + hidden) return;
      const falling = p.age >= rise + hidden;
      light(ctx, x, y, 138, 0.64);
      comet(ctx, atlas, x, y, falling ? Math.PI / 2 : -Math.PI / 2, 184, p.age);
      cel(ctx, atlas, 'burst-0', x, y, d, 0.47, 0.9);
      if (falling) {
        // Mark the landing point as the fireball comes down.
        const k = Math.min(1, (p.age - rise - hidden) / drop);
        const lx = p.originX + p.dir * p.m.mortar.distance * FIGHTER_SCALE - cx;
        light(ctx, lx, FLOOR, 170, k * k * 0.95, 0.24);
        art(ctx, 'ring', lx, FLOOR - 2, 70 + 140 * k, 16 + 22 * k, 0.25 + 0.5 * k);
      }
    }
  }

  // ---------- Effects ----------
  function drawEffect(ctx, e, cx, atlas, g) {
    const k = e.t / e.life, x = e.x - cx, y = FLOOR + e.y, d = e.dir ?? 1;
    switch (e.type) {
      case 'flare': {
        const size = (e.size ?? 80) * FIGHTER_SCALE * (0.6 + 0.8 * Math.sqrt(k));
        art(ctx, 'flare', x, y, size, size, (1 - k) ** 1.4, { rotate: k * 0.8 });
        break;
      }
      case 'fireBurst': {
        const growth = ease(Math.min(1, k * 1.7));
        light(ctx, x, y, 170, 0.64 * (1 - k) ** 2);
        cel(ctx, atlas, 'burst-0', x, y, d, 0.55 + growth * 0.38, Math.max(0, 1 - 2 * k));
        cel(ctx, atlas, 'burst-2', x, y, d, 0.2 + growth * 0.66, 0.86 * (1 - k));
        sparks(ctx, x, y, e.seed, 0.12 + 0.88 * k, 26, 135);
        break;
      }
      case 'stampShock': {
        const s = e.size ?? 1, wave = ease(Math.min(1, k * 1.6));
        art(ctx, 'ring', x, FLOOR - 2, (70 + 300 * wave) * s, (18 + 46 * wave) * s, (1 - wave) * 0.75);
        art(ctx, 'flare', x, FLOOR - 26 * s, 170 * s, 120 * s, Math.max(0, 1 - k * 2.2));
        sparks(ctx, x, FLOOR - 6, e.seed, k, 30, 176 * s, true);
        plume(ctx, atlas, x, d, e.t, s * (0.3 + wave * 0.68), Math.max(0, 1 - k * 1.7));
        embers(ctx, x, FLOOR - 10, e.seed, e.t, e.life, 10, 120 * s, 150 * s);
        break;
      }
      case 'stampTrail':
        trailFlame(ctx, atlas, e, x);
        break;
      case 'stampFire': {
        // The Orb finisher's ground flame, with its burning wall drawn from its age.
        const travel = 30, speed = 10.33;
        for (let j = 2; j <= Math.min(e.t, travel); j += 2) {
          const t = e.t - j;
          if (t < 26) trailFlame(ctx, atlas, { t, life: 26, dir: d, seed: e.seed + j }, x + d * (j * speed - 14), 1.15);
        }
        leadFlame(ctx, atlas, e.t, e.life, x + d * Math.min(e.t, travel) * speed, d, 1.2);
        break;
      }
      case 'fireBlast':
        drawBlast(ctx, atlas, e, x);
        break;
    }
  }
  // Fire Shoot lands in a short flash. The core breaks up as the ring expands,
  // leaving low flames and reflected light on the floor.
  function drawBlast(ctx, atlas, e, x) {
    const t = e.t, k = t / e.life, wave = ease(Math.min(1, t / 20));
    const fade = Math.max(0, 1 - t / 28);
    const y = FLOOR - 33 - wave * 78;
    light(ctx, x, FLOOR - 68, 318, 0.92 * (1 - k) ** 2);
    light(ctx, x, FLOOR + 4, 286, 1 - k, 0.18);
    art(ctx, 'ring', x, FLOOR - 4, 120 + 470 * wave, 30 + 70 * wave, (1 - wave) * 0.86);
    for (let i = -3; i <= 3; i++) {
      const age = t - Math.abs(i) * 2;
      if (age < 0) continue;
      const height = (1.38 - Math.abs(i) * 0.23) * Math.min(1, age / 6) * (1 - k);
      plume(ctx, atlas, x + i * 35, i % 2 ? 1 : -1, age + (i + 3) * 3, height, 1 - k * k);
    }
    cel(ctx, atlas, 'burst-0', x, y, 1, 0.6 + wave, Math.max(0, 1 - t / 7));
    cel(ctx, atlas, 'burst-1', x, y, 1, 0.42 + wave * 0.86, Math.min(1, t / 4) * fade);
    cel(ctx, atlas, 'burst-2', x, y, -1, 0.5 + wave * 1.1, wave * fade * 0.68);
    sparks(ctx, x, FLOOR - 48, e.seed, k * 1.3, 58, 368, true);
    embers(ctx, x, FLOOR - 40, e.seed, t, e.life, 18, 260, 300);
  }

  // The first hoop sweeps the floor. A second catches it at the knees,
  // rises through the turn and contracts into the light between the palms.
  function victoryFire(ctx, atlas, f, x, y, back) {
    const t = f.animTicks, d = f.face;
    const px = FIGHTER_SCALE / atlas.scale * (atlas.frameScale?.[spriteKey(f)] ?? 1);
    const ramp = (from, to) => Math.min(1, Math.max(0, (t - from) / (to - from)));
    const gather = ramp(51, 87);
    // Centres of the open palms in the two raised-hand drawings.
    const [sx, sy] = t < 87 ? [405, 150] : [387, 111];
    const palmX = x + d * px * (sx - 320);
    const palmY = y - px * (550 - sy);
    const heat = ramp(0, 16) * (1 - ramp(53, 84));
    if (back) {
      art(ctx, 'scorch', x, y + 4, 300, 46, heat * 0.72, {add:false});
      light(ctx, x, y, 224, 0.82 * heat, 0.19);
      light(ctx, x, y - 86, 205, heat * 0.4);
    }
    function hoop(cx, cy, width, angle, alpha, phase) {
      if (alpha <= 0) return;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(d, 1);
      ctx.rotate(angle);
      const layer = back ? '-back' : '-front';
      // Crossfade the two textures while the hot point travels around them.
      const blend = 0.5 + 0.5 * Math.sin(t * Math.PI / 8 + phase);
      cel(ctx, atlas, 'ring-0' + layer, 0, 0, 1, width / 1254, alpha * (1 - blend));
      cel(ctx, atlas, 'ring-1' + layer, 0, 0, 1, width / 1254, alpha * blend);
      const r = width * px * 0.43;
      for (let i = 0; i < 14; i++) {
        const a = t * 0.21 + phase - i * 0.085;
        if ((Math.sin(a) < 0) !== back) continue;
        const u = Math.cos(a) * r, v = Math.sin(a) * r * 0.205;
        const power = alpha * (1 - i / 14);
        if (!i) light(ctx, u, v, 54, power * 0.86);
        art(ctx, 'ember', u, v - i * hash(i + phase), 18 - i, 18 - i, power);
      }
      ctx.restore();
    }
    hoop(x, y - 23, 226 + 188 * ease(ramp(0, 34)), 0.035 * Math.sin(t / 7), heat, 0);
    const rise = gather * gather * (3 - 2 * gather);
    const radius = (310 + 202 * ease(ramp(13, 38))) * (1 - 0.86 * gather);
    hoop(x + (palmX - x) * gather, y - 39 - 52 * ramp(9, 48) + (palmY - y + 91) * rise,
      radius, -0.19 + 0.24 * Math.sin(t / 10), ramp(9, 25) * (1 - ramp(77, 89)), Math.PI);
    if (back) return;
    if (heat > 0) {
      light(ctx, x, y - 30, 139, heat * 0.33);
      embers(ctx, x, y - 8, 911 + f.i, t, 95, 38, 288, 258);
    }
    // The last pose has 12 entrance ticks, then a 48-tick looping hold.
    if (t < 76) return;
    const age = (t - 87 + 48) % 48;
    const pulse = Math.sin(age * Math.PI / 12);
    const strength = ramp(75, 86);
    light(ctx, palmX, palmY, 124 + pulse * 8, (0.67 + pulse * 0.07) * strength);
    cel(ctx, atlas, 'sun-' + Math.floor(age / 4) % 3, palmX, palmY, d, (0.18 + pulse * 0.009) * strength);
    for (let i = 0; i < 9; i++) {
      const u = (age + i * 5) % 48 / 48;
      const dx = Math.sin(i * 4 + u * 6) * (14 + 25 * u);
      art(ctx, 'ember', palmX + d * dx, palmY - 9 - u * 58, 8, 8, strength * (1 - u));
    }
  }

  // Cache the cast pose as a charcoal figure with a hot rim. The transparent
  // atlas contour keeps the fire recognisable as Arghal even after he moves.
  const shadowMasks = new WeakMap();
  function shadowMask(atlas) {
    const fr = atlas.frames['fireShadow.pose-01'];
    const page = framePage(atlas, 0, fr);
    if (shadowMasks.has(page)) return shadowMasks.get(page);
    const mask = document.createElement('canvas');
    mask.width = fr[2] + 16; mask.height = fr[3] + 16;
    const brush = mask.getContext('2d');
    const stamp = () => drawPage(brush, page, ...fr.slice(0, 4), 8, 8, fr[2], fr[3]);
    brush.filter = 'grayscale(1) contrast(1.6) brightness(1.25)';
    stamp();
    brush.filter = 'none';
    brush.globalCompositeOperation = 'multiply';
    brush.fillStyle = '#ff5214';
    brush.fillRect(0, 0, mask.width, mask.height);
    brush.globalCompositeOperation = 'destination-in';
    stamp();
    brush.globalCompositeOperation = 'destination-over';
    brush.shadowBlur = 7;
    brush.shadowColor = '#ffad22';
    stamp();
    shadowMasks.set(page, mask);
    return mask;
  }

  // These flames normally sit on the floor. Fade their flat base into
  // the moving light when they are attached to the silhouette instead.
  const shadowFlames = new WeakMap();
  function shadowFlame(atlas, fr) {
    if (shadowFlames.has(fr)) return shadowFlames.get(fr);
    const tile = document.createElement('canvas');
    tile.width = fr[2]; tile.height = fr[3];
    const brush = tile.getContext('2d');
    drawPage(brush, framePage(atlas, 0, fr), ...fr.slice(0, 4), 0, 0, fr[2], fr[3]);
    const fade = brush.createLinearGradient(0, fr[5] * 0.56, 0, fr[5]);
    fade.addColorStop(0, '#fff');
    fade.addColorStop(1, '#fff0');
    brush.globalCompositeOperation = 'destination-in';
    brush.fillStyle = fade;
    brush.fillRect(0, 0, tile.width, tile.height);
    shadowFlames.set(fr, tile);
    return tile;
  }

  function drawFireShadow(ctx, atlas, p, x) {
    const t = p.age, k = FIGHTER_SCALE / atlas.scale;
    const alpha = Math.min(1, t / 7, (p.m.life + 1 - t) / 16) * (p.spent ? 0.42 : 1);
    const pulse = 0.86 + 0.14 * Math.sin(t * 0.37);
    const fr = atlas.frames['fireShadow.pose-01'];
    art(ctx, 'scorch', x, FLOOR + 4, 174, 34, alpha, {add:false});
    light(ctx, x, FLOOR - 123, 191, alpha * pulse * 0.65);
    light(ctx, x, FLOOR, 148, alpha, 0.22);
    // Flames behind the shoulders, fists and calves. Stagger their animation.
    for (const [dx, h, size] of [[-25,48,0.53],[17,43,0.46],[-27,137,0.53],[26,134,0.4],[7,207,0.39]]) {
      const phase = [0,1,2,1][Math.floor((t + h) / 4) % 4];
      const flame = atlas.frames['fx.plume-' + phase];
      ctx.save();
      ctx.translate(x + dx * p.dir, FLOOR - h + 9);
      ctx.scale(k * size * p.dir, k * size);
      ctx.globalAlpha = alpha * pulse;
      ctx.drawImage(shadowFlame(atlas, flame), -flame[4], -flame[5]);
      ctx.restore();
    }
    ctx.save();
    ctx.translate(x, FLOOR);
    ctx.scale(p.dir * k, k);
    ctx.globalAlpha = alpha;
    ctx.drawImage(shadowMask(atlas), -fr[4] - 8, -fr[5] - 8);
    ctx.restore();
    plume(ctx, atlas, x, p.dir, t, 0.46, alpha);
    light(ctx, x + 22 * p.dir, FLOOR - 248, 12, alpha * pulse);
    for (let i = 0; i < 26; i++) {
      const u = (t / (25 + i) + hash(i + 12)) % 1;
      const dx = (hash(i + 2) - 0.5) * 108 + Math.sin(t / 9 + i) * 7;
      art(ctx, 'ember', x + dx, FLOOR - hash(i + 19) * 208 - u * 118,
        6, 11, alpha * Math.sin(Math.PI * u), {rotate:dx * 0.005});
    }
  }

  // ---------- Fighter-attached effects ----------
  function drawFighterFx(ctx, f, cx, atlas, back) {
    if (f.ch !== 'arghal') return;
    const px = n => n * FIGHTER_SCALE / atlas.scale;
    const fx = f.x - cx, fy = FLOOR + f.y, d = f.face, m = f.move;
    if (f.state === 'win') return victoryFire(ctx, atlas, f, fx, fy, back);
    if (m?.shadowStep && f.state === 'attack' && back) {
      const { vanish, cross, vulnerable } = m.shadowStep;
      if (f.mt >= vanish && f.mt < vulnerable + 4) {
        const leave = f.mt < cross;
        const phase = leave ? (f.mt - vanish) / (cross - vanish) : (f.mt - cross) / (vulnerable + 4 - cross);
        const x = leave ? fx : fx - d * m.shadowStep.inset * (1 - phase);
        const intensity = Math.sin(phase * Math.PI);
        light(ctx, x, FLOOR - 100, 174, intensity * 0.85);
        plume(ctx, atlas, x, d, f.mt, 1.35, intensity);
      }
    }
    if (back) return;
    if (!m || (f.state !== 'attack' && f.state !== 'orbCombo')) return;
    if (f.moveId === 'arghalOrbCombo' || f.moveId === 'fireShoot') {
      const pose = spriteKey(f)?.match(/\.(pose-\d+)/)?.[1];
      const orb = f.moveId === 'arghalOrbCombo';
      const fist = atlas.effects.charge[pose];
      const hands = orb ? atlas.effects.hands[pose] : fist && [fist];
      if (!hands) return;
      const heat = orb ? (f.state === 'orbCombo' ? 1 : Math.min(1, f.mt / 18)) : f.mt / m.su;
      for (const [sx, sy] of hands) {
        const x = fx + d * px(sx - 320), y = fy - px(550 - sy);
        light(ctx, x, y, 112 * heat, heat * 0.56);
        cel(ctx, atlas, 'burst-0', x, y, d, (orb ? 0.34 : 0.48) * heat, heat * 0.74);
        embers(ctx, x, y, 300 + sx, f.mt % 18, 26, 6, 42, 67);
      }
      return;
    }
    if (f.moveId === 'fireArrow' && f.mt >= 16 && f.mt < m.su) {
      // The arrowhead catches fire on the drawn bow.
      const k = (f.mt - 16) / (m.su - 16);
      const [head, height] = f.mt < 20 ? [px(264), -px(326)] : [px(187), -px(346)];
      light(ctx, fx + d * head, fy + height, 97, 0.34 + 0.35 * k);
      comet(ctx, atlas, fx + d * head, fy + height, d > 0 ? 0 : Math.PI, 36 + k * 34, f.mt);
    }
    if (f.moveId === 'fireFistJump' && f.mt > m.su - 3 && f.mt <= m.su + m.ac + 3) {
      const k = (f.mt - m.su + 3) / (m.ac + 6);
      const alpha = Math.sin(Math.PI * Math.min(1, Math.max(0, k)));
      // Fist centres on the windup, airborne contact and withdrawal drawings.
      const [dx, lift] = f.mt <= m.su ? [43, 215] : f.mt <= m.su + m.ac ? [184, 324] : [105, 197];
      const x = fx + d * px(dx), y = fy - px(lift);
      light(ctx, x, y, 145, alpha * 0.64);
      comet(ctx, atlas, x, y, d > 0 ? 0.08 : Math.PI - 0.08, 95 + 32 * alpha, f.mt, alpha);
      cel(ctx, atlas, 'burst-2', x, y, d, 0.3, alpha * 0.76);
      embers(ctx, x, y, 500 + f.i, f.mt, 30, 6, 70, 42);
    }
  }

  // Before the fighters: ground marks, rays and glows that belong behind them.
  function drawArghalBack(ctx, g, cx) {
    const atlas = g.cfg.tex && spriteAtlas('arghal');
    if (!atlas) return;
    for (const e of g.fx) {
      const x = e.x - cx;
      if (e.type === 'fireBlast') art(ctx, 'scorch', x, FLOOR + 6, 360, 60, Math.min(1, (e.life - e.t) / 20), { add: false });
      else if (e.type === 'stampShock') art(ctx, 'scorch', x, FLOOR + 4, 180 * (e.size ?? 1), 34, Math.min(1, (e.life - e.t) / 14), { add: false });
    }
    for (const p of g.proj) if (p.kind === 'fireShadow') drawFireShadow(ctx, atlas, p, p.x - cx);
    for (const f of g.f) drawFighterFx(ctx, f, cx, atlas, true);
  }
  // With the other effects, in front of the fighters.
  function drawArghalFront(ctx, g, cx) {
    const atlas = g.cfg.tex && spriteAtlas('arghal');
    if (!atlas) return false;
    for (const e of g.fx) drawEffect(ctx, e, cx, atlas, g);
    for (const p of g.proj) if (p.kind !== 'fireShadow' && PROJECTILES.has(p.kind)) drawProjectile(ctx, p, cx, atlas);
    for (const f of g.f) drawFighterFx(ctx, f, cx, atlas, false);
    return true;
  }

  const api = { PROJECTILES, drawArghalBack, drawArghalFront, ART, art, light };
  if (isNode) module.exports = api;
  else (globalThis.WorldBelow ??= {}).arghalFx = api;
})();
