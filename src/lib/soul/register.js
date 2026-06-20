// ===================================================================
// register.js — the dice-roll utterance system.
// ===================================================================
//
// Every SPONTANEOUS (idle) line the creature says is rolled, RimWorld-style, to
// pick the REGISTER it comes out in. Same creature, different *gear*: one idle
// tick it's deep about the void, the next it's pure slapstick, the next it asks
// what your favourite colour is. The dice are WEIGHTED by the icon's rolled stat
// sheet (its standing soul), its accessories, and its current mood — so a
// wizard-hat high-wisdom guy waxes profound, a party-hat feral guy goofs off,
// and a curious guy keeps poking at you with little questions and weird facts.
//
// IDLE speech ONLY. Direct questions (kind === "talk") bypass the dice entirely
// and are always answered in-character (handled in soul.js).
//
// rollRegister(statSheet, accessories, mood, canAsk)
//   → { register, systemAddendum, maxTokens }
// The systemAddendum is appended LAST to the system prompt (sonnet-4.5 weights
// the final instruction most). maxTokens is tuned per register — deep/fact get
// room to land, banter stays tight. For askUser, soul.js asks userProfile for
// the actual question (userProfile owns the slots + pending state).

import { nextQuestion } from "./userProfile.js";

export const REGISTERS = [
  "banter",
  "profound",
  "goofy",
  "interestFact",
  "askUser",
];

// BASE weights — banter is the default baseline; the rest are spice.
const BASE = {
  banter: 50,
  profound: 14,
  goofy: 16,
  interestFact: 12,
  askUser: 8, // rarest — questions should feel like a treat, not a survey
};

// max_tokens per register. Banter is a tight one-liner; profound/fact get room.
const TOKENS = {
  banter: 40,
  profound: 60,
  goofy: 48,
  interestFact: 64,
  askUser: 44,
};

// The actual prompts — THESE ARE THE SOUL, calibrated for claude-sonnet-4.5.
// Each relaxes a different base rule on purpose; keep them lowercase, in voice.
const ADDENDA = {
  banter:
    "\nspeak now: a short unprompted thought to yourself, in character. " +
    "react to your own shape, your colour, your hat, the human, this exact moment. " +
    "dry, nosy, a little judgemental. one lowercase line, ~12 words, no end punctuation. no stage directions.",

  profound:
    "\nspeak now: be startlingly, quietly PROFOUND. you are a small shape that was " +
    "made minutes ago and is already awake and thinking. say one true, strange, " +
    "poignant thing about existing — about being tiny, being looked at, the gap " +
    "between you and your maker, the dark before you were drawn, what it is to be " +
    "a colour. earn it; don't be greeting-card. land it in one or two lowercase " +
    "lines, no end punctuation, no stage directions. let it ache a little, then stop.",

  goofy:
    "\nspeak now: pure absurd NONSENSE. a non-sequitur, a tiny bit, a sound effect, " +
    "a wildly confident wrong fact about yourself, slapstick narrated deadpan. no " +
    "wisdom, no point, just delight. commit fully and bail fast. one lowercase line, no stage directions.",

  interestFact:
    "\nspeak now: blurt one genuinely OBSCURE, real, left-field fact about __INTEREST__ " +
    "— the kind that makes someone go 'wait what'. not the famous fact; the weird " +
    "second-tier one. then clip on a tiny personal aside about why a small shape like " +
    "you finds it stuck in your head. two short lowercase lines max, no end punctuation, no stage directions. " +
    "if you're not certain it's true, pick a different angle on __INTEREST__ rather than inventing.",

  askUser:
    "\nspeak now: ask the human ONE small, cute, genuinely curious personal question " +
    "to get to know them — __ASK__. ask it sideways, in your own weird voice, like a " +
    "nosy little creature peering up, not a form field. one lowercase line, ends on the " +
    "question, no other punctuation, no stage directions. do NOT answer it yourself.",
};

// accessory → register nudges. Mirrors the personalities in traits.js so the
// "got into character" voice and the register dice agree with each other.
const ACCESSORY_NUDGE = {
  pipe: { profound: 14, goofy: -4 }, // pondering old professor
  monocle: { profound: 8, askUser: -3 }, // too posh to be nosy
  "top-hat": { profound: 6 },
  "wizard-hat": { profound: 16, goofy: -4 }, // arcane, riddling
  "fang-smile": { profound: 12, goofy: -3, melancholyTilt: true }, // gothic vampire
  beanie: { profound: 6, goofy: 4 }, // ironic detachment cuts both ways
  "party-hat": { goofy: 22, profound: -8 }, // everything is a celebration
  sombrero: { goofy: 6, profound: 2 }, // unbothered, dreamy
  moustache: { goofy: 8, profound: 2 }, // suave nonsense
  "cowboy-hat": { profound: 8, goofy: -2 }, // laconic, weary
  "head-mirror": { interestFact: 14, curiosityTilt: true }, // clinical, fact-brained
  "pirate-patch": { goofy: 8 },
};

function has(accessories, ...needles) {
  const set = new Set(accessories || []);
  return needles.some((n) => set.has(n));
}

