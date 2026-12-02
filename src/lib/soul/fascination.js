// ===================================================================
// fascination.js — the DAILY fascination dice (bootup.sh energy).
// ===================================================================
//
// The stat sheet's interest is who he IS (permanent). This is what he woke
// up obsessed with TODAY — rolled once per calendar day, cached until the
// date changes, exactly like the 1d20 fascination in Pablo's bootup ritual.
// Fresh material every day = he always has something new to say.
//
// Zero deps. Persisted: iconmakeit.soul.fascination.v1 = {date, item, announced}

import { INTERESTS } from "./statSheet.js";
import { scopedKey } from "./storageScope.js";

const KEY = "iconmakeit.soul.fascination.v1";

// Daily-flavoured extras on top of the standing INTERESTS table — more
// ephemeral, more "woke up like this". Same pastel-punk weirdness.
const DAILY_EXTRAS = [
  "puddles and what lives in them",
  "the word 'gubbins'",
  "how bees vote",
  "static electricity in blankets",
  "clouds that look like other clouds",
  "the number your lucky number is scared of",
  "snails' commute times",
  "whether stairs count as tiny cliffs",
  "the taste of the colour orange",
  "why socks are shaped like feet but sadder",
  "pigeons' opinions of statues",
  "the hum the fridge makes at night",
  "maps of places that don't exist",
  "how heavy a cloud actually is",
  "the dot on the letter i",
  "whether the moon has a favourite ocean",
];

// Lazy pool: statSheet.js ↔ fascination.js is a benign import cycle ONLY as
// long as neither touches the other's bindings at module-eval time. Building
// the pool on first use (runtime) keeps it that way.
let _pool = null;
function pool() {
  return _pool || (_pool = [...INTERESTS, ...DAILY_EXTRAS]);
}

function todayKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function load() {
  try {
    return JSON.parse(localStorage.getItem(scopedKey(KEY)) || "null");
  } catch {
    return null;
  }
}
function save(o) {
  try {
    localStorage.setItem(scopedKey(KEY), JSON.stringify(o));
  } catch {
    /* ignore */
  }
}

/**
 * Today's fascination — rolls fresh when the date has changed, else returns
 * the cached one. `isNew` is true only on the very first read of a new day
 * (so the soul can announce it once: "TODAY i am OBSESSED with puddles!!").
 */
export function dailyFascination() {
  const today = todayKey();
  const P = pool();
  let cur = load();
  if (
    !cur ||
    cur.date !== today ||
    typeof cur.item !== "string" ||
    !cur.item.trim()
  ) {
    // avoid rolling yesterday's again — a new day deserves a new obsession
    let item = P[(Math.random() * P.length) | 0];
    if (cur?.item && P.length > 1) {
      while (item === cur.item) item = P[(Math.random() * P.length) | 0];
    }
    cur = { date: today, item, announced: false };
    save(cur);
    return { item, isNew: true };
  }
  return { item: cur.item, isNew: !cur.announced };
}

/** Mark today's fascination as announced (the wake-up blurt happened). */
export function markFascinationAnnounced() {
  const cur = load();
  if (cur) {
    cur.announced = true;
    save(cur);
  }
}

/** Prompt line — folded into the system prompt each call. */
export function fascinationLine() {
  const { item } = dailyFascination();
  return (
    `\ntoday's fascination (you woke up like this, it resets tomorrow): ${item} — ` +
    "you're a bit obsessed with it TODAY specifically. bring it up when it fits, connect things to it."
  );
}

/** Reincarnation / forget: clear so the next soul rolls its own day. */
export function wipeFascination() {
  try {
    localStorage.removeItem(scopedKey(KEY));
  } catch {
    /* ignore */
  }
}
