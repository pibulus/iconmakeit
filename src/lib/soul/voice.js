// ===================================================================
// voice.js — the brain. Multi-provider voice with offline Chrome Nano
// fallback and kaomoji safety net.
// ===================================================================
//
// Voice resolution order:
//   1. server proxy /api/soul  ($0 Groq / Gemma waterfall + OpenRouter)
//   2. direct OpenRouter w/ BYO localStorage key (sovereign / static deploys)
//   3. Chrome Built-in AI (globalThis.LanguageModel, 0 MB local Gemini Nano)
//   4. kaomoji fallback (always works offline)

import { writable } from "svelte/store";
import { SOUL } from "./soulConfig.js";
import { statSheetPersona } from "./statSheet.js";
import { profileSummary } from "./userProfile.js";
import { presenceLine } from "./presence.js";
import { fascinationLine } from "./fascination.js";
import { diaryLine } from "./diary.js";
import { cadenceFor } from "./traits.js";
import { onScopeChange, scopedKey } from "./storageScope.js";

const KEY_K = "iconmakeit.soul.openrouter.key";
const MODEL_K = "iconmakeit.soul.openrouter.model";

export const brainSource = writable("kaomoji"); // "server" | "byok" | "nano" | "kaomoji"
export const recentSpeech = writable([]); // [{ text, kind, at }] newest-first (max 8)

const ls = {
  get(k, d = "") {
    try {
      return localStorage.getItem(k) || d;
    } catch {
      return d;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem(k, v);
    } catch {
      /* ignore */
    }
  },
};

export const settings = {
  getKey: () => ls.get(KEY_K),
  setKey: (v) => ls.set(KEY_K, v.trim()),
  getModel: () => ls.get(MODEL_K, SOUL.openrouter.defaultModel),
  setModel: (v) => ls.set(MODEL_K, v.trim() || SOUL.openrouter.defaultModel),
  hasKey: () => !!ls.get(KEY_K),
  clear: () => {
    try {
      localStorage.removeItem(KEY_K);
      localStorage.removeItem(MODEL_K);
    } catch {
      /* ignore */
    }
  },
};

// describe the creature's state for the model — generated live, never canned.
function stateLine(mood, look) {
  const bits = [
    `mood:${mood.name}`,
    `hunger:${mood.hunger.toFixed(2)}`,
    `stim:${mood.stim.toFixed(2)}`,
    `love:${mood.love.toFixed(2)}`,
  ];
  if (look?.summary) bits.push(look.summary);
  if (mood.anxiety > 0.4) bits.push("you feel a vague dread about this moment");
  if (mood.exp > 0.55) bits.push("you sensed the human was about to appear");
  return bits.join(", ");
}

// what just happened, as a neutral stage-direction (the model supplies the words)
function prompt(kind, payload) {
  switch (kind) {
    case "talk":
      return payload;
    case "fed":
      return `(your human just fed you an image that looked ${payload || "colourful"}; react happily, you love being fed)`;
    case "snack":
      return `(your human just fed you a snack called ${payload || "something tasty"}!! react to its silly flavour and colour with total delight)`;
    case "poke":
      return `(your human gave you a little poke; react sweetly, you like the attention)`;
    case "stretch":
      return `(your human just stretched you like taffy and let you BOING back!! react with giggly stretchy joy)`;
    case "overstim":
      return `(your human is poking you lots and you're getting dizzy; gently, fondly ask them to ease up)`;
    case "born":
      return `(you have just been brought to life for the very first time; react with soft wonder and delight at existing)`;
    case "changed":
      return `(your human just changed your ${payload || "appearance"}; react sweetly to how you look now)`;
    case "fascination":
      return `(announce TODAY'S brand-new fascination — it's in your prompt — like breaking news!! you woke up like this and you HAVE to tell your human)`;
    case "hijack":
      return `(your brain just went on a chaotic goblin obsession spiral about ${payload || "something shiny"}! blurt a funny dramatic mini-theory like it's urgent news)`;
    case "visitor":
      return `(ANOTHER tiny pixel critter just popped into your room to visit: ${payload || "a mysterious round friend"}!! greet them, inspect their look/hats, and react)`;
    case "idle":
    default:
      return `(say a short unprompted thought, to yourself)`;
  }
}

// —— reason-first protocol (cadence-governed so chill hats stay chill) ——
function reasonProtocol(cadence = "hyper") {
  const voiceStyle =
    cadence === "mumble"
      ? "keep your mellow indie voice soft and lowercase: 'kinda nice', gentle sighs, ellipsis, NEVER scream in all-caps or spam exclamation marks."
      : cadence === "regal"
        ? "keep your voice softly theatrical, twinkly, and endearing — gentle decrees or fond gasps without yelling."
        : "short, simple, excited, in-character — exclamation marks and CAPS when thrilled.";
  return (
    "\n\noutput format (follow EXACTLY): write 'THINK:' then AT MOST ~10 words of quick private scratch — " +
    "what's happening + what would be the most FUN thing to blurt. keep it TINY; it's throwaway and " +
    "never shown. THEN immediately on a new line write 'SAY:' followed by your ONE actual spoken line. " +
    `you MUST always reach the SAY line. the SAY line is the ONLY thing shown: ${voiceStyle} no stage directions. nothing after the line.`
  );
}

