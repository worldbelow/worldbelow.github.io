(() => {
  'use strict';

  const isNode = typeof module === 'object' && module.exports;
  const { W, H, FLOOR, WORLD, hash, combatView } = isNode ? require('../world.js') : globalThis.WorldBelow.world;
  const { drawFighter, drawShadows } = isNode ? require('./fighters.js') : globalThis.WorldBelow.fighterRender;
  const { drawFallbackStage } = isNode ? require('./stage.js') : globalThis.WorldBelow.stageRender;
  const { STAGES } = isNode ? require('../data/stages.js') : globalThis.WorldBelow.stages;
  const { drawArenaPass } = isNode ? require('./arenaLayers.js') : globalThis.WorldBelow.arenaLayers;
  const { drawFx, drawBiteSprays, drawSmudges, drawMortisTrails } = isNode ? require('./effects.js') : globalThis.WorldBelow.effects;
  const { drawDebug, drawHud, drawOrbOverlay } = isNode ? require('./hud.js') : globalThis.WorldBelow.hud;
  const { drawArghalBack } = isNode ? require('./arghalFx.js') : globalThis.WorldBelow.arghalFx;
  const { victoryShot, victoryView, drawFocus } = isNode ? require('./victoryCamera.js') : globalThis.WorldBelow.victoryCamera;
  const { endingFor = () => null } = isNode ? require('./victoryEndings.js') : (globalThis.WorldBelow.victoryEndings ?? {});
  const { drawDestinyBack } = isNode ? require('./destinyFx.js') : globalThis.WorldBelow.destinyFx;
  const { drawHuiBack, orbStage, drawOrbArena, drawOrbLeaves, drawSilhouettes, drawOrbWhite } = isNode ? require('./huiFx.js') : globalThis.WorldBelow.huiFx;

  const renderFrames = new WeakMap();

  // Lead the chase, then return to the regular midpoint before release.
  // Sampling the combo clock also keeps frame stepping and hitstop stationary.
  function orbCameraX(g, normalX) {
    const orb = g.orb;
    if (orb?.phase !== 'combo' || !orb.flightStart) return normalX;
    const attacker = g.f[orb.owner], start = orb.flightStart[0];
    const u = (attacker.mt - start) / (attacker.move.orb.duration - start);
    const lead = 92 * Math.sin(Math.PI * u) * orb.flightScale;
    return Math.max(0, Math.min(WORLD - W, normalX + attacker.face * lead));
  }

  function render(ctx, g, { arena, reducedMotion = false, rematchHint = true } = {}) {
    const { cx: normalX, offsetY } = combatView(g.f);
    const shot = victoryShot(g, reducedMotion);
    const ending = shot && endingFor(g, g.f[shot.winner].ch);
    if (ending?.loser) shot.fade[1 - shot.winner] *= ending.loser(g.f[shot.winner]);
    const closing = shot && victoryView(shot, g.f[shot.winner], { cx: normalX, offsetY });
    const cx = closing ? closing.cx : reducedMotion ? normalX : orbCameraX(g, normalX);
    const freeze = g.orb?.phase === 'title' || g.orb?.phase === 'panel';
    const rt = (renderFrames.get(g) ?? 0) + (freeze ? 0 : 1);
    renderFrames.set(g, rt);
    ctx.save();
    if (g.shake && !reducedMotion) ctx.translate((hash(rt * 2) - 0.5) * g.shake * 2, (hash(rt * 2 + 1) - 0.5) * g.shake * 2);
    if (shot?.tilt) { ctx.translate(W / 2, H / 2); ctx.rotate(shot.tilt); ctx.translate(-W / 2, -H / 2); }
    const kick = ending?.shake?.(g, g.f[shot.winner]) ?? 0;
    if (kick) ctx.translate(kick * 0.4, kick);
    if (closing) { ctx.translate(closing.x, closing.y); ctx.scale(closing.zoom, closing.zoom); }
    else ctx.translate(0, offsetY);
    const view = { cx: closing ? closing.arenaCx : cx, offsetY, stageTick: g.stageTick, reducedMotion };
    const imageStage = arena && arena.id === STAGES[g.cfg.stage]?.arena;
    if (imageStage) drawArenaPass(ctx, arena, view);
    else drawFallbackStage(ctx, offsetY);
    const dark = Math.max(g.dim / 16 * 0.3, g.slow > 0 ? 0.4 * (1 - (shot?.glide ?? 0)) : 0);
    if (dark > 0) { ctx.fillStyle = 'rgba(0,0,0,' + dark + ')'; ctx.fillRect(-20, -offsetY - 20, W + 40, H + 40); }
    const stage = orbStage(g, reducedMotion);
    drawOrbArena(ctx, stage);
    if (stage?.silhouette) {
      drawSilhouettes(ctx, c => { for (const f of g.f) drawFighter(c, f, cx, rt, g.cfg.tex, g.cfg.blood); });
      ctx.restore();
      return;
    }
    // Both shadows lie on the floor beneath both fighters and their effects.
    drawShadows(ctx, g.f, cx, g.cfg.tex, g.cfg.blood, H - FLOOR - offsetY, shot?.fade);
    drawSmudges(ctx, g, cx);
    drawMortisTrails(ctx, g, cx);
    drawBiteSprays(ctx, g, cx, true);
    drawArghalBack(ctx, g, cx);
    drawDestinyBack(ctx, g, cx);
    drawHuiBack(ctx, g, cx, reducedMotion);
    const foreground = shot?.winner ?? (g.orb?.phase === 'combo' ? g.orb.owner : g.latch?.owner) ?? (g.f[0].state === 'attack' ? 0 : 1);
    const order = [1 - foreground, foreground];
    for (const i of order) {
      const f = g.f[i];
      if (i === shot?.winner) { drawFocus(ctx, shot, f.x - cx); ending?.behind?.(ctx, f, f.x - cx); }
      const shove = g.fx.findLast(e => e.type === 'smokeWallPush' && e.fighter === i);
      const visualOffset = shove ? shove.dx * (1 - shove.t / shove.life) ** 2 : 0;
      const lift = i === shot?.winner ? 0 : ending?.lift?.(g.f[shot.winner], f) ?? 0;
      if (lift) { ctx.save(); ctx.translate(0, lift); }
      drawFighter(ctx, f, cx - visualOffset, rt, g.cfg.tex, g.cfg.blood, shot?.fade[i]);
      if (lift) ctx.restore();
    }
    ending?.scene?.(ctx, g.f[shot.winner], g.f[shot.winner].x - cx);
    drawFx(ctx, g, cx, reducedMotion);
    drawOrbLeaves(ctx, stage, cx, reducedMotion);
    drawBiteSprays(ctx, g, cx, false);
    if (g.debug) drawDebug(ctx, g, cx);
    if (imageStage) drawArenaPass(ctx, arena, view, true);
    ctx.restore();
    if (g.phase === 'ko' && g.pt < 6 && g.msg === 'Knockout!') { ctx.fillStyle = 'rgba(255,255,255,' + (0.7 - g.pt * 0.12) + ')'; ctx.fillRect(0, 0, W, H); }
    drawHud(ctx, g, undefined, undefined, reducedMotion, rematchHint);
    if (ending?.between) {
      const f = g.f[shot.winner], from = ending.source?.(f, f.x - cx) ?? { x: f.x - cx, y: FLOOR };
      ending.between(ctx, g, { x: from.x * closing.zoom + closing.x, y: from.y * closing.zoom + closing.y }, { x: shot.titleX, y: 243 });
    }
    drawOrbOverlay(ctx, g);
    drawOrbWhite(ctx, stage);
  }

  if (isNode) module.exports = { render };
  else (globalThis.WorldBelow ??= {}).renderer = { render };
})();
