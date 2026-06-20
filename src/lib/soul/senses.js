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

// ── [ SENSOR SEAM ] ────────────────────────────────────────────────
// Demo "body heat": a stateless oscillation 0..1 so moods visibly move.
// In a real deployment, feed a real signal here — Pi CPU temperature,
// page CPU load, battery, network noise, mic level, whatever. Same shape.
// iconmakeit ships the oscillation; PIBULUS OS can wire the real thing.
export function readHeat() {
  const n = Date.now();
  return clamp(
    0.5 +
      Math.sin(n / 9000) * 0.3 +
      Math.sin(n / 3300) * 0.12 +
      (Math.random() - 0.5) * 0.02,
  );
}

// 0..1 activations for each named context feature
export function senseVector() {
  const d = new Date(),
    h = d.getHours(),
    wd = d.getDay(),
    heat = readHeat();
  const mp = Math.sin(moonPhase() * Math.PI);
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
  };
}