/**
 * Pull the clean spoken line out of a model reply:
 * - strips <think>...</think> and unclosed <think>...
 * - extracts text after the LAST SAY: marker
 * - drops truncated THINK:-only responses (returns "")
 * - strips *stage directions*, leading (asides), markdown, speaker labels, quotes
 * - collapses to one short line <= 140 chars
 */
export function parseSay(text) {
  if (!text || typeof text !== "string") return "";

  let raw = text
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .replace(/<think>[\s\S]*$/gi, "")
    .trim();
  if (!raw) return "";

  const idx = raw.toUpperCase().lastIndexOf("SAY:");
  let line;
  if (idx >= 0) {
    line = raw.slice(idx + 4).trim();
  } else if (/^\s*THINK\s*:/i.test(raw)) {
    return "";
  } else {
    const parts = raw
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);
    line = parts[parts.length - 1] || raw;
  }

  line = line
    .replace(/^\s*THINK\s*:.*?SAY\s*:/is, "")
    .replace(/(?:\n|\s)\s*THINK\s*:[\s\S]*$/i, "")
    .replace(/\*[^*]*\*/g, "")
    .replace(/^\s*\([^)]*\)\s*/g, "")
    .replace(/^(?:pet|creature|gremlin|assistant|me)\s*:\s*/i, "")
    .replace(/[*_`]+/g, "")
    .replace(/^["'“”‘’]+|["'“”‘’]+$/g, "")
    .replace(/["“”]/g, "")
    .replace(/\s+/g, " ")
    .trim();

  if (/^\s*THINK\s*:/i.test(line)) return "";

  if (line.length > 140) {
    const cut = line.slice(0, 140);
    const space = cut.lastIndexOf(" ");
    line = (space > 80 ? cut.slice(0, space) : cut).trim();
  }
  return line;
}

function fallback(mood) {
  const set = SOUL.emotes[mood.name] || SOUL.emotes.content;
  return set[(Math.random() * set.length) | 0];
}

// —— rolling transcript ——
const HISTORY = [];
const HISTORY_MAX = 6;
const HISTORY_KEY = "iconmakeit.soul.history.v1";

onScopeChange(() => {
  HISTORY.length = 0;
  recentSpeech.set([]);
});

export function rememberTurn(role, content) {
  if (!content) return;
  HISTORY.push({ role, content });
  while (HISTORY.length > HISTORY_MAX) HISTORY.shift();
  dumpHistory();
}

export function clearHistory() {
  HISTORY.length = 0;
  recentSpeech.set([]);
  try {
    localStorage.removeItem(scopedKey(HISTORY_KEY));
  } catch {
    /* ignore */
  }
}

export function dumpHistory() {
  try {
    localStorage.setItem(scopedKey(HISTORY_KEY), JSON.stringify(HISTORY));
  } catch {
    /* ignore */
  }
}

export function loadHistory() {
  try {
    const raw = localStorage.getItem(scopedKey(HISTORY_KEY));
    if (!raw) {
      HISTORY.length = 0;
      return;
    }
    const arr = JSON.parse(raw);
    HISTORY.length = 0;
    if (Array.isArray(arr)) {
      HISTORY.push(...arr.slice(-HISTORY_MAX));
    }
  } catch {
    HISTORY.length = 0;
  }
}

function pushRecentSpeech(text, kind) {
  if (!text) return;
  recentSpeech.update((list) =>
    [{ text, kind, at: Date.now() }, ...list].slice(0, 8),
  );
}

function messagesFor(mood, kind, payload, look, extra = {}) {
  const userTurn = prompt(kind, payload);
  const profile = profileSummary();
  const presence = presenceLine({ firstEver: kind === "born" });
  const cadence = cadenceFor();
  // Put SOUL + format + active persona ahead of long lore so server char slicing never clips SAY:
  const system =
    `${SOUL.systemPrompt}` +
    reasonProtocol(cadence) +
    `${look?.persona || ""}` +
    `\nstate: ${stateLine(mood, look)}` +
    `${statSheetPersona()}` +
    `${fascinationLine()}` +
    `${diaryLine()}` +
    (profile ? `\n${profile}` : "") +
    presence +
    (extra.addendum || "");
  return [
    { role: "system", content: system },
    ...HISTORY,
    { role: "user", content: userTurn },
  ];
}

// —— Tier-0 offline Chrome Built-in AI (Gemini Nano) ——
async function hasNanoAvailable() {
  try {
    const LM = globalThis.LanguageModel;
    if (!LM || typeof LM.availability !== "function") return false;
    const status = await LM.availability();
    return status === "available";
  } catch {
    return false;
  }
}

async function speakWithNano(mood, kind, payload, look, signal) {
  if (!(await hasNanoAvailable())) return null;
  let session = null;
  try {
    const nanoSystem =
      "You are a tiny excitable pastel blob pet! Reply in character with ONE short excited line (5-12 words, lowercase unless YELLING, exclamation marks!!). " +
      "Never mention being an AI. No asterisks or stage directions. " +
      `State: mood=${mood.name}. ${look?.summary || ""}`;
    session = await globalThis.LanguageModel.create({
      initialPrompts: [{ role: "system", content: nanoSystem }],
      temperature: 0.9,
      topK: 16,
    });
    const out = await session.prompt(prompt(kind, payload), { signal });
    const cleaned = parseSay(out);
    return cleaned || null;
  } catch {
    return null;
  } finally {
    try {
      session?.destroy?.();
    } catch {
      /* ignore */
    }
  }
}

let serverProbe = null;
export function probeServer() {
  if (serverProbe !== null) return Promise.resolve(serverProbe);
  const p = (async () => {
    try {
      const res = await fetch("/api/soul");
      const data = await res.json();
      return !!data?.ready;
    } catch {
      return false;
    }
  })();
  p.then((v) => {
    serverProbe = v;
  });
  return p;
}

export async function canSpeak() {
  if (await probeServer()) {
    brainSource.set("server");
    return true;
  }
  if (settings.hasKey()) {
    brainSource.set("byok");
    return true;
  }
  if (await hasNanoAvailable()) {
    brainSource.set("nano");
    return true;
  }
  brainSource.set("kaomoji");
  return false;
}

async function fetchWithTimeout(url, opts, timeoutMs = 14000, parentSignal) {
  const ctrl = new AbortController();
  const onParentAbort = () => ctrl.abort();
  if (parentSignal) {
    if (parentSignal.aborted) {
      ctrl.abort();
    } else {
      parentSignal.addEventListener("abort", onParentAbort, { once: true });
    }
  }
  const tid = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { ...opts, signal: ctrl.signal });
  } finally {
    clearTimeout(tid);
    parentSignal?.removeEventListener("abort", onParentAbort);
  }
}

/**
 * Ask the active brain for one short line.
 * Returns empty string if aborted by caller (so superseded calls stay silent).
 */
export async function speak(kind, mood, payload, look, extra = {}) {
  const { signal } = extra;
  const messages = messagesFor(mood, kind, payload, look, extra);
  const maxTokens = extra.maxTokens ?? SOUL.openrouter.maxTokens;

  const recordReply = (raw, source) => {
    const reply = parseSay(raw);
    if (!reply) return "";
    brainSource.set(source);
    if (kind === "talk" && payload) rememberTurn("user", payload);
    rememberTurn("assistant", reply);
    pushRecentSpeech(reply, kind);
    return reply;
  };

  // 1. server proxy first ($0 Groq / Gemma waterfall)
  if (await probeServer()) {
    try {
      const res = await fetchWithTimeout(
        "/api/soul",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            messages,
            model: settings.getModel(),
            max_tokens: maxTokens,
            temperature: SOUL.openrouter.temperature,
          }),
        },
        14000,
        signal,
      );
      if (signal?.aborted) return "";
      if (res.ok) {
        const data = await res.json();
        const line = recordReply(data?.text, "server");
        if (line) return line;
      }
    } catch {
      if (signal?.aborted) return "";
    }
  }

  // 2. direct OpenRouter with user-supplied BYO key
  if (settings.hasKey()) {
    try {
      const res = await fetchWithTimeout(
        SOUL.openrouter.endpoint,
        {
          method: "POST",
          headers: {
            Authorization: "Bearer " + settings.getKey(),
            "Content-Type": "application/json",
            "HTTP-Referer": location.origin,
            "X-Title": "iconmakeit",
          },
          body: JSON.stringify({
            model: settings.getModel(),
            max_tokens: maxTokens,
            temperature: SOUL.openrouter.temperature,
            messages,
          }),
        },
        14000,
        signal,
      );
      if (signal?.aborted) return "";
      const data = await res.json();
      const txt = data?.choices?.[0]?.message?.content?.trim();
      const line = recordReply(txt, "byok");
      if (line) return line;
    } catch {
      if (signal?.aborted) return "";
    }
  }

  // 3. offline Chrome Built-in AI (0 MB Gemini Nano, only if already available)
  if (signal?.aborted) return "";
  const nanoLine = await speakWithNano(mood, kind, payload, look, signal);
  if (signal?.aborted) return "";
  if (nanoLine) {
    brainSource.set("nano");
    if (kind === "talk" && payload) rememberTurn("user", payload);
    rememberTurn("assistant", nanoLine);
    pushRecentSpeech(nanoLine, kind);
    return nanoLine;
  }

  // 4. offline kaomoji fallback
  brainSource.set("kaomoji");
  return fallback(mood);
}
