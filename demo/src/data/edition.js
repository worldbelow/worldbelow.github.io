// What each edition of the game offers. tools/build_demo.py names its edition in
// WB_EDITION; on this computer /?edition=demo previews it from the source files.
(() => {
  'use strict';

  const EDITIONS = {
    full: {
      id: 'full',
      fighters: ['hope', 'mortis', 'arghal', 'destiny', 'hui'],
      stages: ['rain-dark-city', 'martinez-cryo-lab', 'forest-refuge', 'thorg-workshop', 'guardian-approach', 'world-heart', 'military-base'],
      menu: ['story', 'solo', 'versus', 'training', 'soon', 'settings'], traits: true,
      opponent: 'mortis', storageKey: 'tf-settings', debugKeys: true, story: true,
      controlsCard: false, resultButtons: false, touch: false, loadCount: false, followUrl: null, version: '',
    },
    demo: {
      id: 'demo',
      fighters: ['hope', 'arghal'],
      stages: ['rain-dark-city', 'forest-refuge', 'martinez-cryo-lab'],
      menu: ['solo', 'versus', 'training', 'settings'], traits: false,
      opponent: 'arghal', storageKey: 'wb-demo-settings', debugKeys: false, story: false,
      controlsCard: true, resultButtons: true, touch: true, loadCount: true, followUrl: '../updates.html', version: '0.1',
    },
  };

  const resolveEdition = name => (Object.hasOwn(EDITIONS, name) ? EDITIONS[name] : EDITIONS.full);

  function activeEdition(built, { hostname = '', search = '' } = {}) {
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(hostname);
    return resolveEdition(built ?? (local ? new URLSearchParams(search).get('edition') : 'full'));
  }

  // Saved settings can name a fighter or arena that this edition leaves out.
  function allowedConfig(edition, { p1, p2, stage }) {
    const { fighters, stages, opponent } = edition;
    return { p1: fighters.includes(p1) ? p1 : 'hope', p2: fighters.includes(p2) ? p2 : opponent,
      stage: stages.includes(stage) ? stage : stages[0] };
  }

  const api = { EDITIONS, resolveEdition, activeEdition, allowedConfig };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    Object.assign(globalThis.WorldBelow ??= {}, { editions: api, edition: activeEdition(globalThis.WB_EDITION, location) });
  }
})();
