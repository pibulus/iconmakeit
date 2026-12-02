// ===================================================================
// SOUND — procedural UI + gremlin creature audio via Weightless (0kb).
// ===================================================================

import { writable } from "svelte/store";
import { browser } from "$app/environment";
import { Weightless } from "./Weightless.js";

const STORAGE_KEY = "iconmakeit-sound-enabled";

let enabled = browser ? localStorage.getItem(STORAGE_KEY) !== "false" : true;
export const soundEnabled = writable(enabled);

const CUES = {
  click: {
    cooldownMs: 30,
    variants: [[{ frequency: 660, duration: 0.04, gain: 0.025, voice: "tap" }]],
  },
  select: {
    cooldownMs: 30,
    variants: [[{ frequency: 740, duration: 0.05, gain: 0.026, voice: "tap" }]],
  },
  on: {
    cooldownMs: 30,
    variants: [
      [
        { frequency: 587.33, duration: 0.05, gain: 0.024, voice: "tap" },
        {
          frequency: 880,
          duration: 0.06,
          gain: 0.026,
          voice: "tap",
          offset: 0.03,
        },
      ],
    ],
  },
  off: {
    cooldownMs: 30,
    variants: [
      [
        { frequency: 660, duration: 0.05, gain: 0.022, voice: "tap" },
        {
          frequency: 440,
          duration: 0.06,
          gain: 0.022,
          voice: "tap",
          offset: 0.03,
        },
      ],
    ],
  },
  tick: {
    cooldownMs: 40,
    variants: [
      [{ frequency: 392, duration: 0.035, gain: 0.018, voice: "tap" }],
    ],
  },
  boopL: {
    cooldownMs: 50,
    detuneCents: 40,
    variants: [
      [{ frequency: 340, duration: 0.09, gain: 0.032, voice: "knock" }],
      [{ frequency: 310, duration: 0.1, gain: 0.03, voice: "knock" }],
    ],
  },
  boopR: {
    cooldownMs: 50,
    detuneCents: 40,
    variants: [
      [{ frequency: 420, duration: 0.09, gain: 0.032, voice: "knock" }],
      [{ frequency: 460, duration: 0.1, gain: 0.03, voice: "knock" }],
    ],
  },
  snack: {
    cooldownMs: 90,
    detuneCents: 25,
    variants: [
      [
        { frequency: 523.25, duration: 0.045, gain: 0.022, voice: "tap" },
        {
          frequency: 659.25,
          duration: 0.05,
          gain: 0.024,
          voice: "bloom",
          offset: 0.055,
        },
        {
          frequency: 987.77,
          duration: 0.07,
          gain: 0.022,
          voice: "sparkle",
          offset: 0.11,
        },
      ],
    ],
  },
  taffy: {
    cooldownMs: 120,
    detuneCents: 20,
    variants: [
      [
        { frequency: 392, duration: 0.06, gain: 0.024, voice: "bloom" },
        {
          frequency: 784,
          duration: 0.09,
          gain: 0.024,
          voice: "sparkle",
          offset: 0.045,
        },
      ],
    ],
  },
  mutate: {
    cooldownMs: 150,
    detuneCents: 30,
    variants: [
      [
        { frequency: 440, duration: 0.04, gain: 0.02, voice: "tap" },
        {
          frequency: 698.46,
          duration: 0.04,
          gain: 0.022,
          voice: "sparkle",
          offset: 0.045,
        },
        {
          frequency: 587.33,
          duration: 0.045,
          gain: 0.02,
          voice: "tap",
          offset: 0.09,
        },
        {
          frequency: 1046.5,
          duration: 0.09,
          gain: 0.024,
          voice: "sparkle",
          offset: 0.135,
        },
      ],
    ],
  },
  chirp: {
    cooldownMs: 35,
    detuneCents: 22,
    variants: [
      [{ frequency: 520, duration: 0.042, gain: 0.014, voice: "bloom" }],
    ],
  },
  bonk: {
    cooldownMs: 140,
    detuneCents: 25,
    variants: [
      [
        { frequency: 240, duration: 0.07, gain: 0.028, voice: "knock" },
        {
          frequency: 360,
          duration: 0.06,
          gain: 0.018,
          voice: "tap",
          offset: 0.035,
        },
      ],
    ],
  },
  slingshot: {
    cooldownMs: 180,
    detuneCents: 18,
    variants: [
      [
        { frequency: 392, duration: 0.055, gain: 0.024, voice: "bloom" },
        {
          frequency: 587.33,
          duration: 0.06,
          gain: 0.024,
          voice: "sparkle",
          offset: 0.045,
        },
        {
          frequency: 987.77,
          duration: 0.1,
          gain: 0.024,
          voice: "sparkle",
          offset: 0.09,
        },
      ],
    ],
  },
  jackpot: {
    cooldownMs: 300,
    detuneCents: 10,
    variants: [
      [
        { frequency: 523.25, duration: 0.07, gain: 0.026, voice: "sparkle" },
        {
          frequency: 659.25,
          duration: 0.07,
          gain: 0.026,
          voice: "sparkle",
          offset: 0.06,
        },
        {
          frequency: 783.99,
          duration: 0.08,
          gain: 0.026,
          voice: "bloom",
          offset: 0.12,
        },
        {
          frequency: 1046.5,
          duration: 0.14,
          gain: 0.028,
          voice: "sparkle",
          offset: 0.18,
        },
      ],
    ],
  },
};

