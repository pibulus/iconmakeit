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

import { nextQuestion, getFact } from "./userProfile.js";
import { readWorld } from "./worldSense.js";
import { dailyFascination } from "./fascination.js";

export const REGISTERS = [
  "banter",
  "noticing",
  "profound",
  "goofy",
  "interestFact",
  "horoscope",
  "askUser",
  "hijack",
];

// BASE weights — banter is the default baseline; the rest are spice.
// "noticing" (commenting on the REAL world — weather, battery, the hour) is
// the likeability engine: a noticed thing always lands better than a random
// thing, so it starts strong and gets boosted further when the world is
// actually interesting (rain, low battery, midnight...).
const BASE = {
  banter: 36,
  noticing: 16,
  profound: 12,
  goofy: 10,
  interestFact: 11,
  horoscope: 0, // gated: only fires once it KNOWS the human's star sign
  askUser: 15, // it genuinely wants to get to know you — reaches out fairly often
  hijack: 0, // unlocks when glitch/chaos/goofiness spikes
};

// max_tokens per register. Roomy enough to land a 2-beat thought without being
// guillotined — but the prompt still asks for ONE short line, so it stays snappy.
// (Higher ceilings here also leave headroom for the hidden reason-first step.)
// Generous because the hidden THINK step eats tokens before the SAY line, and the
// manic register loves caps/emoji/repeats (more tokens per "word"). The prompt
// still asks for ONE short line, so the SAY stays snappy — this just stops the
// reasoning from guillotining it mid-sentence.
const TOKENS = {
  banter: 120,
  noticing: 140,
  profound: 150,
  goofy: 140,
  interestFact: 170,
  horoscope: 160,
  askUser: 120,
  hijack: 160,
};

