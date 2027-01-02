// The Orb presents the roster. Only the game lineup can approve a matchup.
(() => {
  'use strict';

  // A fighter that cannot be chosen: a black shape without a name (tools/silhouettes.py).
  function lockedTile(tile, index) {
    const place = 'locked/' + String(index).padStart(2, '0');
    return { ...tile, name: '???', portrait: place + '.webp', still: place + '-body.webp' };
  }

  // onTurn(held) runs when a player moves to another fighter on the ring, onUnlock when one takes back a choice.
  // playable: the fighters that can be locked in; opponent: player 2's first fighter.
  function createSelect({ root, playable = WorldBelow.lineup.PLAYABLE, opponent = 'mortis', hideLocked = false, onTurn, onCostume, onPair, onLock, onUnlock, onConfirm, onBack }) {
    const { tiles, createSelection, ringStep, stepRing } = WorldBelow.selection;
    const { createLineup } = WorldBelow.lineup;
    const confirmBtn = root.querySelector('#select-confirm');
    const assets = 'assets/ui/select/';
    const buttons = [...root.querySelectorAll('.costume')];
    // Fighters with a second costume, and the folder of its selection animation.
    // A distinct preview ID gives each costume its own entry in the bounded image cache.
    const ALTERNATES = { hope: 'hope-black', arghal: 'arghal-forest', hui: 'hui-saffron' };
    const { small = false, phoneClip } = WorldBelow.artSet ?? {};
    const sized = tile => (small && tile.clip ? { ...tile, clip: phoneClip(tile.clip) } : tile);
    const alternates = Object.fromEntries(Object.entries(ALTERNATES).map(([id, folder]) => {
      const tile = tiles.find(t => t.id === id);
      return [id, sized({ ...tile, id: folder, clip: { ...tile.clip,
        image: `animation/${folder}/atlas.webp`, secondPage: `animation/${folder}/atlas-2.webp` } })];
    }));
    // One stable object per fighter, so the preview keeps its animation clock.
    const standard = new Map(tiles.filter(Boolean).map(tile => [tile.id, sized(tile)]));
    // Each player's costume per fighter. In a mirror match player 2 wears the other one.
    let selection, lineup, mode, labels, colours;

    function colour(slot) {
      const id = lineup.idOf(slot);
      if (!alternates[id]) return 0;
      if (slot === 1 && lineup.idOf(0) === id) return 1 - colour(0);
      return colours[slot][id] ?? 0;
    }

    function switchColour(slot) {
      const id = lineup.idOf(slot), other = 1 - slot;
      if (!alternates[id]) return;
      onCostume?.();
      colours[slot][id] = 1 - colour(slot);
      if (lineup.idOf(other) === id) colours[other][id] = 1 - colours[slot][id];
      update();
    }
    buttons.forEach((button, slot) => button.addEventListener('click', () => {
      switchColour(slot);
      focus();
    }));

    // hideLocked: fighters that cannot be chosen show neither their name nor their art.
    const hidden = fighter => hideLocked && !playable.has(fighter.id);
    const shapes = new Map(tiles.flatMap((tile, index) => (tile && hidden(tile) ? [[tile.id, sized(lockedTile(tile, index))]] : [])));

    const view = WorldBelow.createOrbView(root, {
      assets, hall: root.querySelector('img'),
      nameFor: fighter => shapes.get(fighter.id)?.name ?? fighter.name,
      portraitFor: fighter => shapes.has(fighter.id) ? assets + shapes.get(fighter.id).portrait : fighter.id === 'stinger' ? 'story/roster/detailed/Stinger.png' : assets + fighter.id + '.webp',
      previewFor: (fighter, slot) => shapes.get(fighter.id) || (colour(slot) && alternates[fighter.id]) || standard.get(fighter.id),
      toggle(slot) {
        if (selection.player(slot).locked) undo(lineup.unlock(slot));
        else if (mode === 'versus' || slot === lineup.controlled(0)) tryLock(slot);
        update();
      },
      choose(index) {
        const slot = selection.player(0).locked ? 1 : 0;
        if (selection.player(slot).index === index) tryLock(slot);
        else if (selection.pick(slot, index)) onTurn?.(false);
        update();
      }
    });

    function undo(unlocked) { if (unlocked) onUnlock?.(); return unlocked; }

    function tryLock(slot) {
      if (!lineup.lock(slot).ok) return;
      view.pulse(slot);
      onLock?.(lineup.idOf(slot));
    }

    let lastPair = '';
    function update() {
      buttons.forEach((button, slot) => {
        const id = lineup.idOf(slot);
        button.hidden = !alternates[id];
        if (button.hidden) return;
        const skin = WorldBelow.fighters.CHARS[id].skins[colour(slot)];
        button.style.setProperty('--cloth', skin.main);
        button.querySelector('span').textContent = skin.label;
        button.setAttribute('aria-label', labels[slot] + ' costume, ' + skin.label + '. Switch colour');
      });
      view.update(labels, playable);
      confirmBtn.disabled = !lineup.matchup();
      const pair = { p1: lineup.idOf(0), p2: lineup.idOf(1), s1: colour(0), s2: colour(1) }, name = Object.values(pair).join();
      if (name === lastPair || !playable.has(pair.p1) || !playable.has(pair.p2)) return;
      lastPair = name;
      onPair?.(pair);
    }

    function confirm() {
      const m = lineup.matchup();
      if (m) onConfirm({ ...m, s1: colour(0), s2: colour(1), mode: lineup.arenaMode });
    }
    confirmBtn.addEventListener('click', confirm);

    // Fetch the animations this screen can show, so they are ready when it opens.
    // They are kept: a new Image with the same address then loads at once.
    const kept = [];
    function preload(load) {
      const clips = [...playable].map(id => standard.get(id).clip);
      const others = [...playable].filter(id => alternates[id]).map(id => alternates[id].clip);
      for (const set of [clips, others]) for (const page of ['image', 'secondPage']) for (const clip of set) kept.push(load(assets + clip[page]));
    }

    const LOCK = { KeyF: 0, KeyM: 1 }, UNLOCK = { KeyG: 0, KeyN: 1 };

    function key(e) {
      const code = e.code;
      if (code === 'KeyQ' || code === 'KeyO') {
        e.preventDefault();
        if (!e.repeat) switchColour(code === 'KeyQ' ? 0 : 1);
        return;
      }
      // The phone's Costume button: the fighter being chosen.
      if (code === 'Costume') { switchColour(lineup.controlled(0)); return; }
      if (code === 'Enter' && buttons.includes(e.target)) return;
      if (code === 'Escape') { e.preventDefault(); if (undo(lineup.back())) update(); else onBack(); return; }
      if (code === 'Enter' && !e.repeat) {
        e.preventDefault();
        if (lineup.matchup()) confirm();
        else if (mode !== 'versus') { tryLock(lineup.controlled(0)); update(); }
        return;
      }
      if (ringStep[code]) {
        e.preventDefault();
        const slot = lineup.controlled(code.startsWith('Arrow') ? 1 : 0);
        if (selection.pick(slot, stepRing(selection.player(slot).index, ringStep[code]))) { update(); onTurn?.(!!e.repeat); }
        return;
      }
      if (code in LOCK && !e.repeat) {
        e.preventDefault();
        if (mode === 'versus' || LOCK[code] === 0) tryLock(lineup.controlled(LOCK[code]));
        update(); return;
      }
      if (code in UNLOCK && !e.repeat) {
        e.preventDefault();
        if (mode === 'versus') undo(lineup.unlock(UNLOCK[code])); else if (UNLOCK[code] === 0) undo(lineup.back());
        update();
      }
    }

    function show(nextMode) {
      mode = nextMode;
      colours = [{}, {}];
      selection = createSelection({ p1: 'hope', p2: opponent });
      lineup = createLineup({ selection, tiles, mode, playable });
      labels = ['Player 1', mode === 'versus' ? 'Player 2' : mode === 'training' ? 'Dummy' : 'CPU'];
      root.hidden = false;
      view.show(selection);
      update();
      focus();
    }
    function hide() {
      root.hidden = true;
      view.hide();
    }
    function focus() { root.querySelector('.screen-frame').focus(); }

    return { show, hide, key, focus, preload };
  }

  (globalThis.WorldBelow ??= {}).select = { createSelect, lockedTile };
})();
