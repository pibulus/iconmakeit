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
import { iconState, patchState } from "$lib/iconState.js";
import { setTheme as setEngineTheme } from "$lib/components/mascot/index.js";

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
    // getting dressed is a life event sometimes (the day you got your crown)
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

// —— the juice layer (bounce spring + floaters) — OWNED by the soul, created
// on wake() once the stage DOM is mounted/stable, destroyed on sleep(). Tying
// its life to alive-state (not a component's mount) avoids HMR/remount churn
// silently killing the bounce loop. Null-safe everywhere it's used.
let fx = null;
// The colour engine: YOUR gradient is resting; emotions tint it; it flows. Owned
// by the soul (built in wake, torn down in sleep). Driven per-frame by the fx RAF.
let colour = null;

// Live recolour (registers the __soul__ theme, writes :root vars per frame, and
// does the animator colour-ownership handshake) lives in soulThemeEngine.js — the
// single owner of "make the live mascot wear the soul's colour". See that module.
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
// Eyelid POSTURE per mood — a slow scaleY on the eyes group (CSS var read by
// mascot-animations.css). Not a blink: sleepy = heavy half-lids, feral = wide.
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
    // Reactive lines (poke/fed/born/changed/talk) need a roomy budget too — the
    // hidden THINK step eats tokens before SAY, so the old 40-token default cut
    // them off mid-reasoning (the bubble then showed raw THINK text). 130 leaves
    // headroom for the think + a snappy SAY line.
    let extra = { maxTokens: 130 };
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
      // The BUBBLE is the one speech channel. Floaters stay kaomoji/emote-only —
      // duplicating the line as a drifting floater read as visual noise (the
      // same sentence rendered twice, once warped over his face).
      speechStore.set({ text: line, id: ++speechSeq });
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
  colour?.impulse(["#ff9ad2", "#ff5fa8"], 0.35, 0.3); // a quick pink blush
  if (body.stim > SOUL.tune.overstimAt) {
    colour?.impulse(["#ffffff", "#ffd0f0"], 0.6, 0.5); // white-hot "TOO MUCH" pop
    recordMoment("the time you got poked until you saw stars"); // daily-deduped
    say("overstim");
  } else if (Math.random() < 0.35) say("poke");
}

// Feed = drop an image. Caller passes the rough colour name (for the words)
// and the actual average hex (for the body): he literally FLASHES the colour
// of what he just ate, then it fades like a taste.
export function feedSoul(colourName, hex) {
  if (!get(alive)) return;
  body.hunger = Math.max(0, body.hunger - SOUL.tune.feedSatiates);
  body.lastTended = Date.now();
  memory.learnTend(senseVector());
  noteEvent(`fed you something ${colourName || "colourful"}`);
  if (Math.random() < 0.35)
    recordMoment(`your human fed you something ${colourName || "colourful"}`);
  if (hex) colour?.impulse(hex, 0.8, 1.1); // taste it — strong, lingering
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
  // just learned in the same turn ("oh, moths? noted. coward."). Learning a fact
  // about the human is a diary-grade life event.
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

// Reflect whether the guy can actually talk (server proxy OR BYO key).
async function refreshConnection() {
  keyConnected.set(await canSpeak());
}
export function forgetEverything() {
  memory.wipe();
  wipeProfile(); // forget what we learned about the human too
  wipeDiary(); // the carried moments go too
  wipeFascination(); // tomorrow's obsession rolls fresh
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
  startWorldSense(); // open his window on the real world (weather/battery/net)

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
  // Must exist before startFx() (drives colour.frame in the RAF) and before the
  // first tick() (which sets its mood target). The soul tints the theme the
  // mascot is ALREADY using (s.theme) — pushColour overrides that theme's CSS
  // vars live, so its flowing gradient wears the soul's colour.
  const rest = restingStopsFrom(s);
  ensureSoulTheme(s.theme); // claim colour ownership of the user's current theme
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

  // —— identity beats ——
  // first-ever wake = the day he was born (the diary's oldest entry, forever;
  // only when the diary is genuinely empty so it never re-records)
  if (!recentMoments(1).length) {
    recordMoment(
      `the day you first woke up (a little ${get(iconState).shape?.base || "blob"} blinking at the light)`,
    );
  }
  // a brand-new daily fascination gets ANNOUNCED once, like breaking news —
  // a beat after the born line so they don't trample each other.
  if (dailyFascination().isNew) {
    setTimeout(() => {
      if (!get(alive)) return;
      say("fascination");
      markFascinationAnnounced();
    }, 7000);
  }
  // notable weather is a memory ("it was SNOWING that day") — wait for the
  // worldSense fetch to land, then check. Daily-deduped by the diary itself.
  setTimeout(() => {
    const w = readWorld();
    if (w.weather?.desc && w.weather.code >= 61)
      recordMoment(
        `it was ${w.weather.desc}${w.city ? ` in ${w.city}` : ""} that day`,
      );
  }, 5000);
}

export function sleep() {
  if (!get(alive)) return;
  clearInterval(tickTimer);
  clearTimeout(autoTimer);
  tickTimer = autoTimer = null;
  stopWorldSense(); // close the window (listeners + weather timer)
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
  try {
    document.documentElement.style.removeProperty("--mascot-lid"); // lids back to neutral
  } catch {
    /* ignore */
  }

  // restore the design exactly as the user left it. (We tint the user's own theme
  // live rather than switching themes, so there's no theme to switch back — but
  // re-assert the engine theme defensively in case anything drifted.)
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
