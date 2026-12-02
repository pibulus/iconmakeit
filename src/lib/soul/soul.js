// ===================================================================
// soul.js — the controller. Brings the designed icon to LIFE.
// ===================================================================
//
// Flow:
//   senses → mood → { behaviour / colourEngine }
//          ↘ memory (Hebbian, scoped localStorage)
//          ↘ speech arbiter → voice → speechStore (single bubble)

import { writable, get } from "svelte/store";
import { browser } from "$app/environment";

import { SOUL } from "./soulConfig.js";
import { senseVector } from "./senses.js";
import { memory } from "./memory.js";
import { computeMood } from "./mood.js";
import {
  speak,
  settings,
  canSpeak,
  loadHistory,
  dumpHistory,
  clearHistory,
} from "./voice.js";
import { createCreatureFx } from "./creatureFx.js";
import { describeSelf, selfSignature } from "./describeSelf.js";
import { assemblePersona, traitHeadlineLabel } from "./traits.js";
import { createColourEngine, restingStopsFrom } from "./colourEngine.js";
import { loadStatSheet, driftStatSheet, getStatSheet } from "./statSheet.js";
import { rollRegister } from "./register.js";
import {
  loadProfile,
  captureAnswer,
  unknownSlots,
  wipeProfile,
  SLOTS,
} from "./userProfile.js";
import { noteEvent, touchSeen } from "./presence.js";
import { startWorldSense, stopWorldSense, readWorld } from "./worldSense.js";
import { recordMoment, recentMoments, wipeDiary } from "./diary.js";
import {
  dailyFascination,
  markFascinationAnnounced,
  wipeFascination,
} from "./fascination.js";
import {
  ensureSoulTheme,
  pushColour,
  clearSoulColour,
} from "./soulThemeEngine.js";
import { setSoulScope } from "./storageScope.js";
import { iconState, patchState } from "$lib/iconState.js";
import { setTheme as setEngineTheme } from "$lib/components/mascot/index.js";
import {
  speakChirp,
  playSnack,
  playTaffySnap,
  playMutate,
} from "$lib/soundService.js";

// —— public stores the UI subscribes to ——
export const alive = writable(false); // is the guy awake?
export const moodStore = writable(null); // latest mood vector (for vitals panel)
export const speechStore = writable(null); // { text, id, durationMs, kind } | null
export const speechThinking = writable(false); // true ONLY while awaiting a typed reply
export const keyConnected = writable(false); // cloud or local nano brain ready?
export const petNameStore = writable(""); // active pet name (studio = "")

// —— private mutable body state ——
const body = {
  lastTended: Date.now(),
  hunger: 0.25,
  stim: 0,
  lastSave: 0,
  speaking: false,
  mood: null,
};

let activePetName = "";
let tickTimer = null;
let autoTimer = null;
const pendingTimers = new Set();
let designSnapshot = null; // { theme, customGradient, behavior } captured on wake
let speechSeq = 0;

// —— strict speech arbiter ——
const SPEECH_PRIORITY = {
  talk: 3,
  fed: 2,
  snack: 2,
  overstim: 2,
  changed: 2,
  stretch: 2,
  hijack: 2,
  poke: 1,
  born: 0,
  fascination: 0,
  idle: 0,
};
let speechEpoch = 0;
let activeAbort = null;
let activePriority = -1;
let bubbleClearAt = 0;

function trackTimeout(fn, ms) {
  const id = setTimeout(() => {
    pendingTimers.delete(id);
    fn();
  }, ms);
  pendingTimers.add(id);
  return id;
}

function clearPendingTimers() {
  for (const id of pendingTimers) clearTimeout(id);
  pendingTimers.clear();
}

// —— live body-change watcher ——
let unsubscribeWatch = null;
let lastSelfSig = null;
let lastReactAt = 0;
const REACT_COOLDOWN_MS = 6000;

