// ===================================================================
// mood.js — turns the world + body stats + learned feelings into a mood.
// ===================================================================
//
// Pure function: same inputs → same mood. The view (Mascot dials) and the
// voice both read from this. Ported from glitchpet near-verbatim — this is
// the heart of the soul and it was already clean. Reads SOUL config.

import { clamp, moonPhase, hourFrac, readHeat, senseVector } from "./senses.js";
import { memory } from "./memory.js";
import { SOUL } from "./soulConfig.js";

// stats: { neg (0..1 neglect), hunger (0..1), stim (0..1+) }
export function computeMood(stats) {
  const heat = readHeat(),
    moon = moonPhase(),
    hour = hourFrac(),
    t = Date.now();
  const s = senseVector();

  const nightness = Math.cos((hour - 0.125) * 2 * Math.PI) * 0.5 + 0.5;
  const sleepiness = Math.min(1, nightness * 0.9 + stats.neg * 0.1);
  const moonPull = Math.sin(moon * Math.PI);
  const wander = Math.sin(t / 47000) * 0.12 + Math.sin(t / 17000) * 0.06;

  const val = memory.valence(s); // -1..1 learned feeling about now
  const exp = memory.expectation(s); // 0..1 "you're about to appear"
  const anxiety = Math.max(0, -val);

  const stim = clamp(stats.stim),
    hunger = clamp(stats.hunger);

  const glitch = clamp(
    heat * 0.7 + moonPull * 0.3 * heat + anxiety * 0.15 + stim * 0.2,
  );
  const energy = clamp(
    (1 - sleepiness) * 0.6 +
      moonPull * 0.22 -
      stats.neg * 0.2 +
      stim * 0.35 +
      wander,
  );
  const love = Math.max(0, 1 - stats.neg);
  const warmth = clamp(
    love * 0.55 +
      moonPull * 0.2 +
      (1 - heat) * 0.2 +
      wander * 0.5 +
      val * 0.15 -
      hunger * 0.3,
  );

  const v = {
    sleepiness,
    glitch,
    energy,
    love,
    warmth,
    neg: stats.neg,
    moon,
    heat,
    hour,
    val,
    exp,
    anxiety,
    hunger,
    stim,
  };
  v.name = label(v);
  return v;
}

// discrete label — order = priority (most overriding first)
function label(v) {
  if (v.stim > SOUL.tune.overstimAt) return "dizzy"; // poked too much
  if (v.neg > 0.8 && v.love < 0.25) return "sulking"; // badly neglected
  if (v.hunger > 0.7) return "hungry"; // needs feeding
  if (v.glitch > 0.7) return "glitching";
  if (v.energy > 0.6 && v.glitch > 0.5) return "feral";
  if (v.sleepiness > 0.7) return "sleepy";
  if (v.neg > 0.55) return "needy";
  if (v.energy > 0.66 && v.warmth > 0.55) return "gleeful";
  return "content";
}
