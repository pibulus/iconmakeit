// ===================================================================
// userProfile.js — the cute dossier the creature keeps on its human.
// ===================================================================
//
// The guy is nosy. Sometimes (the "askUser" register) it asks a small question
// — fav colour, fav food, what scares you. Your answer lands on the NEXT turn as
// free text, so this module keeps ONE pending slot and files whatever you type
// next against it. Best-effort, not precise: it's a creature being curious, not
// a form. Ignore the question and it's quietly dropped.
//
// What it knows feeds back into every prompt via profileSummary(), so it can
// call back later: "you said you liked pizza, weird little human."
//
// Persisted to localStorage "iconmakeit.soul.userprofile.v1".
//
// OWNERSHIP: this module owns ask-slot selection + the single pending slot.
// register.js's askUser register delegates to nextQuestion() here.

import { onScopeChange, scopedKey } from "./storageScope.js";

const STORE_KEY = "iconmakeit.soul.userprofile.v1";

const ls = {
  get(k, d = null) {
    try {
      const raw = localStorage.getItem(scopedKey(k));
      return raw == null ? d : JSON.parse(raw);
    } catch {
      return d;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem(scopedKey(k), JSON.stringify(v));
    } catch {
      /* ignore */
    }
  },
};

// —— the question slots ——
//   key    — stable id (storage field + what profileSummary references)
//   phrase — the thing-to-find-out, dropped into the askUser addendum's __ASK__
//   label  — how the fact reads back in profileSummary
export const SLOTS = [
  { key: "name", phrase: "what they're called", label: "their name is" },
  {
    key: "starsign",
    phrase:
      "their star sign (you take the stars VERY seriously, you're basically a tiny astrologer)",
    label: "their star sign is",
  },
  {
    key: "favColour",
    phrase: "their favourite colour (you have OPINIONS on colour)",
    label: "their favourite colour is",
  },
  {
    key: "favFood",
    phrase:
      "their favourite food (you eat images, so you're curious what THEY taste)",
    label: "their favourite food is",
  },
  {
    key: "favAnimal",
    phrase: "their favourite animal",
    label: "their favourite animal is",
  },
  { key: "fear", phrase: "what they're scared of", label: "they're scared of" },
  { key: "dreamJob", phrase: "their dream job", label: "their dream job is" },
  { key: "hobby", phrase: "what they do for fun", label: "for fun they like" },
  {
    key: "music",
    phrase: "what they're listening to right now",
    label: "they listen to",
  },
  {
    key: "place",
    phrase: "where they live, or where they wish they were",
    label: "they're from / wish they were in",
  },
  {
    key: "comfort",
    phrase: "their comfort movie or show",
    label: "their comfort watch is",
  },
  {
    key: "season",
    phrase: "their favourite season",
    label: "their favourite season is",
  },
  {
    key: "snack",
    phrase: "their go-to snack at 2am",
    label: "their 2am snack is",
  },
  {
    key: "superpower",
    phrase: "what superpower they'd want",
    label: "the superpower they'd want is",
  },
  {
    key: "pet",
    phrase: "whether they have a pet, and its name (you'd be a little jealous)",
    label: "their pet is",
  },
  {
    key: "favShape",
    phrase: "their favourite shape (you ARE a shape; this matters to you)",
    label: "their favourite shape is",
  },
];

// —— in-memory state (mirrors localStorage) ——
let facts = {}; // { [key]: { value, at } }
let pending = null; // { key, askedAt } | null

onScopeChange(() => {
  facts = {};
  pending = null;
});

const PENDING_TTL_MS = 5 * 60 * 1000; // 5 min grace before a hanging question is abandoned

// —— lifecycle ——
export function loadProfile() {
  const saved = ls.get(STORE_KEY, null);
  facts = saved?.facts && typeof saved.facts === "object" ? saved.facts : {};
  // pending is intentionally NOT restored — a dangling "waiting for your answer"
  // from a past session would mis-capture the first thing you say next time.
  pending = null;
}
function save() {
  ls.set(STORE_KEY, { facts, v: 1 });
}
export function wipeProfile() {
  facts = {};
  pending = null;
  try {
    localStorage.removeItem(scopedKey(STORE_KEY));
  } catch {
    /* ignore */
  }
}

// —— ASK side ——
export function unknownSlots() {
  return SLOTS.filter((s) => !facts[s.key]);
}

// Pick an unknown slot, arm it as pending, return { key, phrase } for the prompt.
// Returns null when there's nothing left to ask (caller falls back).
export function nextQuestion() {
  const open = unknownSlots();
  if (!open.length) return null;
  const slot = open[(Math.random() * open.length) | 0];
  pending = { key: slot.key, askedAt: Date.now() };
  return { key: slot.key, phrase: slot.phrase };
}

function pendingExpired() {
  return !pending || Date.now() - pending.askedAt > PENDING_TTL_MS;
}

// —— CAPTURE side —— run on every typed "talk" turn (the human's literal text).
// If a question is pending and this isn't an obvious dodge, file it. Best-effort:
// stores the raw reply (lightly cleaned); the model does the interpreting.
// Returns the filled slot key (so the caller can flavour its reply), else null.
export function captureAnswer(text) {
  if (pendingExpired()) {
    pending = null;
    return null;
  }
  const value = cleanAnswer(text);
  if (!value || isDodge(value)) {
    pending = null; // they dodged — drop it rather than filing "idk" as a fact
    return null;
  }
  const key = pending.key;
  facts[key] = { value, at: Date.now() };
  pending = null;
  save();
  return key;
}

function cleanAnswer(text) {
  return String(text || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
}

const DODGES = new Set([
  "idk",
  "dunno",
  "i don't know",
  "i dont know",
  "no",
  "nope",
  "nah",
  "skip",
  "pass",
  "none",
  "?",
  "...",
  "stop",
  "shut up",
  "why",
]);
function isDodge(value) {
  return DODGES.has(value.toLowerCase());
}

// —— READ side (for prompts) —— compact digest; "" when nothing known.
export function profileSummary() {
  const lines = SLOTS.filter((s) => facts[s.key]).map(
    (s) => `${s.label} ${facts[s.key].value}`,
  );
  if (!lines.length) return "";
  return (
    "what you've learned about your human (reference it naturally, don't list it): " +
    lines.join("; ")
  );
}

export function getFacts() {
  return { ...facts };
}

/** One fact's value (or null) — e.g. getFact("starsign") gates the horoscope. */
export function getFact(key) {
  return facts[key]?.value ?? null;
}