function startWatch() {
  lastSelfSig = selfSignature();
  unsubscribeWatch = iconState.subscribe(() => {
    if (!get(alive)) return;
    const sig = selfSignature();
    const prev = lastSelfSig;
    lastSelfSig = sig;
    if (!prev) return;
    if (sig.colour !== prev.colour) {
      const cur = get(iconState);
      ensureSoulTheme(cur.theme);
      colour?.setResting(restingStopsFrom(cur));
      if (designSnapshot) {
        designSnapshot.theme = cur.theme;
        designSnapshot.customGradient = cur.customGradient;
      }
    }
    let what = null;
    if (sig.accessories !== prev.accessories) {
      const added = sig.accessories
        .split(",")
        .find((a) => a && !prev.accessories.split(",").includes(a));
      what = added ? traitHeadlineLabel(added) : "outfit (took something off)";
      traitChangedAt = Date.now();
    } else if (sig.shape !== prev.shape) {
      what = "body shape";
      traitChangedAt = Date.now();
    }
    if (!what) return;
    const now = Date.now();
    if (now - lastReactAt < REACT_COOLDOWN_MS) return;
    lastReactAt = now;
    body.lastTended = now;
    noteEvent(`changed your ${what}`);
    if (Math.random() < 0.3 && !what.startsWith("outfit"))
      recordMoment(`the day you got ${what}`);
    say("changed", what);
  });
}

function stopWatch() {
  if (unsubscribeWatch) unsubscribeWatch();
  unsubscribeWatch = null;
  lastSelfSig = null;
}

// —— the juice layer ——
let fx = null;
let colour = null;

function startFx() {
  if (fx) fx.destroy();
  fx = createCreatureFx({
    getBounceEl: () => document.querySelector(".bounce-wrap"),
    getFlayerEl: () => document.querySelector(".flayer"),
    getPetEl: () => document.querySelector(".mascot-box"),
    getMood: () => get(moodStore),
    colour,
    onSnap: (mag) => {
      playTaffySnap(mag);
      stretchSoul(mag);
    },
  });
}

function stopFx() {
  if (fx) fx.destroy();
  fx = null;
}

const neglectMins = () => (Date.now() - body.lastTended) / 60000;
const stats = () => ({
  neg: Math.min(1, neglectMins() / 90),
  hunger: body.hunger,
  stim: body.stim,
});

// When a trait last changed — drives the "gets into character" ramp.
let traitChangedAt = 0;
const FULLY_IN_CHARACTER_MS = 5000;

function lookContext() {
  const self = describeSelf(activePetName);
  const { persona } = assemblePersona();
  const settling =
    traitChangedAt && Date.now() - traitChangedAt < FULLY_IN_CHARACTER_MS;
  const personaWithRamp = settling
    ? persona +
      "\n(you only JUST changed — you're still getting used to this new look, comment on it as much as embody it)"
    : persona;
  return { ...self, persona: personaWithRamp };
}

const MOOD_LID = {
  sleepy: 0.55,
  sulking: 0.72,
  dizzy: 0.8,
  hungry: 0.9,
  content: 1,
  needy: 1.02,
  glitching: 1.05,
  gleeful: 1.08,
  feral: 1.12,
};

function applyMoodLook(mood) {
  const look = SOUL.moodLook[mood.name] || SOUL.moodLook.content;
  patchState({ behavior: { ...look.behavior } });
  try {
    document.documentElement.style.setProperty(
      "--mascot-lid",
      String(MOOD_LID[mood.name] ?? 1),
    );
  } catch {
    /* SSR/no DOM — fine */
  }
}

// —— arbitrated speech path — single bubble, zero overlapping turns ——
async function say(kind, payload) {
  if (!get(alive)) return;
  const prio = SPEECH_PRIORITY[kind] ?? 0;

  // Low-priority chatter never interrupts active speech or a bubble still being read.
  if (prio === 0 && kind !== "born") {
    if (body.speaking) return;
    if (Date.now() < bubbleClearAt + 4500) return;
  }

  if (body.speaking) {
    // Only higher-priority turns OR a fresh typed user message supersede in-flight calls.
    if (prio <= activePriority && kind !== "talk") return;
    activeAbort?.abort();
  }

  const myEpoch = ++speechEpoch;
  const ctrl = new AbortController();
  activeAbort = ctrl;
  activePriority = prio;
  body.speaking = true;

  if (kind === "talk") {
    speechThinking.set(true);
  }

  try {
    await canSpeak();
    if (myEpoch !== speechEpoch || !get(alive)) return;

    const mood = body.mood || computeMood(stats());
    let extra = { maxTokens: 140, signal: ctrl.signal };
    if (kind === "idle") {
      const roll = rollRegister(
        getStatSheet(),
        get(iconState).accessories,
        mood,
        unknownSlots().length > 0,
      );
      extra = {
        addendum: roll.systemAddendum,
        maxTokens: roll.maxTokens,
        signal: ctrl.signal,
      };
    }

    const line = await speak(kind, mood, payload, lookContext(), extra);
    if (myEpoch !== speechEpoch || !get(alive)) return;

    if (line) {
      const durationMs = Math.max(
        5200,
        Math.min(9500, 3200 + line.length * 55),
      );
      bubbleClearAt = Date.now() + durationMs;
      speechStore.set({ text: line, id: ++speechSeq, durationMs, kind });
      speakChirp(line, mood.name);
      if (Math.random() < 0.55) fx?.burst(1);
    }
  } finally {
    if (myEpoch === speechEpoch) {
      speechThinking.set(false);
      body.speaking = false;
      activeAbort = null;
      activePriority = -1;
    }
  }
}

