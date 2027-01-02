(() => {
  'use strict';

  const isNode = typeof module === 'object' && module.exports;
  const { drawPage } = isNode ? require('./artSet.js') : globalThis.WorldBelow.artSet;
  const { FLOOR, FIGHTER_SCALE, hash, projectileSpread } = isNode ? require('../world.js') : globalThis.WorldBelow.world;
  const { spriteAtlas, framePage, spriteKey, spriteScale } = isNode ? require('./fighters.js') : globalThis.WorldBelow.fighterRender;
  const { text } = isNode ? require('./hud.js') : globalThis.WorldBelow.hud;
  const { PROJECTILES: ARGHAL_PROJ, drawArghalFront } = isNode ? require('./arghalFx.js') : globalThis.WorldBelow.arghalFx;
  const { PROJECTILES: DESTINY_PROJ, drawDestinyFront } = isNode ? require('./destinyFx.js') : globalThis.WorldBelow.destinyFx;
  const { PROJECTILES: HUI_PROJ, drawHuiFront } = isNode ? require('./huiFx.js') : globalThis.WorldBelow.huiFx;

  const { MOVES } = isNode ? require('../data/moves.js') : globalThis.WorldBelow.moves;

  // Hope's effects use move, projectile and impact clocks so hitstop freezes every layer.
  function glow(ctx, x, y, radius, color, strength) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha *= strength;
    const light = ctx.createRadialGradient(x, y, 0, x, y, radius);
    light.addColorStop(0, color);
    light.addColorStop(.35, color + '77');
    light.addColorStop(1, color + '00');
    ctx.fillStyle = light;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    ctx.restore();
  }

  // Tapered brush stroke from the broad root to a fine point.
  function streak(ctx, x, y, dx, dy, width, bend, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + dx * .4, y + dy * .4 + bend - width, x + dx, y + dy);
    ctx.quadraticCurveTo(x + dx * .45, y + dy * .45 + bend + width, x, y);
    ctx.fill();
  }

  function hopeImpact(ctx, e, x, y) {
    const k = e.t / e.life, finish = e.style === 'orbCartwheel' || e.style === 'rightHighKick';
    const silver = e.style === 'silverBullet', orb = e.style.startsWith('orb') || finish;
    const tint = silver ? '#569aff' : orb ? '#ad57ff' : '#ff1838';
    const angle = {orbKnee: -.95, orbDownPunch: 1.1, airHeelDrop: .85, upper: -1}[e.style] || -.16;
    const size = finish ? 1.35 : e.big ? 1.12 : 1;
    ctx.save();
    // Follow the downward punch for the first few ticks of its follow-through.
    const drop = e.style === 'orbDownPunch' ? Math.min(6, e.t - 1) : 0;
    ctx.translate(x + e.dir * drop * 12, y + drop * 9);
    ctx.scale(e.dir * size, size);
    ctx.rotate(angle);
    glow(ctx, 0, 0, 134, tint, .95 * (1 - k) ** 2);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha *= (1 - k) ** 2;
    const r = 12 + 76 * Math.sqrt(k);
    ctx.strokeStyle = tint;
    ctx.lineWidth = 4 * (1 - k);
    ctx.beginPath();
    ctx.ellipse(0, 0, r * .46, r, 0, 0, 2 * Math.PI);
    ctx.stroke();
    for (let i = 0; i < 21; i++) {
      const a = (hash(e.seed + i) - .5) * (i % 3 ? 2.7 : 6.28);
      const dist = r * (.45 + hash(e.seed + 23 + i));
      ctx.save();
      ctx.rotate(a);
      streak(ctx, dist * k, 0, dist, 0, i % 4 ? 3 : 9, 0, i % 3 ? tint : '#ffe7bd');
      ctx.restore();
    }
    if (e.t <= 5) {
      glow(ctx, 0, 0, 48, '#fff1cf', 1);
      streak(ctx, -16, 0, 134, 0, 8, 0, '#fffacd');
      streak(ctx, 12, 0, -87, 0, 6, 0, '#ffffff');
    }
    ctx.restore();
  }

  function spray(ctx, e, x, y) {
    const t = e.t, k = t / e.life;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(e.dir, 1);
    ctx.globalAlpha *= Math.min(1, (1 - k) * 3);
    for (let i = 0; i < e.n; i++) {
      const seed = e.seed + i * 11;
      const vx = (e.downward ? 9 : 0) + (i % 5 ? 1 : -.65) * (2 + hash(seed) * 8);
      const vy = (e.downward ? 14 : 3) - hash(seed + 1) * 13;
      const floor = FLOOR - y + (i % 5) * 2;
      const fall = vy * t + .36 * t * t;
      const radius = 1 + 3.7 * hash(seed + 2);
      const color = ['#67081b', '#ac071f', '#ed2037'][i % 3];
      if (fall >= floor) {
        // Pin each splat where its ballistic path crossed the floor.
        const land = (Math.sqrt(vy * vy + 1.44 * floor) - vy) / .72;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.ellipse(vx * land, floor, radius * 2, radius * .47, 0, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }
      ctx.save();
      ctx.translate(vx * t, fall);
      ctx.rotate(Math.atan2(vy + .72 * t, vx));
      if (t < 13) streak(ctx, 0, 0, -Math.min(42, t * 8) * (1 - t / 13), 0, radius, 1, color);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(0, 0, radius * 1.48, radius * .76, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff8a79';
      ctx.fillRect(0, -radius * .55, radius * .55, .8);
      ctx.restore();
    }
    ctx.restore();
  }

  function landing(ctx, e, x, y) {
    const k = e.t / e.life;
    ctx.save();
    ctx.globalAlpha *= (1 - k) ** 2;
    glow(ctx, x, y, 65, '#cb5aff', .74);
    ctx.beginPath();
    ctx.ellipse(x, y, 128 * Math.sqrt(k), 16 * k, 0, 0, 2 * Math.PI);
    ctx.strokeStyle = '#ffc9b5';
    ctx.lineWidth = 3 * (1 - k);
    ctx.stroke();
    for (let i = 0; i < 18; i++) {
      const dx = (i % 2 ? -1 : 1) * (30 + 115 * hash(e.seed + i));
      streak(ctx, x + dx * k, y, dx * .5, -hash(i) * 31, 5, -6, '#e1bcab');
    }
    ctx.restore();
  }

  function drawAtlasFx(ctx, atlas, key, x, y, direction, size = 1) {
    const frame = atlas.frames['fx.' + key];
    ctx.save();
    ctx.translate(x, y);
    const scale = FIGHTER_SCALE / atlas.scale * size;
    ctx.scale(direction * scale, scale);
    ctx.imageSmoothingQuality = 'high';
    drawPage(ctx, framePage(atlas, 0, frame), ...frame.slice(0, 4), -frame[4], -frame[5], frame[2], frame[3]);
    ctx.restore();
  }

  function drawFxRect(ctx, atlas, key, x, y, width, height) {
    const frame = atlas.frames['fx.' + key], [sx, sy, sw, sh] = frame;
    drawPage(ctx, framePage(atlas, 0, frame), sx, sy, sw, sh, x, y, width, height);
  }

  function drawMortisTrails(ctx, g, cx) {
    const atlas = g.cfg.tex && spriteAtlas('mortis');
    if (!atlas) return;
    for (const e of g.fx) {
      if (e.type !== 'rushSmoke') continue;
      const phase = e.t / e.life, floating = e.y < -10;
      const ratio = Math.min(1, -e.y / 200), curl = floating ? hash(e.seed) - 0.5 : 0;
      const width = (112 + phase * 56) * (1 - ratio * 0.20);
      const height = (77 + phase * 34) * (1 - ratio * 0.12) + (floating ? 14 : 0);
      const key = (floating ? 'floating-' : 'puff-') + Math.min(3, 1 + Math.floor(phase * 5));
      const x = e.x - cx - e.dir * phase * (19 + curl * 15);
      const y = FLOOR + e.y - height / 2 - phase * (16 + curl * 34) + 4;
      ctx.save();
      ctx.translate(x, y); ctx.rotate(e.dir * curl * 0.65);
      ctx.globalAlpha = 0.84 * (1 - phase) * (1 - ratio * 0.25);
      drawFxRect(ctx, atlas, key, -width / 2, -height / 2, width, height);
      ctx.restore();
    }
  }

  function drawMortisCloud(ctx, atlas, cloud, cx) {
    const { age, x, originX, face, flightTicks, distance, grow, fade, life, halfWidth, height } = cloud;
    if (age <= 0) {
      const phase = Math.max(0, (age + flightTicks - 1) / flightTicks);
      const hand = originX + face * 125;
      const px = distance ? hand + (x - hand) * phase - face * 48 : x + face * 14 * phase;
      const py = 108 * phase - (distance ? 108 * (1 - phase) + 212 * phase * (1 - phase) : 0);
      drawAtlasFx(ctx, atlas, 'vial-drop', px - cx, FLOOR + py, face);
      return;
    }
    const growth = Math.min(1, (age - 1) / grow);
    const fadeAlpha = Math.min(1, (life + grow + 1 - age) / fade);
    const offset = distance ? 0 : 62 * face;
    if (growth < 1) {
      ctx.globalAlpha = 1 - growth;
      drawAtlasFx(ctx, atlas, 'vial-break', x - cx - offset, FLOOR, face);
    }
    const building = age <= grow;
    const phase = building ? growth * 6 : (age - 1 - grow) / 12;
    const frame = Math.floor(phase), mix = phase % 1;
    const key = i => 'cloud-' + (building ? 1 + i : 7 + i % 4).toString().padStart(2, '0');
    const px = x - cx - halfWidth + offset * (1 - growth);
    const alpha = (0.72 + growth * 0.21) * fadeAlpha;
    ctx.globalAlpha = alpha * (1 - mix);
    drawFxRect(ctx, atlas, key(frame), px, FLOOR - height, halfWidth * 2, height + 3);
    if (mix) {
      ctx.globalAlpha = alpha * mix;
      drawFxRect(ctx, atlas, key(frame + 1), px, FLOOR - height, halfWidth * 2, height + 3);
    }
    ctx.globalAlpha = 1;
  }

  function drawMortisEffects(ctx, g, cx, atlas) {
    for (const cloud of g.clouds ?? []) {
      if (atlas) drawMortisCloud(ctx, atlas, cloud, cx);
      else if (cloud.age > 0) {
        const growth = Math.min(1, cloud.age / cloud.grow);
        const fade = Math.min(1, (cloud.life + cloud.grow - cloud.age) / cloud.fade);
        const radius = cloud.halfWidth * growth;
        const x = cloud.x - cx, y = FLOOR - cloud.height * growth * 0.45;
        const haze = ctx.createRadialGradient(x, y, 0, x, y, radius);
        haze.addColorStop(0, `rgba(144,188,97,${0.8 * fade})`);
        haze.addColorStop(1, 'rgba(81,113,62,0)');
        ctx.fillStyle = haze;
        ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
      }
    }
    if (!atlas) return;
    for (const f of g.f) {
      if (f.ch !== 'mortis') continue;
      if (f.state === 'win') {
        let time = f.animTicks;
        const clip = atlas.animations.win;
        const frame = clip.find(frame => (time -= frame.ticks) < 0) ?? clip.at(-1);
        if (atlas.frames['fx.' + frame.key]) drawAtlasFx(ctx, atlas, frame.key, f.x - cx, FLOOR + f.y, f.face);
      } else if (f.state === 'attack' && f.move?.smokeTeleport && f.mt >= f.move.su) {
        ctx.globalAlpha = 0.65 * Math.max(0, 1 - (f.mt - f.move.su) / f.move.rc);
        drawAtlasFx(ctx, atlas, 'arrival-smoke', f.x - cx, FLOOR + f.y, f.face);
        ctx.globalAlpha = 1;
      }
    }
  }

  const BAT_WINGS = ['bat-up', 'bat-open', 'bat-down', 'bat-fold'];
  const SWARM = [
    [-51, -17], [-38, -45], [-36, 18], [-26, 46], [-18, -26], [-7, 4],
    [4, -53], [15, 43], [23, -34], [28, 14], [46, 34], [52, -8],
  ];

  function drawSwarm(ctx, p, x, y, direction, atlas) {
    const spread = (0.3 + 0.7 * projectileSpread(p)) * FIGHTER_SCALE;
    SWARM.forEach(([dx, dy], i) => {
      if (p.age <= i) return;
      const flap = BAT_WINGS[(Math.floor(p.age / 2) + i) % BAT_WINGS.length];
      const phase = p.age * .27 + i * 2.4;
      const bx = x + direction * (dx * spread + Math.sin(phase) * 6);
      const by = y + dy * spread + Math.cos(phase) * 9;
      if (atlas) {
        // Bank through the climb. Keep the wing beats on the projectile clock.
        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate(direction * (-Math.sin(phase) * .23 - .09));
        ctx.globalAlpha *= Math.min(1, (p.age - i) / 3, (p.m.life + 1 - p.age) / 6);
        // Larger foreground bats cross the smaller, dimmer rear rank.
        const depth = i / (SWARM.length - 1);
        ctx.globalAlpha *= .76 + .24 * depth;
        glow(ctx, 0, 0, 38, '#b71635', .46);
        drawAtlasFx(ctx, atlas, flap, 0, 0, direction, .16 + .077 * depth);
        ctx.restore();
      }
      else {
        ctx.fillStyle = p.col[0];
        ctx.beginPath();
        ctx.ellipse(bx, by, 16 * FIGHTER_SCALE, 5 * FIGHTER_SCALE, Math.sin(p.age + i) * 0.3, 0, Math.PI * 2);
        ctx.fill();
      }
    });
  }

  // Local coordinates point along the shot. All trails freeze during hitstop.
  function silverTrail(ctx, x, y, direction, age, muzzle) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(direction, 1);
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    if (muzzle) {
      ctx.globalAlpha *= 1 - age / 6;
      glow(ctx, 0, 0, 108, '#ff9b48', .82);
      streak(ctx, 0, 0, 122 - age * 12, 0, 7, 0, '#fff7bd');
      for (let i = 0; i < 9; i++) {
        const angle = (hash(i + 17) - 0.5) * 2.5;
        const radius = (age + 1) * (4 + hash(i + 24) * 7);
        ctx.strokeStyle = i % 2 ? '#ff9d40' : '#ffe5a5';
        ctx.lineWidth = 1.6 - age * .2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
        ctx.lineTo(Math.cos(angle) * (radius + 8), Math.sin(angle) * (radius + 8));
        ctx.stroke();
      }
    } else {
      const length = Math.min(135, age * 17);
      if (length > 0) {
        glow(ctx, 0, 0, 48, '#77aeff', .8);
        streak(ctx, 0, 0, -length, 0, 7, 0, '#5387dbaa');
        const tail = ctx.createLinearGradient(-length, 0, 0, 0);
        tail.addColorStop(0, 'rgba(127,173,255,0)');
        tail.addColorStop(1, '#c6e6ff');
        ctx.strokeStyle = tail;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-length, 0); ctx.lineTo(0, 0); ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawHopeCast(ctx, f, cx, atlas, blood) {
    if (f.state !== 'attack' || f.ch !== 'hope') return;
    const t = f.mt - f.move.su;
    const at = (key, x, y) => drawAtlasFx(ctx, atlas, key,
      f.x - cx + f.face * x * FIGHTER_SCALE, FLOOR + f.y + y * FIGHTER_SCALE, f.face);
    const x = f.x - cx, y = FLOOR + f.y;
    if (f.moveId === 'bloodSpit' && t >= -4 && t < 5) {
      glow(ctx, x + f.face * 71, y - 149, 44, '#ff103c', .34 * (1 - Math.abs(t) / 5));
    }
    if (f.moveId === 'raiseBats' && t >= -4 && t <= 8) {
      const u = (t + 4) / 12;
      glow(ctx, x + f.face * 70, y - 165, 130, '#de1651', Math.sin(u * Math.PI) * .64);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha *= Math.sin(u * Math.PI);
      for (let i = 0; i < 20; i++) {
        const a = u * 4 + i * 2.4;
        const px = x + f.face * (65 + u * 48 + Math.cos(a) * (12 + i * 2));
        const py = y - 139 - u * (46 + hash(i) * 64) + Math.sin(a) * 23;
        ctx.fillStyle = i % 3 ? '#d81c46' : '#ffae7c';
        ctx.fillRect(px, py, 1 + hash(i) * 2, 2);
      }
      ctx.restore();
    }
    if (f.moveId === 'crimsonDive' && t >= -4 && t <= f.move.ac) {
      glow(ctx, x + f.face * 83, y - 86, 92, '#e01344', .56);
      for (let i = 0; i < 3; i++) streak(ctx, x + f.face * (119 - i * 7), y - 102 + i * 13,
        -f.face * 98, -29, 4, -13, '#ff9d9bc9');
    }
    if (f.moveId === 'silverBullet') {
      if (t >= 0 && t < 6) silverTrail(ctx, f.x - cx + f.face * 81 * FIGHTER_SCALE,
        FLOOR + f.y - 154 * FIGHTER_SCALE, f.face, t, true);
      if (t >= 0 && t < 2) at('flash', 96, -154);
      if (t >= 2 && t < 4) at('spark-wisp', 70, -165);
    }
    if (f.moveId === 'raiseBats' && t >= -4 && t < 0) {
      drawAtlasFx(ctx, atlas, BAT_WINGS[t + 4], x + f.face * (67 + (t + 4) * 8),
        y - 162 - (t + 4) * 5, f.face, .16);
    }
    if (blood && f.moveId === 'crimsonDive' && t > 0 && t <= f.move.ac + 4) {
      // Break the painted tail into falling drops as the dive levels out.
      ctx.save();
      ctx.globalAlpha *= Math.min(1, (f.move.ac + 5 - t) / 5);
      for (let i = 0; i < 22; i++) {
        const age = t - i * .5;
        if (age <= 0) break;
        const dx = 55 + age * (8 + 6 * hash(i + 10));
        const dy = -44 + age * age * .18 + hash(i) * 46;
        ctx.fillStyle = i % 2 ? '#af1029' : '#710d21';
        ctx.beginPath();
        ctx.ellipse(f.x - cx - f.face * dx, FLOOR + f.y + dy, 6 - age * .24, 2,
          -f.face * age * .045, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawProj(ctx, p, cx, hopeAtlas, blood) {
    const x = p.x - cx, y = FLOOR + p.y, d = Math.sign(p.vx) || 1, [c0, c1] = p.col, m = p.m;
    if (p.kind === 'fireShadow') {
      // Texture-free mode still shows the standing hazard at its full height.
      ctx.save();
      ctx.globalAlpha = (p.spent ? 0.3 : 0.84) * Math.min(1, (m.life + 1 - p.age) / 16);
      ctx.strokeStyle = c0; ctx.lineWidth = 15; ctx.lineCap = 'round';
      ctx.beginPath();
      for (const side of [-1, 1]) {
        ctx.moveTo(x + side * 18, y - 8); ctx.lineTo(x, y - 80); ctx.lineTo(x, y - 142);
        ctx.lineTo(x + side * 22, y - 118); ctx.lineTo(x + side * 28, y - 146);
      }
      ctx.stroke();
      ctx.fillStyle = c1;
      ctx.beginPath(); ctx.arc(x, y - 163, 15, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      return;
    }
    if (hopeAtlas && p.kind === 'silverBullet') {
      // Align the streak art to the registered muzzle.
      silverTrail(ctx, x, y + 3 * FIGHTER_SCALE, d, p.age, false);
      drawAtlasFx(ctx, hopeAtlas, 'silver-streak', x, y + 3 * FIGHTER_SCALE, d);
      return;
    }
    if (hopeAtlas && p.kind === 'bloodSpit') {
      // Start at the painted mouth, then meet the projectile's fixed mid lane.
      const mouthOffset = 31 * Math.max(0, (7 - p.age) / 6);
      ctx.save();
      ctx.globalAlpha *= Math.min(1, (m.life + 1 - p.age) / 5);
      ctx.translate(0, mouthOffset);
      glow(ctx, x, y, 72, '#ff1238', Math.min(.64, p.age * .1));
      const length = Math.min(124, p.age * 11);
      if (!blood) {
        streak(ctx, x + d * 18, y, -d * (length + 20), 0, 18, 0, '#ff2856');
        streak(ctx, x + d * 18, y, -d * (length + 15), 0, 6, 0, '#ffeccc');
        ctx.restore();
        return;
      }
      // The nose tracks the front of the hitbox. Grow the tail only into
      // space already crossed, so the stream never paints over Hope's face.
      const jet = p.age <= 3 ? 'jet-emit' : p.age > m.life - 7 ? 'jet-break'
        : 'jet-' + (1 + Math.floor((p.age - 4) / 2) % 4);
      const reach = Math.min(172, 40 + p.age * m.spd);
      const width = jet === 'jet-emit' ? 450 : 590;
      drawAtlasFx(ctx, hopeAtlas, jet, x + d * 25, y, d, reach * hopeAtlas.scale / (width * FIGHTER_SCALE));
      // Droplets fall away from the tail, leaving the leading edge clear.
      for (let i = 0; i < 16; i++) {
        const t = (p.age + 3 * i) % 16;
        if (t >= p.age) continue;
        const dx = 16 + t * 7, dy = t * (hash(i + 8) * 5 - 3 + t * .23);
        ctx.fillStyle = i % 2 ? '#8a0c27' : '#da203b';
        ctx.beginPath();
        ctx.ellipse(x - d * dx, y + dy, 4 - t * .25, 1.5, -d * dy / dx, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      return;
    }
    if (p.kind === 'raiseBats') {
      drawSwarm(ctx, p, x, y, d, hopeAtlas);
      return;
    }
    if (p.kind === 'geyser') {
      if (p.age <= m.warm) {
        const k = p.age / m.warm;
        ctx.strokeStyle = c1; ctx.lineWidth = 3; ctx.globalAlpha = 0.4 + 0.5 * k;
        ctx.beginPath(); ctx.ellipse(x, FLOOR + 4, 20 + k * 22, 5 + k * 4, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = c0;
        for (let j = 0; j < 5; j++) { const bx = x + (hash(j + p.age * 0.3 | 0) - 0.5) * 60; ctx.beginPath(); ctx.arc(bx, FLOOR - ((p.age * 2 + j * 9) % 26), 3, 0, Math.PI * 2); ctx.fill(); }
        ctx.globalAlpha = 1;
      } else {
        const t = p.age - m.warm, k = Math.min(1, t / 4), fade = t > m.live ? Math.max(0, 1 - (t - m.live) / 8) : 1, hh = m.h * k;
        const gr = ctx.createLinearGradient(0, FLOOR - hh, 0, FLOOR);
        gr.addColorStop(0, c1); gr.addColorStop(1, c0);
        ctx.globalAlpha = 0.85 * fade; ctx.fillStyle = gr;
        ctx.beginPath(); ctx.moveTo(x - 30, FLOOR + 4);
        ctx.quadraticCurveTo(x - 22 + Math.sin(t) * 4, FLOOR - hh * 0.5, x - 26, FLOOR - hh);
        ctx.quadraticCurveTo(x, FLOOR - hh - 24, x + 26, FLOOR - hh);
        ctx.quadraticCurveTo(x + 22 - Math.sin(t) * 4, FLOOR - hh * 0.5, x + 30, FLOOR + 4); ctx.closePath(); ctx.fill();
        ctx.globalAlpha = 1;
      }
      return;
    }
    if (p.kind === 'bolt') {
      ctx.lineCap = 'round'; ctx.lineJoin = 'miter';
      for (const [w, col, a] of [[12, c0, 0.3], [5, c0, 1], [2, c1, 1]]) {
        ctx.strokeStyle = col; ctx.lineWidth = w; ctx.globalAlpha = a; ctx.beginPath(); ctx.moveTo(x + d * 30, y);
        for (let j = 1; j <= 6; j++) ctx.lineTo(x + d * (30 - j * 13), y + (hash(p.age * 3 + j) - 0.5) * 22);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      return;
    }
    if (p.kind === 'wave') {
      ctx.fillStyle = c0; ctx.globalAlpha = 0.9;
      ctx.beginPath(); ctx.moveTo(x - d * 46, FLOOR + 4);
      ctx.quadraticCurveTo(x - d * 10, FLOOR - 10, x + d * 4, FLOOR - 50);
      ctx.quadraticCurveTo(x + d * 30, FLOOR - 58, x + d * 30, FLOOR - 30);
      ctx.quadraticCurveTo(x + d * 14, FLOOR - 36, x + d * 22, FLOOR + 4); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = c1; ctx.lineWidth = 4; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x + d * 4, FLOOR - 50); ctx.quadraticCurveTo(x + d * 30, FLOOR - 58, x + d * 30, FLOOR - 30); ctx.stroke();
      ctx.fillStyle = c1;
      for (let j = 0; j < 4; j++) ctx.fillRect(x - d * (20 + j * 12), FLOOR - 4 - ((p.age * 3 + j * 7) % 18), 3, 3);
      ctx.globalAlpha = 1;
      return;
    }
    for (let k = 4; k >= 1; k--) {
      ctx.fillStyle = c0; ctx.globalAlpha = 0.12 * (5 - k);
      ctx.beginPath(); ctx.ellipse(x - p.vx * k * 1.3, y - p.vy * k * 1.3, 15 - k * 2, 11 - k * 1.5, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    const r = p.kind === 'arc' ? 11 : 15;
    ctx.fillStyle = c0; ctx.beginPath(); ctx.arc(x, y, r + Math.sin(p.age * 0.6) * 2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = c1; ctx.beginPath(); ctx.arc(x + d * 2, y, r * 0.55, 0, Math.PI * 2); ctx.fill();
  }
  function drawBeam(ctx, f, cx, texturesEnabled) {
    const m = f.move, d = f.face, t = f.mt, S = texturesEnabled && spriteAtlas(f.ch), charging = t <= m.su;
    const fire = S && S.frames.fire;
    const hx = S ? (charging ? -55 : (fire[2] - fire[4]) / S.scale - 6) : 64, hh = S && charging ? 104 : 159;
    const ox = f.x - cx + d * hx * FIGHTER_SCALE, oy = FLOOR + f.y - hh * FIGHTER_SCALE;
    const COL = ['#4de3ff', '#ff5fd2', '#ffe14d'];
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (charging) { // charge: three sparks spiral into a growing orb
      const k = t / m.su;
      for (let j = 0; j < 3; j++) {
        const a = t * 0.45 + j * 2.094, r = 34 * (1 - k) + 6;
        ctx.fillStyle = COL[j]; ctx.beginPath(); ctx.arc(ox + Math.cos(a) * r, oy + Math.sin(a) * r, 4, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = 'rgba(255,255,255,' + (0.4 + 0.5 * k) + ')'; ctx.beginPath(); ctx.arc(ox, oy, 4 + k * 10, 0, Math.PI * 2); ctx.fill();
    } else if (t <= m.su + m.ac + 5) {
      const a = t > m.su + m.ac ? 1 - (t - m.su - m.ac) / 5 : 1;
      const length = (m.box[0] + m.box[2] - hx) * FIGHTER_SCALE;
      const segments = Math.ceil(length / 8);
      ctx.globalAlpha = a;
      ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 12; ctx.beginPath(); ctx.moveTo(ox, oy); ctx.lineTo(ox + d * length, oy); ctx.stroke();
      for (let j = 0; j < 3; j++) {
        ctx.strokeStyle = COL[j]; ctx.lineWidth = 5; ctx.beginPath();
        ctx.moveTo(ox, oy);
        for (let i = 1; i <= segments; i++) {
          const s = length * i / segments;
          const y = oy + Math.sin(s * 0.055 - t * 0.7 + j * 2.094) * 15 * Math.min(1, s / 50);
          ctx.lineTo(ox + d * s, y);
        }
        ctx.stroke();
      }
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(ox, oy, 15 + Math.sin(t) * 3, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
  function drawBiteSprays(ctx, g, cx, rear) {
    if (!g.cfg.blood) return;
    const atlas = g.cfg.tex && spriteAtlas('hope');
    for (const e of g.fx) {
      if (e.type !== 'biteSpray' || e.rear !== rear) continue;
      if (!rear) spray(ctx, {...e, n: 22}, e.x - cx, FLOOR + e.y);
      const t = e.t, key = 'bite-spray-' + Math.min(4, 1 + Math.floor(t / 5));
      const alpha = Math.min(1, (e.life - t) / 10) * (rear ? 0.7 : 1);
      for (const side of [-1, 1]) {
        const direction = side * e.dir;
        const distance = 28 + t * (rear ? 3.8 : 4.9);
        const x = e.x - cx + direction * distance;
        const lift = 1.2 + hash(e.seed + side * 7) * 1.1;
        const y = FLOOR + e.y + (rear ? -15 : 9) + side * 5 - lift * t + 0.085 * t * t;
        const tilt = (rear ? -0.3 : 0.14) + (hash(e.seed + side) - 0.5) * 0.34;
        const scale = (rear ? 0.86 : 1.05) * (0.82 + Math.min(t, 9) * 0.028);
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(direction * (tilt + Math.atan2(.17 * t - lift, rear ? 3.8 : 4.9)));
        ctx.scale(scale, scale);
        ctx.globalAlpha = alpha;
        if (atlas?.frames['fx.' + key]) {
          drawAtlasFx(ctx, atlas, key, 0, 0, direction);
        } else {
          ctx.fillStyle = '#b81c35';
          for (let i = 0; i < 7; i++) {
            const dx = 4 + hash(e.seed + i * 3) * 32;
            const dy = (hash(e.seed + i * 5) - 0.5) * 28;
            ctx.beginPath();
            ctx.ellipse(direction * dx, dy, 3 + hash(e.seed + i) * 4, 1.7, direction * dy * 0.014, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.restore();
      }
    }
  }

  function cartwheelArc(ctx, f, cx) {
    const beat = f.move.orb.beats.at(-1);
    const t = f.mt - beat.hit;
    if (t < -8 || t >= 10) return;
    // Track the striking boot through scissor, inversion, contact and follow-through.
    const angle = [-2.51, -1.61, -.32, .43, .84][Math.floor((t + 8) / 4)];
    ctx.save();
    ctx.translate(f.x - cx, FLOOR + f.y - 125);
    ctx.scale(f.face, 1);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha *= Math.min(1, (t + 9) / 5, (10 - t) / 5);
    for (let i = 0; i < 6; i++) {
      const r = 114 + i * 5;
      const start = angle - 1.2 - hash(i) * .95;
      const ink = ctx.createLinearGradient(Math.cos(start) * r, Math.sin(start) * r,
        Math.cos(angle) * r, Math.sin(angle) * r);
      ink.addColorStop(0, '#55008000');
      ink.addColorStop(.68, '#ac206d76');
      ink.addColorStop(1, i === 3 ? '#fff6ef' : '#c86aff');
      ctx.strokeStyle = ink;
      ctx.lineWidth = i === 2 ? 9 : 1 + hash(i) * 2;
      ctx.beginPath();
      ctx.arc(0, 0, r, start, angle);
      ctx.stroke();
    }
    glow(ctx, Math.cos(angle) * 126, Math.sin(angle) * 126, 70, '#ad3dff', .76);
    ctx.restore();
  }

  function drawSmudges(ctx, g, cx) {
    for (const f of g.f) {
      if (f.state === 'orbCombo' && f.moveId === 'orbStrike') cartwheelArc(ctx, f, cx);
    }
    const atlas = g.cfg.tex && spriteAtlas('hope');
    for (const e of g.fx) {
      if (e.type !== 'slipTrail') continue;
      const k = e.t / e.life, x = e.x - cx, y = FLOOR + e.y;
      const aerial = e.moveId === 'orbStrike';
      ctx.save();
      ctx.globalAlpha *= (1 - k) ** 2;
      if (atlas) {
        // Use the recorded pose, even after the fighter has changed moves.
        const key = spriteKey({...e, ch: 'hope', move: MOVES[e.moveId]});
        const frame = atlas.frames[key];
        if (frame) {
          const scale = spriteScale(atlas, key);
          ctx.save();
          ctx.translate(x + e.dir * k * 38, y);
          ctx.scale(e.face * scale, scale);
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha *= .53;
          drawPage(ctx, framePage(atlas, 0, frame), ...frame.slice(0, 4), -frame[4], -frame[5], frame[2], frame[3]);
          ctx.restore();
        }
      }
      const cy = y - (e.smudge ? 125 : 90);
      glow(ctx, x, cy, 105, aerial ? '#9024d7' : '#ea1234', .55);
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 9; i++) {
        const seed = e.mt * 10 + i, dy = (hash(seed) - .5) * 137;
        const length = 70 + hash(seed + 19) * 122 + 25 * k;
        const sy = cy + dy;
        const ink = ctx.createLinearGradient(x, sy, x + e.dir * length, sy);
        ink.addColorStop(0, aerial ? '#d23cff' : '#ff253b');
        ink.addColorStop(.55, '#ac052a97');
        ink.addColorStop(1, '#73011900');
        streak(ctx, x, sy, e.dir * length, dy * .24, i % 3 ? 5 : 18, -dy * .23, ink);
        streak(ctx, x, sy, e.dir * length * .66, dy * .14, 1.6, -dy * .09, '#ffad9788');
      }
      if (!e.smudge) {
        for (const side of [-1, 1]) {
          streak(ctx, x, y - 3, side * (45 + k * 48), -k * 20, 8, 2, '#c6897288');
        }
      }
      ctx.restore();
    }
  }

  function drawFx(ctx, g, cx, reducedMotion = false) {
    const hopeAtlas = g.cfg.tex && spriteAtlas('hope');
    const mortisAtlas = g.cfg.tex && spriteAtlas('mortis');
    drawMortisEffects(ctx, g, cx, mortisAtlas);
    const arghalArt = drawArghalFront(ctx, g, cx);
    drawDestinyFront(ctx, g, cx);
    drawHuiFront(ctx, g, cx, reducedMotion);
    for (const f of g.f) {
      if (f.state === 'attack' && f.move && f.move.beam) drawBeam(ctx, f, cx, g.cfg.tex);
      if (hopeAtlas) drawHopeCast(ctx, f, cx, hopeAtlas, g.cfg.blood);
    }
    for (const p of g.proj) {
      if (arghalArt && ARGHAL_PROJ.has(p.kind)) continue;
      if (DESTINY_PROJ.has(p.kind)) continue;     // drawn by destinyFx
      if (HUI_PROJ.has(p.kind)) continue;         // drawn by huiFx
      if (p.kind === 'fireBlast') continue;        // its area is shown by the explosion effect
      if (p.kind === 'raiseBats' || hopeAtlas && (p.kind === 'silverBullet' || p.kind === 'bloodSpit')) {
        drawProj(ctx, p, cx, hopeAtlas, g.cfg.blood);
      } else {
        const x = p.x - cx, y = p.remote || p.kind === 'wave' ? FLOOR : FLOOR + p.y;
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(FIGHTER_SCALE, FIGHTER_SCALE);
        ctx.translate(-x, -y);
        drawProj(ctx, p, cx);
        ctx.restore();
      }
    }
    for (const e of g.fx) {
      const k = e.t / e.life, x = e.x - cx, y = FLOOR + e.y;
      if (e.type === 'orbLanding') {
        landing(ctx, e, x, y);
      } else if (e.type === 'hit') {
        if (e.style) {
          hopeImpact(ctx, e, x, y);
          if (e.style === 'bloodSpit' && hopeAtlas && g.cfg.blood && e.t < 12) {
            // Fan out from the contact point using the broken jet's ragged end.
            ctx.save();
            ctx.translate(x, y);
            ctx.scale(e.dir, 1);
            ctx.globalAlpha *= 1 - e.t / 12;
            for (const a of [-.82, -.18, .54]) {
              ctx.save();
              ctx.rotate(a);
              drawAtlasFx(ctx, hopeAtlas, 'jet-break', 0, 0, -1, .1 + e.t * .032);
              ctx.restore();
            }
            ctx.restore();
          }
          continue;
        }
        // A matching fire impact supplies its own core and radial sparks.
        if (arghalArt && g.fx.some(b => b.type === 'fireBurst' && b.seed === e.seed && b.x === e.x && b.y === e.y)) continue;
        const n = e.big ? 11 : 7, r0 = (e.big ? 16 : 10) + k * (e.big ? 62 : 38);
        ctx.strokeStyle = e.big ? '#ffe9a8' : '#ffffff'; ctx.lineWidth = (e.big ? 5 : 3.5) * (1 - k); ctx.lineCap = 'round';
        for (let j = 0; j < n; j++) {
          const a = j / n * Math.PI * 2 + e.seed;
          ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * r0 * 0.5, y + Math.sin(a) * r0 * 0.5);
          ctx.lineTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0); ctx.stroke();
        }
        if (e.t < 4) { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, (e.big ? 26 : 16) * (1 - e.t / 4), 0, Math.PI * 2); ctx.fill(); }
      } else if (e.type === 'blood') {
        if (!g.cfg.blood) continue;
        if (e.spray) { spray(ctx, e, x, y); continue; }
        ctx.fillStyle = 'rgba(190,24,34,' + Math.min(1, 1.6 * (1 - k)) + ')';
        for (let j = 0; j < e.n; j++) {
          const vx = e.dir * (1.5 + hash(e.seed + j) * 6) + (hash(e.seed + j * 3) - 0.5) * 3, vy = -2 - hash(e.seed + j * 5) * 7;
          const py = Math.min(FLOOR + 6 + (j % 4) * 5, y + vy * e.t + 0.3 * e.t * e.t), r = 2 + hash(e.seed + j * 9) * 2.5;
          ctx.beginPath(); ctx.arc(x + vx * Math.min(e.t, 26), py, r, 0, Math.PI * 2); ctx.fill();
        }
      } else if (e.type === 'block') {
        ctx.strokeStyle = 'rgba(170,220,255,' + (1 - k) + ')'; ctx.lineWidth = 4 * (1 - k) + 1;
        ctx.beginPath(); ctx.arc(x, y, 10 + k * 30, 0, Math.PI * 2); ctx.stroke();
      } else if (e.type === 'flashring') {
        ctx.strokeStyle = e.col; ctx.globalAlpha = 1 - k; ctx.lineWidth = 6 * (1 - k) + 1;
        ctx.beginPath(); ctx.ellipse(x, y, 12 + k * 40, 30 + k * 90, 0, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1;
      } else if (e.type === 'puff') {
        ctx.fillStyle = e.col; ctx.globalAlpha = 0.5 * (1 - k);
        ctx.beginPath(); ctx.arc(x, y - k * 18, 10 + k * 16, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
      } else if (e.type === 'rushSmoke' && !mortisAtlas) {
        const floating = e.y < -10;
        const radius = 15 + 23 * k + (floating ? 6 : 0);
        const drift = floating ? (hash(e.seed) - 0.5) * 22 : 0;
        for (const offset of [-1, 0, 1]) {
          const px = x - e.dir * k * 16 + offset * radius * 0.6;
          const py = y - radius - (15 + drift) * k + Math.abs(offset) * 7;
          const haze = ctx.createRadialGradient(px, py, radius * 0.12, px, py, radius);
          haze.addColorStop(0, `rgba(152,183,104,${0.44 * (1 - k)})`);
          haze.addColorStop(1, 'rgba(81,113,62,0)');
          ctx.fillStyle = haze;
          ctx.fillRect(px - radius, py - radius, radius * 2, radius * 2);
        }
      } else if (e.type === 'bubble') {
        ctx.strokeStyle = 'rgba(160,235,90,' + (1 - k) + ')'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(x, y - k * 26, 3 + k * 3, 0, Math.PI * 2); ctx.stroke();
      } else if (e.type === 'dust') {
        ctx.fillStyle = 'rgba(210,190,200,' + 0.35 * (1 - k) + ')';
        for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(x + s * (20 + k * 46), y - 4 - k * 8, 16 + k * 10, 7 + k * 4, 0, 0, Math.PI * 2); ctx.fill(); }
      } else if (e.type === 'label') {
        ctx.globalAlpha = Math.min(1, 3 * (1 - k));
        text(ctx, e.str, x, y - k * 30, 20, '#fff3d6', 'center', 5);
        ctx.globalAlpha = 1;
      }
    }
  }

  const api = { drawFx, drawBiteSprays, drawSmudges, drawMortisTrails };
  if (isNode) module.exports = api;
  else (globalThis.WorldBelow ??= {}).effects = api;
})();
