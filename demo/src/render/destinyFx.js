// Destiny's pink energy. The reviewed effect layers (Knee Jump ripple and body flow,
// Spiral Kick tornado, Head Dive cone, Energy Clap palm charge, the Orb combo streaks
// and the victory stomp and rings) are atlas cels with tick timelines packed by
// tools/pack_destiny.py. They are drawn with the fighter from simulation ticks, behind
// or in front of her as reviewed. The Energy Clap rings travel with the projectile and
// are drawn from the sizes, speeds and palette in her reviewed blast manifest
// (art/combat-preview/destiny/energy-clap/effect/blast.json). Display only: nothing
// here changes the simulation.
(() => {
  'use strict';

  const isNode = typeof module === 'object' && module.exports;
  const { drawPage } = isNode ? require('./artSet.js') : globalThis.WorldBelow.artSet;
  const { FLOOR, FIGHTER_SCALE } = isNode ? require('../world.js') : globalThis.WorldBelow.world;
  const { spriteAtlas, framePage } = isNode ? require('./fighters.js') : globalThis.WorldBelow.fighterRender;

  // Source pixels on her 640 px cels per move unit (the atlas scale in tools/pack_destiny.py).
  const SOURCE_SCALE = 1.3 / 0.62;
  const PALETTE = { glow: '#ff109a', tube: '#ff31ad', highlight: '#ffdcf4' };
  const RELEASE_TICK = 16;
  // From blast.json: release tick, life, lead ahead of the palm, vertical offset, speed,
  // ring radius and tube radius (source px), and brightness. The first ring is the
  // projectile itself; the other two follow it and fade.
  const RINGS = [
    { tick: 16, life: 18, lead: 36, offsetY: 1, speed: 25, radius: 36, tube: 9, brightness: 1 },
    { tick: 20, life: 14, lead: 31, offsetY: -5, speed: 23, radius: 28, tube: 8, brightness: 0.86 },
    { tick: 23, life: 11, lead: 25, offsetY: 5, speed: 22, radius: 22, tube: 7, brightness: 0.71 },
  ];
  const PROJECTILES = new Set(['energyRing']);

  function frameAt(frames, tick) {
    if (!frames || tick < 0) return undefined;
    for (const frame of frames) {
      if (tick < frame.ticks) return frame.key;
      tick -= frame.ticks;
    }
    return undefined;
  }

  // The effect timeline and its tick for what the fighter is doing, or null.
  function effectFor(f, effects) {
    if (!effects) return null;
    if (f.state === 'win') return effects.win && { layers: effects.win, tick: f.animTicks };
    if (f.state === 'orbCombo' && f.moveId === 'destinyOrbCombo') return { layers: effects.destinyOrbCombo, tick: f.mt };
    if (f.state === 'attack' && f.move?.special && effects[f.moveId]) return { layers: effects[f.moveId], tick: f.mt };
    return null;
  }

  // The layer cel to draw for a fighter, as [frame key] or null. Exported for tests.
  function effectKey(f, effects, layer) {
    const active = effectFor(f, effects);
    return active ? frameAt(active.layers[layer], active.tick) ?? null : null;
  }

  function drawLayer(ctx, f, cx, atlas, layer) {
    const key = effectKey(f, atlas.effects, layer);
    const frame = key && atlas.frames[key];
    if (!frame) return;
    ctx.save();
    ctx.translate(f.x - cx, FLOOR + f.y);
    const k = FIGHTER_SCALE / atlas.scale;
    ctx.scale(f.face * k, k);
    drawPage(ctx, framePage(atlas, 0, frame), frame[0], frame[1], frame[2], frame[3], -frame[4], -frame[5], frame[2], frame[3]);
    ctx.restore();
  }

  // Where each ring is, relative to the projectile (which is the first ring), in
  // world px, with its radius, tube and opacity. Exported for tests.
  function ringLayout(age) {
    const k = FIGHTER_SCALE / SOURCE_SCALE, first = RINGS[0];
    const lead = first.lead + first.speed * age;
    const out = [];
    for (const ring of RINGS) {
      const own = age - (ring.tick - RELEASE_TICK);
      if (own < 0) continue;
      const fade = ring === first ? Math.min(1, (own + 1) / 2) : Math.max(0, 1 - own / ring.life);
      if (fade <= 0) continue;
      const grow = 1 + 0.045 * Math.min(own, 14);
      out.push({ dx: (ring.lead + ring.speed * own - lead) * k, dy: ring.offsetY * k,
        radius: ring.radius * grow * k, tube: ring.tube * k, alpha: ring.brightness * fade });
    }
    return out;
  }

  // A hollow ring seen side-on, with a soft glow, a hot tube and a pale core, and
  // short speed lines trailing it.
  function drawRing(ctx, x, y, d, { radius, tube, alpha }) {
    const rx = radius * 0.5, ry = radius;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.min(1, alpha);
    for (const [colour, width, opacity] of [[PALETTE.glow, tube * 2.8, 0.35], [PALETTE.tube, tube * 1.4, 0.9], [PALETTE.highlight, tube * 0.45, 0.9]]) {
      ctx.globalAlpha = Math.min(1, alpha * opacity);
      ctx.strokeStyle = colour;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = Math.min(1, alpha * 0.6);
    ctx.strokeStyle = PALETTE.tube;
    ctx.lineWidth = Math.max(1, tube * 0.3);
    ctx.lineCap = 'round';
    for (const [dy, length] of [[-0.6, 0.9], [0, 1.3], [0.6, 0.8]]) {
      ctx.beginPath();
      ctx.moveTo(x - d * (rx + tube), y + dy * ry);
      ctx.lineTo(x - d * (rx + tube + length * radius), y + dy * ry);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawProjectile(ctx, p, cx) {
    const d = p.dir ?? (Math.sign(p.vx) || 1);
    for (const ring of ringLayout(p.age)) drawRing(ctx, p.x - cx + d * ring.dx, FLOOR + p.y + ring.dy, d, ring);
  }

  // After a hit or block the projectile is gone, but its rings carry on through the
  // opponent and fade, so a point-blank clap still shows its release. `e.age` is the
  // projectile's age at impact. Exported for tests.
  function impactRings(e) {
    const k = FIGHTER_SCALE / SOURCE_SCALE, age = e.age + e.t, fade = 1 - e.t / e.life;
    return ringLayout(age).map((ring, i) => ({ ...ring,
      dx: ring.dx + RINGS[0].speed * e.t * k,
      alpha: i === 0 ? ring.alpha * fade : ring.alpha }));
  }

  // Before the fighters: the layers reviewed behind her.
  function drawDestinyBack(ctx, g, cx) {
    const atlas = g.cfg.tex && spriteAtlas('destiny');
    if (!atlas) return;
    for (const f of g.f) if (f.ch === 'destiny') drawLayer(ctx, f, cx, atlas, 'back');
  }
  // With the other effects, in front of the fighters. The rings need no art, so they
  // are drawn with or without textures.
  function drawDestinyFront(ctx, g, cx) {
    const atlas = g.cfg.tex && spriteAtlas('destiny');
    if (atlas) for (const f of g.f) if (f.ch === 'destiny') drawLayer(ctx, f, cx, atlas, 'front');
    for (const p of g.proj) if (PROJECTILES.has(p.kind)) drawProjectile(ctx, p, cx);
    for (const e of g.fx) {
      if (e.type !== 'energyRings') continue;
      for (const ring of impactRings(e)) drawRing(ctx, e.x - cx + e.dir * ring.dx, FLOOR + e.y + ring.dy, e.dir, ring);
    }
  }

  const api = { PROJECTILES, RINGS, effectKey, ringLayout, impactRings, drawDestinyBack, drawDestinyFront };
  if (isNode) module.exports = api;
  else (globalThis.WorldBelow ??= {}).destinyFx = api;
})();
