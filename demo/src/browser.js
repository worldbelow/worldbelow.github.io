(() => {
  'use strict';

  const isNode = typeof module === 'object' && module.exports;
  const { STEP, W, WORLD } = isNode ? require('./world.js') : globalThis.WorldBelow.world;
  const { CHARS } = isNode ? require('./data/fighters.js') : globalThis.WorldBelow.fighters;
  const { STAGES, resolveStage } = isNode ? require('./data/stages.js') : globalThis.WorldBelow.stages;
  const { DIFF } = isNode ? require('./engine/ai.js') : globalThis.WorldBelow.ai;
  const { Snd } = isNode ? require('./audio.js') : globalThis.WorldBelow.audio;
  const { keys, KEYMAP, setLayout } = isNode ? require('./keyboard.js') : globalThis.WorldBelow.keyboard;
  const { makeTextures } = isNode ? require('./render/textures.js') : globalThis.WorldBelow.textures;
  const { ensureSprites, spritesIdle } = isNode ? require('./render/fighters.js') : globalThis.WorldBelow.fighterRender;
  const { setFont } = isNode ? require('./render/hud.js') : globalThis.WorldBelow.hud;

  function boot({ game, cfg, tick, render, setMode, resetMatch, mkFighter, controls, touch }) {
    const $ = id => document.getElementById(id);
    const canvas = $('game'), ctx = canvas.getContext('2d');
    const arenas = globalThis.WorldBelow.arenaAssets.createArenaAssets(window.ARENA_DATA,
      globalThis.WorldBelow.artSet.phone ? { prepare: globalThis.WorldBelow.arenaLayers.stillArena } : {});
    const ensureStage = id => arenas.ensure(STAGES[id]?.arena);
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const keyOwners = new Map();
    const inputSettings = ['inputP1', 'inputP2'];
    const clearKeys = player => { for (const code of Object.values(KEYMAP[player])) keys[code] = false; };
    // The laptop keys are for 2 Players: alone, Player 1 keeps the usual ones.
    function useKeys(versus) {
      clearKeys(0); clearKeys(1);
      setLayout(versus ? cfg.keys2 : 'numpad');
      keyOwners.clear();
      KEYMAP.forEach((map, player) => Object.values(map).forEach(code => keyOwners.set(code, player)));
    }
    const clearInputs = () => { clearKeys(0); clearKeys(1); touch?.clear(); controls.clear(); };
    const suspendInputs = () => { clearKeys(0); clearKeys(1); touch?.clear(); controls.suspend(); };
    const { edition, editions, artSet } = globalThis.WorldBelow;
    const stages = Object.fromEntries(edition.stages.map(id => [id, STAGES[id]]));
    let screen = 'title';
    Snd.keepFew = artSet.phone;

    cfg.inputP1 = cfg.inputP2 = 'keyboard';
    try {
      const saved = JSON.parse(localStorage.getItem(edition.storageKey) || '{}');
      for (const k in cfg) if (typeof saved[k] === typeof cfg[k]) cfg[k] = saved[k];
    } catch (e) { /* storage unavailable */ }
    useKeys(false);
    controls.assign(0, cfg.inputP1);
    controls.assign(1, cfg.inputP2);
    inputSettings.forEach((key, player) => { cfg[key] = controls.source(player); });
    if (!CHARS[cfg.p1]) cfg.p1 = 'ember';
    if (!CHARS[cfg.p2]) cfg.p2 = 'tide';
    const savedStage = cfg.stage;
    cfg.stage = resolveStage(savedStage);
    if (edition.id !== 'full') Object.assign(cfg, editions.allowedConfig(edition, cfg));
    if (!DIFF[cfg.diff]) cfg.diff = 'normal';
    // Fixed presentation choice: detailed art is always on.
    cfg.tex = true;
    cfg.s1 = Math.abs(cfg.s1) % 3; cfg.s2 = Math.abs(cfg.s2) % 3;
    if (![0, 30, 60, 99].includes(cfg.roundTime)) cfg.roundTime = 99;
    if (![1, 2, 3].includes(cfg.winRounds)) cfg.winRounds = 2;
    cfg.speed = Math.max(0.7, Math.min(1.4, cfg.speed)); cfg.vol = Math.max(0, Math.min(1, cfg.vol));
    const save = () => { try { localStorage.setItem(edition.storageKey, JSON.stringify(cfg)); } catch (e) { /* ignore */ } };
    if (savedStage !== cfg.stage) save();

    function syncUi() {
      settings.refresh();
    }
    const matchFighters = () => [mkFighter(0), mkFighter(1)];
    // false = the download failed. The oldest fighters have no pictures to download; they are drawn by code.
    const ensureMatchSprites = () => ensureSprites(matchFighters()).then(result =>
      Object.fromEntries(Object.entries(result).filter(([key]) => window.SPRITE_DATA?.[key.split(':')[0]])));
    const { progress } = globalThis.WorldBelow.loadProgress;
    const showVs = match => { progress.reset(); vs.show({ ...match, skins: matchFighters().map(f => f.skin) }); };
    // Starts (or restarts) a fight in an arena mode: cpu, human, dummy, blockdummy.
    function start(mode) {
      setScreen('fight');
      game.paused = false;
      Snd.init(cfg);
      ensureMatchSprites();
      ensureStage(cfg.stage);
      setMode(mode || 'cpu'); syncUi(); canvas.focus();
    }
    function setScreen(next) {
      screen = next;
      document.body.dataset.screen = next;
      Snd.setScene(next);
      if (next !== 'title') title.hide();
      if (next !== 'select') select.hide();
      if (next !== 'vs') { vs.hide(); card.hide(); }
      if (next !== 'fight') result.hide();
      if (next !== 'story' && storyMap) storyMap.hide();
      if (next === 'title' || next === 'select' || next === 'story') arenas.ensure();
      if (next !== 'fight') useKeys(false); // the move list on the title names Player 1's usual keys
      clearInputs();
    }
    let lastMenuMode = 'solo';
    function goTitle() { closeAll(); setScreen('title'); title.show(); }
    function goSelect(menuMode = lastMenuMode) {
      closeAll(); lastMenuMode = menuMode; setScreen('select'); select.show(menuMode);
    }
    function goStoryMap() {
      closeAll(); setScreen('story'); storyMap.show();
    }
    const { createMoveSound } = globalThis.WorldBelow.title;
    const swoosh = createMoveSound(() => Snd.play('ui_swoosh'));
    const chime = () => Snd.play('ui_confirm'); // a choice was confirmed
    const retreat = () => Snd.play('ui_back');  // the player went back
    for (const button of $('title-screen').querySelectorAll('.menu button')) {
      // Two players cannot share a phone.
      if (!edition.menu.includes(button.dataset.action) || (touch && button.dataset.action === 'versus')) button.remove();
    }
    if (edition.id === 'demo') {
      const label = $('title-screen').querySelector('.edition');
      label.textContent = 'Demo · ' + edition.version;
      label.hidden = false;
    }
    const title = globalThis.WorldBelow.title.createTitle({
      root: $('title-screen'), touch: Boolean(touch),
      swoosh, chime, retreat,
      onChoose: action => {
        if (action === 'settings') openSettings();
        else if (action === 'story') goStoryMap();
        else goSelect(action);
      }
    });
    const storyMap = edition.story && globalThis.WorldBelow.storyMap.createStoryMap({
      root: $('story-map-screen'),
      swoosh,
      onBack: () => { retreat(); goTitle(); },
      onArena: stage => {
        chime();
        Object.assign(cfg, globalThis.WorldBelow.lineup.atlasPair(cfg));
        Snd.init(cfg);
        globalThis.WorldBelow.hud.preloadAvatars([cfg.p1, cfg.p2]);
        setScreen('vs');
        showVs({ p1: cfg.p1, p2: cfg.p2, mode: 'cpu', stage, fixedStage: true });
      }
    });
    // The fight's art starts to download while the fighters are being chosen, so the VS screen
    // is short. Once it is here, the fighters are made ready too.
    let wantedPair = null;
    const downloads = new Map(); // address → what stops it, or null once it is done
    function downloadFightArt({ p1, p2, s1, s2 }) {
      const { atlasFiles } = globalThis.WorldBelow.fighterRender, { portraitForSlot, BACKDROPS } = globalThis.WorldBelow.vs;
      const arena = window.ARENA_DATA?.[STAGES[cfg.stage].arena];
      const files = [portraitForSlot(p1, 0, s1).src, portraitForSlot(p2, 1, s2).src, BACKDROPS[p1], BACKDROPS[p2],
        ...[...arena?.layers ?? [], ...arena?.anims ?? []].map(entry => artSet.artUrl(entry.src, artSet.small)),
        ...atlasFiles(p1, s1), ...atlasFiles(p2, s2)];
      // A changed costume stops the art of the last one, which would hold up the new.
      for (const [file, stop] of downloads) if (stop && !files.includes(file)) stop.abort();
      for (const file of files) {
        if (!file || downloads.has(file)) continue;
        const stop = new AbortController();
        downloads.set(file, stop);
        progress.download(file, { signal: stop.signal })
          .then(() => downloads.set(file, null), () => downloads.delete(file)) // the VS screen asks again
          .then(makeReady);
      }
      const pair = wantedPair = [{ ch: p1, skin: s1 }, { ch: p2, skin: s2 }];
      function makeReady() {
        if (screen !== 'select' || pair !== wantedPair || files.some(file => file && downloads.get(file) !== null)) return;
        wantedPair = null;
        ensureSprites(pair);
      }
      makeReady();
    }
    const select = globalThis.WorldBelow.select.createSelect({
      root: $('select-screen'),
      playable: new Set(edition.fighters), opponent: edition.opponent, hideLocked: edition.id === 'demo',
      onBack: () => { retreat(); goTitle(); },
      onUnlock: retreat,
      onTurn: createMoveSound(() => Snd.play('ui_ring')),
      onCostume: () => Snd.play('ui_costume'),
      onPair: pair => { if (edition.id === 'demo') downloadFightArt(pair); },
      onLock: id => { chime(); Snd.say(id); }, // the announcer names the fighters that have a line
      onConfirm: ({ p1, p2, s1, s2, mode }) => {
        chime();
        Object.assign(cfg, { p1, p2, s1, s2 }); save();
        Snd.init(cfg);
        globalThis.WorldBelow.hud.preloadAvatars([p1, p2]);
        setScreen('vs'); showVs({ p1, p2, mode, stage: cfg.stage });
      }
    });
    const { drawFallbackStage } = globalThis.WorldBelow.stageRender;
    const { drawArenaPass } = globalThis.WorldBelow.arenaLayers;
    const vs = globalThis.WorldBelow.vs.createVs({
      root: $('vs-screen'),
      stages,
      // cfg already holds the matchup; mkFighter applies the mirror-match skin swap.
      ensureSprites: ensureMatchSprites,
      ensureStage,
      progress, showCount: edition.loadCount,
      // Ends what is still on its way, so that trying again starts new downloads.
      cancelLoads: async () => {
        for (const stop of downloads.values()) stop?.abort();
        progress.cancel();
        await Promise.all([spritesIdle(), arenas.idle()]);
        progress.reset();
      },
      onStage: createMoveSound(() => Snd.play('ui_arena'), 450),
      // Centre-camera thumbnail drawn with the match's arena renderer.
      drawPreview: (pctx, width, stage, stageTick) => {
        pctx.setTransform(width / W, 0, 0, width / W, 0, 0);
        const cx = (WORLD - W) / 2, spec = STAGES[stage], arena = arenas.get(spec.arena);
        if (arena) {
          const view = { cx, offsetY: 0, stageTick, reducedMotion: motion.matches };
          drawArenaPass(pctx, arena, view);
          drawArenaPass(pctx, arena, view, true);
        } else drawFallbackStage(pctx);
      },
      onBack: ({ fixedStage }) => { retreat(); if (fixedStage) goStoryMap(); else goSelect(); },
      onFight: ({ mode, stage }) => {
        chime();
        cfg.stage = stage; Snd.setStage(stage); save();
        const players = mode === 'human' ? [0, 1] : [0];
        useKeys(mode === 'human');
        if (!edition.controlsCard) { start(mode); return; }
        card.ask({ fighters: players.map(player => cfg['p' + (player + 1)]), devices: players.map(deviceOf) },
          () => start(mode), () => { retreat(); vs.focus(); });
      }
    });
    const rematch = () => { chime(); result.hide(); clearInputs(); resetMatch(); canvas.focus(); };
    const result = globalThis.WorldBelow.result.createResult({
      root: $('result-screen'), followUrl: edition.followUrl,
      onRematch: rematch, onSelect: () => { retreat(); goSelect(); }
    });
    const resultPlace = () => (screen === 'fight' ? globalThis.WorldBelow.hud.resultPlace(game, motion.matches) : null);
    // Runs once a frame.
    function showResult() {
      if (!edition.resultButtons) return;
      const place = resultPlace();
      if ((place !== null) === result.isOpen()) return;
      if (place === null) result.hide(); else result.show(place);
    }
    const deviceOf = player => (!controls.usesKeyboard(player) ? 'pad' : touch && player === 0 ? 'touch' : 'p' + (player + 1));
    const card = globalThis.WorldBelow.controlsCard.createControlsCard({
      root: $('controls-card'), onRead: chime
    });
    const panels = ['panel-menu'].map($);
    let prevPaused = false;
    const anyOpen = () => panels.some(p => !p.hidden) || settings.isOpen();
    const closeAll = () => {
      if (!anyOpen()) return false;
      panels.forEach(p => { p.hidden = true; });
      settings.hide();
      game.menu = false;
      delete document.body.dataset.menu;
      clearInputs();
      game.paused = prevPaused; syncUi();
      if (screen === 'fight') canvas.focus(); else ({ title, select, vs, story: storyMap })[screen].focus();
      return true;
    };
    // The pause screen is the only panel. keep: return to it with the same item chosen.
    const show = (id, keep = false) => {
      if (!anyOpen()) { prevPaused = game.paused; if (screen === 'fight') game.paused = true; }
      game.menu = true;
      clearInputs();
      panels.forEach(p => { p.hidden = p.id !== id; });
      document.body.toggleAttribute('data-menu', id === 'panel-menu');
      syncUi();
      pause.show({ keep });
    };
    const pause = globalThis.WorldBelow.pause.createPause({ root: $('panel-menu'), touch: Boolean(touch), swoosh, onChoose: act => { chime(); ACTS[act](); } });
    // In fullscreen a browser takes Esc to leave fullscreen. Keyboard Lock (Chrome, Edge)
    // hands Esc to the game instead; holding Esc still leaves fullscreen. Backspace is
    // the back key everywhere, so menus work without it.
    const phoneScreen = touch && globalThis.WorldBelow.touch.createFullscreen({ document, screen: window.screen });
    const fullscreen = () => {
      if (phoneScreen) { phoneScreen.toggle(); return; }
      if (document.fullscreenElement) document.exitFullscreen();
      else if (document.documentElement.requestFullscreen) {
        document.documentElement.requestFullscreen()
          .then(() => navigator.keyboard?.lock?.(['Escape']))
          .catch(() => {});
      }
    };

    // Settings shows the move list and keys of whoever paused: { player, device }.
    let pausedBy = { player: 0, device: 'p1' };
    let lastDevice = 'p1';   // the title screen's last input, keyboard or controller
    const keyboardWho = () => {
      const player = !controls.usesKeyboard(0) && controls.usesKeyboard(1) && game.mode === 'human' ? 1 : 0;
      return { player, device: touch ? 'touch' : player ? 'p2' : 'p1' };
    };
    const padButtons = () => ['1', '2'].flatMap(source => [...(controls.held(source) ?? [])]);
    function openPause(by) { pausedBy = by; Snd.play('ui_pause'); show('panel-menu'); }
    function openSettings(category) {
      const fight = screen === 'fight';
      const by = fight ? pausedBy : { player: 0, device: lastDevice === 'pad' ? 'pad' : touch ? 'touch' : 'p1' };
      // Open before hiding the pause menu so the paused state is kept.
      settings.show({ context: fight ? 'fight' : 'title', device: by.device, fighter: fight ? cfg['p' + (by.player + 1)] : null,
        category, buttons: padButtons() });
      panels.forEach(p => { p.hidden = true; });
      delete document.body.dataset.menu;
      clearInputs();
    }
    function closeSettings() {
      retreat();
      if (screen === 'fight') { show('panel-menu', true); settings.hide(); } else closeAll();
    }
    const applySetting = (key, value) => {
      const player = inputSettings.indexOf(key);
      if (player >= 0) {
        controls.assign(player, value);
        inputSettings.forEach((k, i) => { cfg[k] = controls.source(i); });
        clearInputs();
      } else {
        cfg[key] = value;
        if (key === 'keys2') useKeys(screen === 'fight' && game.mode === 'human');
        if (key === 'vol') Snd.setVol(value);
        if (key === 'music') Snd.setMusic(value);
        if (key === 'sfx') Snd.setSfx(value);
      }
      save();
    };
    const settings = globalThis.WorldBelow.settings.createSettings({
      root: $('settings-screen'), touch: Boolean(touch),
      get: key => (inputSettings.includes(key) ? controls.source(inputSettings.indexOf(key)) : cfg[key]),
      set: applySetting,
      label: (key, value, text) => (!inputSettings.includes(key) ? text
        : value !== 'keyboard' ? text + (controls.connected(value) ? ' · found' : ' · not found')
        : touch && key === 'inputP1' ? 'Touch buttons' : text),
      swoosh,
      act: key => { if (key === 'fullscreen') fullscreen(); },
      onClose: closeSettings
    });
    const ACTS = {
      resume: closeAll,
      settings: () => openSettings(),
      select: () => goSelect(),
      title: goTitle
    };
    function backFromPanel() {
      retreat();
      if (screen !== 'fight' || !$('panel-menu').hidden) closeAll(); else show('panel-menu');
    }

    function routeKey(e) {
      const tag = e.target && e.target.tagName;
      // Backspace goes back like Esc (Esc leaves fullscreen first in most browsers).
      // A held back key does not step back through several screens.
      if ((e.code === 'Backspace' || e.code === 'Escape') && !['INPUT', 'SELECT', 'TEXTAREA'].includes(tag)) {
        if (e.repeat) { e.preventDefault(); return; }
        const original = e;
        e = { code: 'Escape', key: 'Escape', repeat: false, ctrlKey: e.ctrlKey, altKey: e.altKey, metaKey: e.metaKey,
          target: e.target, pad: e.pad, preventDefault: () => original.preventDefault() };
      }
      if (e.pad === undefined) lastDevice = 'p1';
      if (settings.isOpen()) { if (e.pad === undefined) settings.key(e); return; }
      if (e.code === 'Escape' && anyOpen()) {
        e.preventDefault();
        backFromPanel();
        return;
      }
      if (card.isOpen()) { card.key(e); return; }
      if (result.isOpen()) { result.key(e); return; }
      if (!anyOpen() && screen === 'title') { if (!e.ctrlKey && !e.altKey && !e.metaKey) title.key(e); return; }
      if (!anyOpen() && screen === 'vs') { if (!e.ctrlKey && !e.altKey && !e.metaKey) vs.key(e); return; }
      if (!anyOpen() && screen === 'select') { if (!e.ctrlKey && !e.altKey && !e.metaKey) select.key(e); return; }
      if (!anyOpen() && screen === 'story') { if (!e.ctrlKey && !e.altKey && !e.metaKey) storyMap.key(e); return; }
      if (e.code === 'Escape') {
        e.preventDefault();
        if (game.phase === 'over') { retreat(); goSelect(); }
        else openPause(e.pad === undefined ? keyboardWho() : { player: e.pad, device: 'pad' });
        return;
      }
      if (!$('panel-menu').hidden && pause.key(e)) return;
      if (anyOpen()) return;
      if (tag === 'SELECT' || tag === 'INPUT') return;
      if (tag === 'BUTTON' && (e.code === 'Space' || e.code === 'Enter')) return;
      if (keyOwners.has(e.code)) {
        if (controls.usesKeyboard(keyOwners.get(e.code)) && !e.repeat) keys[e.code] = true;
        e.preventDefault(); return;
      }
      if (e.repeat) return;
      if (!edition.debugKeys && (e.code === 'KeyH' || e.code === 'KeyP')) return;
      if (e.code === 'KeyH') { game.debug = !game.debug; syncUi(); }
      else if (e.code === 'KeyP') { game.paused = !game.paused; syncUi(); }
      else if (e.code === 'Enter' && game.phase === 'over' && !edition.resultButtons) rematch();
    }
    // Browsers allow sound only after a key press, click or tap, so the title music starts with the first one.
    // The announcer's "World Below" follows from far away once the music has settled, once per visit, on the
    // title or the character select that first press opened.
    let greeted = false;
    const unlockSound = () => {
      Snd.init(cfg);
      if (Snd.ac?.state === 'suspended') Snd.ac.resume();
      if (greeted || !Snd.ac) return;
      greeted = true;
      setTimeout(() => { if ((screen === 'title' || screen === 'select') && !Snd.speaking) Snd.say('world_below'); }, 3000);
    };
    for (const type of ['keydown', 'pointerdown', 'pointerup']) window.addEventListener(type, unlockSound, true);
    window.addEventListener('keydown', routeKey);
    if (touch) {
      touch.onKey = (code, repeat = false) => routeKey({ code, repeat, preventDefault() {} });
      // Settings has its own full-screen switch.
      window.addEventListener('click', () => { if (!settings.isOpen()) phoneScreen.tap(); }, true);
    }
    window.addEventListener('keyup', e => { keys[e.code] = false; });
    // A call can cover a phone's page without hiding it.
    window.addEventListener('blur', () => { suspendInputs(); if (touch) interrupt(); });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) suspendInputs();
      if (!touch) return;
      // A call or another app: the fight waits in the pause menu, and the music stops until the player is back.
      if (document.hidden) { interrupt(); Snd.ac?.suspend(); } else Snd.ac?.resume();
    });
    const interrupt = () => { if (screen === 'fight' && game.phase !== 'over' && !anyOpen()) openPause(keyboardWho()); };
    if (touch) window.matchMedia('(orientation: portrait)').addEventListener('change', interrupt);
    // Poll browser state once per frame. The match reads the same snapshot on fixed ticks.
    function readGamepads() {
      try { return navigator.getGamepads?.() ?? []; }
      catch { return []; } // A browser or embedding policy can deny access.
    }
    // Controller menu input arrives as a key event marked with the player it came from.
    let padPlayer = 0;
    const sendKey = code => routeKey({ code, pad: padPlayer, preventDefault() {} });
    const menuDirections = [['u', 'ArrowUp'], ['d', 'ArrowDown'], ['l', 'ArrowLeft'], ['r', 'ArrowRight']];
    const p1Directions = { ArrowUp: 'KeyW', ArrowDown: 'KeyS', ArrowLeft: 'KeyA', ArrowRight: 'KeyD' };
    for (const type of ['gamepadconnected', 'gamepaddisconnected']) {
      window.addEventListener(type, e => controls.forget(e.gamepad.index));
    }
    let connectedPads = '';
    // Debug (H): raw controller readout for diagnosing per-browser/driver layouts.
    let padReadout = null;
    function showPadReadout() {
      if (!game.debug) { if (padReadout) padReadout.hidden = true; return; }
      if (!padReadout) {
        padReadout = document.createElement('pre');
        padReadout.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:9999;margin:0;padding:6px 8px;'
          + 'background:rgba(0,0,0,.8);color:#7f7;font:12px monospace;pointer-events:none;white-space:pre-wrap;max-width:95vw';
        document.body.append(padReadout);
      }
      padReadout.hidden = false;
      const lines = [...readGamepads()].filter(Boolean).map(p => '#' + p.index + ' ' + p.id + ' [' + (p.mapping || 'no mapping') + ']\n'
        + ' axes: ' + p.axes.map((a, i) => i + '=' + a.toFixed(2)).join(' ') + '\n'
        + ' buttons: ' + (p.buttons.map((b, i) => (b.pressed || b.value > 0.1) ? i + '=' + b.value.toFixed(2) : '').filter(Boolean).join(' ') || '-'));
      for (const source of ['1', '2']) if (controls.connected(source)) lines.push('Controller ' + source + ' axes seen as: ' + controls.describe(source));
      padReadout.textContent = lines.join('\n') || 'No controller visible to the browser';
    }
    function pollControllers() {
      if (document.hidden || !document.hasFocus()) return;
      const wasKeyboard = [controls.usesKeyboard(0), controls.usesKeyboard(1)];
      controls.poll(readGamepads());
      showPadReadout();
      wasKeyboard.forEach((was, player) => { if (was !== controls.usesKeyboard(player)) clearKeys(player); });
      const connected = ['1', '2'].map(controls.connected);
      if (connected.join() !== connectedPads) { connectedPads = connected.join(); settings.refresh(); }
      if (settings.isOpen()) {
        settings.pad(padButtons(), performance.now(), controls.scroll('1') + controls.scroll('2'));
        return;
      }
      const p1 = controls.source(0);
      const p2 = controls.source(1);
      const versus = screen === 'fight' ? game.mode === 'human'
        : (screen === 'select' || screen === 'vs') && lastMenuMode === 'versus';
      const fightersLocked = screen === 'select' && !$('select-confirm').disabled;
      const first = (screen === 'title' || screen === 'story') && !controls.connected(p1) ? '1' : p1;
      // In a fight and its menus any connected controller can pause and navigate, even one
      // not assigned to a player; it counts as Player 2 only when assigned to P2 in 2 Players.
      const anyPad = anyOpen() || screen === 'fight';
      const sources = anyPad ? ['1', '2'] : versus ? [first, p2] : [first];
      sources.forEach((source, index) => {
        const player = anyPad ? Number(versus && source === p2) : index;
        const pressed = controls.pressed(source);
        if (!pressed?.size) return;
        padPlayer = player; lastDevice = 'pad';
        const dir = menuDirections.find(([action]) => pressed.has(action))?.[1];
        if (anyOpen()) {
          if (pressed.has('hk') || pressed.has('menu')) sendKey('Escape');
          else if (!$('panel-menu').hidden) {
            if (pressed.has('lk')) pause.choose();
            else if (dir) sendKey(dir);
          }
        } else if (screen === 'fight') {
          if (pressed.has('menu') || (result.isOpen() && pressed.has('hk'))) sendKey('Escape');
          else if (result.isOpen()) { if (pressed.has('lk')) sendKey('Enter'); else if (dir) sendKey(dir); }
          else if (pressed.has('lk') && game.phase === 'over' && !edition.resultButtons) sendKey('Enter');
        } else if (screen === 'select' && pressed.has('lp')) {
          const right = versus ? player === 1 : $('select-screen').querySelector('.costume.p1').hidden;
          sendKey(right ? 'KeyO' : 'KeyQ');
        } else if (screen === 'select' && versus) {
          if (pressed.has('view')) sendKey('Escape');
          else if (pressed.has('hk')) sendKey(player ? 'KeyN' : 'KeyG');
          else if (pressed.has('lk')) sendKey(fightersLocked ? 'Enter' : player ? 'KeyM' : 'KeyF');
          else if (dir) sendKey(player ? dir : p1Directions[dir]);
        } else {
          if (pressed.has('hk')) sendKey('Escape');
          else if (pressed.has('lk')) sendKey('Enter');
          else if (dir) sendKey(dir);
        }
      });
    }

    if (document.fonts && document.fonts.load) {
      // The HUD uses the title and select screens' Cinzel.
      document.fonts.load('700 40px "Cinzel"').then(r => { if (r && r.length) setFont('"Cinzel", Georgia, serif'); }).catch(() => {});
    }
    makeTextures();
    setMode('demo');
    syncUi();
    goTitle();
    // Before the first tap: the sounds that start then would hold these up.
    if (edition.id === 'demo') select.preload(src => Object.assign(new Image(), { fetchPriority: 'high', src }));
    // Render at the real display resolution; game logic keeps its 960x540 coordinates.
    let scale = 1;
    function fitCanvas() {
      const r = canvas.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
      const w = Math.max(W, Math.min(artSet.phone ? 1280 : 3840, Math.round(r.width * dpr)));
      if (w !== canvas.width) { canvas.width = w; canvas.height = Math.round(w * 9 / 16); }
      scale = canvas.width / W;
    }
    window.addEventListener('resize', fitCanvas);
    document.addEventListener('fullscreenchange', fitCanvas);
    fitCanvas();
    let last = 0, acc = 0;
    function loop(ts) {
      if (!last) last = ts;
      acc += Math.min(100, ts - last) * cfg.speed; last = ts;
      pollControllers();
      showResult();
      touch?.show(screen !== 'fight' || anyOpen() || resultPlace() !== null ? 'menu' : game.phase === 'over' ? 'over' : 'fight',
        { back: screen !== 'title' || anyOpen(), costumes: screen === 'select' && !anyOpen(), loading: screen === 'vs' && vs.loading() });
      let n = 0;
      while (acc >= STEP && n < 6) { if (!game.paused && screen === 'fight') tick(); acc -= STEP; n++; }
      if (n === 6) acc = 0;
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      if (screen === 'fight') render(ctx, { arena: arenas.get(STAGES[cfg.stage].arena), reducedMotion: motion.matches, rematchHint: !edition.resultButtons });
      requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);
  }

  if (isNode) module.exports = { boot };
  else (globalThis.WorldBelow ??= {}).browser = { boot };
})();
