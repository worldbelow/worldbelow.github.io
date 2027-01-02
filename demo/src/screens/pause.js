// Pause shares the title carousel over the frozen fight.
// Keyboard: A/D or ←/→ (W/S and ↑/↓ also work) choose, Enter or Space select.
// Back (Backspace, Esc, controller B) is handled by browser.js and resumes.
(() => {
  'use strict';

  const STEP = { ArrowLeft: -1, KeyA: -1, ArrowUp: -1, KeyW: -1, ArrowRight: 1, KeyD: 1, ArrowDown: 1, KeyS: 1 };

  // swoosh(held) sounds when the player moves to another option.
  function createPause({ root, touch = false, swoosh = () => {}, onChoose }) {
    const options = Array.from(root.querySelectorAll('.pause-menu button'));
    let selected = 0;
    const canvas = root.querySelector('.pause-sparks');
    const ctx = canvas.getContext('2d');
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const sparks = Array.from({ length: 90 }, (_, i) => ({
      x: i * .618 % 1, phase: i * .373 % 1, depth: i * .217 % 1,
    }));
    let frame;
    function drawSparks(now) {
      // browser.js also hides the pause layer directly on resume and settings.
      if (root.hidden || motion.matches) return;
      const { width, height } = canvas;
      ctx.clearRect(0, 0, width, height);
      ctx.shadowBlur = 7;
      ctx.shadowColor = '#ff7728';
      ctx.fillStyle = '#ffbf70';
      for (const item of sparks) {
        const { x, y, size, alpha } = keeperEffects.ember(item, now / 1000, width, height);
        ctx.globalAlpha = alpha;
        ctx.fillRect(x, y, size, size * 1.6);
      }
      frame = requestAnimationFrame(drawSparks);
    }
    function syncSparks() {
      cancelAnimationFrame(frame);
      if (!root.hidden && !motion.matches) frame = requestAnimationFrame(drawSparks);
    }
    motion.addEventListener('change', syncSparks);


    function select(index) {
      selected = (index + options.length) % options.length;
      globalThis.WorldBelow.title.layoutCarousel(options, selected);
      options[selected].focus();
    }

    function move(index, held) { select(index); swoosh(held); }

    options.forEach((option, index) => option.addEventListener('click', () => {
      if (touch) select(index);
      if (index === selected) onChoose(option.dataset.act); else move(index);
    }));

    // Returns true when the key was used.
    function key(e) {
      if (e.code in STEP) { e.preventDefault(); move(selected + STEP[e.code], e.repeat); return true; }
      if ((e.code === 'Enter' || e.code === 'Space') && !e.repeat) { e.preventDefault(); onChoose(options[selected].dataset.act); return true; }
      return false;
    }
    // Opening starts on Resume; returning from Settings keeps Settings chosen.
    function show({ keep = false } = {}) { root.hidden = false; syncSparks(); select(keep ? selected : 0); }
    function hide() { root.hidden = true; syncSparks(); }
    const choose = () => onChoose(options[selected].dataset.act);

    select(0);
    return { show, hide, key, choose, focus: () => options[selected].focus() };
  }

  (globalThis.WorldBelow ??= {}).pause = { createPause };
})();
