// ===================================================================
// voice.js — the brain. All words come from OpenRouter (the model),
// driven by the persona in SOUL.systemPrompt + live mood context.
// ===================================================================
//
// Nothing quirky is hardcoded. Offline (no key), it falls back to bare kaomoji.
// The key + model live in localStorage, set via the settings panel — NEVER
// hardcoded. Ported from glitchpet. To go fully local/sovereign, point the
// endpoint at Ollama (http://localhost:11434/...) — same request shape.

import { SOUL } from "./soulConfig.js";
import { statSheetPersona } from "./statSheet.js";
import { profileSummary } from "./userProfile.js";

const KEY_K = "iconmakeit.soul.openrouter.key";
const MODEL_K = "iconmakeit.soul.openrouter.model";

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
};

// describe the creature's state for the model — generated live, never canned.
// We also hand it the icon's own colour/shape so it can comment on itself.
function stateLine(mood, look) {
  const bits = [
    `mood:${mood.name}`,
    `hunger:${mood.hunger.toFixed(2)}`,
    `stim:${mood.stim.toFixed(2)}`,
    `love:${mood.love.toFixed(2)}`,
  ];
  // The full body self-portrait (shape + real colours + accessories), so it can
  // answer "what are you wearing" / "what colour are you" accurately.
  if (look?.summary) bits.push(look.summary);
  if (mood.anxiety > 0.4) bits.push("you feel a vague dread about this moment");
  if (mood.exp > 0.55) bits.push("you sensed the human was about to appear");
  return bits.join(", ");
}

// what just happened, as a neutral stage-direction (the model supplies the words)
function prompt(kind, payload) {
  switch (kind) {
    case "talk":
      return payload; // the human's literal message
    case "fed":
      return `(the human just fed you an image that looked ${payload || "colourful"}; react)`;
    case "poke":
      return `(the human poked you; react)`;
    case "overstim":
      return `(the human keeps poking you, too much; react)`;
    case "born":
      return `(you have just been brought to life for the first time; react to existing)`;
    case "changed":
      // the human just edited the icon (new hat / colour / shape) — react to it.
      return `(the human just changed your ${payload || "appearance"}; react to how you look now)`;
    case "idle":
    default:
      return `(say a short unprompted thought, to yourself)`;
  }
}

function fallback(mood) {
  const set = SOUL.emotes[mood.name] || SOUL.emotes.content;
  return set[(Math.random() * set.length) | 0];
}

// —— rolling transcript: the last few turns so follow-ups actually follow.
// Kept short on purpose — it's a dim little creature, not a chat assistant.
// Persisted to localStorage so it remembers its name / your jokes across
// sessions (name it 'bleb' today, it's still bleb tomorrow).
const HISTORY = [];
const HISTORY_MAX = 6; // turns (user+assistant entries) the model gets to see
const HISTORY_KEY = "iconmakeit.soul.history.v1";

export function rememberTurn(role, content) {
  if (!content) return;
  HISTORY.push({ role, content });
  while (HISTORY.length > HISTORY_MAX) HISTORY.shift();
  dumpHistory(); // persist on every turn (cheap — max 6 short strings)
}
export function clearHistory() {
  HISTORY.length = 0;
  try {
    localStorage.removeItem(HISTORY_KEY);
  } catch {
    /* ignore */
  }
}
// Persist / restore the transcript so the creature is continuous across reloads.
export function dumpHistory() {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(HISTORY));
  } catch {
    /* ignore */
  }
}
export function loadHistory() {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return;
    const arr = JSON.parse(raw);
    if (Array.isArray(arr)) {
      HISTORY.length = 0;
      HISTORY.push(...arr.slice(-HISTORY_MAX));
    }
  } catch {
    /* ignore */
  }
}

function messagesFor(mood, kind, payload, look, extra = {}) {
  const userTurn = prompt(kind, payload);
  // The system prompt is layered, recency-weighted (last instruction wins):
  //   1. base identity
  //   2. costume persona (traits.js — pirate/monocle/big eyes) — LOUD
  //   3. standing soul (statSheet — interest + leanings) — quiet undertone
  //   4. live state line (mood + self-portrait summary, already folded in)
  //   5. what we know about the human (userProfile) — call back to it
  //   6. per-utterance register instruction (the dice mode this second) — LAST
  const profile = profileSummary();
  const system =
    `${SOUL.systemPrompt}` +
    `${look?.persona || ""}` +
    `${statSheetPersona()}` +
    `\nstate: ${stateLine(mood, look)}` +
    (profile ? `\n${profile}` : "") +
    (extra.addendum || "");
  return [
    { role: "system", content: system },
    // recent back-and-forth so "why?" / "what did you mean" land in context
    ...HISTORY,
    { role: "user", content: userTurn },
  ];
}

// Is the server-side proxy (/api/soul) configured with a key? Probed once and
// cached so the settings UI can show "connected" even without a BYO key.
let serverProbe = null; // null = unprobed, Promise while in flight, bool once known
export function probeServer() {
  if (serverProbe !== null) return Promise.resolve(serverProbe);
  // Cache the in-flight promise so concurrent callers share one request.
  const p = (async () => {
    try {
      const res = await fetch("/api/soul"); // GET — clean 200 { ready }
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

// True if the guy can actually talk (server proxy keyed OR a BYO key present).
export async function canSpeak() {
  if (settings.hasKey()) return true;
  return probeServer();
}

// returns a Promise<string>. `look` = { shape, colour } so it can self-describe.
// Voice resolution order:
//   1. server proxy /api/soul  (key stays server-side — the "just works" path)
//   2. direct OpenRouter w/ BYO localStorage key (sovereign / static deploys)
//   3. kaomoji fallback (offline)
export async function speak(kind, mood, payload, look, extra = {}) {
  const messages = messagesFor(mood, kind, payload, look, extra);
  // per-register token budget (banter tight, profound/fact roomy); default floor.
  const maxTokens = extra.maxTokens ?? SOUL.openrouter.maxTokens;

  // Record what the human actually SAID (only real questions/messages — not the
  // synthetic "(poked)" stage directions) so the transcript reads as a dialogue.
  // The reply is appended on success below.
  const recordReply = (reply) => {
    if (kind === "talk" && payload) rememberTurn("user", payload);
    rememberTurn("assistant", reply);
    return reply;
  };

  // 1. server proxy first
  if (await probeServer()) {
    try {
      const res = await fetch("/api/soul", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages,
          model: settings.getModel(),
          max_tokens: maxTokens,
          temperature: SOUL.openrouter.temperature,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.text) return recordReply(data.text);
      }
    } catch {
      /* fall through to BYO / kaomoji */
    }
  }

  // 2. direct, with a user-supplied key
  if (settings.hasKey()) {
    try {
      const res = await fetch(SOUL.openrouter.endpoint, {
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
      });
      const data = await res.json();
      const txt = data?.choices?.[0]?.message?.content?.trim();
      if (txt) return recordReply(txt.replace(/^["']|["']$/g, ""));
    } catch {
      /* fall through */
    }
  }

  // 3. offline
  return fallback(mood);
}
