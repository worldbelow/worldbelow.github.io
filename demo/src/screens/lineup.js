// Character-select rules layered over the roster selection model
// (art/selection-preview/roster.js): which fighters may be locked in, which
// slot each keyboard controls, and how Esc steps back.
(() => {
  'use strict';

  // Roster IDs that are integrated and playable in the arena. Every other tile
  // can be browsed but not locked in.
  const PLAYABLE = new Set(['hope', 'mortis', 'arghal', 'destiny', 'hui']);

  // Title menu modes -> arena modes.
  const MODES = { solo: 'cpu', versus: 'human', training: 'dummy' };

  function createLineup({ selection, tiles, mode, playable = PLAYABLE }) {
    if (!MODES[mode]) throw new RangeError('Unknown mode ' + mode);
    const order = []; // slots in the order they were locked, for Esc

    const idOf = slot => tiles[selection.player(slot).index].id;

    // In 2 Players each keyboard drives its own slot. Otherwise player 1's keys
    // pick their own fighter first, then the opponent.
    function controlled(keySlot) {
      if (mode === 'versus') return keySlot;
      return selection.player(0).locked ? 1 : 0;
    }

    function lock(slot) {
      if (selection.player(slot).locked) return { ok: false, reason: 'locked' };
      const id = idOf(slot);
      if (!playable.has(id)) return { ok: false, reason: 'unavailable', id };
      selection.setLocked(slot, true);
      order.push(slot);
      return { ok: true, id };
    }

    function unlock(slot) {
      if (!selection.player(slot).locked) return false;
      selection.setLocked(slot, false);
      order.splice(order.lastIndexOf(slot), 1);
      return true;
    }

    // Esc: release the most recent lock. False means nothing was locked, so the
    // caller should leave the screen.
    function back() {
      return order.length ? unlock(order.at(-1)) : false;
    }

    const matchup = () => selection.matchup();
    return { controlled, lock, unlock, back, matchup, arenaMode: MODES[mode], idOf };
  }

  // The Atlas can open VS before a player has visited the Sanctuary.
  function atlasPair({ p1, p2 }) {
    return { p1: PLAYABLE.has(p1) ? p1 : 'hope', p2: PLAYABLE.has(p2) ? p2 : 'mortis' };
  }

  const api = { PLAYABLE, MODES, createLineup, atlasPair };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else (globalThis.WorldBelow ??= {}).lineup = api;
})();
