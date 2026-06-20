// ===================================================================
// soul.js — the controller. Brings the designed icon to LIFE.
// ===================================================================
//
// This is the Svelte-native heir of glitchpet's app.js. The big difference:
// iconmakeit's <Mascot> is ALREADY a living view (it blinks, eye-tracks,
// wobbles, has behavior multipliers + a theme). So the soul does NOT render
// anything — it drives the existing iconState store, and the page's existing
// reactivity recolours/re-behaves the same silhouette for free.
//
// Flow:
//   senses → mood → { theme / customGradient / behavior } patched into iconState
//          ↘ memory (Hebbian, localStorage)
//          ↘ voice  (OpenRouter, or kaomoji offline) → speech store
//
// Discipline: alive mode is ADDITIVE and REVERSIBLE. On wake we snapshot the
// user's design (theme/customGradient/behavior); on sleep we restore it exactly,
// so toggling life never costs them the look they dialed in. Design ↔ alive.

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
} from "./userProfile.js";
import { noteEvent, touchSeen } from "./presence.js";
import { iconState, patchState } from "$lib/iconState.js";
import {
  registerMascotTheme,
  setTheme as setEngineTheme,
} from "$lib/components/mascot/index.js";
import { paletteFromStops } from "$lib/mascotThemes.js";

// —— public stores the UI subscribes to ——
export const alive = writable(false); // is the guy awake?
export const moodStore = writable(null); // latest mood vector (for vitals panel)
export const speechStore = writable(null); // { text, id } latest line, or null
export const keyConnected = writable(false); // OpenRouter key present? (settings UI)

// —— private mutable body state (glitchpet's `state`) ——
const body = {
  lastTended: Date.now(),
  hunger: 0.25,
  stim: 0,
  lastSave: 0,
  speaking: false,
  mood: null,
};

let tickTimer = null;
let autoTimer = null;
let designSnapshot = null; // { theme, customGradient, behavior } captured on wake
let speechSeq = 0;

// —— live body-change watcher: when the user edits the icon while it's alive
// (new hat, morph the shape), the guy notices and reacts. We watch SHAPE and
// ACCESSORIES only — the mood engine drives colour/behavior every tick, so
// reacting to colour would fire constantly. Rate-limited so it's not spammy.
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
    // what changed? (ignore colour — that's mood-driven noise)
    let what = null;
    if (sig.accessories !== prev.accessories) {
      // name the specific new accessory so the reaction is "a pirate patch",
      // not a generic "outfit" — and stamp the in-character ramp.
      const added = sig.accessories
        .split(",")
        .find((a) => a && !prev.accessories.split(",").includes(a));
      what = added ? traitHeadlineLabel(added) : "outfit (took something off)";
      traitChangedAt = Date.now(); // start the "getting into character" ramp
    } else if (sig.shape !== prev.shape) {
      what = "body shape";
      traitChangedAt = Date.now();
    }
    if (!what) return;
    const now = Date.now();
    if (now - lastReactAt < REACT_COOLDOWN_MS) return; // don't babble on slider drags
    lastReactAt = now;
    body.lastTended = now; // editing it counts as attention
    noteEvent(`changed your ${what}`);
    say("changed", what);
  });
}
function stopWatch() {
  if (unsubscribeWatch) unsubscribeWatch();
  unsubscribeWatch = null;
  lastSelfSig = null;
}

// —— the juice layer (bounce spring + floaters) — OWNED by the soul, created
// on wake() once the stage DOM is mounted/stable, destroyed on sleep(). Tying
// its life to alive-state (not a component's mount) avoids HMR/remount churn
// silently killing the bounce loop. Null-safe everywhere it's used.
let fx = null;
// The colour engine: YOUR gradient is resting; emotions tint it; it flows. Owned
// by the soul (built in wake, torn down in sleep). Driven per-frame by the fx RAF.
let colour = null;

