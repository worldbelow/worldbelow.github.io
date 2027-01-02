// The Keeper and chapter rail share the landing page’s painting and effects.
(() => {
  'use strict';

  function layoutCarousel(options, selected) {
    options.forEach((option, position) => {
      // Keep each mode's chapter number while the neighbours wrap around it.
      const slot = (position - selected + 1 + options.length) % options.length;
      option.inert = slot > 2;
      option.style.setProperty('--slot', slot <= 2 ? slot : slot === options.length - 1 ? -1 : 3);
      option.classList.toggle('active', position === selected);
      option.setAttribute('aria-current', position === selected ? 'true' : 'false');
      option.tabIndex = position === selected ? 0 : -1;
    });
  }

  // Plays the sound of moving through a menu. A held key moves faster than the sound should repeat.
  function createMoveSound(play, every = 140) {
    let last = 0;
    return held => {
      if (held && Date.now() - last < every) return;
      last = Date.now();
      play();
    };
  }

  // The two banks meet before the screen changes. Keep the cloud texture
  // rolling as the banks part so the reveal does not play in reverse.
  function drawSmoke(ctx, sprite, density, now) {
    if (!density) return;
    const w = innerWidth, h = innerHeight;
    const time = now / 1000;
    const size = Math.max(w * .42, h * .55);
    const rows = Math.ceil(h / (size * .34));
    for (const side of [1, -1]) {
      ctx.save();
      if (side < 0) { ctx.translate(w, 0); ctx.scale(-1, 1); }
      const front = density * w * .65;
      const feather = w * .15;
      const shade = ctx.createLinearGradient(front - feather, 0, front + feather, 0);
      shade.addColorStop(0, '#100b19');
      shade.addColorStop(1, '#100b1900');
      ctx.globalAlpha = Math.min(1, density * 4);
      ctx.fillStyle = shade;
      ctx.fillRect(0, 0, w, h);

      for (let i = 0; i <= rows; i++) {
        const phase = i * 2.4 + side * 1.7;
        const y = h * i / rows + size * .06 * Math.sin(time * 1.5 + phase);
        for (let layer = 0; layer < 3; layer++) {
          const x = front * (1 - layer * .43) + size * .08 * Math.cos(phase + time + layer);
          ctx.save();
          ctx.globalAlpha *= layer ? .55 : .85;
          ctx.translate(x, y);
          ctx.rotate(phase + layer + time * (layer === 1 ? -.55 : .42));
          ctx.drawImage(sprite, -size / 2, -size / 2, size, size);
          ctx.restore();
        }
      }
      ctx.restore();
    }
  }

  // swoosh(held) sounds when the player moves to another option, chime() when they choose one,
  // retreat() when they leave a page that is not built yet.
  // touch: one tap chooses an option.
  function createTitle({ root, touch = false, swoosh = () => {}, chime = () => {}, retreat = () => {}, onChoose }) {
    const options = Array.from(root.querySelectorAll('.menu button'));
    const menuView = root.querySelector('.menu-view');
    const panel = root.querySelector('.mode-panel');
    const panelTitle = panel.querySelector('h2');
    const panelText = panel.querySelector('.mode-description');
    const back = panel.querySelector('.mode-back');
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const smoke = atlasSmoke.create(document.getElementById('mode-smoke'), t => Math.min(1, t), drawSmoke);
    let entering = false;
    let selected = Math.max(0, options.findIndex(option => option.classList.contains('active')));

    function select(index, focus = false) {
      selected = (index + options.length) % options.length;
      layoutCarousel(options, selected);
      if (focus) options[selected].focus();
    }

    function move(index, held) { select(index, true); swoosh(held); }

    // Modes that are not built yet show their description instead.
    function openPanel() {
      panelTitle.textContent = options[selected].textContent;
      panelText.textContent = options[selected].dataset.description + ' Coming soon.';
      menuView.hidden = true;
      panel.hidden = false;
      back.focus();
    }
    function closePanel() { panel.hidden = true; menuView.hidden = false; options[selected].focus(); }
    function leavePanel() { retreat(); closePanel(); }

    async function choose() {
      if (entering) return;
      chime();
      const action = options[selected].dataset.action;
      if (!motion.matches) {
        entering = true;
        smoke.clear();
        await smoke.to(1, 560);
        entering = false;
        if (!motion.matches) smoke.to(0, 550);
      }
      if (action === 'soon') openPanel();
      else onChoose(action);
    }

    options.forEach((option, index) => option.addEventListener('click', () => {
      if (entering) return;
      if (touch) select(index);
      if (index === selected) choose();
      else move(index);
    }));
    back.addEventListener('click', leavePanel);

    function key(e) {
      if (entering) { e.preventDefault(); return; }
      if (!panel.hidden) {
        if (e.code === 'Escape' || e.code === 'Enter') { e.preventDefault(); leavePanel(); }
        return;
      }
      if (e.code === 'ArrowUp' || e.code === 'KeyW' || e.code === 'ArrowDown' || e.code === 'KeyS') {
        e.preventDefault();
        move(selected + (e.code === 'ArrowUp' || e.code === 'KeyW' ? -1 : 1), e.repeat);
      } else if ((e.code === 'Enter' || e.code === 'Space') && !e.repeat) {
        e.preventDefault();
        choose();
      }
    }

    const ctx = root.querySelector('.sanctuary').getContext('2d');
    const hall = root.querySelector('.hall'), keeper = root.querySelector('.keeper');
    const fog = keeperEffects.fogTexture();
    let frame, started, drawOrb;

    function draw(now) {
      started ??= now;
      if (!motion.matches) drawOrb ??= keeperEffects.createOrb(hall);
      keeperEffects.paintScene(ctx, hall, keeper, fog, 6 + (now - started) / 1000,
        motion.matches ? undefined : drawOrb);
      if (!motion.matches) frame = requestAnimationFrame(draw);
    }

    function refresh() {
      cancelAnimationFrame(frame);
      if (motion.matches) smoke.clear();
      if (!root.hidden && hall.naturalWidth && keeper.naturalWidth) draw(performance.now());
    }
    motion.addEventListener('change', refresh);
    hall.addEventListener('load', refresh);
    keeper.addEventListener('load', refresh);

    function show() {
      smoke.clear();
      root.hidden = false;
      closePanel();
      select(selected, true);
      started = undefined;
      refresh();
    }
    function hide() { root.hidden = true; cancelAnimationFrame(frame); }
    function focus() { (panel.hidden ? options[selected] : back).focus(); }

    select(selected);
    return { show, hide, key, focus };
  }

  (globalThis.WorldBelow ??= {}).title = { createTitle, createMoveSound, layoutCarousel };
})();
