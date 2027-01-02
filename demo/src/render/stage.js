(() => {
  'use strict';

  const isNode = typeof module === 'object' && module.exports;
  const { W, H, FLOOR } = isNode ? require('../world.js') : globalThis.WorldBelow.world;

  // Covers the jump camera and shake even when no stage images are available.
  function drawFallbackStage(ctx, offsetY = 0) {
    const margin = 20;
    const horizon = FLOOR - 14;
    const left = -margin;
    const width = W + margin * 2;
    const top = -offsetY - margin;
    const wall = ctx.createLinearGradient(0, top, 0, horizon);
    wall.addColorStop(0, '#141620');
    wall.addColorStop(1, '#2b2935');
    ctx.fillStyle = wall;
    ctx.fillRect(left, top, width, horizon - top);

    const floor = ctx.createLinearGradient(0, horizon, 0, H);
    floor.addColorStop(0, '#49454e');
    floor.addColorStop(1, '#22232d');
    ctx.fillStyle = floor;
    ctx.fillRect(left, horizon, width, H + margin - horizon);
    ctx.fillStyle = '#615b63';
    ctx.fillRect(left, horizon, width, 1);
  }

  const api = { drawFallbackStage };
  if (isNode) module.exports = api;
  else (globalThis.WorldBelow ??= {}).stageRender = api;
})();
