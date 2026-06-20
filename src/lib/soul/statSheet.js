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
const clamp01 = (n) => (n < 0 ? 0 : n > 1 ? 1 : n);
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

let _cache = null;

// —— persistence (house try/catch pattern) ——
export function saveStatSheet(sheet) {
  try {
    localStorage.setItem(SHEET_KEY, JSON.stringify(sheet));
  } catch {
    /* ignore */
  }
}
function markRolledOnce() {
  try {
    localStorage.setItem(SEEN_KEY, "1");
  } catch {
    /* ignore */
  }
}
export function hasRolledEver() {
  try {
    return localStorage.getItem(SEEN_KEY) === "1";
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
    const raw = localStorage.getItem(SHEET_KEY);
    if (raw) {
      const o = JSON.parse(raw);
      if (o && o.leanings && o.interest) {
        // back-compat: older sheets may lack the interests pool
        if (!Array.isArray(o.interests) || !o.interests.length)
          o.interests = [o.interest];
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

// re-shuffle = new soul. called from iconState.shuffleState().
export function onShuffle() {
  return rollStatSheet();
}

// —— drift: tiny, mostly stable, gated to once per real hour ——
const DRIFT_INTERVAL_MS = 60 * 60 * 1000;
const DRIFT_STEP = 0.012;
const HOME_PULL = 0.15;

export function driftStatSheet() {
  const sheet = getStatSheet();
  const now = Date.now();
  if (now - (sheet.lastDrift || 0) < DRIFT_INTERVAL_MS) return sheet;

  for (const k of LEANING_KEYS) {
    const v = sheet.leanings[k];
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
    localStorage.removeItem(SHEET_KEY);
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
