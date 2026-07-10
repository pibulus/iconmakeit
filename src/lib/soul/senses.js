// ===================================================================
// senses.js — the world the little guy feeds on.
// ===================================================================
//
// Pure reads: moon phase, time of day, "body heat", and the derived
// context feature vector the Hebbian memory learns over. Ported from
// glitchpet — the soul's nervous system is framework-agnostic, so this
// is near-verbatim. The one iconmakeit twist lives at the [SENSOR SEAM].

export const clamp = (x) => Math.max(0, Math.min(1, x));

export function moonPhase(d = new Date()) {
  const SYN = 29.530588853,
    epoch = Date.UTC(2000, 0, 6, 18, 14);
  const days = (d.getTime() - epoch) / 86400000;
  return (((days % SYN) + SYN) % SYN) / SYN; // 0 = new, .5 = full
}

export function hourFrac(d = new Date()) {
  return (d.getHours() + d.getMinutes() / 60) / 24;
}

// ── [ SENSOR SEAM ] — now wired to the REAL world ──────────────────
// "Body heat" 0..1. When the browser offers real signals (worldSense.js:
// battery level/charging, actual outside temperature) they drive it; the
// original demo oscillation remains as the floor so moods always visibly
// move even in a browser that senses nothing. On the Pi, swap in CPU temp.
import { readWorld } from "./worldSense.js";

export function readHeat() {
  const n = Date.now();
  const wobble =
    0.5 +
    Math.sin(n / 9000) * 0.3 +
    Math.sin(n / 3300) * 0.12 +
    (Math.random() - 0.5) * 0.02;

  const w = readWorld();
  const real = [];
  if (w.battery) {
    // charging = warm and fed; a draining low battery = running cold
    real.push(
      clamp(
        w.battery.charging ? 0.65 + w.battery.level * 0.3 : w.battery.level,
      ),
    );
  }
  if (w.weather && typeof w.weather.temp === "number") {
    // map roughly -5°..35° → 0..1
    real.push(clamp((w.weather.temp + 5) / 40));
  }
  if (!real.length) return clamp(wobble);
  // real signals dominate; the oscillation keeps a gentle living flutter
  const avg = real.reduce((a, b) => a + b, 0) / real.length;
  return clamp(avg * 0.75 + wobble * 0.25);
}

// 0..1 activations for each named context feature the Hebbian memory
// learns over. The world features (rain/sun/charging/offline) mean it can
// learn things like "my human visits when it rains" — genuinely.
export function senseVector() {
  const d = new Date(),
    h = d.getHours(),
    wd = d.getDay(),
    heat = readHeat();
  const mp = Math.sin(moonPhase() * Math.PI);
  const w = readWorld();
  const code = w.weather?.code;
  const raining =
    code != null &&
    ((code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95);
  const sunny = code === 0 || code === 1;
  return {
    night: h >= 22 || h < 6 ? 1 : 0,
    morning: h >= 6 && h < 12 ? 1 : 0,
    afternoon: h >= 12 && h < 18 ? 1 : 0,
    evening: h >= 18 && h < 22 ? 1 : 0,
    weekend: wd === 0 || wd === 6 ? 1 : 0,
    hot: clamp((heat - 0.5) * 2),
    cool: clamp((0.5 - heat) * 2),
    fullmoon: clamp((mp - 0.5) * 2),
    newmoon: clamp((0.5 - mp) * 2),
    raining: raining ? 1 : 0,
    sunny: sunny ? 1 : 0,
    charging: w.battery?.charging ? 1 : 0,
    offline: w.online === false ? 1 : 0,
  };
}
