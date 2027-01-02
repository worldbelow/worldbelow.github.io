(() => {
  'use strict';

  const isNode = typeof module === 'object' && module.exports;
  const { W, H, FLOOR, INTRO, hash } = isNode ? require('../world.js') : globalThis.WorldBelow.world;
  const { CHARS } = isNode ? require('../data/fighters.js') : globalThis.WorldBelow.fighters;
  const { STAGES } = isNode ? require('../data/stages.js') : globalThis.WorldBelow.stages;
  const { hurtBox, hitBox, projBox } = isNode ? require('../engine/combat.js') : globalThis.WorldBelow.combat;
  const { spriteAtlas = () => null } = isNode ? require('./fighters.js') : (globalThis.WorldBelow.fighterRender ?? {});

  const { drawTraitBar, drawCallout } = isNode ? require('./traitBar.js') : globalThis.WorldBelow.traitBar;
  const { victoryShot = () => null } = isNode ? require('./victoryCamera.js') : (globalThis.WorldBelow.victoryCamera ?? {});

  const OUTLINE = '#0d0b14';
  // Palette shared with the title and character-select screens (src/screens/screens.css).
  const UI = {
    brass: '#735539', brassHi: '#d89452', gold: '#ffdaac', ink: '#110d1b', inkWarm: '#412321',
    muted: '#af9eab', label: '#c79773', p: ['#4edfff', '#ffc078']
  };
  const healthDisplay = new WeakMap();
  let FONT = '"Cinzel", Georgia, serif';
  function setFont(name) { FONT = name; }

  function text(ctx, str, x, y, size, fill, align, stroke, spacing = 0) {
    ctx.font = '700 ' + size + 'px ' + FONT; ctx.textAlign = align || 'left'; ctx.textBaseline = 'alphabetic';
    if ('letterSpacing' in ctx) ctx.letterSpacing = spacing + 'px';
    if (stroke !== 0) { ctx.lineJoin = 'round'; ctx.lineWidth = stroke || Math.max(3, size / 7); ctx.strokeStyle = OUTLINE; ctx.strokeText(str, x, y); }
    ctx.fillStyle = fill; ctx.fillText(str, x, y);
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
  }
  // The title menu's shape: top-left and bottom-right corners cut. `mirror`
  // flips which corners are cut, so the two players' frames are symmetrical.
  function cutPath(ctx, x, y, w, h, c, mirror) {
    ctx.beginPath();
    if (!mirror) {
      ctx.moveTo(x + c, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + h - c);
      ctx.lineTo(x + w - c, y + h); ctx.lineTo(x, y + h); ctx.lineTo(x, y + c);
    } else {
      ctx.moveTo(x, y); ctx.lineTo(x + w - c, y); ctx.lineTo(x + w, y + c);
      ctx.lineTo(x + w, y + h); ctx.lineTo(x + c, y + h); ctx.lineTo(x, y + h - c);
    }
    ctx.closePath();
  }
  // Brass-rimmed dark frame; returns nothing, leaves no clip.
  function frame(ctx, x, y, w, h, c, mirror, rim = UI.brass, fill = UI.ink) {
    cutPath(ctx, x - 2, y - 2, w + 4, h + 4, c + 1, mirror); ctx.fillStyle = OUTLINE; ctx.fill();
    cutPath(ctx, x - 1, y - 1, w + 2, h + 2, c, mirror); ctx.fillStyle = rim; ctx.fill();
    cutPath(ctx, x, y, w, h, c, mirror); ctx.fillStyle = fill; ctx.fill();
  }
  // A fill growing from one end of a frame's interior, clipped to its shape.
  function meter(ctx, x, y, w, h, c, mirror, share, fromRight, paint) {
    const fw = w * Math.max(0, Math.min(1, share));
    if (fw <= 0) return;
    ctx.save(); cutPath(ctx, x, y, w, h, c, mirror); ctx.clip();
    paint(fromRight ? x + w - fw : x, fw);
    ctx.restore();
  }
  function diamond(ctx, x, y, r, fill, rim) {
    ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y); ctx.closePath();
    if (rim) { ctx.lineWidth = 1.5; ctx.strokeStyle = rim; ctx.stroke(); }
    ctx.fillStyle = fill; ctx.fill();
  }
  function fadeLine(ctx, x0, x1, y, color) {
    const gr = ctx.createLinearGradient(x0, 0, x1, 0);
    gr.addColorStop(0, color); gr.addColorStop(1, 'rgba(184,126,74,0)');
    ctx.fillStyle = gr; ctx.fillRect(Math.min(x0, x1), y, Math.abs(x1 - x0), 1);
  }

  // Square HUD windows measured in source widths. Negative tops leave clear
  // space above the crown. The canvas clips that padding without stretching.
  const AVATAR_CROP = {
    // Named in full, not joined from its parts: the demo build renames this picture.
    hope: { cx: 0.42, top: 0.005, side: 0.71, src: 'assets/ui/vs/portraits/hope.webp' },
    arghal: { cx: 0.40, top: -0.075, side: 0.72, src: 'assets/ui/portraits/arghal.webp' },
    destiny: { cx: 0.43, top: 0.018, side: 0.69, src: 'assets/ui/portraits/destiny.png' },
    mortis: { cx: 0.415, top: -0.14, side: 0.74, src: 'assets/ui/portraits/mortis.png' },
    hui: { cx: 0.495, top: -0.105, side: 0.68 },
    ergo: { cx: 0.50, top: -0.06, side: 0.60 },
    forge: { cx: 0.50, top: -0.04, side: 0.65 },
    george: { cx: 0.46, top: -0.075, side: 0.66 },
    guardian: { cx: 0.42, top: -0.06, side: 0.64 },
    'jean-paul': { cx: 0.50, top: -0.095, side: 0.63 },
    keeper: { cx: 0.46, top: -0.04, side: 0.65 },
    'mara-voss': { cx: 0.47, top: -0.04, side: 0.65 },
    stinger: { cx: 0.49, top: -0.05, side: 0.61 },
    thorg: { cx: 0.545, top: -0.11, side: 0.79 },
    veronica: { cx: 0.48, top: -0.045, side: 0.68 }
  };
  // Enlarge every face about the window centre, then lift it. The lift is a
  // fraction of the frame, 4 of its 46 game pixels. The tallest hair runs
  // behind the top bevel by design.
  const AVATAR_ZOOM = 1.155, AVATAR_LIFT = 4 / 46;
  const avatars = {};
  function avatarFor(ch) {
    if (typeof Image === 'undefined') return null;
    if (!(ch in avatars)) {
      avatars[ch] = null;
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas'); c.width = c.height = 128;
        const x = c.getContext('2d');
        x.imageSmoothingQuality = 'high';
        const crop = AVATAR_CROP[ch] ?? AVATAR_CROP.hope;
        const cx = crop.cx, side = crop.side / AVATAR_ZOOM;
        const top = crop.top + (crop.side - side) / 2 + AVATAR_LIFT * side;
        const w = img.naturalWidth;
        x.drawImage(img, (cx - side / 2) * w, top * w, side * w, side * w, 0, 0, 128, 128);
        // Depth: fade the lower part of the portrait into transparency.
        x.globalCompositeOperation = 'destination-in';
        const fade = x.createLinearGradient(0, 0, 0, 128);
        fade.addColorStop(0, 'rgba(0,0,0,1)'); fade.addColorStop(0.8, 'rgba(0,0,0,1)'); fade.addColorStop(1, 'rgba(0,0,0,0.45)');
        x.fillStyle = fade; x.fillRect(0, 0, 128, 128);
        avatars[ch] = c;
      };
      const folder = AVATAR_CROP[ch] ? 'assets/ui/vs/portraits/' : 'assets/ui/portraits/';
      img.src = AVATAR_CROP[ch]?.src ?? folder + ch + '.png';
    }
    return avatars[ch];
  }
  // The painted vault supplies its own bevel. Only the fallback needs a frame.
  function drawAvatar(ctx, ch, x, y, size, slot, vault) {
    const mirror = !!slot;
    const art = avatarFor(ch);
    // All HUD sources face left, including the standalone combat previews.
    const flip = slot === 0;
    if (!vault) {
      const rim = ctx.createLinearGradient(0, y - 3, 0, y + size + 3);
      rim.addColorStop(0, '#ffe2ac');
      rim.addColorStop(0.32, '#a46338');
      rim.addColorStop(0.7, '#543028');
      rim.addColorStop(1, '#e6a460');
      frame(ctx, x - 2, y - 2, size + 4, size + 4, 9, mirror, rim);
    }
    const backing = ctx.createLinearGradient(0, y, 0, y + size);
    backing.addColorStop(0, '#51326a');
    backing.addColorStop(1, UI.ink);
    if (vault) {
      // Bleed one game pixel beneath the metal to avoid filtering seams.
      ctx.fillStyle = backing;
      ctx.fillRect(x - 1, y - 1, size + 2, size + 2);
    } else {
      frame(ctx, x, y, size, size, 7, mirror, UI.brass, backing);
    }
    if (art) {
      ctx.save();
      if (!vault) { cutPath(ctx, x, y, size, size, 7, mirror); ctx.clip(); }
      ctx.translate(flip ? x + size : x, y); ctx.scale(flip ? -1 : 1, 1);
      ctx.drawImage(art, 0, 0, size, size);
      ctx.restore();
    }
    if (vault) return;
    ctx.fillStyle = UI.p[slot];
    ctx.fillRect(x + 10, y + size + 2, size - 20, 1.5);
    diamond(ctx, x + size / 2, y + size + 3, 3, UI.p[slot], OUTLINE);
  }

  // The WB emblem from the title and select screens (cropped from
  // assets/ui/select/selection-ui.png into assets/ui/wb-emblem.png).
  let emblem = null;
  if (typeof Image !== 'undefined') { emblem = new Image(); emblem.src = 'assets/ui/wb-emblem.png'; }
  const emblemReady = () => emblem?.complete && emblem.naturalWidth > 0;
  function drawEmblem(ctx, x, y, size, alpha, glow = 0) {
    if (!emblemReady() || alpha <= 0) return;
    ctx.save(); ctx.globalAlpha = alpha;
    if (glow) { ctx.shadowColor = '#f0a060'; ctx.shadowBlur = glow; }
    const h = size * emblem.naturalHeight / emblem.naturalWidth;
    ctx.drawImage(emblem, x - size / 2, y - h / 2, size, h);
    ctx.restore();
  }

  const announcementArtwork = {};
  if (typeof Image !== 'undefined') {
    const paths = {
      round: 'assets/ui/hud/round-plaque.webp',
      fight: 'assets/ui/hud/fight-cue.webp',
      knockout: 'assets/ui/hud/knockout-cue.webp',
      timeUp: 'assets/ui/hud/time-out-cue.webp',
      draw: 'assets/ui/hud/draw-cue.webp',
      flawless: 'assets/ui/hud/flawless-victory.webp',
      matchVictory: 'assets/ui/hud/match-victory-crest.webp'
    };
    for (const [cue, path] of Object.entries(paths)) {
      const image = new Image();
      image.src = path;
      announcementArtwork[cue] = image;
    }
  }
  const imageReady = image => image?.complete && image.naturalWidth > 0;

  function drawCue(ctx, artwork, y, width) {
    const height = width * artwork.naturalHeight / artwork.naturalWidth;
    ctx.drawImage(artwork, (W - width) / 2, y - height / 2, width, height);
  }

  function drawBronzeTitle(ctx, label, baseline = 212, baseSize = 76, maxWidth = W * 0.76) {
    const x = W / 2;
    ctx.save();
    ctx.font = '700 ' + baseSize + 'px ' + FONT;
    if ('letterSpacing' in ctx) ctx.letterSpacing = '2px';
    const size = baseSize * Math.min(1, maxWidth / ctx.measureText(label).width);
    ctx.font = '700 ' + size + 'px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.lineJoin = 'bevel';
    const top = baseline - size * 0.72;
    const bevel = ctx.createLinearGradient(0, top, 0, baseline);
    bevel.addColorStop(0, '#fff2c1');
    bevel.addColorStop(0.18, '#ffda92');
    bevel.addColorStop(0.45, '#9e5027');
    bevel.addColorStop(0.82, '#f3b15f');
    bevel.addColorStop(1, '#8c4728');
    const face = ctx.createLinearGradient(0, top, 0, baseline);
    face.addColorStop(0, '#ffe6a5');
    face.addColorStop(0.28, '#ffcb80');
    face.addColorStop(0.75, '#da8c46');
    face.addColorStop(1, '#ffcd86');
    const bevelScale = size / 76;
    ctx.lineWidth = 10 * bevelScale;
    ctx.strokeStyle = OUTLINE;
    ctx.strokeText(label, x, baseline + 4 * bevelScale, maxWidth);
    ctx.lineWidth = 2 * bevelScale;
    ctx.strokeStyle = bevel;
    ctx.strokeText(label, x, baseline, maxWidth);
    ctx.fillStyle = face;
    ctx.fillText(label, x, baseline, maxWidth);
    ctx.restore();
  }

  function drawMatchVictory(ctx, name, artwork, ending, pt) {
    const width = 352, y = 6;
    const ready = imageReady(artwork);
    const height = ready ? width * artwork.naturalHeight / artwork.naturalWidth : 130;
    ending?.crestBack?.(ctx, artwork, pt, (W - width) / 2, y, width, height);
    if (ready) ctx.drawImage(artwork, (W - width) / 2, y, width, height);
    drawEmblem(ctx, W / 2, y + height * 0.265, 59, ctx.globalAlpha ?? 1);
    // Register both lines in the flat inset between the emblem tip and lower trim.
    drawBronzeTitle(ctx, name, y + height * 0.72, 34, width * 0.76);
    drawBronzeTitle(ctx, 'IS VICTORIOUS', y + height * 0.855, 15, width * 0.68);
    ending?.crestFront?.(ctx, artwork, pt, (W - width) / 2, y, width, height);
  }

  function drawRoundPlaque(ctx, g, artwork) {
    const width = 260, height = width * artwork.naturalHeight / artwork.naturalWidth;
    const x = W / 2, y = 106 + 14 * (1 - Math.min(1, g.pt / 14));
    const alpha = Math.min(1, g.pt / 9);
    const baseline = y + height * 0.82;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.drawImage(artwork, x - width / 2, y, width, height);
    drawEmblem(ctx, x, y + height * 0.30, width * 0.235, alpha);
    const gold = ctx.createLinearGradient(0, baseline - 32, 0, baseline);
    gold.addColorStop(0, '#fff1cd');
    gold.addColorStop(0.55, '#ffd393');
    gold.addColorStop(1, '#d99048');
    text(ctx, g.msg, x, baseline, 33, gold, 'center', 4, 2);
    ctx.restore();
  }

  // Source coordinates in the vault concept, registered by tools/pack_vault_hud.py.
  const VAULT_SCALE = 940 / 2122;
  const vaultX = x => 10 + (x - 16) * VAULT_SCALE;
  const vaultY = y => (y - 200) * VAULT_SCALE;
  const vaultRect = (x, y, w, h) => [vaultX(x), vaultY(y), w * VAULT_SCALE, h * VAULT_SCALE];
  const layouts = [
    { life: [34, 30, 372, 20], orb: [42, 57, 356, 4], avatar: [29, 69, 44] },
    { life: [554, 30, 372, 20], orb: [562, 57, 356, 4], avatar: [887, 69, 44] }
  ];
  const vaultLayouts = [
    {
      life: vaultRect(102, 307, 854, 41), orb: vaultRect(109, 355, 813, 17),
      avatar: vaultRect(87, 379, 104, 104)
    },
    {
      life: vaultRect(1197, 307, 858, 41), orb: vaultRect(1234, 355, 816, 17),
      avatar: vaultRect(1963, 379, 104, 104)
    }
  ];
  // Keep a visible strip of the dark backing between the fill and the painted
  // bevels. The Orb well narrows more sharply at the timer-facing end.
  const vaultLifeInset = [9 * VAULT_SCALE, 3 * VAULT_SCALE];
  const vaultOrbInset = [21 * VAULT_SCALE, 4 * VAULT_SCALE];
  const vaultRoundSlots = [[940], [956, 923], [961, 934, 907]];
  let vaultArtwork = null;
  if (typeof Image !== 'undefined') {
    vaultArtwork = new Image();
    vaultArtwork.src = 'assets/ui/hud/vault-frame.webp';
  }

  // Bake each seamless strip once. Two currents at different speeds keep the
  // highlights moving relative to the darker shapes without per-frame pixel work.
  const flows = {};
  function flowStrip(blood) {
    const strip = document.createElement('canvas');
    const width = 1024, height = 40;
    strip.width = width * 2;
    strip.height = height;
    const ctx = strip.getContext('2d');
    const pixels = ctx.createImageData(width, height);
    const tau = 2 * Math.PI;
    for (let y = 0; y < height; y++) {
      const v = y / height;
      const shade = 0.68 + 0.32 * Math.sin(Math.PI * (v + 0.08));
      for (let x = 0; x < width; x++) {
        const u = tau * x / width;
        const ripple = Math.sin(11 * u + 5 * v) + 0.4 * Math.sin(23 * u - 7 * v);
        const p = 5 * v + ripple + 0.23 * Math.sin(51 * u + 9 * v);
        const offset = (y * width + x) * 4;
        let r, g, b;
        if (blood) {
          // Stretched eddies with narrow reflections along the rolling crests.
          const wave = 9 * v + 1.7 * Math.sin(6 * u + p) + 0.45 * ripple;
          const body = 0.5 + 0.5 * Math.sin(wave);
          const glint = Math.pow(body, 18) * (0.55 + 0.45 * Math.cos(13 * u + p));
          r = 82 + 136 * body + 65 * glint;
          g = 3 + 12 * body + 83 * glint;
          b = 13 + 9 * body + 55 * glint;
        } else {
          // Warp a periodic cell grid. Close pairs of distances trace the
          // white-hot branching seams between the molten orange cells.
          const a = x / 32 + 0.38 * Math.sin(p) + 0.09 * Math.sin(37 * u + p * 2);
          const d = y / 32 + 0.36 * ripple + 0.12 * Math.sin(42 * u + p);
          let near = Infinity, next = Infinity;
          for (let j = Math.floor(d) - 1; j <= Math.floor(d) + 1; j++) {
            for (let i = Math.floor(a) - 1; i <= Math.floor(a) + 1; i++) {
              const seed = (i & 31) + 32 * j;
              const dx = a - i - 0.15 - 0.7 * hash(seed);
              const dy = d - j - 0.15 - 0.7 * hash(seed + 311);
              const dist = dx * dx + dy * dy;
              if (dist < near) { next = near; near = dist; }
              else if (dist < next) next = dist;
            }
          }
          const heat = Math.exp(-6 * (next - near));
          r = 275 + 100 * heat;
          g = 115 + 33 * Math.sin(p + 7 * u) + 190 * heat;
          b = 4 + 246 * heat * heat;
        }
        pixels.data[offset] = r * shade;
        pixels.data[offset + 1] = g * shade;
        pixels.data[offset + 2] = b * shade;
        pixels.data[offset + 3] = 255;
      }
    }
    ctx.putImageData(pixels, 0, 0);
    ctx.putImageData(pixels, width, 0);
    return strip;
  }

  function drawFlow(ctx, blood, x, y, w, h, origin, mirror, tick) {
    if (typeof document === 'undefined') return;
    const strip = flows[blood] ??= flowStrip(blood);
    const time = tick * (blood ? 2.8 : 0.65);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.translate(origin, y);
    ctx.scale(mirror ? -1 : 1, 1);
    const offset = (time + (mirror ? 387 : 0)) % (strip.width / 2);
    ctx.drawImage(strip, offset, 0, 768, strip.height, 0, 0, 384, h);
    ctx.globalAlpha = blood ? 0.32 : 0.24;
    ctx.translate(0, h);
    ctx.scale(1, -1);
    ctx.drawImage(strip, (offset * 2 + 213) % (strip.width / 2), 0, 960, strip.height, 0, 0, 384, h);
    ctx.restore();
  }

  function drawMeters(ctx, f, i, layout, pulse, vault, tick, flowTick) {
    // Hold fresh damage for ten simulation ticks, then drain it over half a second.
    let trail = healthDisplay.get(f);
    if (!trail) {
      trail = { hp: 100, peak: 100, tick };
      healthDisplay.set(f, trail);
    }
    const left = Math.max(0, Math.min(1, (trail.tick + 40 - tick) / 30));
    const hpShow = trail.hp + (trail.peak - trail.hp) * left;
    if (f.hp !== trail.hp) {
      trail.peak = f.hp > trail.hp ? f.hp : hpShow;
      trail.hp = f.hp;
      trail.tick = tick;
    }
    const mirror = !!i, inward = !i;
    // Life bar: drains away from the centre of the screen.
    const { life: [lifeX, lifeY, lifeW, lifeH], orb: [orbX, orbY, orbW, orbH] } = layout;
    const [lifePadX, lifePadY] = vault ? vaultLifeInset : [0, 0];
    const [orbPadX, orbPadY] = vault ? vaultOrbInset : [0, 0];
    const x0 = lifeX + lifePadX, BY = lifeY + lifePadY, BW = lifeW - 2 * lifePadX, BH = lifeH - 2 * lifePadY;
    const ox = orbX + orbPadX, oy = orbY + orbPadY, ow = orbW - 2 * orbPadX, oh = orbH - 2 * orbPadY;
    const cut = vault ? 3 : 9;
    if (vault) {
      ctx.fillStyle = UI.ink;
      ctx.fillRect(lifeX - 1, lifeY - 1, lifeW + 2, lifeH + 2);
      ctx.fillRect(orbX - 1, orbY - 1, orbW + 2, orbH + 2);
    } else {
      frame(ctx, x0, BY, BW, BH, cut, mirror);
    }
    const origin = mirror ? x0 + BW : x0;
    if (hpShow > f.hp && trail.peak > f.hp) {
      meter(ctx, x0, BY, BW, BH, cut, mirror, hpShow / 100, inward, (x, w) => {
        ctx.fillStyle = '#ae0e26'; ctx.fillRect(x, BY, w, BH);
        drawFlow(ctx, true, x, BY, w, BH, origin, mirror, flowTick);
      });
    }
    meter(ctx, x0, BY, BW, BH, cut, mirror, f.hp / 100, inward, (x, w) => {
      const gr = ctx.createLinearGradient(0, BY, 0, BY + BH);
      if (f.poison > 0) { gr.addColorStop(0, '#d6f07a'); gr.addColorStop(1, '#5f8a1e'); }
      else {
        gr.addColorStop(0, '#ffdf56');
        gr.addColorStop(1, '#f27b03');
      }
      ctx.fillStyle = gr; ctx.fillRect(x, BY, w, BH);
      if (!f.poison) drawFlow(ctx, false, x, BY, w, BH, origin, mirror, flowTick);
      if (f.hp <= 25 && !f.poison) {
        ctx.fillStyle = 'rgba(255,51,0,' + (0.12 + pulse * 0.32) + ')';
        ctx.fillRect(x, BY, w, BH);
      }
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.fillRect(inward ? x : x + w - 1, BY, 1, BH);
    });
    // Orb meter: a long thin line under the life bar, no label. It fills toward
    // the centre and flashes when full. Fighters without an Orb keep a plain
    // player-colour accent here instead.
    const hasOrb = CHARS[f.ch].orbMove;
    if (hasOrb) {
      // Violet, segmented charge gauge: kept thin and
      // split into quarters, so the two never read as the same thing.
      const ready = f.orbEnergy >= 100;
      if (ready && !vault) { ctx.save(); ctx.shadowColor = '#b77cff'; ctx.shadowBlur = 5 + 13 * pulse; }
      if (!vault) frame(ctx, ox, oy, ow, oh, 2, mirror, ready ? '#c9a2ff' : '#4d3570', '#120c1f');
      if (ready && !vault) ctx.restore();
      meter(ctx, ox, oy, ow, oh, 2, mirror, f.orbEnergy / 100, inward, (x, w) => {
        if (ready) {
          const k = pulse;
          ctx.fillStyle = 'rgb(' + Math.round(200 + 55 * k) + ',' + Math.round(150 + 100 * k) + ',255)';
        } else {
          const gr = ctx.createLinearGradient(0, oy, 0, oy + oh);
          gr.addColorStop(0, '#d7b4ff'); gr.addColorStop(1, '#7b3fe0');
          ctx.fillStyle = gr;
        }
        ctx.fillRect(x, oy, w, oh);
      });
      ctx.fillStyle = '#0d0b14'; // notches between the four segments
      for (let q = 1; q < 4; q++) ctx.fillRect(Math.round(ox + ow * q / 4) - 1, oy, 2, oh);
    } else {
      const accentWidth = BW * 0.55 - 10;
      const ax = vault ? (i ? ox : ox + ow - accentWidth) : x0 + (i ? BW * 0.45 : 10);
      ctx.fillStyle = UI.p[i]; ctx.fillRect(ax, vault ? oy + (oh - 2) / 2 : BY + BH + 4, accentWidth, 2);
    }
  }

  function drawFightHud(ctx, g, artwork, reducedMotion) {
    const vault = artwork?.complete && artwork.naturalWidth === 2122 && artwork.naturalHeight === 368;
    const positions = vault ? vaultLayouts : layouts;
    const flowTick = reducedMotion ? 0 : g.stageTick;
    const pulse = 0.5 + 0.5 * Math.sin(flowTick * 0.12);
    g.f.forEach((f, i) => {
      drawMeters(ctx, f, i, positions[i], pulse, vault, g.stageTick, flowTick);
      const [x, y, size] = positions[i].avatar;
      drawAvatar(ctx, f.ch, x, y, size, i, vault);
    });
    if (vault) ctx.drawImage(artwork, 0, 0, 2122, 316, 10, 0, 940, 316 * VAULT_SCALE);

    g.f.forEach((f, i) => {
      const { life: [x0, by, bw, bh], avatar: [avx, avy, av] } = positions[i];
      const side = i ? 'right' : 'left';
      const nameGap = vault ? 18 : 9;
      const nx = i ? avx - nameGap : avx + av + nameGap, ny = avy + av / 2 + 6;
      const hasOrb = CHARS[f.ch].orbMove;
      const name = CHARS[f.ch].name.toUpperCase();
      text(ctx, name, nx, ny, 16, UI.p[i], side, 3.5, 1.5);
      const charged = hasOrb && f.orbEnergy >= 100;
      let nameW = 0;
      if (charged || f.poison > 0) {
        if ('letterSpacing' in ctx) ctx.letterSpacing = '1.5px';
        nameW = ctx.measureText(name)?.width ?? name.length * 12;
        if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
      }
      let poisonOffset = nameW + 10;
      if (charged) {
        const badge = 'ORB';
        ctx.font = '700 10px ' + FONT;
        const badgeW = (ctx.measureText(badge)?.width ?? 21) + 10, badgeH = 15;
        const badgeX = i ? nx - nameW - 10 - badgeW : nx + nameW + 10, badgeY = ny - 13;
        ctx.globalAlpha = 0.55 + 0.45 * pulse;
        ctx.lineWidth = 1; ctx.strokeStyle = '#c9a2ff'; ctx.fillStyle = 'rgba(18,12,31,0.85)';
        ctx.fillRect(badgeX, badgeY, badgeW, badgeH);
        ctx.strokeRect(badgeX + 0.5, badgeY + 0.5, badgeW - 1, badgeH - 1);
        text(ctx, badge, badgeX + badgeW / 2, badgeY + 11, 10, '#e6d4ff', 'center', 0, 0.5);
        ctx.globalAlpha = 1;
        poisonOffset += badgeW + 10;
      }
      if (f.poison > 0) {
        text(ctx, 'POISONED', nx + (i ? -poisonOffset : poisonOffset), ny - 1, 11, '#c5ee6a', side, 3, 2);
      }

      drawTraitBar(ctx, g, f, nx, ny + 4, { tick: g.stageTick, flowTick, still: reducedMotion, text });

      // One marker per round needed to win (Settings: rounds to win).
      for (let k = 0; k < g.cfg.winRounds; k++) {
        const won = k < f.wins;
        if (vault) {
          const slot = vaultRoundSlots[g.cfg.winRounds - 1][k];
          const x = vaultX(i ? 2154 - slot : slot);
          const size = 28 * VAULT_SCALE;
          ctx.drawImage(artwork, won ? 48 : 0, 320, 48, 48,
            x - size / 2, vaultY(395) - size / 2, size, size);
        } else {
          const dx = i ? x0 + 14 + k * 20 : x0 + bw - 14 - k * 20, dy = by + bh + 22;
          diamond(ctx, dx, dy, 6, won ? UI.gold : UI.ink, won ? UI.brassHi : UI.brass);
          if (won) {
            ctx.save();
            ctx.shadowColor = '#f0a060'; ctx.shadowBlur = 8;
            diamond(ctx, dx, dy, 2.8, '#fff3d6');
            ctx.restore();
          }
        }
      }

      // Below the combo counter, so both can show.
      drawCallout(ctx, g, f, i ? W - 40 : 40, avy + av + 116, { still: reducedMotion, text });

      const c = g.combo[i];
      if (c) {
        ctx.globalAlpha = Math.min(1, c.t / 20);
        const pop = c.t > 92 ? 1 + (c.t - 92) * 0.04 : 1;
        // Clear the bottom of the mount even at the largest combo scale.
        const comboY = avy + av + 56;
        text(ctx, c.hits + ' HITS', i ? W - 40 : 40, comboY, 38 * pop, UI.gold, side, 5, 1);
        text(ctx, c.dmg + '% DAMAGE', i ? W - 40 : 40, comboY + 24, 15, '#ffffff', side, 4, 2);
        ctx.globalAlpha = 1;
      }
    });
    const training = g.mode === 'dummy' || g.mode === 'blockdummy', untimed = training || !g.cfg.roundTime;
    if (g.orb?.phase !== 'panel') {
      const low = g.timer <= 10 && !untimed;
      const label = untimed ? '∞' : String(Math.max(0, g.timer)).padStart(2, '0');
      const stage = STAGES[g.cfg.stage].name.toUpperCase();
      if (vault) {
        text(ctx, label, W / 2, vaultY(361), 34, low ? '#ff9a62' : UI.gold, 'center', 4, 1);
        if (g.phase === 'fight') text(ctx, stage, W / 2, vaultY(462), 10, UI.label, 'center', 3, 3);
      } else {
        const tw = 74, th = 48, tx = W / 2 - tw / 2, ty = 22;
        frame(ctx, tx, ty, tw, th, 10, false, low ? '#d4471f' : UI.brassHi, UI.ink);
        cutPath(ctx, tx + 4, ty + 4, tw - 8, th - 8, 7, false);
        ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(216,148,82,0.45)'; ctx.stroke();
        text(ctx, label, W / 2, ty + 37, 34, low ? '#ff9a62' : UI.gold, 'center', 4, 1);
        const sy = ty + th + 16;
        text(ctx, stage, W / 2, sy, 10, UI.label, 'center', 3, 3);
        fadeLine(ctx, W / 2 - 66, W / 2 - 120, sy - 4, UI.brassHi);
        fadeLine(ctx, W / 2 + 66, W / 2 + 120, sy - 4, UI.brassHi);
      }
    }
  }

  // The endings load after this file in the browser.
  const endingFor = (g, ch) => (isNode ? require('./victoryEndings.js') : globalThis.WorldBelow.victoryEndings)?.endingFor(g, ch);
  // Redraw centred artwork on the open side of the closing shot.
  function beside(ctx, shot, y, scale) {
    ctx.translate(shot.titleX - W / 2 * scale, y);
    ctx.scale(scale, scale);
  }

  // rematchHint false: the web demo shows buttons (src/screens/result.js) in place of the line of keys.
  function drawHud(ctx, g, artwork = vaultArtwork, announcements = announcementArtwork, reducedMotion = false, rematchHint = true) {
    const result = g.phase === 'ko' && g.pt >= 70;
    // The match-deciding win moves the titles beside the winner (see victoryCamera.js).
    const shot = victoryShot(g, reducedMotion);
    if (shot) {
      if (shot.hud < 1) {
        ctx.save();
        ctx.translate(0, -230 * shot.hud);
        drawFightHud(ctx, g, artwork, reducedMotion);
        ctx.restore();
      }
    } else if (result || g.phase === 'over') {
      // Give the title its own space above the pose, even on bright stages.
      const shade = ctx.createLinearGradient(0, 0, 0, 145);
      shade.addColorStop(0, 'rgba(13,8,22,0.82)');
      shade.addColorStop(1, 'rgba(13,8,22,0)');
      ctx.fillStyle = shade;
      ctx.fillRect(0, 0, W, 145);
    } else {
      drawFightHud(ctx, g, artwork, reducedMotion);
    }
    if (g.msg && g.phase === 'intro' && g.pt < INTRO.fight && imageReady(announcements.round)) {
      drawRoundPlaque(ctx, g, announcements.round);
    } else if (g.msg && g.phase !== 'fight' && g.phase !== 'over') {
      const fight = g.phase === 'intro' && g.pt >= INTRO.fight, ko = g.phase === 'ko' && g.pt < 70;
      const knockout = ko && g.msg === 'Knockout!';
      const timeUp = ko && g.msg === 'TIME OUT';
      const local = g.phase === 'intro' ? (fight ? g.pt - INTRO.fight : g.pt) : (g.pt < 70 ? g.pt : g.pt - 70);
      const k = Math.min(1, local / 9);
      // Keep the round announcement readable while the plaque artwork loads.
      if (g.phase === 'intro' && !fight) {
        const fade = Math.min(1, g.pt / 12);
        const rise = (1 - Math.min(1, g.pt / 14)) * 18;
        drawEmblem(ctx, W / 2, 150 + rise, 104, 0.95 * fade, 18 + 10 * Math.sin(g.pt * 0.15));
      }
      ctx.save();
      if (shot && result) beside(ctx, shot, 165, 0.72);
      // Beside the winner the title clears for the crest instead of cutting to it.
      ctx.globalAlpha = shot && result ? k * Math.min(1, (200 - g.pt) / 12) : k;
      if (fight) {
        ctx.globalAlpha = Math.min(1, (INTRO.end - g.pt) / 8);
        // Leave room below the timer and above the tallest opening stance.
        const zoom = 1.1 - 0.1 * k;
        if (imageReady(announcements.fight)) drawCue(ctx, announcements.fight, 132, 310 * zoom);
        else text(ctx, g.msg, W / 2, 153, 56 * zoom, UI.gold, 'center', 5, 2);
      } else if (knockout && imageReady(announcements.knockout)) {
        ctx.globalAlpha = shot?.cue ?? 1;
        drawCue(ctx, announcements.knockout, 124, 342 * (1.15 - 0.15 * k));
      } else if (timeUp && imageReady(announcements.timeUp)) {
        ctx.globalAlpha = k * (shot?.cue ?? 1);
        drawCue(ctx, announcements.timeUp, 124, 384 * (1.2 - 0.2 * k));
      } else if (result && g.msg === 'DRAW' && imageReady(announcements.draw)) {
        drawCue(ctx, announcements.draw, 79, 264 * (1.2 - 0.2 * k));
      } else if (result && g.winner !== null) {
        const baseline = g.sub ? 71 : 90;
        drawBronzeTitle(ctx, g.msg, baseline, 52, 436);
        for (const side of [-1, 1]) {
          const x = W / 2 + side * 236;
          fadeLine(ctx, x, x + side * 100, baseline - 19, UI.brassHi);
          diamond(ctx, x, baseline - 19, 4, UI.gold, UI.brass);
        }
      } else {
        if (ko && shot) ctx.globalAlpha = k * shot.cue;
        const size = g.phase === 'intro' ? 48 * (1.25 - 0.25 * k) : 48;
        text(ctx, g.msg, W / 2, result ? 94 : ko ? 142 : 250 + size * 0.1, size,
          ko ? '#e0303f' : UI.gold, 'center', 10, 2);
      }
      if (g.sub && result) {
        if (g.sub === 'FLAWLESS VICTORY' && imageReady(announcements.flawless)) {
          drawCue(ctx, announcements.flawless, 106, 266);
        } else {
          text(ctx, g.sub, W / 2, 112, 18, UI.brassHi, 'center', 6, 4);
        }
      }
      ctx.restore();
    }
    if (g.phase === 'over') {
      const w = g.f[0].wins > g.f[1].wins ? 0 : 1;
      const name = CHARS[g.f[w].ch].name, hint = 'ENTER  REMATCH   ·   ESC  CHARACTER SELECT';
      const hinted = rematchHint && g.mode !== 'demo';
      if (shot) {
        const land = 1 - (1 - Math.min(1, g.pt / 18)) ** 3, ending = endingFor(g, g.f[w].ch);
        const motion = ending?.crestMotion?.(g.pt) ?? { drop: 0, scale: 1.3 - 0.15 * land, alpha: land };
        ctx.save();
        beside(ctx, shot, 155 + motion.drop, motion.scale);
        ctx.globalAlpha = motion.alpha;
        drawMatchVictory(ctx, name, announcements.matchVictory, ending, g.pt);
        ctx.restore();
        if (hinted) {
          ctx.save();
          ctx.globalAlpha = Math.max(0, Math.min(1, (g.pt - (motion.hint ?? 18)) / 20));
          text(ctx, hint, shot.titleX, 362, 13, UI.muted, 'center', 4, 2);
          ctx.restore();
        }
      } else {
        drawMatchVictory(ctx, name, announcements.matchVictory);
        if (hinted) text(ctx, hint, W / 2, H - 24, 15, UI.muted, 'center', 4, 3);
      }
    }
    // The pause and settings screens carry their own title (g.menu is set by browser.js).
    if (g.paused && !g.menu) text(ctx, 'PAUSED', W / 2, 330, 36, UI.gold, 'center', 7, 4);
  }
  function drawSpinningOrb(ctx, x, y, radius, angle) {
    ctx.save();
    ctx.translate(x, y);
    const glow = ctx.createRadialGradient(0, 0, radius * 0.5, 0, 0, radius * 2);
    glow.addColorStop(0, 'rgba(223,138,255,0.62)');
    glow.addColorStop(0.5, 'rgba(147,62,227,0.24)');
    glow.addColorStop(1, 'rgba(147,62,227,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(-radius * 2, -radius * 2, radius * 4, radius * 4);

    const surface = ctx.createRadialGradient(-radius * 0.32, -radius * 0.38, 0, 0, 0, radius);
    surface.addColorStop(0, '#f2d3ff');
    surface.addColorStop(0.29, '#a159d0');
    surface.addColorStop(0.7, '#512179');
    surface.addColorStop(1, '#190f2d');
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fillStyle = surface;
    ctx.fill();

    // Project the lit seams on the front of a turning sphere.
    ctx.save();
    ctx.clip();
    ctx.rotate(-0.38);
    for (let i = 0; i < 5; i++) {
      const turn = angle + i * Math.PI * 2 / 5;
      const facing = Math.cos(turn);
      if (facing <= 0) continue;
      const seam = radius * Math.sin(turn);
      ctx.beginPath();
      ctx.moveTo(0, -radius);
      ctx.bezierCurveTo(seam * 1.33, -radius * 0.58, seam * 1.33, radius * 0.58, 0, radius);
      ctx.globalAlpha = 0.28 + 0.72 * facing;
      ctx.lineWidth = 2 + facing;
      ctx.strokeStyle = '#e8c3ff';
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(seam * 0.98, radius * 0.15, 2 + facing * 1.5, 0, Math.PI * 2);
      ctx.fillStyle = '#fff0db';
      ctx.fill();
    }
    ctx.restore();

    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.strokeStyle = '#bd91dd';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }

  function drawOrbTitle(ctx, tick) {
    const label = 'Orb’s activated', size = 62, y = H / 2;
    ctx.font = '700 ' + size + 'px ' + FONT;
    const textWidth = ctx.measureText(label).width;
    const slide = 1 - (1 - Math.min(1, tick / 11)) ** 2;
    const radius = 30 + 16 * slide;
    const gap = 19;
    const targetX = (W - textWidth - gap) / 2;
    const orbX = W / 2 + (targetX - W / 2) * slide;
    drawSpinningOrb(ctx, orbX, y, radius, tick * 0.24 - 0.7);

    const reveal = Math.min(1, Math.max(0, (tick - 3) / 10));
    if (!reveal) return;
    const x = orbX + radius + gap;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x - 7, y - size, (textWidth + 15) * reveal, 2 * size);
    ctx.clip();
    const ink = ctx.createLinearGradient(0, y - 28, 0, y + 24);
    ink.addColorStop(0, '#fff1d4');
    ink.addColorStop(0.58, '#edd3ff');
    ink.addColorStop(1, '#d69df5');
    text(ctx, label, x, y + 21, size, ink, 'left', 7);
    ctx.restore();
  }

  function drawMirroredHopeComic(ctx, image, x, y, width, height) {
    const sourceWidth = W / 2;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(width / sourceWidth, height / H);
    ctx.save();
    ctx.translate(sourceWidth, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(image, 0, 0, sourceWidth, H);
    ctx.restore();

    // This inset sits within the ivory balloon in both approved Hope panels.
    // It replaces only the reflected lettering area with the original lettering.
    const centre = 104;
    const speechInset = [
      [374, 65], [381, 66], [386, 70], [409, 75], [410, 88], [411, 90], [412, 89], [418, 88],
      [424, 85], [434, 82], [450, 79], [456, 76], [467, 77], [475, 77]
    ];
    ctx.beginPath();
    ctx.moveTo(centre - speechInset[0][1], speechInset[0][0]);
    for (const [row, halfWidth] of speechInset) ctx.lineTo(centre - halfWidth, row);
    for (let i = speechInset.length - 1; i >= 0; i--) {
      const [row, halfWidth] = speechInset[i];
      ctx.lineTo(centre + halfWidth, row);
    }
    ctx.closePath();
    ctx.clip();
    ctx.drawImage(image, centre * 2 - sourceWidth, 0, sourceWidth, H);
    ctx.restore();
  }

  function drawOrbComic(ctx, orb, image, fighter) {
    const half = W / 2, x = orb.owner * half, mirror = orb.owner === 1;
    const inset = 12, artHeight = H - inset * 2, artWidth = artHeight * half / H;
    const artX = x + (half - artWidth) / 2;
    const insideEdge = x + (mirror ? 10 : half - 10);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, 0, half, H);
    ctx.clip();

    const bevel = ctx.createLinearGradient(0, 4, 0, H - 4);
    bevel.addColorStop(0, '#e8c3ff');
    bevel.addColorStop(0.3, '#7746a0');
    bevel.addColorStop(0.68, '#42235d');
    bevel.addColorStop(1, '#bd91dd');
    frame(ctx, x + 5, 5, half - 10, H - 10, 26, mirror, '#37234b', bevel);

    ctx.save();
    cutPath(ctx, artX, inset, artWidth, artHeight, 20, mirror);
    ctx.clip();
    if (imageReady(image)) {
      if (mirror && fighter === 'hope') drawMirroredHopeComic(ctx, image, artX, inset, artWidth, artHeight);
      else ctx.drawImage(image, artX, inset, artWidth, artHeight);
    } else {
      ctx.fillStyle = '#370b21'; ctx.fillRect(artX, inset, artWidth, artHeight);
      ctx.fillStyle = '#fff0d2'; ctx.fillRect(x + 44, H - 126, half - 88, 83);
      const dialogue = CHARS[fighter].orbLine ?? 'I’ll eat you alive!';
      text(ctx, dialogue, x + half / 2, H - 70, CHARS[fighter].orbLine ? 31 : 38, '#210a15', 'center', 0);
    }
    ctx.restore();

    cutPath(ctx, artX, inset, artWidth, artHeight, 20, mirror);
    ctx.strokeStyle = '#e8c3ff';
    ctx.lineWidth = 1;
    ctx.stroke();
    const rail = ctx.createLinearGradient(0, 36, 0, H - 32);
    rail.addColorStop(0, '#f2d3ff');
    rail.addColorStop(0.55, '#9851ce');
    rail.addColorStop(1, 'rgba(152,81,206,0)');
    ctx.fillStyle = rail;
    ctx.fillRect(insideEdge - 1, 36, 2, H - 68);
    drawSpinningOrb(ctx, insideEdge, 34, 7, (mirror ? -1 : 1) * orb.t * 0.1);
    ctx.restore();
  }

  // The activation panel for the Orb's owner. Player 2's panel sits on the right, so a
  // fighter with a pre-mirrored panel (tools/orb_panel.py) shows it there, facing the centre.
  function orbPanel(panels, owner, blood) {
    if (!panels) return undefined;
    if (owner === 1 && panels.mirrored) return panels.mirrored;
    return blood ? panels.comic ?? panels.clean : panels.clean;
  }
  function drawOrbOverlay(ctx, g, panelImage) {
    const orb = g.orb;
    if (!orb || (orb.phase !== 'title' && orb.phase !== 'panel')) return;
    ctx.save();
    ctx.fillStyle = 'rgba(14, 5, 16, 0.52)';
    ctx.fillRect(0, 0, W, H);
    if (orb.phase === 'title') {
      drawOrbTitle(ctx, orb.t);
    } else {
      const fighter = g.f[orb.owner].ch;
      const panels = spriteAtlas(fighter)?.panels;
      drawOrbComic(ctx, orb, panelImage ?? orbPanel(panels, orb.owner, g.cfg.blood), fighter);
    }
    ctx.restore();
  }
  function drawDebug(ctx, g, cx) {
    const box = (b, col) => {
      if (!b) return;
      ctx.fillStyle = col + '44'; ctx.strokeStyle = col; ctx.lineWidth = 2;
      ctx.fillRect(b[0] - cx, FLOOR + b[1], b[2], b[3]); ctx.strokeRect(b[0] - cx, FLOOR + b[1], b[2], b[3]);
    };
    for (const f of g.f) {
      box(hurtBox(f), '#4de08a'); box(hitBox(f), '#ff3b4e');
      const m = f.move;
      const info = f.state + (m ? ' · ' + m.label + ' ' + f.mt + '/' + (m.su + m.ac + (m.rc > 90 ? 0 : m.rc)) : '');
      text(ctx, info.toUpperCase(), f.x - cx, FLOOR + 34, 14, '#ffffff', 'center', 4);
      if (m) text(ctx, 'STARTUP ' + m.su + '  ACTIVE ' + m.ac + '  RECOVERY ' + (m.rc > 90 ? 'LAND' : m.rc), f.x - cx, FLOOR + 52, 12, '#ffd27a', 'center', 3);
    }
    for (const p of g.proj) box(projBox(p), '#ff3b4e');
  }

  // Start loading avatars early (the VS screen calls this) so they show from the first frame.
  const preloadAvatars = ids => ids.forEach(avatarFor);
  // Where the end-of-match buttons (src/screens/result.js) stand, or null before they are due: once the
  // crest has landed, and never in the first 0.9 s, so that a last punch does not press one.
  function resultPlace(g, reducedMotion = false) {
    if (g.phase !== 'over' || g.mode === 'demo') return null;
    const shot = victoryShot(g, reducedMotion);
    const hint = shot && endingFor(g, g.f[shot.winner].ch)?.crestMotion?.(g.pt).hint;
    return g.pt < Math.max(54, hint ?? 0) ? null : shot ? shot.titleX : W / 2;
  }

  const api = { drawHud, resultPlace, drawDebug, drawOrbOverlay, orbPanel, text, setFont, preloadAvatars };
  if (isNode) module.exports = api;
  else (globalThis.WorldBelow ??= {}).hud = api;
})();
