// The controls card: the keys or buttons in use and one special move to try, shown once before the first fight.
(() => {
  'use strict';

  const isNode = typeof module === 'object' && module.exports;
  const { CHARS } = isNode ? require('../data/fighters.js') : globalThis.WorldBelow.fighters;
  const { DEVICES, moveList, displayName } = isNode ? require('../data/controls.js') : globalThis.WorldBelow.controls;
  const { drawInput } = isNode ? require('./glyphs.js') : globalThis.WorldBelow.glyphs;

  // The steps of a row here are separate keys, not a sequence.
  const MOVES = [
    { label: 'Walk', input: [['B'], ['F']] },
    { label: 'Jump, crouch', input: [['U'], ['D']] },
    { label: 'Punch high, low', input: [['hp'], ['lp']] },
    { label: 'Kick high, low', input: [['hk'], ['lk']] },
    { label: 'Block', input: [['bl']] },
    { label: 'Run', input: [['F', 'run']] },
    { label: 'Orb, when full', input: [['orb']] },
  ];
  const TRY = { hope: 'Silver Bullet', arghal: 'Fire Arrow' };

  // One entry per human player. Player 2 starts on the right, so their forward is the left key.
  function cardContent({ fighters, devices }) {
    return fighters.map((id, player) => {
      const turned = steps => (player === 0 ? steps : steps.map(step => step.map(token => ({ F: 'B', B: 'F' })[token] ?? token)));
      const { rows } = moveList(id).specials[0], special = rows.find(row => row.label === TRY[id]) ?? rows[0];
      return {
        title: (fighters.length > 1 ? `Player ${player + 1} · ` : '') + displayName(CHARS[id]), device: devices[player],
        moves: MOVES.map(move => (move.label === 'Walk' ? move : { ...move, input: turned(move.input) })),
        tryThis: { label: special.label, input: turned(special.input) },
      };
    });
  }

  // Read once, the card stays away until the page is opened again. onRead() runs when it is read.
  function createControlsCard({ root, onRead }) {
    const players = root.querySelector('.cc-players'), note = root.querySelector('.cc-note'), frame = root.querySelector('.screen-frame');
    let next = null, seen = false;
    const el = (tag, className, text = '') => Object.assign(document.createElement(tag), { className, textContent: text });
    const isOpen = () => next !== null;

    function row(className, { label, input }, device, arrows) {
      const line = el('div', className), keys = el('div', 'input');
      drawInput(input, keys, device, arrows);
      line.append(el('div', 'name', label), keys);
      return line;
    }
    function section({ title, device, moves, tryThis }) {
      const part = el('div', 'cc-player'), list = el('div', 'cc-moves'), special = el('div', 'cc-try');
      list.append(...moves.map(move => row('cc-move', move, device, false)));
      special.append(el('div', 'cc-label', 'Try this'), row('cc-move', tryThis, device));
      part.append(el('h3', '', title), list, special);
      return part;
    }

    // Runs go() after the card, or at once if it was already read. back() runs on Esc.
    function ask(match, go, back) {
      if (seen) { go(); return; }
      const content = cardContent(match);
      const { glyph } = DEVICES[content[0].device];
      const numberPad = content[1]?.device === 'p2' && DEVICES.p2.glyph('hp').startsWith('Num');
      players.replaceChildren(...content.map(section));
      note.textContent = content.length > 1 ? 'When you change sides, swap left and right.' + (numberPad ? ' No number pad? Choose Laptop under Settings → Controls.' : '')
        : `When you change sides, swap ${glyph('B')} and ${glyph('F')}.`;
      next = { go, back };
      root.hidden = false;
      frame.focus();
    }
    function hide() { root.hidden = true; next = null; }
    function proceed() {
      if (!isOpen()) return;
      const { go } = next;
      hide();
      seen = true;
      onRead?.();
      go();
    }
    function key(e) {
      const go = e.code === 'Enter' || e.code === 'Space';
      if (!go && e.code !== 'Escape') return;
      e.preventDefault();
      if (e.repeat) return;
      if (go) { proceed(); return; }
      const { back } = next;
      hide();
      back?.();
    }
    root.addEventListener('click', proceed);

    return { ask, hide, key, isOpen };
  }

  const api = { cardContent, createControlsCard };
  if (isNode) module.exports = api;
  else (globalThis.WorldBelow ??= {}).controlsCard = api;
})();
