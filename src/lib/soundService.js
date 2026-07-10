// ===================================================================
// SOUND — procedural UI audio via Weightless (0kb, synth, organic).
// ===================================================================
//
// Swapped from mp3 files to @softstack/weightless: pure Web Audio synthesis, no
// assets, organic jitter so it never fatigues, musical (harmonic scale). We keep
// the same play(name) call sites as before; names map to weightless cues, with a
// few iconmakeit-specific cues for the distinct interactions (chip click, accessory
// pop on/off, slider tick). SSR-safe + user-toggleable (persisted).

import { writable } from "svelte/store";
import { browser } from "$app/environment";
import { Weightless } from "./Weightless.js";

const STORAGE_KEY = "iconmakeit-sound-enabled";

let enabled = browser ? localStorage.getItem(STORAGE_KEY) !== "false" : true;
export const soundEnabled = writable(enabled);

// iconmakeit cues — small, bright, distinct gestures. (frequency Hz, short
// durations, low gain; the "tap" voice is weightless's clicky default.)
const CUES = {
  // crisp chip / preset click
  click: {
    cooldownMs: 30,
    variants: [[{ frequency: 660, duration: 0.04, gain: 0.025, voice: "tap" }]],
  },
  // shape select — a touch warmer/higher than click
  select: {
    cooldownMs: 30,
    variants: [[{ frequency: 740, duration: 0.05, gain: 0.026, voice: "tap" }]],
  },
  // accessory ON — rising two-note pop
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
  // accessory OFF — falling two-note pop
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
  // slider release — soft low tick
  tick: {
    cooldownMs: 40,
    variants: [
      [{ frequency: 392, duration: 0.035, gain: 0.018, voice: "tap" }],
    ],
  },
  // poking the mascot — a soft squishy knock, pitched by which side you poked
  // (left ear lower, right ear higher, like squeezing a jelly). detuneCents
  // gives every poke its own micro-pitch so spam never sounds mechanical.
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
};

let engine = null;
function get() {
  if (!browser) return null;
  if (!engine) {
    engine = new Weightless({ enabled, volume: 0.7, cues: CUES });
  }
  return engine;
}

/** Play a UI sound by name. No-op when disabled / SSR. (cooldown is per-cue.) */
export function play(name) {
  if (!browser || !enabled) return;
  const e = get();
  if (!e) return;
  try {
    e.play(name); // weightless falls back to 'select' for any unknown name
  } catch {
    /* audio not ready / gesture-gated — fine to swallow */
  }
}

/** Toggle sound on/off (persisted). */
export function setSoundEnabled(on) {
  enabled = !!on;
  soundEnabled.set(enabled);
  if (engine) engine.enabled = enabled;
  if (browser) localStorage.setItem(STORAGE_KEY, enabled ? "true" : "false");
}

export function toggleSound() {
  setSoundEnabled(!enabled);
}
