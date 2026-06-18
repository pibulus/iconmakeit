// ===================================================================
// SOUND — tiny tactile UI audio (ported/trimmed from button_studio).
// ===================================================================
//
// A handful of curated SFX on the high-value interactions: pick a shape, toggle
// an accessory, release a slider, export, error. Quiet by default, throttled so
// scrubbing a slider doesn't machine-gun, SSR-safe, and user-toggleable
// (persisted). The 80/20 of button_studio's bigger system — no synth engine,
// no haptics, just the satisfying clicks.

import { writable } from "svelte/store";
import { browser } from "$app/environment";

const STORAGE_KEY = "iconmakeit-sound-enabled";
const BASE = "/sounds/";
const VOLUME = 0.18;
const THROTTLE_MS = 60; // min gap between any two plays (slider scrub guard)

// name → file. Reused names keep call sites readable.
const FILES = {
  click: "click.mp3", // base-shape chip, gradient preset
  select: "select.mp3", // shape select / general select
  on: "pop-on.mp3", // accessory added
  off: "pop-off.mp3", // accessory removed
  tick: "tick.mp3", // slider release / nudge
  success: "success.mp3", // export / copy done
  error: "error.mp3", // something failed
};

let enabled = browser ? localStorage.getItem(STORAGE_KEY) !== "false" : true;
export const soundEnabled = writable(enabled);

const buffers = {}; // name → HTMLAudioElement (lazy)
let lastPlay = 0;

function el(name) {
  if (!browser || !FILES[name]) return null;
  if (!buffers[name]) {
    const a = new Audio(BASE + FILES[name]);
    a.volume = VOLUME;
    a.preload = "auto";
    buffers[name] = a;
  }
  return buffers[name];
}

/** Play a UI sound by name. No-op when disabled / SSR / throttled. */
export function play(name) {
  if (!browser || !enabled) return;
  const now = Date.now();
  if (now - lastPlay < THROTTLE_MS) return;
  lastPlay = now;
  const a = el(name);
  if (!a) return;
  try {
    a.currentTime = 0;
    a.play().catch(() => {}); // autoplay/gesture rejections are fine to swallow
  } catch {
    /* ignore */
  }
}

/** Toggle sound on/off (persisted). */
export function setSoundEnabled(on) {
  enabled = !!on;
  soundEnabled.set(enabled);
  if (browser) localStorage.setItem(STORAGE_KEY, enabled ? "true" : "false");
}

export function toggleSound() {
  setSoundEnabled(!enabled);
}