// —— interactions (called by the stage & playground) ——

export function pokeSoul() {
  if (!get(alive)) return;
  body.lastTended = Date.now();
  body.stim = Math.min(1.6, body.stim + SOUL.tune.stimPerPoke);
  memory.learnTend(senseVector());
  noteEvent("gave you a little poke");
  fx?.poke(1);
  fx?.burst(1 + (Math.random() < 0.4 ? 1 : 0));
  colour?.impulse(["#ff9ad2", "#ff5fa8"], 0.35, 0.3);
  if (body.stim > SOUL.tune.overstimAt) {
    colour?.impulse(["#ffffff", "#ffd0f0"], 0.6, 0.5);
    recordMoment("the time you got poked until you saw stars");
    say("overstim");
  } else if (Math.random() < 0.35) {
    say("poke");
  }
}

export function stretchSoul(magnitude = 1) {
  if (!get(alive)) return;
  const mag = Math.max(0.2, Math.min(1.5, Number(magnitude) || 1));
  body.lastTended = Date.now();
  body.stim = Math.min(1.6, body.stim + SOUL.tune.stimPerPoke * 1.1 * mag);
  memory.learnTend(senseVector());
  noteEvent("stretched you like taffy");
  fx?.burst(2);
  colour?.impulse(["#b8f3ff", "#e8b5ff"], 0.45, 0.45);
  if (Math.random() < 0.65) {
    say("stretch");
  }
}

export function feedSoul(colourName, hex) {
  if (!get(alive)) return;
  body.hunger = Math.max(0, body.hunger - SOUL.tune.feedSatiates);
  body.lastTended = Date.now();
  memory.learnTend(senseVector());
  noteEvent(`fed you something ${colourName || "colourful"}`);
  if (Math.random() < 0.35)
    recordMoment(`your human fed you something ${colourName || "colourful"}`);
  if (hex) colour?.impulse(hex, 0.8, 1.1);
  fx?.poke(0.8);
  fx?.burst(2);
  say("fed", colourName);
}

export function feedSnack(snack) {
  if (!get(alive) || !snack) return;
  const label = snack.name || "mystery crumb";
  const colourName = snack.colourName || "colourful";
  body.hunger = Math.max(0, body.hunger - SOUL.tune.feedSatiates);
  body.lastTended = Date.now();
  memory.learnTend(senseVector());
  noteEvent(`fed you ${label}`);
  recordMoment(`your human fed you ${label}`);
  if (snack.hex) colour?.impulse(snack.hex, 0.85, 1.15);
  playSnack();
  fx?.poke(0.85);
  fx?.burst(2);
  say("snack", `${label} (${colourName})`);
}

export function zapChaos() {
  if (!get(alive)) return;
  body.lastTended = Date.now();
  body.stim = Math.min(1.5, body.stim + 0.32);
  memory.learnTend(senseVector());
  const sheet = getStatSheet();
  const fasc = dailyFascination();
  const topic = Math.random() < 0.5 ? fasc.item : sheet.interest;
  noteEvent(`zapped you with chaotic goblin thoughts about ${topic}`);
  colour?.impulse(["#c6ff2e", "#ff2ec6"], 0.78, 0.75);
  playMutate();
  fx?.poke(1.1);
  fx?.burst(3);
  say("hijack", topic);
}

export function tellSoul(text) {
  if (!get(alive) || !text) return;
  body.lastTended = Date.now();
  memory.learnTend(senseVector());
  const learnedKey = captureAnswer(text);
  if (learnedKey) {
    const slot = SLOTS.find((s) => s.key === learnedKey);
    if (slot)
      recordMoment(`the day you learned ${slot.label} ${text.slice(0, 40)}`);
  }
  say("talk", text);
}

// —— settings passthrough for the UI ——
export const soulSettings = {
  getKey: settings.getKey,
  getModel: settings.getModel,
  setKey(v) {
    settings.setKey(v);
    refreshConnection();
  },
  setModel: settings.setModel,
  hasKey: settings.hasKey,
};

