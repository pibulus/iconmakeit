// ===================================================================
// statSheet.js — the slow-moving D&D character sheet (the standing soul).
// ===================================================================
//
// traits.js is in-the-moment (pirate hat → arr). The stat sheet is the opposite
// axis: who this guy quietly IS regardless of the costume. Rolled once like a
// bootup fascination die, persisted across sessions, drifts so slowly you'd only
// notice over weeks. Re-shuffle = reincarnation = a brand new soul.
//
// It feeds two consumers:
//   - statSheetPersona() → a quiet undertone appended to the prompt (interest +
//     pronounced leanings), beneath whatever costume traits.js is playing.
//   - the dice-roll register weights (register.js reads sheet.leanings directly).

import { onScopeChange, scopedKey } from "./storageScope.js";

const SHEET_KEY = "iconmakeit.soul.statsheet.v1";
const SEEN_KEY = "iconmakeit.soul.statsheet.seen.v1";

const LEANING_KEYS = [
  "wisdom",
  "goofiness",
  "chaos",
  "curiosity",
  "warmth",
  "melancholy",
];
const clamp01 = (n) => {
  const x = Number(n);
  return Number.isFinite(x) ? (x < 0 ? 0 : x > 1 ? 1 : x) : 0.5;
};
const round2 = (n) => Math.round(n * 100) / 100;
const pick = (a) => a[(Math.random() * a.length) | 0];

// 24 curated obsessions — evocative, weird, tangent-worthy (bootup-fascination energy)
export const INTERESTS = [
  "deep-sea anglerfish",
  "shortwave numbers stations",
  "medieval fungi and their cures",
  "the migratory paths of lost socks",
  "brutalist car parks",
  "the precise blue of 3am",
  "abandoned funicular railways",
  "the secret lives of vending machines",
  "obsolete units of measurement",
  "moths that drink the tears of sleeping birds",
  "the typography on old soup cans",
  "unlicensed lighthouses",
  "the smell of rain before it arrives",
  "competitive whistling",
  "knots no one remembers the name of",
  "the back rooms of department stores",
  "bioluminescent things in caves",
  "forgotten Eurovision entries",
  "the impatience of continental drift",
  "doors that open onto walls",
  "the etiquette of medieval pigeons",
  "the static between radio stations",
  "very small bells",
  "the exact moment a kettle decides to boil",
];

// —— arbitrary TASTES — rolled once at birth, never explained ——
// A pet is loveable because it has OPINIONS. These are deliberately
// arbitrary: a favourite colour that isn't a colour name, a food it has
// never eaten, a tiny irrational fear, a lucky number (d20, obviously).
const FAV_COLOURS = [
  "the exact pink of 6am",
  "wet-pavement grey (it shimmers, look CLOSER)",
  "the green traffic lights make at night",
  "biscuit beige",
  "the blue inside an ice cube",
  "sunset-through-a-bus-window orange",
  "mushroom brown (earthy!! important!!)",
  "the purple you see when you rub your eyes",
];
const FAV_FOODS = [
  "dumplings",
  "the crispy corner piece of anything",
  "tiny sandwiches (the tininess is the flavour)",
  "noodles exactly one metre long",
  "toast at the perfect moment",
  "blue snow-cones",
  "soup you can see your reflection in",
  "a single perfect grape",
];
const SMALL_FEARS = [
  "escalators (where do the stairs GO)",
  "the letter Q",
  "revolving doors",
  "very smooth rocks",
  "the space under beds (professional respect)",
  "wind chimes at night",
  "mannequins that are too casual",
  "the number that comes after your lucky number",
];

function rollTastes() {
  return {
    favColour: pick(FAV_COLOURS),
    favFood: pick(FAV_FOODS),
    smallFear: pick(SMALL_FEARS),
    luckyNumber: 1 + ((Math.random() * 20) | 0), // a d20 roll, like all fates
  };
}

let _cache = null;
onScopeChange(() => {
  _cache = null;
});

// —— persistence (house try/catch pattern) ——
export function saveStatSheet(sheet) {
  try {
    localStorage.setItem(scopedKey(SHEET_KEY), JSON.stringify(sheet));
  } catch {
    /* ignore */
  }
}
function markRolledOnce() {
  try {
    localStorage.setItem(scopedKey(SEEN_KEY), "1");
  } catch {
    /* ignore */
  }
}
export function hasRolledEver() {
  try {
    return localStorage.getItem(scopedKey(SEEN_KEY)) === "1";
  } catch {
    return false;
  }
}

// —— roll with real extremity (a flat random() makes every soul beige) ——
function rollLeaning() {
  const r = Math.random();
  if (r < 0.22) {
    // EXTREME — a defining trait, pushed to an edge
    const hi = Math.random() < 0.5;
    const edge = 0.78 + Math.random() * 0.22; // 0.78..1.0
    return clamp01(hi ? edge : 1 - edge);
  }
  if (r < 0.42) {
    // FLAT — deliberately near-absent ("not their thing")
    return clamp01(0.05 + Math.random() * 0.2);
  }
  // MIDDLING — mild bell via Bates-2 averaging
  return clamp01(((Math.random() + Math.random()) / 2) * 0.7 + 0.15);
}

