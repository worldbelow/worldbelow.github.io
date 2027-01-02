(() => {
  'use strict';

  const isNode = typeof module === 'object' && module.exports;
  const DEFAULT_STAGE = 'rain-dark-city';
  const STAGES = {
    'rain-dark-city': { name: 'Novaris City', arena: 'rain-dark-city', drone: 49 },
    'martinez-cryo-lab': { name: 'Cryo Labs', arena: 'martinez-cryo-lab', drone: 49 },
    'forest-refuge': { name: 'Forest Refuge', arena: 'forest-refuge', drone: 46.25 },
    'thorg-workshop': { name: 'Workshop', arena: 'thorg-workshop', drone: 55 },
    'guardian-approach': { name: 'Guardian Approach', arena: 'guardian-approach', drone: 46.25 },
    'world-heart': { name: 'World Heart', arena: 'world-heart', drone: 49 },
    'military-base': { name: 'Military Base', arena: 'military-base', drone: 49 },
    'jean-paul-tower': { name: 'Jean Paul’s Tower', arena: 'jean-paul-tower', drone: 49 },
    'mountain-temple': { name: 'Hidden Temple', arena: 'mountain-temple', drone: 49 },
    'arctic-ice': { name: 'Arctic Ice', arena: 'arctic-ice', drone: 49 },
  };

  function resolveStage(id) {
    return Object.hasOwn(STAGES, id) ? id : DEFAULT_STAGE;
  }

  const api = { STAGES, DEFAULT_STAGE, resolveStage };
  if (isNode) module.exports = api;
  else (globalThis.WorldBelow ??= {}).stages = api;
})();
