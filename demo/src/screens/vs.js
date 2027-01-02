// VS screen: both fighters' roster portraits face each other while their sprite
// atlases load. Players choose the stage here; Enter starts the fight once loaded.
(() => {
  'use strict';

  // The way each portrait looks as painted. Portraits are flipped where needed
  // so player 1 looks right and player 2 looks left, toward each other.
  const PORTRAIT_FACES = {
    arghal: 'left', destiny: 'left', ergo: 'left', forge: 'left', george: 'left',
    hope: 'left', hui: 'left', 'jean-paul': 'left', 'mara-voss': 'left', mortis: 'left',
    guardian: 'left', stinger: 'left', thorg: 'left', veronica: 'left', keeper: 'left'
  };
  // Destiny and Mortis still use separate portraits in the fight HUD.
  function portraitPath(id) {
    if (id === 'arghal') return 'assets/ui/portraits/arghal.webp';
    return 'assets/ui/vs/portraits/' + id + '.webp';
  }
  // Second colours that show in the portrait. Arghal's only changes his loincloth.
  const COSTUME_PORTRAITS = { hope: 'hope-black', hui: 'hui-saffron' };
  function portraitForSlot(id, slot, skin = 0) {
    // Preserve Destiny's scar and the lettering on Forge's insignia.
    if (slot === 0 && (id === 'destiny' || id === 'forge')) {
      return { src: 'assets/ui/vs/portraits/' + id + '-right.png', flip: false };
    }
    const direction = slot === 0 ? 'right' : 'left';
    const costume = skin === 1 && COSTUME_PORTRAITS[id];
    const src = costume ? 'assets/ui/vs/portraits/' + costume + '.webp' : portraitPath(id);
    return { src, flip: PORTRAIT_FACES[id] !== direction };
  }

  // Visible eye (or lens) measured as fractions from the outer edge and top
  // of each cutout. Hope sets the face size. Allow room for hair and horns.
  const PORTRAIT_EYES = {
    arghal: [0.65, 0.255], destiny: [0.61, 0.478], ergo: [0.545, 0.25],
    forge: [0.56, 0.31], george: [0.615, 0.25], guardian: [0.655, 0.25],
    hope: [0.59, 0.39], hui: [0.56, 0.218], 'jean-paul': [0.565, 0.215],
    keeper: [0.59, 0.27], 'mara-voss': [0.55, 0.285], mortis: [0.59, 0.30],
    stinger: [0.57, 0.265], thorg: [0.55, 0.26], veronica: [0.615, 0.295]
  };
  const PORTRAIT_SCALE = {
    arghal: 0.91, destiny: 1.08, ergo: 0.98, forge: 1.02, george: 0.95,
    guardian: 0.94, hui: 0.89, 'jean-paul': 1.01, keeper: 0.96,
    'mara-voss': 1.04, mortis: 0.91, stinger: 0.98, thorg: 1, veronica: 1.06
  };

  function framePortrait(image, id, slot) {
    const [x, y] = PORTRAIT_EYES[id] ?? PORTRAIT_EYES.hope;
    const height = 80 * (PORTRAIT_SCALE[id] ?? 1);
    const top = 36.8 - height * y;
    const set = (name, value) => image.style.setProperty('--portrait-' + name, value + '%');
    set('height', height);
    set('top', top);
    set('left', slot === 0 ? 60 : 40);
    set('shift', -100 * (slot === 0 ? x : 1 - x));
    // Finish the shoulder fade above the names even on the tallest cutouts.
    set('fade', Math.min(100, (86 - top) * 100 / height));
  }
  const BACKDROPS = {
    hope: 'assets/ui/vs/backgrounds/hope.webp',
    mortis: 'assets/ui/vs/backgrounds/mortis.webp',
    arghal: 'assets/ui/vs/backgrounds/arghal.webp',
    destiny: 'assets/ui/vs/backgrounds/destiny.webp',
    hui: 'assets/ui/vs/backgrounds/hui.webp',
  };

  // The smoke follows the diagonal blend between the two painted backgrounds.
  function drawSeam(ctx, fog, time) {
    ctx.clearRect(0, 0, 1600, 900);
    ctx.save();
    ctx.translate(830, 265);
    ctx.rotate(1.82);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.56;
    for (let x = -1600 + time * 22 % 1000; x < 700; x += 1000) {
      ctx.drawImage(fog, x, -145, 1000, 290);
    }
    ctx.shadowBlur = 9;
    ctx.shadowColor = '#ff7728';
    for (let i = 0; i < 105; i++) {
      const life = (i * 0.618 + time / (3 + i % 5)) % 1;
      const x = 320 - life * 680;
      const y = 38 * Math.sin(i * 63 + time * 0.7) + 28 * Math.cos(x * 0.018 + i) + i % 6 * 6;
      ctx.fillStyle = i % 4 ? '#ffab5a' : '#fff4ba';
      ctx.globalAlpha = Math.sin(life * Math.PI) * 0.94;
      ctx.fillRect(x, y, 1 + i % 5, 1 + i % 2);
    }
    ctx.restore();
  }

  const SLOW_ARENA = 1000; // ms
  const STALLED = 20000; // ms without any data

  // onStage(held) runs when the player changes the arena. progress counts the files (render/loadProgress.js);
  // showCount says how many have arrived. cancelLoads() ends unfinished downloads before a retry.
  function createVs({ root, stages, ensureSprites, ensureStage, progress = { snapshot: () => ({ done: 0, total: 0 }) }, showCount = false, cancelLoads = async () => {}, drawPreview, onStage, onFight, onBack }) {
    const { tiles } = globalThis.WorldBelow.selection;
    const names = root.querySelectorAll('.vs-name');
    const sides = Array.from(root.querySelectorAll('.vs-side')).map((el, slot) => ({
      img: el.querySelector('img'), name: names[slot]
    }));
    const backdrops = Array.from(root.querySelectorAll('.vs-backdrop img'));
    for (const image of backdrops) {
      image.addEventListener('load', () => { image.hidden = !image.hasAttribute('src'); });
      image.addEventListener('error', () => {
        image.hidden = true;
        delete image.dataset.scene;
      });
    }
    const stageName = root.querySelector('.vs-stage-name');
    const previous = root.querySelector('.vs-prev'), nextStage = root.querySelector('.vs-next');
    const start = root.querySelector('.vs-go'), again = root.querySelector('.vs-retry');
    const seam = root.querySelector('.vs-seam').getContext('2d');
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    let fog, seamTime;
    const status = root.querySelector('.vs-status');
    const preview = root.querySelector('.vs-preview'), pctx = preview.getContext('2d');
    const stageIds = Object.keys(stages);
    let match = null, stageIndex = 0, fighters = 'loading', stageStatus, files, filesAt, shown, stalled = false, opened = false, arenaAt, slowArena = false, request = 0, stageRequest = 0, frame, previewStart;
    const ready = () => fighters === 'ready' && stageStatus !== 'loading';

    const nameOf = id => tiles.find(t => t?.id === id)?.name ?? id;

    function setStage(index) {
      stageIndex = (index + stageIds.length) % stageIds.length;
      previewStart = undefined;
      const stage = stageIds[stageIndex];
      stageName.textContent = stages[stage].name;
      const job = ++stageRequest;
      stageStatus = 'loading';
      arenaAt = undefined; slowArena = false;
      updateStatus();
      ensureStage(stage).then(loaded => {
        if (job !== stageRequest || root.hidden) return;
        stageStatus = loaded ? 'ready' : 'fallback';
        updateStatus();
      });
    }

    function updateStatus() {
      start.disabled = !ready();
      opened ||= ready(); // the first loading is over: changing the arena shows no message
      const { done, total } = progress.snapshot();
      status.textContent = fighters === 'failed' ? 'Download failed'
        : !ready() ? (!opened ? (!showCount ? '' : total ? `Loading ${done} of ${total}` : 'Loading') : stalled ? 'Arena not loaded' : '')
        : stageStatus === 'fallback' ? 'Arena art unavailable' : '';
      again.hidden = !canRetry();
      start.setAttribute('aria-label', ready() ? 'Start fight' : 'Loading matchup');
    }

    const canRetry = () => fighters === 'failed' || (ready() ? stageStatus === 'fallback' : stalled);
    // Once a frame while loading. The text is only written when a file has arrived.
    function watchFiles(now) {
      if (ready()) return;
      slowArena = now - (arenaAt ??= now) > SLOW_ARENA;
      const { done, total, bytes } = progress.snapshot(), next = [done, total, bytes].join(' ');
      const moved = next !== files, waited = !moved && now - filesAt > STALLED;
      if (moved) { files = next; filesAt = now; }
      const count = done + ' ' + total;
      if (count === shown && waited === stalled) return;
      shown = count; stalled = waited;
      updateStatus();
    }

    function loadFighters() {
      fighters = 'loading'; files = null; stalled = false;
      updateStatus();
      const job = ++request;
      ensureSprites([match.p1, match.p2]).then(result => {
        if (job !== request || root.hidden) return; // a newer VS screen or we left
        fighters = Object.values(result ?? {}).includes(false) ? 'failed' : 'ready';
        updateStatus();
      });
    }
    async function retry() {
      if (!canRetry()) return;
      focus(); // the button goes away
      if (ready()) { setStage(stageIndex); return; } // only the arena failed
      const job = ++request, arena = stageStatus !== 'ready';
      if (arena) { stageRequest++; stageStatus = 'loading'; }
      fighters = 'loading'; files = null; stalled = false;
      updateStatus();
      await cancelLoads();
      if (job !== request || root.hidden) return;
      loadFighters();
      if (arena) setStage(stageIndex);
    }

    function draw(now) {
      watchFiles(now);
      previewStart ??= now;
      const time = motion.matches ? 0 : now / 1000;
      if (time !== seamTime) {
        fog ??= keeperEffects.fogTexture();
        drawSeam(seam, fog, time);
        seamTime = time;
      }
      drawPreview(pctx, preview.width, stageIds[stageIndex], Math.floor((now - previewStart) * 60 / 1000));
      frame = requestAnimationFrame(draw);
    }

    // Atlas previews lock the stage to the selected location.
    function show(next) {
      match = next; opened = false;
      fighters = 'loading';
      [next.p1, next.p2].forEach((id, slot) => {
        const backdrop = backdrops[slot], scene = BACKDROPS[id];
        if (backdrop.dataset.scene !== scene) {
          backdrop.hidden = true;
          if (scene) {
            backdrop.dataset.scene = scene;
            backdrop.src = scene;
          } else {
            delete backdrop.dataset.scene;
            backdrop.removeAttribute('src');
          }
        }
        const side = sides[slot];
        const hasPortrait = tiles.some(tile => tile?.id === id);
        side.img.hidden = !hasPortrait;
        const portrait = portraitForSlot(id, slot, next.skins?.[slot]);
        if (hasPortrait) side.img.src = portrait.src;
        else side.img.removeAttribute('src');
        side.img.alt = nameOf(id);
        side.img.classList.toggle('flip', portrait.flip);
        framePortrait(side.img, id, slot);
        side.name.textContent = nameOf(id);
      });
      root.hidden = false;
      root.toggleAttribute('data-fixed-stage', Boolean(next.fixedStage));
      previous.hidden = nextStage.hidden = Boolean(next.fixedStage);
      setStage(Math.max(0, stageIds.indexOf(next.stage)));
      root.classList.remove('enter'); void root.offsetWidth; root.classList.add('enter');
      loadFighters();
      if (frame === undefined) frame = requestAnimationFrame(draw);
      root.querySelector('.screen-frame').focus();
    }
    function hide() { root.hidden = true; request++; stageRequest++; cancelAnimationFrame(frame); frame = undefined; }
    function focus() { root.querySelector('.screen-frame').focus(); }

    function changeStage(step, held) { setStage(stageIndex + step); onStage?.(!!held); }
    const LEFT = new Set(['KeyA', 'ArrowLeft']), RIGHT = new Set(['KeyD', 'ArrowRight']);
    const GO = new Set(['Enter', 'Space', 'KeyF', 'KeyM']);
    function key(e) {
      if (e.code === 'Escape') { e.preventDefault(); onBack(match); return; }
      if (!match.fixedStage && (LEFT.has(e.code) || RIGHT.has(e.code))) {
        e.preventDefault();
        changeStage(LEFT.has(e.code) ? -1 : 1, e.repeat);
        return;
      }
      if (GO.has(e.code) && !e.repeat) {
        e.preventDefault();
        if (ready()) onFight({ ...match, stage: stageIds[stageIndex] }); else retry();
      }
    }
    previous.addEventListener('click', () => { if (!match.fixedStage) changeStage(-1); });
    nextStage.addEventListener('click', () => { if (!match.fixedStage) changeStage(1); });
    again.addEventListener('click', retry);
    start.addEventListener('click', () => { if (ready()) onFight({ ...match, stage: stageIds[stageIndex] }); });

    // For the phone's Enter button.
    const loading = () => !ready() && !canRetry() && (!opened || slowArena);

    return { show, hide, key, focus, loading };
  }

  const api = { createVs, framePortrait, PORTRAIT_EYES, portraitPath, portraitForSlot, PORTRAIT_FACES, PORTRAIT_SCALE, BACKDROPS };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (globalThis.WorldBelow ??= {}).vs = api;
})();
