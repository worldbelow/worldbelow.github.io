(() => {
  'use strict';

  const isNode = typeof module === 'object' && module.exports;
  const { STAGES } = isNode ? require('./data/stages.js') : globalThis.WorldBelow.stages;

  /* ============================================================
     Sound registry — one entry per sound ID the game can play.
     `cat` is the mix category from docs/13-AUDIO-DESIGN.md. `synth`
     generates the sound; a future recorded file with the same ID
     can replace it, and the synth stays as the fallback.
     ============================================================ */
  const rnd = (lo, hi) => lo + Math.random() * (hi - lo); // audio-only variation, never gameplay
  const sfx = synth => ({ cat: 'sfx', synth });
  const SOUNDS = {
    // ----- menus -----
    ui_swoosh: { cat: 'ui', synth: (s, t) => { const v = rnd(0.94, 1.06); // a soft breath of air, never quite the same twice
                                      s.swell(t, 0.13, 0.75, 'bandpass', [240 * v, 850 * v, 300 * v], 0.42);
                                      s.swell(t + 0.02, 0.12, 0.5, 'bandpass', [1100 * v, 2400 * v, 1000 * v], 0.06); } },
    // The character ring turning: three recordings landing together, built by tools/ring_sound.py. A soft knock stands in for the file.
    ui_ring:   { cat: 'ui', file: 'assets/audio/ui/ring.wav', gain: 0.32, synth: (s, t) => { s.noise(t, 0.06, 'lowpass', 700, 200, 0.1); s.tone(t, 0.12, 'sine', 110, 55, 0.12); } },
    // A choice confirmed: two snaps and a metallic swirl, built by tools/confirm_sound.py.
    ui_confirm: { cat: 'ui', file: 'assets/audio/ui/confirm.wav', gain: 0.42, synth: (s, t) => { s.noise(t, 0.05, 'bandpass', 1400, 700, 0.18); s.tone(t, 0.16, 'sine', 150, 70, 0.2); } },
    // Going back: the confirm sound reversed, built by tools/confirm_sound.py.
    ui_back:   { cat: 'ui', file: 'assets/audio/ui/back.wav', gain: 0.38, synth: (s, t) => { s.swell(t, 0.18, 0.3, 'bandpass', [400, 900, 500], 0.18); s.tone(t + 0.18, 0.12, 'sine', 120, 60, 0.12); } },
    // Another arena on the VS screen: a swish and a rustle that end in a deep thud, built by tools/arena_sound.py.
    ui_arena:  { cat: 'ui', file: 'assets/audio/ui/arena.wav', gain: 0.56, synth: (s, t) => { s.swell(t, 0.3, 0.6, 'bandpass', [200, 700, 250], 0.3); s.tone(t + 0.3, 0.25, 'sine', 95, 45, 0.2); } },
    // Opening the pause menu and switching a costume, built by tools/move_sound.py.
    ui_pause:  { cat: 'ui', file: 'assets/audio/ui/pause.wav', gain: 0.247, synth: (s, t) => { s.noise(t, 0.08, 'lowpass', 700, 200, 0.12); s.tone(t, 0.3, 'sine', 100, 45, 0.18); } },
    ui_costume: { cat: 'ui', file: 'assets/audio/ui/costume.wav', gain: 0.15, synth: (s, t) => { for (const dt of [0, 0.11]) s.noise(t + dt, 0.1, 'bandpass', 500, 1500, 0.08); } },
    // ----- shared -----
    // The swing of an attack, light and strong, built by tools/swing_sound.py.
    whoosh:  { cat: 'sfx', file: 'assets/audio/hits/swing.wav', gain: 0.14, vary: 0.06, synth: (s, t) => { s.noise(t, 0.09, 'bandpass', 500, 1700, 0.12); } },
    whoosh_heavy: { cat: 'sfx', file: 'assets/audio/hits/swing_heavy.wav', gain: 0.175, vary: 0.06, synth: (s, t) => { s.noise(t, 0.15, 'bandpass', 350, 1200, 0.16); } },
    // Punches and kicks that land, built by tools/punch_sound.py. `vary` shifts the pitch a little each time, so a combo never repeats one sound.
    hit:     { cat: 'sfx', file: 'assets/audio/hits/light.wav', gain: 0.48, vary: 0.045, synth: (s, t) => { s.noise(t, 0.07, 'bandpass', 1100, 500, 0.5); s.tone(t, 0.12, 'sine', 170, 60, 0.6); } },
    heavy:   { cat: 'sfx', file: 'assets/audio/hits/heavy.wav', gain: 0.8, vary: 0.045, synth: (s, t) => { s.noise(t, 0.2, 'lowpass', 1800, 200, 0.7); s.tone(t, 0.3, 'sine', 120, 38, 0.9); } },
    // Forearm on forearm, stopped short, built by tools/block_sound.py.
    block:   { cat: 'sfx', file: 'assets/audio/hits/block.wav', gain: 0.46, vary: 0.045, synth: (s, t) => { s.noise(t, 0.05, 'highpass', 2500, 4000, 0.22); s.tone(t, 0.06, 'triangle', 520, 300, 0.25); } },
    block_heavy: { cat: 'sfx', file: 'assets/audio/hits/block_heavy.wav', gain: 0.57, vary: 0.045, synth: (s, t) => { s.noise(t, 0.09, 'lowpass', 1600, 300, 0.4); s.tone(t, 0.14, 'sine', 140, 60, 0.5); } },
    fire:    sfx((s, t) => { s.noise(t, 0.35, 'lowpass', 2600, 300, 0.35); s.tone(t, 0.3, 'sawtooth', 220, 70, 0.12); }),
    water:   sfx((s, t) => { s.noise(t, 0.45, 'bandpass', 300, 1400, 0.4); s.noise(t + 0.1, 0.3, 'lowpass', 900, 200, 0.2); }),
    zap:     sfx((s, t) => { s.tone(t, 0.16, 'square', 1400, 180, 0.13); s.noise(t, 0.12, 'highpass', 3000, 6000, 0.2); }),
    venom:   sfx((s, t) => { s.tone(t, 0.3, 'sine', 300, 120, 0.25); s.tone(t, 0.3, 'triangle', 317, 95, 0.15); s.noise(t, 0.2, 'bandpass', 700, 2200, 0.12); }),
    charge:  sfx((s, t) => { s.tone(t, 0.36, 'sawtooth', 160, 900, 0.1); s.tone(t, 0.36, 'sine', 320, 1800, 0.1); }),
    beam:    sfx((s, t) => { for (const f of [392, 494, 587]) s.tone(t, 0.5, 'sawtooth', f, f * 1.5, 0.08);
                             s.noise(t, 0.5, 'bandpass', 1800, 900, 0.3); s.tone(t, 0.3, 'sine', 90, 50, 0.5); }),
    slam:    sfx((s, t) => { s.tone(t, 0.55, 'sine', 85, 28, 1); s.noise(t, 0.35, 'lowpass', 1200, 90, 0.7); s.noise(t, 0.08, 'bandpass', 2400, 900, 0.3); }),
    // A dash, the round gong and the knockout, built by tools/round_sound.py.
    lunge:   { cat: 'sfx', file: 'assets/audio/hits/dash.wav', gain: 0.27, vary: 0.05, synth: (s, t) => { s.noise(t, 0.16, 'bandpass', 400, 2400, 0.3); s.tone(t, 0.14, 'triangle', 500, 160, 0.12); } },
    counter: sfx((s, t) => { s.tone(t, 0.25, 'triangle', 880, 1760, 0.25); s.tone(t, 0.4, 'sine', 1320, 660, 0.15); }),
    // An Orb bar is full, built by tools/orb_sound.py.
    orb_ready: { cat: 'sfx', file: 'assets/audio/hits/orb_ready.wav', gain: 0.29, synth: (s, t) => { s.rise(t, 0.5, 'tone', 'sine', 220, 440, 0.1, 0.18); s.tone(t + 0.18, 0.4, 'sine', 110, 70, 0.25); } },
    // A body on stone, built by tools/swing_sound.py.
    land:    { cat: 'sfx', file: 'assets/audio/hits/land.wav', gain: 0.585, vary: 0.045, synth: (s, t) => { s.tone(t, 0.14, 'sine', 90, 40, 0.5); s.noise(t, 0.1, 'lowpass', 600, 150, 0.25); } },
    // Leaving the ground, a running foot, getting up, poison taking health and the last ten seconds, built by tools/move_sound.py.
    jump:    { cat: 'sfx', file: 'assets/audio/hits/jump.wav', gain: 0.117, vary: 0.06, synth: (s, t) => { s.noise(t, 0.14, 'bandpass', 350, 1100, 0.08); } },
    step:    { cat: 'sfx', file: 'assets/audio/hits/step.wav', gain: 0.25, vary: 0.08, synth: (s, t) => { s.tone(t, 0.06, 'sine', 110, 55, 0.1); } },
    get_up:  { cat: 'sfx', file: 'assets/audio/hits/get_up.wav', gain: 0.107, vary: 0.06, synth: (s, t) => { s.noise(t, 0.2, 'bandpass', 500, 900, 0.07); } },
    poison:  { cat: 'sfx', file: 'assets/audio/hits/poison.wav', gain: 0.133, vary: 0.08, synth: (s, t) => { s.noise(t, 0.3, 'bandpass', 1400, 500, 0.07); } },
    heartbeat: { cat: 'sfx', file: 'assets/audio/hits/heartbeat.wav', gain: 0.6, synth: (s, t) => { s.tone(t, 0.16, 'sine', 75, 40, 0.3); s.tone(t + 0.21, 0.14, 'sine', 65, 38, 0.2); } },
    // The round gong is a tonal sting, so it follows the Music setting.
    gong:    { cat: 'music', file: 'assets/audio/hits/gong.wav', gain: 0.51, synth: (s, t) => { for (const [f, g] of [[98, 0.5], [147.5, 0.28], [221, 0.2], [333, 0.1], [498, 0.06]]) s.tone(t, 2.4, 'sine', f, f * 0.985, g);
                             s.noise(t, 0.3, 'bandpass', 900, 300, 0.25); } },
    ko:      { cat: 'sfx', file: 'assets/audio/hits/ko.wav', gain: 0.73, synth: (s, t) => { s.tone(t, 1.1, 'sine', 110, 28, 1); s.noise(t, 0.9, 'lowpass', 1500, 80, 0.6); } },

    // ----- Hope -----
    // Silver Bullet: two mechanical clicks on startup, a gunshot with a silver ring on release.
    hope_gun_cock:    sfx((s, t) => { for (const [dt, f] of [[0, 1], [0.11, 0.7]]) {
                                        s.noise(t + dt, 0.03, 'highpass', 3000 * f, 5200 * f, 0.35);
                                        s.tone(t + dt, 0.025, 'square', 1800 * f, 1100 * f, 0.07); } }),
    hope_silver_shot: sfx((s, t) => { s.noise(t, 0.12, 'bandpass', 2600, 600, 0.75); s.tone(t, 0.18, 'sine', 160, 45, 0.7);
                                      s.noise(t + 0.02, 0.3, 'lowpass', 1200, 150, 0.2);
                                      s.tone(t, 0.45, 'triangle', 2637, 2620, 0.06); s.tone(t, 0.35, 'triangle', 3520, 3500, 0.04); }),
    hope_silver_hit:  sfx((s, t) => { s.noise(t, 0.06, 'highpass', 2000, 3500, 0.35); s.tone(t, 0.12, 'sine', 200, 70, 0.6);
                                      s.tone(t, 0.25, 'triangle', 3136, 3100, 0.05); }),
    // Blood Spit: a heartbeat as it gathers, a wet spit, a splatter on contact.
    hope_blood_gather: sfx((s, t) => { s.tone(t, 0.12, 'sine', 62, 40, 0.6); s.tone(t + 0.16, 0.12, 'sine', 56, 36, 0.45);
                                       s.rise(t, 0.36, 'noise', 'lowpass', 300, 900, 0.18, 0.3); }),
    hope_blood_spit:  sfx((s, t) => { s.noise(t, 0.08, 'highpass', 1500, 800, 0.22); s.noise(t, 0.22, 'bandpass', 900, 300, 0.45);
                                      s.tone(t, 0.1, 'sine', 220, 90, 0.25);
                                      for (const dt of [0.04, 0.09]) s.noise(t + dt, 0.04, 'bandpass', rnd(700, 1400), 400, 0.18); }),
    hope_blood_splat: sfx((s, t) => { s.noise(t, 0.18, 'lowpass', 2000, 250, 0.6); s.tone(t, 0.16, 'sine', 140, 50, 0.6);
                                      for (const dt of [0.03, 0.07, 0.12]) s.noise(t + dt, 0.05, 'bandpass', rnd(600, 1400), 350, 0.2); }),
    // Raise Bats: a dark rising swell, then a fluttering swarm with high squeaks.
    hope_bat_summon:  sfx((s, t) => { s.rise(t, 0.42, 'tone', 'sawtooth', 55, 110, 0.07, 0.35);
                                      s.rise(t, 0.42, 'noise', 'bandpass', 400, 2400, 0.3, 0.38); }),
    hope_bat_swarm:   sfx((s, t) => { for (let i = 0; i < 14; i++) s.noise(t + i * 0.055, 0.04, 'bandpass', rnd(1100, 2400), 700, 0.42 * (1 - i / 18));
                                      for (const dt of [0.05, 0.22, 0.41]) s.tone(t + dt, 0.05, 'sine', rnd(3600, 4200), 5200, 0.08); }),
    hope_bat_hit:     sfx((s, t) => { s.noise(t, 0.07, 'bandpass', 1100, 500, 0.45); s.tone(t, 0.12, 'sine', 170, 60, 0.55);
                                      for (let i = 0; i < 4; i++) s.noise(t + 0.03 + i * 0.05, 0.04, 'bandpass', rnd(1100, 2400), 700, 0.14);
                                      for (const dt of [0.02, 0.12]) s.tone(t + dt, 0.05, 'sine', rnd(3600, 4200), 5200, 0.05); }),
    // Crimson Dive and Crimson Pounce: coat swish on startup, a whoosh on take-off, claws and bites.
    hope_coat:        sfx((s, t) => { s.noise(t, 0.12, 'bandpass', 700, 1600, 0.2); s.noise(t + 0.05, 0.1, 'bandpass', 1200, 600, 0.14); }),
    hope_leap:        sfx((s, t) => { s.noise(t, 0.2, 'bandpass', 300, 1500, 0.4); s.tone(t, 0.12, 'triangle', 200, 420, 0.08); }),
    hope_claw:        sfx((s, t) => { for (const dt of [0, 0.018, 0.036]) s.noise(t + dt, 0.09, 'highpass', 2500, 6000, 0.22);
                                      s.noise(t, 0.12, 'bandpass', 4000, 1500, 0.15); }),
    hope_claw_hit:    sfx((s, t) => { for (const dt of [0, 0.018, 0.036]) s.noise(t + dt, 0.08, 'highpass', 2200, 5000, 0.25);
                                      s.tone(t, 0.22, 'sine', 130, 45, 0.8); s.noise(t, 0.16, 'lowpass', 1600, 200, 0.5); }),
    hope_bite:        sfx((s, t) => { const v = rnd(0.92, 1.08);
                                      s.noise(t, 0.05, 'bandpass', 1800 * v, 700 * v, 0.5); s.noise(t + 0.03, 0.06, 'bandpass', 1200 * v, 500 * v, 0.4);
                                      s.tone(t, 0.14, 'sine', 120 * v, 50 * v, 0.6); s.noise(t + 0.02, 0.12, 'lowpass', 900, 200, 0.25); }),
    // Orb: a rising hum under the activation title, a ringing impact on each combo hit.
    hope_orb_charge:  sfx((s, t) => { s.rise(t, 1.4, 'tone', 'sine', 110, 440, 0.18, 1.1); s.rise(t, 1.4, 'tone', 'triangle', 165, 660, 0.08, 1.1);
                                      s.rise(t, 1.4, 'noise', 'bandpass', 2000, 6000, 0.08, 1.2); }),
    hope_orb_hit:     sfx((s, t) => { s.tone(t, 0.35, 'sine', 110, 35, 0.9); s.noise(t, 0.25, 'lowpass', 2200, 150, 0.6);
                                      s.tone(t, 0.2, 'triangle', 660, 330, 0.12); }),
  };
  // Arghal's fire, built by tools/fire_sound.py. Until a file is ready, a shared synth stands in.
  for (const [id, file, gain, fallback, vary] of [
    ['arghal_fire_arrow', 'arrow', 0.36, 'fire'],
    ['arghal_fire_stamp', 'stamp', 0.46, 'fire'],
    ['arghal_fire_gather', 'gather', 0.2, 'charge'],
    ['arghal_fire_drop', 'drop', 0.28, 'fire'],
    ['arghal_fire_blast', 'blast', 0.77, 'slam'],
    ['arghal_fire_shadow', 'shadow', 0.28, 'fire'],
    ['arghal_fire_fist', 'fist', 0.28, 'fire'],
    ['arghal_fire_hit', 'hit', 0.66, 'heavy', 0.045],
    ['arghal_orb_release', 'orb', 0.52, 'charge'],
    ['arghal_victory', 'victory', 0.37, 'charge'],
    ['arghal_victory_throw', 'throw', 0.64, 'slam'],
  ]) SOUNDS[id] = { cat: 'sfx', file: `assets/audio/arghal/${file}.wav`, gain, ...(vary && { vary }), synth: SOUNDS[fallback].synth };
  // Hope's bats, blood, leaps, bite, gun click, Orb and win, built by tools/hope_sound.py. The leap, dive, bite and Orb are his own versions of
  // sounds he used to share; their synths stand in until the files are ready.
  for (const [id, file, gain, fallback = id, vary] of [
    ['hope_gun_cock', 'gun_cock', 0.49],
    ['hope_blood_gather', 'blood_gather', 0.27],
    ['hope_blood_spit', 'blood_spit', 0.32],
    ['hope_blood_splat', 'blood_splat', 0.5],
    ['hope_bat_summon', 'bat_summon', 0.23],
    ['hope_bat_swarm', 'bat_swarm', 0.42],
    ['hope_bat_hit', 'bat_hit', 0.51],
    ['hope_bat_leap', 'bat_leap', 0.26, 'hope_leap'],
    ['hope_dive_cry', 'dive_cry', 0.38, 'hope_leap'],
    ['hope_bite_deep', 'bite_deep', 0.36, 'hope_bite', 0.04],
    ['hope_orb_release', 'orb_release', 0.45, 'hope_orb_charge'],
    ['hope_victory', 'victory', 0.39, 'hope_bat_swarm'],
    ['hope_victory_bats', 'victory_bats', 0.53, 'hope_bat_swarm'],
  ]) SOUNDS[id] = { cat: 'sfx', file: `assets/audio/hope/${file}.wav`, gain, ...(vary && { vary }), synth: SOUNDS[fallback].synth };
  // Mortis's vials, smoke, beak, Orb and win, built by tools/mortis_sound.py. Until a file is ready, a shared synth stands in.
  for (const [id, file, gain, fallback, vary] of [
    ['mortis_vial_draw', 'vial_draw', 0.33, 'whoosh'],
    ['mortis_vial_break', 'vial_break', 0.41, 'venom'],
    ['mortis_smoke_appear', 'smoke_appear', 0.32, 'lunge'],
    ['mortis_smoke_rush', 'smoke_rush', 0.28, 'lunge'],
    ['mortis_beak_hit', 'beak_hit', 0.65, 'heavy', 0.045],
    ['mortis_orb_release', 'orb_release', 0.47, 'charge'],
    ['mortis_victory', 'victory', 0.3, 'venom'],
  ]) SOUNDS[id] = { cat: 'sfx', file: `assets/audio/mortis/${file}.wav`, gain, ...(vary && { vary }), synth: SOUNDS[fallback].synth };
  // Destiny's pink energy, built by tools/destiny_sound.py. Until a file is ready, a shared synth stands in.
  for (const [id, file, gain, fallback, vary] of [
    ['destiny_power_up', 'power_up', 0.2, 'charge'],
    ['destiny_energy_clap', 'clap', 0.4, 'zap'],
    ['destiny_rise', 'rise', 0.29, 'zap'],
    ['destiny_dive', 'dive', 0.26, 'zap'],
    ['destiny_spin', 'spin', 0.3, 'zap'],
    ['destiny_hit_light', 'hit_light', 0.45, 'hit', 0.045],
    ['destiny_hit_power', 'hit_power', 0.63, 'heavy', 0.045],
    ['destiny_orb_release', 'orb_release', 0.41, 'charge'],
    ['destiny_victory', 'victory', 0.44, 'slam'],
    ['destiny_victory_ring', 'victory_ring', 0.51, 'slam'],
  ]) SOUNDS[id] = { cat: 'sfx', file: `assets/audio/destiny/${file}.wav`, gain, ...(vary && { vary }), synth: SOUNDS[fallback].synth };
  // Hui's wind, palms and temple bells, built by tools/hui_sound.py. Until a file is ready, a shared synth stands in.
  for (const [id, file, gain, fallback, vary] of [
    ['hui_wind_gather', 'wind_gather', 0.2, 'whoosh'],
    ['hui_wind_draw', 'wind_draw', 0.19, 'whoosh'],
    ['hui_hands_gather', 'hands_gather', 0.26, 'whoosh'],
    ['hui_wind_clap', 'wind_clap', 0.47, 'whoosh_heavy'],
    ['hui_whirl', 'whirl', 0.33, 'whoosh_heavy'],
    ['hui_cartwheel', 'cartwheel', 0.29, 'whoosh_heavy'],
    ['hui_flip', 'flip', 0.3, 'whoosh_heavy'],
    ['hui_gust_hit', 'gust_hit', 0.49, 'heavy', 0.045],
    ['hui_kick_hit', 'kick_hit', 0.46, 'hit', 0.045],
    ['hui_palm_hit', 'palm_hit', 0.61, 'heavy'],
    ['hui_hands', 'hands', 0.58, 'slam'],
    ['hui_touch', 'touch', 0.4, 'hit'],
    ['hui_orb_release', 'orb_release', 0.45, 'charge'],
    ['hui_bell', 'bell', 0.4, 'gong'],
    ['hui_boom', 'boom', 0.55, 'ko'],
    ['hui_victory', 'victory', 0.5, 'whoosh'],
    ['hui_victory_bell', 'victory_bell', 0.46, 'gong'],
  ]) SOUNDS[id] = { cat: 'sfx', file: `assets/audio/hui/${file}.wav`, gain, ...(vary && { vary }), synth: SOUNDS[fallback].synth };
  // Recorded replacements live in the generated sound bank (src/data/sound-bank.js, written by
  // the sound workshop; credits in assets/audio/CREDITS.md). `gain` sets in-game loudness; the
  // synth above still plays until the file is decoded, or if it fails to load. A broken entry
  // warns once and leaves its recording out, so that sound plays its synth.
  const isPlain = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  function mergeBank(registry, bank, warn = console.warn) {
    const { sounds = {} } = bank ?? {};
    if (!isPlain(sounds)) { warn('The sound bank is broken: its sounds are not a list by ID'); return; }
    for (const [id, entry] of Object.entries(sounds)) {
      const { file, gain, cat, fallback } = isPlain(entry) ? entry : {};
      const good = typeof file === 'string' && file !== '' && Number.isFinite(gain) && gain >= 0, recording = good ? { file, gain } : {};
      if (!good) warn(`Sound ${id} is broken in the sound bank: its recording is left out`);
      if (Object.hasOwn(registry, id)) Object.assign(registry[id], recording);
      else if (typeof registry[fallback]?.synth === 'function') registry[id] = { cat: cat ?? 'sfx', synth: registry[fallback].synth, ...recording };
      else if (good) warn(`Sound ${id} has no fallback synth`);
    }
  }
  const bank = isNode ? require('./data/sound-bank.js') : globalThis.WorldBelow?.soundBank;
  mergeBank(SOUNDS, bank);

  // One seamless loop for each scene, `seconds` long and repeating from `loopStart` (or its beginning) (docs/13-AUDIO-DESIGN.md, "Music").
  // Kept out of SOUNDS because they are long, stereo and never played as one-shots.
  const MUSIC = {
    title:  { file: 'assets/audio/music/title_theme.ogg', gain: 0.7, seconds: 3072000 / 48000 },
    select: { file: 'assets/audio/music/select_theme.ogg', gain: 0.7, seconds: 2880000 / 48000 },
    story:  { file: 'assets/audio/music/story_theme.ogg', gain: 0.7, seconds: 3686400 / 48000 },
    vs:     { file: 'assets/audio/music/vs_theme.ogg', gain: 0.85, seconds: 2611200 / 48000, loopStart: 1382400 / 48000, wait: 0.45 }, // opens with a hit that is not repeated; wait: seconds after the last scene's music, so the hit follows the confirm sound instead of landing on it
    fight:  { file: 'assets/audio/music/fight_theme.ogg', gain: 0.7, seconds: 5120000 / 48000 },
  };

  // The announcer's lines, built from recordings by tools/announcer.py. They have no synth
  // stand-in, so they are not in SOUNDS: a line that can't be loaded is not spoken.
  // The last ECHO seconds of a line are only its hall. The music dips to DUCK (-2.5 dB) under the words.
  const ECHO = 2, DUCK = 0.75;
  // The many short sounds download two at a time, so that they never hold up the art.
  const FILES_AT_ONCE = 2;
  let downloading = 0;
  const queue = [];
  function fetchQuietly(url) {
    return new Promise((resolve, reject) => {
      queue.push(() => fetch(url, { priority: 'low' })
        .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); }).then(resolve, reject)
        .finally(() => { downloading--; next(); }));
      next();
    });
  }
  function next() {
    while (downloading < FILES_AT_ONCE && queue.length) { downloading++; queue.shift()(); }
  }

  const VOICES = {
    world_below: { file: 'assets/audio/announcer/world_below.wav', gain: 0.05, quiet: true }, // dispersed, well under the title music, which doesn't dip for it
    hope:        { file: 'assets/audio/announcer/hope.wav', gain: 0.63 },
    arghal:      { file: 'assets/audio/announcer/arghal.wav', gain: 0.35 },
    fight:       { file: 'assets/audio/announcer/fight.wav', gain: 0.47 },
    mortis:      { file: 'assets/audio/announcer/mortis.wav', gain: 0.46 },
    destiny:     { file: 'assets/audio/announcer/destiny.wav', gain: 0.59 },
    hui:         { file: 'assets/audio/announcer/hui.wav', gain: 0.40 },
    round_1:     { file: 'assets/audio/announcer/round_1.wav', gain: 0.46 },
    round_2:     { file: 'assets/audio/announcer/round_2.wav', gain: 0.55 },
    round_3:     { file: 'assets/audio/announcer/round_3.wav', gain: 0.43 },
    round_4:     { file: 'assets/audio/announcer/round_4.wav', gain: 0.51 },
    round_5:     { file: 'assets/audio/announcer/round_5.wav', gain: 0.52 },
    knockout:    { file: 'assets/audio/announcer/knockout.wav', gain: 0.38 },
    time_up:     { file: 'assets/audio/announcer/time_up.wav', gain: 0.41 }, // spoken as "Time out"
    draw:        { file: 'assets/audio/announcer/draw.wav', gain: 0.40 },
    flawless_victory: { file: 'assets/audio/announcer/flawless_victory.wav', gain: 0.51 },
    hope_wins:   { file: 'assets/audio/announcer/hope_wins.wav', gain: 0.44 },
    arghal_wins: { file: 'assets/audio/announcer/arghal_wins.wav', gain: 0.45 },
    mortis_wins: { file: 'assets/audio/announcer/mortis_wins.wav', gain: 0.38 },
    destiny_wins:{ file: 'assets/audio/announcer/destiny_wins.wav', gain: 0.52 },
    hui_wins:    { file: 'assets/audio/announcer/hui_wins.wav', gain: 0.37 },
  };

  // Leave out the recordings and lines of fighters an edition does not have.
  function limitSounds(edition, sounds = SOUNDS, voices = VOICES) {
    const { fighters: all } = isNode ? require('./data/edition.js').EDITIONS.full : globalThis.WorldBelow.editions.EDITIONS.full;
    for (const id of all.filter(id => !edition.fighters.includes(id))) {
      for (const sound of Object.values(sounds)) if (sound.file?.startsWith(`assets/audio/${id}/`)) delete sound.file;
      delete voices[id]; delete voices[id + '_wins'];
    }
  }
  if (!isNode && globalThis.WorldBelow.edition) limitSounds(globalThis.WorldBelow.edition);

  /* ============================================================
     Sound — synth recipes, music, and the recordings of the sound bank.
     ============================================================ */
  const Snd = {
    // Buses: out (master volume) ← mus (music, stings) and fx (every other category).
    ac: null, out: null, mus: null, duck: null, fx: null, target: null, nbuf: null, drone: [], droneGain: null, step: 0, next: 0,
    // scene: the screen being shown; tracks: each piece asked for so far, { ready, buffer, failed };
    // loop: the piece now playing. The synth beat stands in for fight music that failed to load.
    scene: null, tracks: new Map(), loop: null, musicOn: false,
    lines: new Map(), linesReady: null, speaking: null, // decoded announcer lines, and the one being spoken
    base: '', buffers: new Map(), ready: null, // base: path prefix for pages outside the project root
    init(cfg) {
      if (this.ac || typeof window === 'undefined') return;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try { this.ac = new AC(); } catch (e) { this.ac = null; return; }
      const ac = this.ac;
      this.out = ac.createGain(); this.out.gain.value = cfg.vol;
      const comp = ac.createDynamicsCompressor();
      this.out.connect(comp); comp.connect(ac.destination);
      this.mus = ac.createGain(); this.mus.gain.value = cfg.music ? 1 : 0; this.mus.connect(this.out);
      this.duck = ac.createGain(); this.duck.connect(this.mus); // the music's pieces, but not the gong, dip under the announcer
      this.fx = ac.createGain(); this.fx.gain.value = cfg.sfx === false ? 0 : 1; this.fx.connect(this.out);
      const b = ac.createBuffer(1, ac.sampleRate, ac.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.nbuf = b;
      const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 210;
      const dg = ac.createGain(); dg.gain.value = 0; lp.connect(dg); dg.connect(this.mus); this.droneGain = dg;
      for (const det of [-6, 7]) {
        const o = ac.createOscillator(); o.type = 'sawtooth'; o.detune.value = det;
        o.frequency.value = STAGES[cfg.stage].drone; o.connect(lp); o.start(); this.drone.push(o);
      }
      setInterval(() => this.sched(), 90);
      this.loadLines(); this.load(); // the announcer speaks first, in character selection
      this.musicOn = !!cfg.music; this.syncMusic();
    },
    loadLines() {
      return this.linesReady ??= Promise.all(Object.entries(VOICES).map(([name, { file }]) => Promise.resolve()
        .then(() => fetchQuietly(file.startsWith('data:') ? file : this.base + file))
        .then(data => this.ac.decodeAudioData(data))
        .then(buffer => { this.lines.set(name, buffer); })
        .catch(e => console.warn(`Announcer line ${name} unavailable: ${e.message}`))));
    },
    // A sound of the fight engine; `level` as in play(). The round gong plays at half level when "Fight!" is spoken over it.
    cue(id, level = 1) { this.play(id, id === 'gong' && this.lines.has('fight') ? 0.5 : level); },
    // Speak a line, if there is one by that name. One at a time: a new line cuts off the last one's words, or fades
    // out its echo. Follows Sound effects.
    say(name) {
      const ac = this.ac, buffer = this.lines.get(name);
      if (!ac || !buffer) return;
      const now = ac.currentTime, last = this.speaking;
      if (last) {
        const fade = now < last.wordsEnd ? 0.03 : 0.25;
        last.g.gain.setTargetAtTime(0, now, fade); last.src.stop(now + fade * 6);
      }
      const src = ac.createBufferSource(), g = ac.createGain();
      src.buffer = buffer; g.gain.value = VOICES[name].gain;
      src.connect(g); g.connect(this.fx ?? this.out); src.start(now);
      const wordsEnd = now + Math.max(0.5, buffer.duration - ECHO), speaking = this.speaking = { src, g, wordsEnd };
      if (this.duck && !VOICES[name].quiet) {
        const { gain } = this.duck;
        gain.cancelScheduledValues(now); gain.setTargetAtTime(DUCK, now, 0.06); gain.setTargetAtTime(1, wordsEnd, 0.45);
      }
      src.onended = () => { if (this.speaking === speaking) this.speaking = null; };
    },
    // Take the arena's music down to nothing and back, for Hui's Orb. Announcer lines end their own dip, so it asks again only on a change.
    hushed: false,
    hush(on) {
      if (on === this.hushed) return;
      this.hushed = on;
      if (!this.ac || !this.duck) return;
      const { gain } = this.duck, now = this.ac.currentTime;
      gain.cancelScheduledValues(now); gain.setTargetAtTime(on ? 0 : 1, now, on ? 0.08 : 0.5);
    },
    // Load a piece of music once. It is decoded into memory because a media element leaves a gap
    // where it repeats. If the fight music can't play, the synth beat and drone do; other scenes stay silent.
    loadMusic(name) {
      if (this.tracks.has(name)) return this.tracks.get(name).ready;
      const { file } = MUSIC[name], track = { buffer: null, failed: false };
      this.tracks.set(name, track);
      return track.ready = Promise.resolve()
        .then(() => fetch(file.startsWith('data:') ? file : this.base + file, { priority: name === this.scene ? 'auto' : 'low' }))
        .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); })
        .then(data => this.ac.decodeAudioData(data))
        .then(buffer => { track.buffer = buffer; })
        .catch(e => { track.failed = true; console.warn(`Music for ${name} unavailable: ${e.message}`); })
        .then(() => this.syncMusic());
    },
    keepFew: false, // on phones: drop the decoded music of every scene but this one and the next
    // Called on every screen change. Each scene's music starts from its first beat as the last one
    // fades out. A rematch, still the fight, lets the music play on.
    setScene(name) { this.scene = name; this.syncMusic(); },
    synthMusic() { return this.scene === 'fight' && !!this.tracks.get('fight')?.failed; },
    syncMusic() {
      const ac = this.ac, music = MUSIC[this.scene];
      if (!ac) return;
      if (this.musicOn && music) this.loadMusic(this.scene);
      // Ready ahead of time: the VS music opens with a hit as the screen appears, and the fight follows it.
      const next = { select: 'vs', story: 'vs', vs: 'fight' }[this.scene];
      if (this.musicOn && next) this.loadMusic(next);
      if (this.keepFew) for (const name of [...this.tracks.keys()]) if (name !== this.scene && name !== next) this.tracks.delete(name);
      if (this.droneGain) this.droneGain.gain.value = this.synthMusic() ? 0.09 : 0;
      let wait = 0;
      if (this.loop && this.loop.name !== this.scene) {
        wait = music?.wait ?? 0;
        this.loop.g.gain.setTargetAtTime(0, ac.currentTime, wait ? 0.12 : 0.2);
        this.loop.src.stop(ac.currentTime + 1.5);
        this.loop = null;
      }
      const buffer = music && this.tracks.get(this.scene)?.buffer;
      if (buffer && !this.loop) {
        const src = ac.createBufferSource(), g = ac.createGain();
        src.buffer = buffer; src.loop = true; src.loopStart = music.loopStart ?? 0; src.loopEnd = Math.min(music.seconds, buffer.duration);
        g.gain.value = music.gain; src.connect(g); g.connect(this.duck ?? this.mus); src.start(ac.currentTime + wait);
        this.loop = { name: this.scene, src, g };
      }
    },
    // Decode every recorded file once; every caller gets the same promise. A sound plays its synth until its file is ready.
    load() {
      return this.ready ??= Promise.all(Object.entries(SOUNDS).filter(([id, sound]) => sound.file && !this.buffers.has(id)).map(([id, sound]) => {
        this.buffers.set(id, null);
        const url = sound.file.startsWith('data:') ? sound.file : this.base + sound.file;
        return Promise.resolve()
          .then(() => fetchQuietly(url))
          .then(data => this.ac.decodeAudioData(data))
          .then(buffer => { this.buffers.set(id, buffer); })
          .catch(e => console.warn(`Sound file for ${id} unavailable, using synth: ${e.message}`));
      }));
    },
    setVol(v) { if (this.out) this.out.gain.value = v; },
    setMusic(on) { if (this.mus) this.mus.gain.value = on ? 1 : 0; this.musicOn = on; this.syncMusic(); },
    setSfx(on) { if (this.fx) this.fx.gain.value = on ? 1 : 0; },
    at(level, bus) { if (level === 1) return bus; const g = this.ac.createGain(); g.gain.value = level; g.connect(bus); return g; },
    busFor(sound) { return (sound.cat === 'music' ? this.mus : this.fx) ?? this.out; },
    setStage(id) { if (this.ac) for (const o of this.drone) o.frequency.setTargetAtTime(STAGES[id].drone, this.ac.currentTime, 0.4); },
    noise(t, dur, type, f0, f1, gain, dest) {
      const ac = this.ac, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
      s.buffer = this.nbuf; f.type = type; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
      g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      s.connect(f); f.connect(g); g.connect(dest || this.target || this.out); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
    },
    // Noise that rises for `rise` seconds and dies away by `dur`; the filter moves from the first of `freqs` to the second and third.
    swell(t, rise, dur, type, freqs, gain) {
      const ac = this.ac, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(), at = [t, t + rise, t + dur];
      s.buffer = this.nbuf; f.type = type;
      f.frequency.setValueAtTime(freqs[0], t); g.gain.setValueAtTime(gain * 0.05, t);
      for (const i of [1, 2]) {
        f.frequency.exponentialRampToValueAtTime(freqs[i], at[i]);
        g.gain.exponentialRampToValueAtTime(i === 1 ? gain : 0.001, at[i]);
      }
      s.connect(f); f.connect(g); g.connect(this.target || this.out); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
    },
    tone(t, dur, type, f0, f1, gain, dest) {
      const ac = this.ac, o = ac.createOscillator(), g = ac.createGain();
      o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
      g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g); g.connect(dest || this.target || this.out); o.start(t); o.stop(t + dur + 0.05);
    },
    // Like tone/noise, but the level swells up over `attack` seconds before decaying.
    rise(t, dur, src, type, f0, f1, peak, attack, dest) {
      const ac = this.ac, g = ac.createGain();
      let node, f = null;
      if (src === 'noise') {
        node = ac.createBufferSource(); node.buffer = this.nbuf;
        f = ac.createBiquadFilter(); f.type = type;
        f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
        node.connect(f); f.connect(g);
      } else {
        node = ac.createOscillator(); node.type = type;
        node.frequency.setValueAtTime(f0, t); node.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
        node.connect(g);
      }
      g.gain.setValueAtTime(0.001, t); g.gain.exponentialRampToValueAtTime(peak, t + attack);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      g.connect(dest || this.target || this.out);
      if (src === 'noise') node.start(t, Math.random() * 0.5); else node.start(t);
      node.stop(t + dur + 0.05);
    },
    warned: new Set(Object.keys(bank?.sounds ?? {}).filter(id => !SOUNDS[id])), // IDs already warned about
    play(name, level = 1) { // level: this one time, relative to the sound's usual loudness
      const ac = this.ac;
      if (!ac) return;
      const sound = SOUNDS[name];
      if (!sound) {
        if (!this.warned.has(name)) { this.warned.add(name); console.warn('Unknown sound: ' + name); }
        return;
      }
      if (ac.state === 'suspended') ac.resume();
      const buffer = this.buffers.get(name);
      // Synth recipes draw on tone/noise/rise, which send to this.target while the recipe runs.
      if (!buffer) { this.target = this.at(level, this.busFor(sound)); try { sound.synth(this, ac.currentTime); } finally { this.target = null; } return; }
      const src = ac.createBufferSource(), g = ac.createGain();
      src.buffer = buffer; g.gain.value = (sound.gain ?? 1) * level;
      if (sound.vary) src.playbackRate.value = rnd(1 - sound.vary, 1 + sound.vary);
      src.connect(g); g.connect(this.busFor(sound)); src.start(ac.currentTime);
    },
    sched() {
      const ac = this.ac;
      if (!this.synthMusic() || !ac || ac.state !== 'running') return;
      if (this.next < ac.currentTime) this.next = ac.currentTime + 0.05;
      while (this.next < ac.currentTime + 0.3) { this.beat(this.step, this.next); this.step = (this.step + 1) % 64; this.next += 0.16; }
    },
    beat(s, t) {
      const m = this.mus, b = s % 16;
      if (b === 0 || b === 6 || b === 10) { this.tone(t, 0.32, 'sine', 96, 44, 0.75, m); this.noise(t, 0.06, 'lowpass', 500, 120, 0.3, m); }
      if (b === 13 || (s % 32 === 30)) this.tone(t, 0.2, 'sine', 130, 60, 0.4, m);
      if (b % 4 === 2) this.noise(t, 0.03, 'highpass', 5000, 7000, 0.07, m);
      const scale = [146.83, 155.56, 196, 220, 233.08, 293.66];
      const mel = [0, -1, -1, 2, -1, -1, 3, -1, 4, -1, 3, -1, -1, -1, 2, -1, 0, -1, -1, 1, -1, -1, 2, -1, 3, -1, -1, -1, 5, -1, 4, -1];
      const n = mel[s % 32];
      if (n >= 0 && s >= 16) {
        const f = scale[n] * (s >= 48 ? 2 : 1);
        this.tone(t, 0.55, 'triangle', f, f, 0.1, m); this.tone(t, 0.3, 'sine', f * 2, f * 2, 0.04, m);
      }
    },
  };

  if (isNode) module.exports = { Snd, SOUNDS, MUSIC, VOICES, mergeBank, limitSounds };
  else (globalThis.WorldBelow ??= {}).audio = { Snd, SOUNDS };
})();