// —— live recolour: how the engine's "#start,#end" actually reaches the mascot ——
// setCustomGradient alone only sets the iconState FIELD — it does NOT repaint the
// live mascot (that needs a registered theme the engine points at). So we register
// a dedicated "soul" theme ONCE (so the mascot's <use fill> targets its gradient
// def), then each frame write the 5 stop colours as inline CSS custom properties
// on :root — inline custom props win over the injected <style> and are the cheapest
// possible per-frame recolour (no def rebuild, no remount).
const SOUL_THEME = "__soul__";
let soulThemeReady = false;
function ensureSoulTheme(startHex, endHex) {
  registerMascotTheme(SOUL_THEME, paletteFromStops(startHex, endHex));
  setEngineTheme(SOUL_THEME); // point the live mascot at the soul gradient def
  soulThemeReady = true;
}
function pushColour(str) {
  const [start, end] = String(str).split(",");
  if (!start || !end) return;
  if (!soulThemeReady) ensureSoulTheme(start, end);
  // expand the 2 stops into the full named palette and write each as an inline
  // :root custom property (overrides the stylesheet var → instant live recolour)
  const pal = paletteFromStops(start, end);
  const root = document.documentElement.style;
  root.setProperty(`--mascot-${SOUL_THEME}-start`, pal.start);
  root.setProperty(`--mascot-${SOUL_THEME}-mid1`, pal.mid1);
  root.setProperty(`--mascot-${SOUL_THEME}-mid2`, pal.mid2);
  root.setProperty(`--mascot-${SOUL_THEME}-mid3`, pal.mid3);
  root.setProperty(`--mascot-${SOUL_THEME}-end`, pal.end);
}
function clearSoulColour() {
  const root = document.documentElement.style;
  for (const k of ["start", "mid1", "mid2", "mid3", "end"]) {
    root.removeProperty(`--mascot-${SOUL_THEME}-${k}`);
  }
  soulThemeReady = false;
}
function startFx() {
  if (fx) fx.destroy();
  fx = createCreatureFx({
    getBounceEl: () => document.querySelector(".bounce-wrap"),
    getFlayerEl: () => document.querySelector(".flayer"),
    getPetEl: () => document.querySelector(".mascot-box"),
    getMood: () => get(moodStore),
    colour, // the fx RAF calls colour.frame(now) every frame — the only per-frame colour write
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
const FULLY_IN_CHARACTER_MS = 5000; // after this, the persona is locked in

// The live self-portrait + assembled persona handed to the model. Reads the
// whole iconState — always current. The persona stacks accessory/shape/eye
// traits (pirate, monocle, big eyes…) into the voice.
function lookContext() {
  const self = describeSelf();
  const { persona } = assemblePersona();
  // Ramp: for the first few seconds after a trait change, the guy is still
  // NOTICING the new look (reacts to it) rather than fully embodying it. After
  // that window it's locked in — it just IS the character now.
  const settling =
    traitChangedAt && Date.now() - traitChangedAt < FULLY_IN_CHARACTER_MS;
  const personaWithRamp = settling
    ? persona +
      "\n(you only JUST changed — you're still getting used to this new look, comment on it as much as embody it)"
    : persona;
  return { ...self, persona: personaWithRamp };
}

// —— map a mood onto iconmakeit's BEHAVIOR dials only ——
// Colour is NO LONGER written here — the colourEngine owns it (your gradient is
// resting, emotions tint it). applyMoodLook just drives blink/wobble/eye-track
// so the mascot's motion still reads the mood; the page's behavior binding does
// the rest. (The old theme/customGradient writes are gone: that was the bug that
// stomped the user's chosen colours.)
function applyMoodLook(mood) {
  const look = SOUL.moodLook[mood.name] || SOUL.moodLook.content;
  patchState({ behavior: { ...look.behavior } });
}

// —— one speech path for everything — model-driven, floats around the body ——
// Mirrors glitchpet's emit(): the line floats as speech, and there's a chance
// of a paired kaomoji. While the model is thinking, drifting dots show feedback.
//
// Priority: a typed question (kind === "talk") must NEVER be silently dropped,
// so it WAITS for any in-flight line to finish. Ambient/poke/idle lines are
// cheap and frequent, so they're still dropped if something's already talking.
async function say(kind, payload) {
  if (body.speaking) {
    if (kind !== "talk") return; // drop low-priority chatter
    // a real question waits its turn (up to ~6s) instead of being swallowed
    const start = Date.now();
    while (body.speaking && Date.now() - start < 6000) {
      await new Promise((r) => setTimeout(r, 120));
    }
    if (body.speaking) return; // gave up — something's stuck
  }
  body.speaking = true;
  const usingModel = await canSpeak();
  if (usingModel) fx?.startThinking();
  try {
    const mood = body.mood || computeMood(stats());
    // For SPONTANEOUS (idle) speech, roll the dice for the register — banter /
    // profound / goofy / interest-fact / ask-the-human-a-question — weighted by
    // the standing stat sheet, the accessories, and the mood. Direct questions
    // (kind === "talk") bypass the dice and are always answered in-character.
    let extra = {};
    if (kind === "idle") {
      const roll = rollRegister(
        getStatSheet(),
        get(iconState).accessories,
        mood,
        unknownSlots().length > 0,
      );
      extra = { addendum: roll.systemAddendum, maxTokens: roll.maxTokens };
      // (rollRegister arms the userProfile pending question itself when it picks askUser)
    }
    const line = await speak(kind, mood, payload, lookContext(), extra);
    fx?.stopThinking();
    if (line) {
      speechStore.set({ text: line, id: ++speechSeq });
      // float it around the body too, glitchpet-style, with a chance of a
      // paired emote (so it reads as "the creature speaking", not a chat log).
      fx?.float(line, "speech");
      if (Math.random() < 0.55) fx?.burst(1);
    }
  } finally {
    fx?.stopThinking();
    body.speaking = false;
  }
}

// —— interactions (called by the stage) ——

// A poke = the existing Mascot `activate` click. Bounces (rapid pokes climb),
// buzzes stim, pops emotes, may overstimulate.
export function pokeSoul() {
  if (!get(alive)) return;
  body.lastTended = Date.now();
  body.stim = Math.min(1.6, body.stim + SOUL.tune.stimPerPoke);
  memory.learnTend(senseVector());
  noteEvent("gave you a little poke");
  fx?.poke(1); // the climbing bounce
  fx?.burst(1 + (Math.random() < 0.4 ? 1 : 0)); // a kawaii pop or two
  if (body.stim > SOUL.tune.overstimAt) say("overstim");
  else if (Math.random() < 0.35) say("poke");
}

// Feed = drop an image. Caller passes the rough colour name (derived live).
export function feedSoul(colourName) {
  if (!get(alive)) return;
  body.hunger = Math.max(0, body.hunger - SOUL.tune.feedSatiates);
  body.lastTended = Date.now();
  memory.learnTend(senseVector());
  noteEvent(`fed you something ${colourName || "colourful"}`);
  fx?.poke(0.8); // a happy little hop
  fx?.burst(2);
  say("fed", colourName);
}

// Type at it.
export function tellSoul(text) {
  if (!get(alive) || !text) return;
  body.lastTended = Date.now();
  memory.learnTend(senseVector());
  // CAPTURE: if the guy just asked you a cute question (askUser), THIS typed line
  // is the answer. File it BEFORE replying, so its response can reference what it
  // just learned in the same turn ("oh, moths? noted. coward.").
  captureAnswer(text);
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

// Reflect whether the guy can actually talk (server proxy OR BYO key).
async function refreshConnection() {
  keyConnected.set(await canSpeak());
}
export function forgetEverything() {
  memory.wipe();
  wipeProfile(); // forget what we learned about the human too
}

// —— the main loop (1s): decays, learning, mood, dial-patch, persistence ——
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
  applyMoodLook(body.mood); // behavior only now
  colour?.setMood(body.mood); // hand the mood to the colour engine (RAF eases toward it)
  driftStatSheet(); // self-throttles to once/hour — the standing soul breathes slowly

  if (Date.now() - body.lastSave > SOUL.tune.saveThrottleMs) {
    memory.save();
    body.lastSave = Date.now();
  }
}

// —— autonomous speech: it sometimes talks to itself ——
function scheduleAuto() {
  const { autoSpeakMinMs, autoSpeakMaxMs, autoSpeakChance } = SOUL.tune;
  const wait =
    autoSpeakMinMs + Math.random() * (autoSpeakMaxMs - autoSpeakMinMs);
  autoTimer = setTimeout(() => {
    if (
      body.mood &&
      body.mood.name !== "sleepy" &&
      Math.random() < autoSpeakChance
    )
      say("idle");
    scheduleAuto();
  }, wait);
}

// —— wake / sleep (the toggle) ——

export function wake() {
  if (!browser || get(alive)) return;
  memory.init();
  refreshConnection(); // probe server proxy + BYO key

  // snapshot the user's design so we can restore it exactly on sleep
  const s = get(iconState);
  designSnapshot = {
    theme: s.theme,
    customGradient: s.customGradient,
    behavior: { ...s.behavior },
  };

  loadHistory(); // remember its name / your jokes from last session
  loadStatSheet(); // the standing soul (rolls on genuine first load, else restored)
  loadProfile(); // what we learned about the human last time

  // Build the colour engine and capture the user's chosen gradient as RESTING —
  // their colours are the creature's true identity; emotions only TINT them.
  // Must exist before startFx() (which hands it to the per-frame fx RAF) and
  // before the first tick() (which sets its mood target). push = pushColour does
  // the real live recolour (registers the soul theme + writes :root vars).
  const rest = restingStopsFrom(s);
  ensureSoulTheme(rest[0], rest[1]); // point the mascot at the soul gradient now
  colour = createColourEngine({
    getMood: () => get(moodStore),
    push: pushColour,
  });
  colour.setResting(rest);

  alive.set(true);
  body.lastTended = Date.now();
  startFx(); // spin up the bounce spring + floater engine (+ drives colour.frame)
  startWatch(); // notice + react when the user re-dresses / re-shapes him
  tick(); // paint a mood immediately, no 1s wait
  tickTimer = setInterval(tick, 1000);
  scheduleAuto();
  fx?.startAmbient(); // begin the kawaii chatter ring
  fx?.poke(1); // a little hello-hop as he wakes
  say("born"); // hello world — reads the "you were away X" gap from the OLD stamp
  // stamp the visit AFTER the born line has read the previous gap (its fetch is
  // already in flight). Next wake measures from now.
  setTimeout(touchSeen, 2500);
}

export function sleep() {
  if (!get(alive)) return;
  clearInterval(tickTimer);
  clearTimeout(autoTimer);
  tickTimer = autoTimer = null;
  stopFx(); // tears down ambient, thinking, the RAF loop, clears the transform
  stopWatch(); // stop noticing body edits
  colour?.reset();
  colour = null; // colour engine dies with the RAF
  clearSoulColour(); // remove the inline :root vars so the user's theme shows through
  dumpHistory(); // KEEP the conversation — persisted so it's continuous next wake
  memory.save();

  alive.set(false);
  moodStore.set(null);
  speechStore.set(null);

  // restore the design exactly as the user left it, and point the live engine back
  // at the user's own theme (we'd switched it to the soul theme while alive)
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