async function refreshConnection() {
  keyConnected.set(await canSpeak());
}

export function forgetEverything() {
  memory.wipe();
  wipeProfile();
  wipeDiary();
  wipeFascination();
  clearHistory();
  speechStore.set(null);
}

// —— the main loop (1s) ——
function tick() {
  const dt = 1;
  body.hunger = Math.min(
    1,
    body.hunger + (SOUL.tune.hungerRisePerMin / 60) * dt,
  );
  body.stim = Math.max(0, body.stim - SOUL.tune.stimDecayPerSec * dt);

  const s = senseVector();
  memory.learnNeglect(s, stats().neg, dt);
  memory.decay();

  body.mood = computeMood(stats());
  moodStore.set(body.mood);
  applyMoodLook(body.mood);
  colour?.setMood(body.mood);
  driftStatSheet();

  if (Date.now() - body.lastSave > SOUL.tune.saveThrottleMs) {
    memory.save();
    body.lastSave = Date.now();
  }
}

// —— autonomous speech ——
function scheduleAuto() {
  const { autoSpeakMinMs, autoSpeakMaxMs, autoSpeakChance } = SOUL.tune;
  const wait =
    autoSpeakMinMs + Math.random() * (autoSpeakMaxMs - autoSpeakMinMs);
  autoTimer = setTimeout(() => {
    if (!get(alive)) return;
    if (
      body.mood &&
      body.mood.name !== "sleepy" &&
      Math.random() < autoSpeakChance
    ) {
      say("idle");
    }
    scheduleAuto();
  }, wait);
}

// —— wake / sleep (the toggle) ——
export function wake({ scopeId = "studio", petName = "" } = {}) {
  if (!browser || get(alive)) return;

  setSoulScope(scopeId);
  activePetName = String(petName || "").trim();
  petNameStore.set(activePetName);

  // reset volatile speech state cleanly on wake
  speechEpoch++;
  activeAbort = null;
  activePriority = -1;
  body.speaking = false;
  bubbleClearAt = 0;
  speechStore.set(null);
  speechThinking.set(false);

  memory.init();
  refreshConnection();
  startWorldSense();

  const s = get(iconState);
  designSnapshot = {
    theme: s.theme,
    customGradient: s.customGradient,
    behavior: { ...s.behavior },
  };

  loadHistory();
  loadStatSheet();
  loadProfile();

  const rest = restingStopsFrom(s);
  ensureSoulTheme(s.theme);
  colour = createColourEngine({
    getMood: () => get(moodStore),
    push: pushColour,
  });
  colour.setResting(rest);

  alive.set(true);
  body.lastTended = Date.now();
  startFx();
  startWatch();
  tick();
  tickTimer = setInterval(tick, 1000);
  scheduleAuto();
  fx?.startAmbient();
  fx?.poke(1);
  say("born");
  trackTimeout(touchSeen, 2500);

  if (!recentMoments(1).length) {
    recordMoment(
      `the day you first woke up (a little ${get(iconState).shape?.base || "blob"} blinking at the light)`,
    );
  }
  if (dailyFascination().isNew) {
    trackTimeout(() => {
      if (!get(alive)) return;
      say("fascination");
      markFascinationAnnounced();
    }, 10500);
  }
  trackTimeout(() => {
    const w = readWorld();
    if (w.weather?.desc && w.weather.code >= 61)
      recordMoment(
        `it was ${w.weather.desc}${w.city ? ` in ${w.city}` : ""} that day`,
      );
  }, 5000);
}

export function sleep() {
  if (!get(alive)) return;

  speechEpoch++;
  activeAbort?.abort();
  activeAbort = null;
  activePriority = -1;
  body.speaking = false;
  bubbleClearAt = 0;

  clearInterval(tickTimer);
  clearTimeout(autoTimer);
  tickTimer = autoTimer = null;
  clearPendingTimers();

  stopWorldSense();
  stopFx();
  stopWatch();
  colour?.reset();
  colour = null;
  clearSoulColour();
  dumpHistory();
  memory.save();

  alive.set(false);
  moodStore.set(null);
  speechStore.set(null);
  speechThinking.set(false);
  try {
    document.documentElement.style.removeProperty("--mascot-lid");
  } catch {
    /* ignore */
  }

  if (designSnapshot) {
    patchState(designSnapshot);
    setEngineTheme(
      designSnapshot.customGradient ? "__custom__" : designSnapshot.theme,
    );
    designSnapshot = null;
  }
}

export function toggleLife() {
  get(alive) ? sleep() : wake();
}
