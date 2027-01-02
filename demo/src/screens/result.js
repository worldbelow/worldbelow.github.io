// The buttons under the victory title: Rematch, Change fighter and Follow the game.
// Left/right (or A/D) choose, Enter or Space presses; Esc goes to character select.
(() => {
  'use strict';

  const STEP = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 };
  const WIDTH = 960; // of the match picture

  // followUrl null: no link.
  function createResult({ root, followUrl, onRematch, onSelect }) {
    const rematch = root.querySelector('.rs-rematch'), select = root.querySelector('.rs-select'), follow = root.querySelector('.rs-follow');
    if (followUrl) follow.href = followUrl; else follow.hidden = true;
    const options = followUrl ? [rematch, select, follow] : [rematch, select];
    let chosen = 0;

    function choose(index) {
      chosen = (index + options.length) % options.length;
      options.forEach((option, i) => option.toggleAttribute('data-chosen', i === chosen));
      options[chosen].focus({ preventScroll: true });
    }
    rematch.addEventListener('click', () => onRematch());
    select.addEventListener('click', () => onSelect());
    options.forEach((option, i) => option.addEventListener('pointerenter', () => choose(i)));

    return {
      // x: where the title stands in the match picture.
      show(x = WIDTH / 2) { root.style.setProperty('--x', (x / WIDTH) * 100 + '%'); root.hidden = false; choose(0); },
      hide() { root.hidden = true; },
      isOpen: () => !root.hidden,
      key(e) {
        const go = e.code === 'Enter' || e.code === 'Space', step = STEP[e.code];
        if (!go && !step && e.code !== 'Escape') return;
        e.preventDefault();
        if (step) choose(chosen + step);
        else if (e.repeat) return;
        else if (go) options[chosen].click();
        else onSelect();
      }
    };
  }

  const api = { createResult };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (globalThis.WorldBelow ??= {}).result = api;
})();
