// ===================================================================
// diary.js — the little guy's episodic memory (moments he keeps).
// ===================================================================
//
// The Hebbian memory learns TENDENCIES ("human visits at night"); the
// conversation history remembers the last few TURNS. This is the third kind:
// MOMENTS — "the day i hatched", "you fed me something blue", "it snowed".
// A tiny capped diary, persisted, with age-aware phrasing, so he can say
// "remember yesterday when..." and mean it.
//
// Zero deps. Persisted: iconmakeit.soul.diary.v1 = [{at, text}] newest-first.

import { onScopeChange, scopedKey } from "./storageScope.js";

const KEY = "iconmakeit.soul.diary.v1";
const MAX = 30;

let _cache = null;
onScopeChange(() => {
  _cache = null;
});

function load() {
  if (_cache) return _cache;
  try {
    const arr = JSON.parse(localStorage.getItem(scopedKey(KEY)) || "[]");
    _cache = Array.isArray(arr) ? arr : [];
  } catch {
    _cache = [];
  }
  return _cache;
}
function save() {
  try {
    localStorage.setItem(scopedKey(KEY), JSON.stringify(_cache || []));
  } catch {
    /* ignore */
  }
}

/**
 * Record a moment (plain past-tense text, no timestamp in the words —
 * ageing is added at read time). Skips near-duplicates from the same day
 * so poke-spam doesn't fill the diary with one memory.
 */
export function recordMoment(text) {
  if (!text || typeof text !== "string") return;
  const d = load();
  const dayMs = 24 * 60 * 60 * 1000;
  if (
    d.some(
      (e) =>
        e &&
        e.text === text &&
        Number.isFinite(Number(e.at)) &&
        Date.now() - Number(e.at) < dayMs,
    )
  )
    return;
  d.unshift({ at: Date.now(), text });
  while (d.length > MAX) d.pop();
  save();
}

function ageWord(at) {
  const ts = Number(at);
  if (!Number.isFinite(ts)) return "just now";
  const ms = Math.max(0, Date.now() - ts);
  const hrs = ms / 3600000;
  if (hrs < 1) return "just now";
  if (hrs < 20) return "earlier today";
  const days = hrs / 24;
  if (days < 2) return "yesterday";
  if (days < 7) return `${Math.round(days)} days ago`;
  if (days < 30) return "a couple of weeks ago";
  return "long, long ago";
}

/**
 * A small "memories you carry" block for the prompt — at most two: the
 * OLDEST (his origin story) and a random recent one, so he references both
 * deep past and fresh past. Empty string when the diary is empty.
 */
export function diaryLine() {
  const d = load();
  if (!d.length) return "";
  const picks = [];
  const oldest = d[d.length - 1];
  picks.push(oldest);
  if (d.length > 1 && Math.random() < 0.7) {
    const recent = d[(Math.random() * Math.min(4, d.length - 1)) | 0];
    if (recent !== oldest) picks.push(recent);
  }
  const lines = picks.map((e) => `${ageWord(e.at)}: ${e.text}`);
  return (
    "\nlittle memories you carry (bring one up ONLY when it fits, like a fond flashback):\n- " +
    lines.join("\n- ")
  );
}

/** Recent entries for the brain panel readout. */
export function recentMoments(n = 3) {
  return load()
    .slice(0, n)
    .map((e) => ({ when: ageWord(e.at), text: e.text }));
}

export function wipeDiary() {
  _cache = [];
  try {
    localStorage.removeItem(scopedKey(KEY));
  } catch {
    /* ignore */
  }
}
