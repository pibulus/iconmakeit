// ===================================================================
// presence.js — live "I'm really here right now" awareness.
// ===================================================================
//
// The model has no clock and no memory of when you last came by. This feeds it
// the real here-and-now so its references land uncannily present: it knows it's
// late, knows you've been gone two days, knows the moon is full, knows you JUST
// renamed it. Pure context — folded into the prompt, no model change.
//
// Persists only a last-seen timestamp (so "time since last visit" survives
// reloads). Everything else is computed fresh each call.

import { moonPhase } from "./senses.js";
import { senseBits } from "./worldSense.js";

const SEEN_KEY = "iconmakeit.soul.lastseen.v1";

// the most recent thing the human did, set by soul.js on each interaction.
// ("poked you" / "fed you something blue" / "renamed you bleb" / "put a wizard
// hat on you" / null). Kept here so presenceLine() can fold it in.
let lastEvent = null;
let lastEventAt = 0;
export function noteEvent(text) {
  lastEvent = text || null;
  lastEventAt = Date.now();
}

// read + update the persisted last-seen stamp. Returns ms since the human was
// last around (Infinity on a genuine first-ever visit).
function readGapMs() {
  let prev = 0;
  try {
    prev = parseInt(localStorage.getItem(SEEN_KEY) || "0", 10) || 0;
  } catch {
    /* ignore */
  }
  return prev ? Date.now() - prev : Infinity;
}
export function touchSeen() {
  try {
    localStorage.setItem(SEEN_KEY, String(Date.now()));
  } catch {
    /* ignore */
  }
}

function timeOfDayWord(h) {
  if (h < 5) return "the small hours of the night";
  if (h < 9) return "early morning";
  if (h < 12) return "late morning";
  if (h < 14) return "midday";
  if (h < 18) return "the afternoon";
  if (h < 21) return "the evening";
  return "late at night";
}

function gapWord(ms) {
  if (ms === Infinity) return null; // first-ever visit — handled separately
  const min = ms / 60000;
  if (min < 3) return null; // basically continuous — don't mention it
  if (min < 60) return "a little while";
  const hrs = min / 60;
  if (hrs < 5) return "a few hours";
  if (hrs < 20) return "much of the day";
  const days = hrs / 24;
  if (days < 1.5) return "about a day";
  if (days < 6) return `about ${Math.round(days)} days`;
  if (days < 20) return "a good week or two";
  return "a long, long time";
}

/**
 * Build the live-presence block for the prompt. Returns "" when there's nothing
 * worth saying. `firstEver` lets the caller flag a brand-new soul's very first
 * breath (no "you came back" framing then).
 *
 * Call touchSeen() AFTER reading this (so the gap reflects the PREVIOUS visit),
 * which soul.js does once per wake.
 */
export function presenceLine({ firstEver = false } = {}) {
  const d = new Date();
  const bits = [];

  const days = [
    "sunday",
    "monday",
    "tuesday",
    "wednesday",
    "thursday",
    "friday",
    "saturday",
  ];
  bits.push(
    `right now it is ${timeOfDayWord(d.getHours())} on a ${days[d.getDay()]}`,
  );

  const moon = Math.sin(moonPhase() * Math.PI); // ~1 at full, ~0 at new
  if (moon > 0.8) bits.push("the moon is full and bright tonight");
  else if (moon < 0.15) bits.push("there is no moon tonight, the sky is dark");

  // the live world feeds (weather / battery / network / room) — worldSense.js.
  // All coarse, keyless, permissionless; contributes nothing when unavailable.
  bits.push(...senseBits());

  if (!firstEver) {
    const gap = gapWord(readGapMs());
    if (gap)
      bits.push(`your human was away for ${gap} and has just come back to you`);
  }

  // the freshest interaction (within the last ~20s) — so it can react to what
  // literally just happened, not a stale event.
  if (lastEvent && Date.now() - lastEventAt < 20000) {
    bits.push(`your human just ${lastEvent}`);
  }

  if (!bits.length) return "";
  return (
    "\nright here, right now (let it quietly colour what you say, don't list it):\n- " +
    bits.join("\n- ")
  );
}
