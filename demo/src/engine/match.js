(() => {
  'use strict';

  const isNode = typeof module === 'object' && module.exports;
  const { WORLD, INTRO } = isNode ? require('../world.js') : globalThis.WorldBelow.world;
  const { CHARS } = isNode ? require('../data/fighters.js') : globalThis.WorldBelow.fighters;
  const { MOVES } = isNode ? require('../data/moves.js') : globalThis.WorldBelow.moves;
  const { DEFAULT_STAGE } = isNode ? require('../data/stages.js') : globalThis.WorldBelow.stages;
  const { ZERO, relToRaw, readInput } = isNode ? require('./input.js') : globalThis.WorldBelow.input;
  const { aiInput, createRandom } = isNode ? require('./ai.js') : globalThis.WorldBelow.ai;
  const { startMove, stepFighter, physics, separate, stepProj, meleeHits, stepPounce, stepOrbCombo, stepPoisonClouds } = isNode ? require('./combat.js') : globalThis.WorldBelow.combat;

  const { stepTraits } = isNode ? require('./traits.js') : globalThis.WorldBelow.traits;

  // 16 hitstop ticks, 80 slow ticks that advance 27 round ticks, then 19 at full speed.
  const KO_POSE = 115;

  // Ticks a finished round stays on screen. The match-deciding one makes way for the victory screen; the others
  // wait until the announcer has named the winner (at tick 70), and a flawless one for the second line as well.
  // The ticks of a run cycle when a foot comes down: the `contact` frames of `run` in assets/sprites/<fighter>.json.
  const RUN_FEET = { default: { cycle: 18, feet: [0, 9] }, destiny: { cycle: 25, feet: [0, 12] }, hui: { cycle: 24, feet: [0, 12] } };
  const FIRE_THROW = 166, BATS_FLY = 155, RING_FALLS = 184, LEAVES_STOP = 188; // THROW, the start of SWARM, RESULT - FALL, while Hui's leaves hang still
  const RESULT = 200, NEXT_ROUND = 240, FLAWLESS_NEXT_ROUND = 390;

  function createMatch({ readPlayer = () => ZERO, playSound = () => {}, say = () => {}, random = createRandom(), traits = false } = {}) {
    const cfg = { p1: 'ember', s1: 0, p2: 'tide', s2: 0, stage: DEFAULT_STAGE, speed: 1, vol: 0.6, music: true, sfx: true, blood: true, tex: true, diff: 'normal', keys2: 'numpad',
      // Match rules: seconds per round (0 = no time limit) and round wins needed.
      roundTime: 99, winRounds: 2 };
    function mkFighter(i) {
      const ch = i ? cfg.p2 : cfg.p1;
      const count = CHARS[ch].skins.length;
      // Older saved matches can still request a retired colour.
      let skin = (i ? cfg.s2 : cfg.s1) % count;
      if (i && cfg.p1 === cfg.p2 && cfg.s1 % count === skin) skin = (skin + 1) % count;
      return {
        i, ch, skin, x: WORLD / 2 + (i ? 150 : -150), y: 0, vx: 0, vy: 0, face: i ? -1 : 1,
        hp: 100, orbEnergy: 0, state: 'stand', t: 0,
        move: null, moveId: '', mt: 0, hitDone: false, hitN: 0, contact: false, stun: 0,
        crouching: false, skipCrouchEntry: false, blocking: false, guardHeld: false, running: false, airUsed: false,
        hist: [], buf: null, prev: {}, inp: {},
        comboHits: 0, comboDmg: 0, juggle: 0, idle: 0, wins: 0, poison: 0, trait: null, strikeT: 0, tookHit: false,
        flash: 0, runTicks: 0, walkTicks: 0, walkDirection: 0, idleTicks: 0, animTicks: 0, jumpDirection: 0, landingTicks: 0,
        ai: { q: [], cd: 20, hold: {} },
      };
    }
    const game = {
      cfg, traits, f: [mkFighter(0), mkFighter(1)], proj: [], fx: [], clouds: [], latch: null, orb: null,
      phase: 'intro', pt: 0, finish: null, round: 1, timer: cfg.roundTime || 99, tf: 0, winner: null, msg: '', sub: '',
      hitstop: 0, slow: 0, dim: 0, shake: 0, frame: 0, stageTick: 0, mode: 'cpu', debug: false, paused: false,
      combo: [null, null], callouts: [null, null], stats: { combos: 0, maxCombo: 0, specials: 0, rounds: 0, counters: 0, grabs: 0, poisons: 0 },
    };
    const nameOf = i => CHARS[game.f[i].ch].name;

    function resetRound() {
      const g = game;
      g.f.forEach((f, i) => {
        const next = mkFighter(i);
        next.wins = f.wins;
        if (next.ch === f.ch) next.orbEnergy = f.orbEnergy;
        g.f[i] = next;
      });
      g.proj = []; g.fx = []; g.clouds = []; g.latch = null; g.orb = null; g.phase = 'intro'; g.pt = 0; g.finish = null; g.timer = g.cfg.roundTime || 99; g.tf = 0;
      g.winner = null; g.hitstop = 0; g.slow = 0; g.dim = 0; g.shake = 0; g.combo = [null, null]; g.callouts = [null, null]; g.sub = '';
    }
    function resetMatch() {
      game.f.forEach(f => { f.wins = 0; f.orbEnergy = 0; });
      game.round = 1;
      resetRound();
    }
    function setMode(m) { game.mode = m; resetMatch(); }

    let behindTicks = 0; // how long the blocking Training opponent has faced away
    function p2Raw(inputLocked) {
      const g = game, f = g.f[1], o = g.f[0];
      switch (g.mode) {
        case 'human': return readPlayer(1);
        case 'dummy': return ZERO;
        case 'blockdummy': // It turns round half a second after being crossed, by letting go for a tick.
          behindTicks = (o.x - f.x) * f.face < 0 ? behindTicks + 1 : 0;
          return behindTicks > 30 && !g.hitstop ? ZERO : relToRaw(f, { bl: 1 });
        default: return inputLocked ? ZERO : aiInput(g, f, o, random);
      }
    }

    /* ---------- Round flow ---------- */
    // Marks the win that decides the match, for the closing camera. `pose` is how many
    // ticks later the victory pose starts, counting hitstop and slow motion.
    function markFinish(pose) {
      const w = game.f[game.winner];
      if (w && w.wins + 1 >= game.cfg.winRounds) game.finish = { t: 0, pose, winner: w.i, x: w.x, face: w.face, standing: game.f[1 - w.i].hp > 0 };
    }
    function roundLogic() {
      const g = game, [a, b] = g.f, training = g.mode === 'dummy' || g.mode === 'blockdummy';
      g.pt++;
      if (g.phase === 'intro') {
        g.msg = g.pt < INTRO.fight ? 'ROUND ' + g.round : 'FIGHT';
        if (g.pt === 1) say('round_' + g.round);
        if (g.pt === INTRO.fight) { playSound('gong'); say('fight'); }
        if (g.pt >= INTRO.end) { g.phase = 'fight'; g.pt = 0; g.msg = ''; }
      } else if (g.phase === 'fight') {
        if (g.latch || g.orb?.phase === 'combo') return;
        if (training) {
          for (const f of g.f) { if (f.idle > 50 && f.hp < 100) f.hp = Math.min(100, f.hp + 2); if (f.hp <= 0) f.hp = 1; }
        } else if (g.cfg.roundTime && ++g.tf >= 60) {
          g.tf = 0; g.timer--;
          if (g.timer > 0 && g.timer <= 10) playSound('heartbeat', 1.3 - g.timer * 0.05); // louder as the time runs out
        }
        if (a.hp <= 0 || b.hp <= 0) {
          g.phase = 'ko'; g.pt = 0;
          g.winner = a.hp <= 0 && b.hp <= 0 ? null : (a.hp > 0 ? 0 : 1);
          g.msg = 'Knockout!'; g.sub = '';
          g.hitstop = 16; g.slow = 80; g.shake = Math.max(g.shake, 12);
          playSound('ko');
          markFinish(KO_POSE);
        } else if (g.cfg.roundTime && g.timer <= 0) {
          g.phase = 'ko'; g.pt = 0; g.timer = 0;
          g.winner = a.hp === b.hp ? null : (a.hp > b.hp ? 0 : 1);
          g.msg = 'TIME OUT'; g.sub = '';
          markFinish(46);
        }
      } else if (g.phase === 'ko') {
        if (g.pt === 1) say(g.msg === 'TIME OUT' ? 'time_up' : 'knockout'); // after the hitstop, so the crash doesn't cover "Knockout"
        if (g.pt === 70) {
          if (g.winner === null) { g.msg = 'DRAW'; say('draw'); }
          else { g.msg = nameOf(g.winner) + ' WINS'; g.sub = g.f[g.winner].tookHit ? '' : 'FLAWLESS VICTORY'; say(g.f[g.winner].ch + '_wins'); }
        }
        if (g.winner !== null && g.pt > 45) {
          const w = g.f[g.winner];
          if (w.state === 'stand' || w.state === 'crouch') {
            w.state = 'win';
            if (w.ch === 'arghal') playSound('arghal_victory');
            if (w.ch === 'mortis') playSound('mortis_victory');
            if (w.ch === 'hope') playSound('hope_victory');
            if (w.ch === 'destiny') playSound('destiny_victory');
            if (w.ch === 'hui') playSound('hui_victory');
          }
          // The match-deciding win: what brings the crest sets off for it (src/render/victoryEndings.js).
          if (g.finish && w.state === 'win') {
            if (g.pt === FIRE_THROW && w.ch === 'arghal') playSound('arghal_victory_throw');
            if (g.pt === BATS_FLY && w.ch === 'hope') playSound('hope_victory_bats');
            if (g.pt === RING_FALLS && w.ch === 'destiny') playSound('destiny_victory_ring');
            if (g.pt === LEAVES_STOP && w.ch === 'hui') playSound('hui_victory_bell');
          }
        }
        if (g.pt === NEXT_ROUND && g.sub) say('flawless_victory');
        if (g.pt >= (g.finish ? RESULT : g.sub ? FLAWLESS_NEXT_ROUND : NEXT_ROUND)) {
          g.stats.rounds++;
          if (g.winner !== null) g.f[g.winner].wins++;
          if (g.winner !== null && g.f[g.winner].wins >= g.cfg.winRounds) { g.phase = 'over'; g.pt = 0; }
          else { g.round++; resetRound(); }
        }
      } else if (g.phase === 'over') {
        if (g.pt === NEXT_ROUND - RESULT && g.sub) say('flawless_victory');
        if (g.mode === 'demo' && g.pt > 200) resetMatch();
      }
    }

    function tick() {
      const g = game, [a, b] = g.f;
      if (g.finish) g.finish.t++;
      const orb = g.orb;
      const cutIn = orb?.phase === 'title' || orb?.phase === 'panel';
      const owner = orb && g.f[orb.owner];
      const knee = orb?.guard && MOVES[orb.move];
      const kneePending = knee && orb.phase === 'opener' && !owner.hitDone && owner.mt < knee.su + knee.ac;
      if (!cutIn) g.stageTick++;
      const free = g.phase === 'fight';
      const lockA = cutIn ? ZERO : kneePending && owner === b ? orb.guard : undefined;
      const lockB = cutIn ? ZERO : kneePending && owner === a ? orb.guard : undefined;
      const aRaw = g.mode === 'demo' ? (!free || lockA ? ZERO : aiInput(g, a, b, random)) : (free ? readPlayer(0) : ZERO);
      readInput(a, aRaw, g.frame, lockA);
      readInput(b, free ? p2Raw(lockB) : ZERO, g.frame, lockB);
      if (g.hitstop > 0) { g.hitstop--; return; }
      if (g.slow > 0) { g.slow--; if (g.slow % 3) return; }
      if (cutIn) {
        const attack = MOVES[orb.move].orb;
        orb.t++;
        if (orb.phase === 'title' && orb.t >= attack.title) {
          orb.phase = 'panel'; orb.t = 0;
        } else if (orb.phase === 'panel' && orb.t >= attack.panel) {
          orb.phase = 'opener';
          startMove(g, owner, orb.move, playSound);
        }
        return;
      }
      if (free && !g.latch && !g.orb) {
        const ready = g.f.find(f => CHARS[f.ch].orbMove && f.orbEnergy >= 100 && f.inp.orbPressed &&
          f.y === 0 && (f.state === 'stand' || (f.state === 'crouch' && f.inp.down)));
        if (ready) {
          const defender = g.f[1 - ready.i];
          ready.orbEnergy = 0;
          ready.vx = 0;
          ready.face = defender.x >= ready.x ? 1 : -1;
          const move = CHARS[ready.ch].orbDownMove && ready.inp.down ? CHARS[ready.ch].orbDownMove : CHARS[ready.ch].orbMove;
          const phase = MOVES[move].orb.title ? 'title' : 'opener';
          g.orb = { owner: ready.i, move, phase, t: 0 };
          if (phase === 'title') {
            // A fallen opponent has no guard to keep: they may block as they stand up.
            if (defender.state !== 'down' && defender.state !== 'getup') g.orb.guard = { bl: defender.blocking, down: defender.crouching };
            playSound(MOVES[move].orb.sfx ?? 'charge');
          } else {
            ready.hist.length = 0;
            startMove(g, ready, move, playSound);
          }
          return;
        }
      }
      g.frame++;
      const previousStates = [a.state, b.state], orbBefore = [a.orbEnergy, b.orbEnergy];
      const previousX = [a.x, b.x];
      for (const f of g.f) if (f.landingTicks > 0) f.landingTicks--;
      if (g.orb?.phase === 'combo') stepOrbCombo(g, playSound);
      else if (g.latch) stepPounce(g, playSound);
      else {
        stepFighter(g, a, b, playSound); stepFighter(g, b, a, playSound);
        physics(g, a, playSound); physics(g, b, playSound); separate(a, b);
      }
      stepProj(g, playSound);
      stepPoisonClouds(g, playSound);
      if (g.phase === 'fight') { meleeHits(g, a, b, playSound); meleeHits(g, b, a, playSound); }
      stepTraits(g);
      if (g.orb?.phase === 'opener' && g.f[g.orb.owner].move !== MOVES[g.orb.move]) g.orb = null;
      roundLogic();
      if (g.phase !== 'fight') g.orb = null;
      else if (g.f.some(f => f.orbEnergy >= 100 && orbBefore[f.i] < 100)) playSound('orb_ready');
      // Sample the resolved state so hits and other interruptions end the walk on this tick.
      for (const f of g.f) {
        const freeStanding = f.state === 'stand' && !f.blocking;
        const cycle = CHARS[f.ch].walkCycle;
        const travel = f.x - previousX[f.i];
        const walking = freeStanding && !f.running && Math.abs(f.vx) > 0.1 &&
          (!cycle || travel * Math.sign(f.vx) > 0.001);
        f.runTicks = freeStanding && f.running ? f.runTicks + 1 : 0;
        if (f.runTicks) {
          const { cycle, feet } = RUN_FEET[f.ch] ?? RUN_FEET.default;
          if (feet.includes((f.runTicks - 1) % cycle)) playSound('step');
        }
        // Once interrupted, a landing must not resume when movement stops.
        if (!freeStanding || walking || f.running) f.landingTicks = 0;
        const walkDirection = walking ? Math.sign(f.vx) * f.face : 0;
        if (cycle && walking) {
          // Start at guard width. Reverse around the same support foot, and
          // advance only by the distance left after wall and body separation.
          const phase = !f.walkDirection ? cycle / 4 - 1 :
            f.walkDirection === walkDirection ? f.walkPhase : cycle - f.walkPhase;
          f.walkPhase = (phase + Math.min(1, travel / f.vx)) % cycle;
        }
        if (!walking) f.walkTicks = 0;
        else if (f.walkDirection !== walkDirection) f.walkTicks = 1;
        else f.walkTicks++;
        f.walkDirection = walkDirection;
        const atRest = freeStanding && !walking && !f.running && f.landingTicks === 0;
        f.idleTicks = atRest ? f.idleTicks + 1 : 0;
        // Low blocks and crouching attacks already put the fighter in low guard.
        f.skipCrouchEntry = f.state === 'crouch' &&
          (f.blocking || previousStates[f.i] === 'attack' || f.skipCrouchEntry);
        f.animTicks = f.state === previousStates[f.i] ? f.animTicks + 1 : 0;
      }
      for (const e of g.fx) e.t++;
      g.fx = g.fx.filter(e => e.t < e.life);
      for (let i = 0; i < 2; i++) if (g.combo[i] && --g.combo[i].t <= 0) g.combo[i] = null;
      if (g.dim > 0) g.dim--;
      if (g.shake > 0) g.shake *= 0.85;
      if (g.shake < 0.3) g.shake = 0;
    }

    return { game, cfg, tick, setMode, resetMatch, mkFighter };
  }

  if (isNode) module.exports = { createMatch, RUN_FEET };
  else (globalThis.WorldBelow ??= {}).match = { createMatch };
})();