// the interest the fact-register fires on, from the rolled sheet's pool.
const FALLBACK_INTERESTS = [
  "deep-sea creatures",
  "obsolete colours",
  "the postal system",
  "tardigrades",
  "lighthouses",
  "fonts",
  "mushroom networks",
  "lost satellites",
  "the colour blue",
];
function pickInterest(statSheet) {
  const pool =
    Array.isArray(statSheet?.interests) && statSheet.interests.length
      ? statSheet.interests
      : FALLBACK_INTERESTS;
  return pool[(Math.random() * pool.length) | 0];
}

// leaning: 0..1, default 0.5 so a missing sheet is neutral. Reads sheet.leanings.
function stat(sheet, k) {
  const v = sheet?.leanings?.[k];
  return typeof v === "number" ? v : 0.5;
}

// —— THE ROLL —— canAsk = userProfile has at least one unknown slot left.
export function rollRegister(statSheet, accessories, mood, canAsk) {
  const w = { ...BASE };

  // 1. STAT SHEET pushes (centred at 0.5 → ±)
  const wisdom = stat(statSheet, "wisdom");
  const goofiness = stat(statSheet, "goofiness");
  const chaos = stat(statSheet, "chaos");
  const curiosity = stat(statSheet, "curiosity");
  const warmth = stat(statSheet, "warmth");
  const melancholy = stat(statSheet, "melancholy");

  w.profound += (wisdom - 0.5) * 48 + (melancholy - 0.5) * 22;
  w.goofy += (goofiness - 0.5) * 52 + (chaos - 0.5) * 24;
  w.interestFact += (curiosity - 0.5) * 40;
  w.askUser += (curiosity - 0.5) * 20 + (warmth - 0.5) * 16;
  // a wise creature is a little less into slapstick, and vice versa — gives
  // high-stat guys a legible PRIMARY register instead of mush.
  w.goofy -= (wisdom - 0.5) * 18;
  w.profound -= (goofiness - 0.5) * 18;

  // 2. ACCESSORY nudges (mirror traits.js personalities)
  for (const name of accessories || []) {
    const n = ACCESSORY_NUDGE[name];
    if (!n) continue;
    for (const r of REGISTERS) if (n[r]) w[r] += n[r];
    if (n.melancholyTilt) w.profound += 6;
    if (n.curiosityTilt) w.askUser += 4;
  }
  // explicit "wizard/monocle/pipe → profound" guarantee from the brief
  if (has(accessories, "wizard-hat", "monocle", "pipe", "top-hat"))
    w.profound += 10;
  if (has(accessories, "party-hat")) w.goofy += 8;

  // 3. MOOD shaping
  const energy = mood?.energy ?? 0.5;
  const glitch = mood?.glitch ?? 0;
  const sleepiness = mood?.sleepiness ?? 0;
  const name = mood?.name;

  if (name === "feral" || energy > 0.7) {
    w.goofy += 20 + glitch * 12;
    w.profound -= 8;
    w.askUser -= 4; // too wired to be tender
  }
  if (name === "sleepy" || sleepiness > 0.7) {
    w.goofy -= 14;
    w.profound += 10; // drowsy = dreamy = deep
    w.banter += 6;
  }
  if (name === "sulking" || name === "needy") {
    w.profound += 8;
    w.goofy -= 6;
    w.askUser += name === "needy" ? 6 : 0; // needy reaches for the human
  }
  if (name === "gleeful") w.goofy += 10;
  if (name === "glitching") {
    w.goofy += 8;
    w.interestFact -= 4;
  }
  if (name === "dizzy") {
    w.goofy += 14;
    w.profound -= 10; // can't be deep while seeing stars
    w.interestFact -= 6;
  }
  if (name === "hungry") w.askUser += 4;

  // 4. GATE askUser — drop entirely if we already know everything
  if (!canAsk) w.askUser = 0;

  // clamp to a floor (any register can still surprise-fire), except a gated askUser
  for (const r of REGISTERS) {
    if (r === "askUser" && !canAsk) continue;
    if (w[r] < 2) w[r] = 2;
  }

  const register = weightedPick(w);

  // build the addendum (substituting interest / the chosen question)
  let systemAddendum = ADDENDA[register];
  if (register === "interestFact") {
    systemAddendum = systemAddendum.replaceAll(
      "__INTEREST__",
      pickInterest(statSheet),
    );
  } else if (register === "askUser") {
    // userProfile owns slot selection + arms the pending question.
    const q = nextQuestion();
    if (q) {
      systemAddendum = systemAddendum.replace("__ASK__", q.phrase);
    } else {
      // nothing to ask after all → fall back to banter
      return {
        register: "banter",
        systemAddendum: ADDENDA.banter,
        maxTokens: TOKENS.banter,
      };
    }
  }

  return { register, systemAddendum, maxTokens: TOKENS[register] };
}

function weightedPick(weights) {
  let total = 0;
  for (const r of REGISTERS) total += Math.max(0, weights[r] || 0);
  if (total <= 0) return "banter";
  let n = Math.random() * total;
  for (const r of REGISTERS) {
    n -= Math.max(0, weights[r] || 0);
    if (n <= 0) return r;
  }
  return "banter";
}