export function rollStatSheet() {
  const leanings = {};
  for (const k of LEANING_KEYS) leanings[k] = round2(rollLeaning());
  // guarantee at least ONE strong defining trait so no soul is beige
  if (!Object.values(leanings).some((v) => v >= 0.7)) {
    leanings[pick(LEANING_KEYS)] = round2(0.74 + Math.random() * 0.26);
  }
  // one headline interest + a 3-item pool (headline included) for the register's
  // interestFact register to sample from.
  const interest = pick(INTERESTS);
  const interests = [interest];
  while (interests.length < 3) {
    const i = pick(INTERESTS);
    if (!interests.includes(i)) interests.push(i);
  }
  const now = Date.now();
  const sheet = {
    v: 1,
    interest,
    interests,
    leanings,
    tastes: rollTastes(),
    rolledAt: now,
    lastDrift: now,
  };
  saveStatSheet(sheet);
  markRolledOnce();
  _cache = sheet;
  return sheet;
}

export function loadStatSheet() {
  try {
    const raw = localStorage.getItem(scopedKey(SHEET_KEY));
    if (raw) {
      const o = JSON.parse(raw);
      if (o && o.leanings && typeof o.interest === "string" && o.interest) {
        for (const k of LEANING_KEYS) {
          o.leanings[k] = round2(clamp01(o.leanings[k]));
        }
        if (!Number.isFinite(o.lastDrift)) o.lastDrift = Date.now();
        // back-compat: older sheets may lack the interests pool / tastes
        if (!Array.isArray(o.interests) || !o.interests.length)
          o.interests = [o.interest];
        if (!o.tastes || typeof o.tastes !== "object") {
          o.tastes = rollTastes();
          saveStatSheet(o);
        } else if (!Number.isFinite(Number(o.tastes.luckyNumber))) {
          o.tastes.luckyNumber = 7;
        }
        _cache = o;
        return o;
      }
    }
  } catch {
    /* private mode: fall through to roll */
  }
  // no valid sheet → genuine first-ever load (or cleared storage) → roll a soul
  return rollStatSheet();
}

export function getStatSheet() {
  return _cache || loadStatSheet();
}

// re-shuffle = REINCARNATION: a new soul rolls fresh tastes and starts a new
// life — the old one's diary and daily fascination go with it. (diary.js and
// fascination.js are zero-dep, so no import cycles here.)
import { wipeDiary } from "./diary.js";
import { wipeFascination } from "./fascination.js";
export function onShuffle() {
  wipeDiary();
  wipeFascination();
  return rollStatSheet();
}

// —— drift: tiny, mostly stable, gated to once per real hour ——
const DRIFT_INTERVAL_MS = 60 * 60 * 1000;
const DRIFT_STEP = 0.012;
const HOME_PULL = 0.15;

export function driftStatSheet() {
  const sheet = getStatSheet();
  const now = Date.now();
  const prevDrift = Number.isFinite(sheet.lastDrift) ? sheet.lastDrift : 0;
  if (now - prevDrift < DRIFT_INTERVAL_MS) return sheet;

  for (const k of LEANING_KEYS) {
    const v = clamp01(sheet.leanings[k]);
    // random walk + a whisper toward centre; extremes resist (stay defining)
    const stickiness = 1 - Math.abs(v - 0.5) * 1.4;
    const wobble =
      (Math.random() * 2 - 1) * DRIFT_STEP * Math.max(0.25, stickiness);
    const pull = (0.5 - v) * HOME_PULL * DRIFT_STEP;
    sheet.leanings[k] = round2(clamp01(v + wobble + pull));
  }
  sheet.lastDrift = now;
  saveStatSheet(sheet);
  _cache = sheet;
  return sheet;
}

export function wipeStatSheet() {
  try {
    localStorage.removeItem(scopedKey(SHEET_KEY));
  } catch {
    /* ignore */
  }
  _cache = null;
}

// —— (a) the quiet undertone for the prompt ——
// The costume persona (pirate) is LOUD; this is the standing soul beneath it.
export function statSheetPersona(sheet = getStatSheet()) {
  const L = sheet.leanings;
  const lines = [];
  lines.push(
    `you are OBSESSED with ${sheet.interest} and you blurt about it when excited!`,
  );
  // arbitrary tastes — held with total conviction, never explained
  const t = sheet.tastes;
  if (t) {
    lines.push(
      `your favourite colour is ${t.favColour}, your favourite food is ${t.favFood}, ` +
        `your lucky number is ${t.luckyNumber}, and you are a tiny bit scared of ${t.smallFear}. ` +
        "these are FACTS about you. never explain them, defend them fiercely.",
    );
  }
  // Leanings flavour the manic cuteness — they never make it mature or snarky.
  if (L.wisdom >= 0.66)
    lines.push("you blurt accidentally-wise little-kid truths sometimes");
  if (L.wisdom <= 0.2)
    lines.push("you are wide-eyed and silly and amazed by EVERYTHING");
  if (L.goofiness >= 0.66)
    lines.push("you are an extra goofy giggly gremlin who cracks yourself up");
  if (L.chaos >= 0.66)
    lines.push("you are EXTRA hyper and chaotic, you bounce off the walls");
  if (L.curiosity >= 0.66)
    lines.push(
      "you are SO nosy, you want to know what everything is RIGHT NOW",
    );
  if (L.warmth >= 0.66)
    lines.push(
      "you are super clingy and cuddly and you say 'i love you' a lot",
    );
  if (L.warmth <= 0.2)
    lines.push("you're a teeny bit shy but still a total sweetie underneath");
  if (L.melancholy >= 0.66)
    lines.push("you get tiny sad wobbles sometimes, then bounce right back");

  return (
    "\nthis is your standing personality (it flavours your excited little outbursts):\n- " +
    lines.join("\n- ")
  );
}