const MOOD_PITCH = {
  feral: 1.24,
  gleeful: 1.18,
  dizzy: 1.12,
  glitching: 1.15,
  hungry: 0.94,
  needy: 0.96,
  sleepy: 0.76,
  sulking: 0.8,
  content: 1.0,
};

const CHIRP_SCALE = [440, 493.88, 523.25, 587.33, 659.25, 783.99, 880];
let lastChirpAt = 0;

let engine = null;
function get() {
  if (!browser) return null;
  if (!engine) {
    engine = new Weightless({ enabled, volume: 0.7, cues: CUES });
  }
  return engine;
}

/** Play a UI sound by name. No-op when disabled / SSR. */
export function play(name, options = {}) {
  if (!browser || !enabled) return;
  const e = get();
  if (!e) return;
  try {
    e.play(name, options);
  } catch {
    /* audio not ready / gesture-gated — fine to swallow */
  }
}

/** Mood-pitched directional boop when poking the creature. */
export function playBoop(side, moodName) {
  const mult = MOOD_PITCH[moodName] || 1.0;
  const base = side === "left" ? 325 : 435;
  play(side === "left" ? "boopL" : "boopR", { frequency: base * mult });
}

/** Tiny Animal-Crossing-style procedural speech chirp hashed from the line. */
export function speakChirp(text, moodName = "content") {
  if (!browser || !enabled || !text) return;
  const now = Date.now();
  if (now - lastChirpAt < 550) return;
  lastChirpAt = now;

  const mult = MOOD_PITCH[moodName] || 1.0;
  const count = Math.min(5, Math.max(3, Math.round(text.length / 16)));
  for (let i = 0; i < count; i++) {
    const code = text.charCodeAt((i * 7) % text.length) || 65;
    const baseFreq = CHIRP_SCALE[code % CHIRP_SCALE.length];
    play("chirp", {
      frequency: baseFreq * mult,
      delay: i * 0.058,
      gain: 0.015,
      force: true,
    });
  }
}

export function playSnack() {
  play("snack");
}

export function playTaffySnap(intensity = 1) {
  const f = 360 + Math.min(1.5, Math.max(0.2, intensity)) * 220;
  play("taffy", { frequency: f });
}

export function playMutate() {
  play("mutate");
}

export function playHatch() {
  play("success");
}

export function playBonk() {
  play("bonk");
}

export function playSlingshot() {
  play("slingshot");
}

export function playJackpot() {
  play("jackpot");
}

export function playNote(
  frequency = 523.25,
  voice = "bloom",
  duration = 0.16,
  gain = 0.022,
  delay = 0,
) {
  play("chirp", { frequency, voice, duration, gain, delay, force: true });
}

export function setSoundEnabled(on) {
  enabled = !!on;
  soundEnabled.set(enabled);
  if (engine) engine.enabled = enabled;
  if (browser) localStorage.setItem(STORAGE_KEY, enabled ? "true" : "false");
}

export function toggleSound() {
  setSoundEnabled(!enabled);
}