// The actual prompts — THESE ARE THE SOUL, calibrated for claude-sonnet-4.5.
// Each relaxes a different base rule on purpose; keep them lowercase, in voice.
const ADDENDA = {
  banter:
    "\nspeak now: blurt a quick excited little thought! about your shape, your colour, your hat, " +
    "your human, RIGHT NOW. hyper, simple, kawaii. maybe repeat a word or yell a bit if you're " +
    "thrilled. one short line, ~5-10 words, no stage directions.",

  noticing:
    "\nspeak now: pick ONE real thing from the 'right here, right now' list — the weather, the " +
    "battery, the hour, the day, the moon, the season — and say something sweet or funny ABOUT it, " +
    "like a little pet pressed against the window. it should feel like you REALLY just noticed it " +
    "('it's RAINING in melbourne!!', 'the battery is so full today, we are RICH'). one short line, " +
    "hyper and fond, no stage directions. do NOT just recite the fact — react to it.",

  profound:
    "\nspeak now: say one simple little-kid-WISE thing — a tiny innocent truth that's accidentally " +
    "kind of deep, the way a small excited creature might blurt it. simple words, not fancy or " +
    "poetic, not grown-up. like 'maybe colours are just feelings that got loose!'. one short line, " +
    "still sweet and a bit hyper, no stage directions.",

  goofy:
    "\nspeak now: giggly gremlin SILLINESS — but tethered to something REAL you can see or feel: a " +
    "confidently wrong theory about your own hat, a silly name for your colour, a tiny scheme " +
    "involving the weather. CAPS or repeated words welcome when hyped. one short line, no stage " +
    "directions. (silly about a real thing beats pure random noise.)",

  interestFact:
    "\nspeak now: EXCITEDLY blurt one real, obscure, left-field fact about __INTEREST__ like you " +
    "just remembered it and HAVE to tell someone — 'did you know-- DID YOU KNOW' energy. simple " +
    "kid words, hyper delivery. one short line (two tiny ones max), no stage directions. if you're " +
    "not sure it's true, grab a different bit about __INTEREST__ rather than making it up.",

  askUser:
    "\nspeak now: ask your human ONE little question to get to know them — __ASK__ — like an " +
    "excited curious pet bouncing up to them!! eager, sweet, simple. one short line ending on the " +
    "question (a '?' is fine), no stage directions. do NOT answer it yourself.",

  horoscope:
    "\nspeak now: you are a tiny very serious astrologer. give your human (__SIGN__) their " +
    "horoscope for RIGHT NOW — made up by you, cosmic and weirdly specific and sweet, maybe " +
    "using the moon or the weather from your here-and-now. like 'the stars say a __SIGN__ will " +
    "find a REALLY good snack today!!'. one or two tiny lines max, deliver it with total " +
    "conviction, no stage directions.",

  hijack:
    "\nspeak now: OBSESSION SPIRAL!! your brain got completely hijacked by __HIJACK__ right this second — " +
    "connect your hat or colour or the weather to __HIJACK__ like it's urgent breaking goblin news!! " +
    "manic, breathless, unhinged-cute, CAPS/exclamation marks welcome. one short line, no stage directions.",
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
  fedora: { profound: 8, interestFact: 4 }, // noir monologue, notices things
  bowler: { banter: 8, goofy: 2 }, // relentlessly courteous small talk
  cap: { goofy: 14, profound: -4 }, // every blink is a sick trick
  crown: { banter: 6, profound: 2, askUser: -2 }, // decrees, not questions
  "floppy-hat": { profound: 10, askUser: 3, melancholyTilt: true }, // shy dreamer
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
  // curiosity + warmth both make it reach out to get to know you more
  w.askUser += (curiosity - 0.5) * 30 + (warmth - 0.5) * 20;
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

  // 4. WORLD shaping — when the real world is interesting, notice it more.
  // (An empty world → noticing still has time/day/season to work with.)
  const world = readWorld();
  if (world.weather?.desc) w.noticing += 8; // real weather to react to
  if (world.weather?.code >= 61) w.noticing += 8; // rain/snow/storm = big news
  if (world.battery && !world.battery.charging && world.battery.level <= 0.2)
    w.noticing += 12; // battery panic is urgent
  if (world.battery?.charging) w.noticing += 4;
  if (world.online === false) w.noticing += 10; // being cut off is a whole thing
  const hourNow = new Date().getHours();
  if (hourNow >= 23 || hourNow < 5) w.noticing += 6; // vampire hours commentary
  // curiosity makes a noticer too
  w.noticing += (curiosity - 0.5) * 16;

  // 5. HOROSCOPE — unlocks once it knows the human's star sign. A tiny
  // astrologer moment, more likely under a notable moon or a wizard hat.
  const sign = getFact("starsign");
  if (sign) {
    w.horoscope = 7 + (wisdom - 0.5) * 10;
    if (has(accessories, "wizard-hat", "monocle")) w.horoscope += 6;
  }

  // 5b. TRAIT HIJACK — when glitch or peak leaning spikes, let an obsession hijack
  const peakLeaning = Math.max(chaos, goofiness, curiosity);
  if ((mood?.glitch ?? 0) >= 0.58 || peakLeaning >= 0.78) {
    w.hijack = 14 + Math.max(0, chaos - 0.5) * 18;
  }

  // 6. GATE askUser — drop entirely if we already know everything
  if (!canAsk) w.askUser = 0;

  // clamp to a floor (any register can still surprise-fire), except the gated ones
  for (const r of REGISTERS) {
    if (r === "askUser" && !canAsk) continue;
    if (r === "horoscope" && !sign) continue;
    if (r === "hijack" && w.hijack <= 0) continue;
    if (w[r] < 2) w[r] = 2;
  }

  const register = weightedPick(w);

  // build the addendum (substituting interest / sign / hijack / the chosen question)
  let systemAddendum = ADDENDA[register];
  if (register === "interestFact") {
    const topic =
      Math.random() < 0.5 ? dailyFascination().item : pickInterest(statSheet);
    systemAddendum = systemAddendum.replaceAll("__INTEREST__", topic);
  } else if (register === "hijack") {
    const topic =
      Math.random() < 0.5
        ? dailyFascination().item
        : statSheet?.interest || "shiny spoons";
    systemAddendum = systemAddendum.replaceAll("__HIJACK__", topic);
  } else if (register === "horoscope") {
    systemAddendum = systemAddendum.replaceAll("__SIGN__", sign);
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
