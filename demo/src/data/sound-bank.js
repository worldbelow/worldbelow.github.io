// Written by tools/sound-workshop.html through tools/sound_api.py. Do not edit by hand.
(() => {
  const BANK = /* bank:start */{
  "sounds": {
    "hope_silver_shot": {
      "file": "assets/audio/hope/silver_shot.wav",
      "gain": 1.25
    },
    "hope_silver_hit": {
      "file": "assets/audio/hope/silver_hit.wav",
      "gain": 0.75
    },
    "hope_claw": {
      "file": "assets/audio/hope/claw.wav",
      "gain": 0.45
    },
    "hope_claw_hit": {
      "file": "assets/audio/hope/claw_hit.wav",
      "gain": 0.9
    },
    "hope_coat": {
      "file": "assets/audio/hope/coat.wav",
      "gain": 0.15
    },
    "hope_leap": {
      "file": "assets/audio/hope/leap.wav",
      "gain": 0.25
    },
    "hope_bite": {
      "file": "assets/audio/hope/bite.wav",
      "gain": 0.7
    },
    "hope_orb_charge": {
      "file": "assets/audio/hope/orb_charge.wav",
      "gain": 0.6
    },
    "hope_orb_hit": {
      "file": "assets/audio/hope/orb_hit.wav",
      "gain": 0.8
    }
  },
  "moments": {}
}/* bank:end */;
  if (typeof module === 'object' && module.exports) module.exports = BANK;
  else (globalThis.WorldBelow ??= {}).soundBank = BANK;
})();
