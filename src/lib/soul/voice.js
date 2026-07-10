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
import { presenceLine } from "./presence.js";
import { fascinationLine } from "./fascination.js";
import { diaryLine } from "./diary.js";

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
      return `(your human just fed you an image that looked ${payload || "colourful"}; react happily, you love being fed)`;
    case "poke":
      return `(your human gave you a little poke; react sweetly, you like the attention)`;
    case "overstim":
      return `(your human is poking you lots and you're getting dizzy; gently, fondly ask them to ease up)`;
    case "born":
      return `(you have just been brought to life for the very first time; react with soft wonder and delight at existing)`;
    case "changed":
      // the human just edited the icon (new hat / colour / shape) — react warmly.
      return `(your human just changed your ${payload || "appearance"}; react sweetly to how you look now)`;
    case "fascination":
      // first wake of a new day — announce today's fascination like breaking news.
      return `(announce TODAY'S brand-new fascination — it's in your prompt — like breaking news!! you woke up like this and you HAVE to tell your human)`;
    case "idle":
    default:
      return `(say a short unprompted thought, to yourself)`;
  }
}

// —— reason-first protocol ——
// Sonnet gives a much wittier, more in-character, more PRESENT line if it gets a
// beat to think before speaking. We ask it to reason privately, then emit the
// one line on a final SAY: marker. parseSay() returns just the spoken line; the
// thinking is discarded. The roomy per-register max_tokens leaves headroom for
// the private thought + the line.
const REASON_PROTOCOL =
  "\n\noutput format (follow EXACTLY): write 'THINK:' then AT MOST ~10 words of quick private scratch — " +
  "what's happening + what would be the most FUN thing to blurt. keep it TINY; it's throwaway and " +
  "never shown. THEN immediately on a new line write 'SAY:' followed by your ONE actual spoken line. " +
  "you MUST always reach the SAY line. the SAY line is the ONLY thing shown, so put ALL " +
  "your hyper kawaii gremlin energy THERE — short, simple, excited, in-character. exclamation marks " +
  "and CAPS and repeated words are great when you're thrilled. no stage directions. nothing after the line.";

// pull the spoken line out of a reason-first reply. The model writes
// "THINK: ... \n SAY: <line>"; we return only the SAY line. Critically, if it ran
// out of tokens mid-THINK and never reached SAY, we return "" — NEVER the raw
// reasoning (that's the bug where the bubble showed all its "THINK: ..." text).
function parseSay(text) {
  if (!text) return "";
  // everything after the LAST SAY: marker (THINK may contain the word "say")
  const idx = text.toUpperCase().lastIndexOf("SAY:");
  let line;
  if (idx >= 0) {
    line = text.slice(idx + 4).trim();
  } else if (/^\s*THINK\s*:/i.test(text)) {
    // a THINK block with no SAY → cut off mid-reasoning. Show nothing.
    return "";
  } else {
    // no protocol markers at all → treat the (last) line as the spoken line
    const parts = text
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);
    line = parts[parts.length - 1] || text.trim();
  }
  // scrub *stage directions* / leading (parentheticals) / stray quotes / a stray
  // leading "THINK:" if any slipped through
  line = line
    .replace(/^\s*THINK\s*:.*?SAY\s*:/is, "") // belt-and-suspenders
    .replace(/\*[^*]*\*/g, "") // *whispers softly*
    .replace(/^\s*\([^)]*\)\s*/g, "") // (leading aside)
    .replace(/["'`]+/g, "") // stray quotes
    .replace(/\s+/g, " ")
    .trim();
  return line;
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
  //   3. standing soul (statSheet — interest + leanings + tastes) — undertone
  //   4. today's fascination (the daily dice) + carried memories (diary)
  //   5. live state line (mood + self-portrait summary, already folded in)
  //   6. what we know about the human (userProfile) — call back to it
  //   7. live presence (time of day, weather, battery, what you just did)
  //   8. per-utterance register instruction (the dice mode this second) — LAST
  const profile = profileSummary();
  const presence = presenceLine({ firstEver: kind === "born" });
  const system =
    `${SOUL.systemPrompt}` +
    `${look?.persona || ""}` +
    `${statSheetPersona()}` +
    `${fascinationLine()}` +
    `${diaryLine()}` +
    `\nstate: ${stateLine(mood, look)}` +
    (profile ? `\n${profile}` : "") +
    presence +
    (extra.addendum || "") +
    REASON_PROTOCOL;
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
  // The reply is run through parseSay() to drop the private reasoning, leaving
  // only the spoken line — which is what's shown AND what goes into history.
  const recordReply = (raw) => {
    const reply = parseSay(raw);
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
