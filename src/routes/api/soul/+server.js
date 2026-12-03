// =============================================================================
// POST /api/soul — the little guy's voice, proxied so keys never leak.
// =============================================================================
// Hardened perimeter + $0 multi-provider waterfall:
//   1. Groq free-tier ultra-fast lane (qwen3.8-27b / gpt-oss-120b / gpt-oss-20b)
//   2. Google AI Studio Gemma 4 26B / Gemini 2.5 Flash-Lite free lane
//   3. OpenRouter fallback (supports :free models + explicit settings overrides)

import { json } from "@sveltejs/kit";
import {
  checkRateLimit,
  getClientIp,
  isAllowedOrigin,
} from "$lib/server/perimeter.js";

const OPENROUTER_ENDPOINT = "https://openrouter.ai/api/v1/chat/completions";
const GROQ_ENDPOINT = "https://api.groq.com/openai/v1/chat/completions";
const DEFAULT_OPENROUTER_MODEL =
  process.env.ICONMAKEIT_SOUL_MODEL || "google/gemini-2.5-flash-lite";

const ALLOWED_OPENROUTER_MODELS = new Set([
  DEFAULT_OPENROUTER_MODEL,
  "google/gemini-2.5-flash-lite",
  "anthropic/claude-haiku-4.5",
  "anthropic/claude-sonnet-4.5",
]);

const ALLOWED_ROLES = new Set(["system", "user", "assistant"]);
const MAX_BODY_BYTES = 24_576;
const MAX_MESSAGES = 10;
const MAX_SYSTEM_CHARS = 8_000;
const MAX_USER_CHARS = 1_200;

let globalDay = "";
let globalCount = 0;

function checkDailyGlobal(limit = 4000) {
  const today = new Date().toISOString().slice(0, 10);
  if (globalDay !== today) {
    globalDay = today;
    globalCount = 0;
  }
  if (globalCount >= limit) return false;
  globalCount++;
  return true;
}

function getKeys() {
  const groqKey = (
    process.env.PET_GROQ_API_KEY ||
    process.env.GROQ_API_KEY ||
    process.env.FLEET_GROQ_KEY ||
    ""
  ).trim();
  const geminiKey = (
    process.env.ICONMAKEIT_GEMINI_KEY ||
    process.env.GEMINI_API_KEY ||
    process.env.FLEET_TOOLS_GEMINI_KEY ||
    ""
  ).trim();
  const openrouterKey = (process.env.OPENROUTER_API_KEY || "").trim();
  return { groqKey, geminiKey, openrouterKey };
}

function isAllowedOpenRouterModel(model) {
  if (typeof model !== "string") return false;
  const trimmed = model.trim();
  if (!trimmed || trimmed.length > 120) return false;
  return (
    ALLOWED_OPENROUTER_MODELS.has(trimmed) ||
    /^[a-z0-9._-]+\/[a-z0-9._-]+:free$/i.test(trimmed)
  );
}

function stripThinkingTags(raw) {
  if (typeof raw !== "string") return "";
  return raw
    .replace(/<think>[\s\S]*?<\/think>/gi, "")
    .replace(/<think>[\s\S]*$/gi, "")
    .trim();
}

function isTruncatedThinkOnly(text) {
  return /^\s*THINK\s*:/i.test(text) && !/SAY\s*:/i.test(text);
}

export function _normalizeText(raw) {
  let cleaned = stripThinkingTags(raw).trim();
  if (!cleaned) return null;

  const sayIdx = cleaned.toUpperCase().lastIndexOf("SAY:");
  if (sayIdx >= 0) {
    cleaned = cleaned.slice(sayIdx + 4).trim();
  } else if (isTruncatedThinkOnly(cleaned)) {
    return null;
  }

  cleaned = cleaned
    .replace(/^\s*THINK\s*:.*?SAY\s*:/is, "")
    .replace(/(?:\n|\s)\s*THINK\s*:[\s\S]*$/i, "")
    .replace(/^["']|["']$/g, "")
    .trim();
  if (!cleaned || isTruncatedThinkOnly(cleaned)) return null;
  return cleaned;
}

async function tryGroq(
  groqKey,
  messages,
  maxTokens,
  temperature,
  deadline = Date.now() + 12000,
) {
  if (!groqKey) return null;
  const candidates = [
    process.env.ICONMAKEIT_GROQ_MODEL?.trim(),
    "qwen/qwen3.8-27b",
    "openai/gpt-oss-120b",
    "openai/gpt-oss-20b",
    process.env.PET_GROQ_MODEL?.trim(),
  ].filter((v, i, arr) => v && arr.indexOf(v) === i);

  for (const model of candidates) {
    const remaining = deadline - Date.now();
    if (remaining < 1200) break;
    try {
      const payload = {
        model,
        max_tokens: maxTokens,
        temperature,
        messages,
      };
      if (model.includes("qwen3")) {
        payload.reasoning_effort = "none";
      } else if (model.includes("gpt-oss")) {
        payload.reasoning_effort = "low";
      }

      const res = await fetch(GROQ_ENDPOINT, {
        method: "POST",
        headers: {
          Authorization: "Bearer " + groqKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(Math.min(6000, remaining)),
      });
      if (!res.ok) continue;
      const data = await res.json();
      const text = _normalizeText(data?.choices?.[0]?.message?.content);
      if (text) return { text, provider: "groq" };
    } catch {
      /* try next Groq model */
    }
  }
  return null;
}

function buildGoogleContents(messages) {
  const systemParts = [];
  const turns = [];
  for (const m of messages) {
    if (m.role === "system") {
      systemParts.push(m.content);
    } else {
      turns.push({
        role: m.role === "assistant" ? "model" : "user",
        text: m.content,
      });
    }
  }
  const sysText = systemParts.join("\n\n").trim();
  if (!turns.length) {
    turns.push({ role: "user", text: sysText || "(say hi)" });
  } else if (sysText) {
    if (turns[0].role === "user") {
      turns[0].text = `SYSTEM INSTRUCTIONS:\n${sysText}\n\n${turns[0].text}`;
    } else {
      turns.unshift({
        role: "user",
        text: `SYSTEM INSTRUCTIONS:\n${sysText}`,
      });
    }
  }
  return turns.map((t) => ({ role: t.role, parts: [{ text: t.text }] }));
}

async function tryGoogle(
  geminiKey,
  messages,
  maxTokens,
  temperature,
  deadline = Date.now() + 12000,
) {
  if (!geminiKey) return null;
  const baseUrl = (
    !process.env.ICONMAKEIT_GEMINI_KEY && process.env.GOOGLE_GEMINI_BASE_URL
      ? process.env.GOOGLE_GEMINI_BASE_URL
      : "https://generativelanguage.googleapis.com"
  ).replace(/\/+$/, "");
  const contents = buildGoogleContents(messages);
  const models = [
    {
      id: "gemma-4-26b-a4b-it",
      extra: { thinkingConfig: { thinkingLevel: "MINIMAL" } },
    },
    {
      id: "gemini-2.5-flash-lite",
      extra: { thinkingConfig: { thinkingBudget: 0 } },
    },
  ];

  for (const { id, extra } of models) {
    const remaining = deadline - Date.now();
    if (remaining < 1200) break;
    try {
      const res = await fetch(
        `${baseUrl}/v1beta/models/${id}:generateContent`,
        {
          method: "POST",
          headers: {
            "x-goog-api-key": geminiKey,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            contents,
            generationConfig: {
              maxOutputTokens: Math.max(maxTokens, 180),
              temperature,
              ...extra,
            },
          }),
          signal: AbortSignal.timeout(Math.min(8000, remaining)),
        },
      );
      if (!res.ok) continue;
      const data = await res.json();
      const parts = data?.candidates?.[0]?.content?.parts || [];
      const joined = parts
        .filter((p) => !p.thought && typeof p.text === "string")
        .map((p) => p.text)
        .join("\n");
      const text = _normalizeText(joined);
      if (text) return { text, provider: "gemma" };
    } catch {
      /* try next Google model */
    }
  }
  return null;
}

async function tryOpenRouter(
  openrouterKey,
  messages,
  model,
  maxTokens,
  temperature,
  deadline = Date.now() + 12000,
) {
  if (!openrouterKey) return null;
  const remaining = deadline - Date.now();
  if (remaining < 1200) return null;
  try {
    const res = await fetch(OPENROUTER_ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: "Bearer " + openrouterKey,
        "Content-Type": "application/json",
        "HTTP-Referer": "https://iconmakeit.app",
        "X-Title": "iconmakeit",
      },
      body: JSON.stringify({
        model,
        max_tokens: maxTokens,
        temperature,
        messages,
      }),
      signal: AbortSignal.timeout(Math.min(8000, remaining)),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const text = _normalizeText(data?.choices?.[0]?.message?.content);
    if (text) return { text, provider: "openrouter" };
  } catch {
    /* fall through */
  }
  return null;
}

// GET /api/soul — cheap capability probe (zero vendor fingerprint).
export function GET() {
  const { groqKey, geminiKey, openrouterKey } = getKeys();
  return json({
    ready: Boolean(groqKey || geminiKey || openrouterKey),
  });
}

export async function POST(event) {
  const { request } = event;
  const { groqKey, geminiKey, openrouterKey } = getKeys();
  if (!groqKey && !geminiKey && !openrouterKey) {
    return json({ text: null, offline: true }, { status: 503 });
  }

  if (!isAllowedOrigin(request)) {
    return json({ text: null, error: "forbidden origin" }, { status: 403 });
  }

  const ip = getClientIp(event);
  if (
    !checkRateLimit(`soul:min:${ip}`, 25, 60_000) ||
    !checkRateLimit(`soul:day:${ip}`, 200, 86_400_000) ||
    !checkDailyGlobal(4000)
  ) {
    return json({ text: null, error: "rate limited" }, { status: 429 });
  }

  const cl = Number(request.headers.get("content-length") || 0);
  if (cl > MAX_BODY_BYTES) {
    return json({ text: null, error: "payload too large" }, { status: 413 });
  }

  let rawText;
  try {
    rawText = await request.text();
  } catch {
    return json({ text: null, error: "bad body" }, { status: 400 });
  }
  if (Buffer.byteLength(rawText, "utf8") > MAX_BODY_BYTES) {
    return json({ text: null, error: "payload too large" }, { status: 413 });
  }

  let body;
  try {
    body = JSON.parse(rawText);
  } catch {
    return json({ text: null, error: "bad json" }, { status: 400 });
  }

  const rawMessages = body?.messages;
  if (
    !Array.isArray(rawMessages) ||
    !rawMessages.length ||
    rawMessages.length > MAX_MESSAGES
  ) {
    return json({ text: null, error: "invalid messages" }, { status: 400 });
  }

  const messages = [];
  for (const m of rawMessages) {
    if (
      !m ||
      typeof m !== "object" ||
      !ALLOWED_ROLES.has(m.role) ||
      typeof m.content !== "string"
    ) {
      return json(
        { text: null, error: "invalid message entry" },
        { status: 400 },
      );
    }
    const cap = m.role === "system" ? MAX_SYSTEM_CHARS : MAX_USER_CHARS;
    const content = m.content.trim().slice(0, cap);
    if (!content) continue;
    messages.push({ role: m.role, content });
  }
  if (!messages.length) {
    return json({ text: null, error: "no messages" }, { status: 400 });
  }

  const requestedModel =
    typeof body?.model === "string" ? body.model.trim() : "";
  const explicitOpenRouter =
    requestedModel &&
    requestedModel !== DEFAULT_OPENROUTER_MODEL &&
    requestedModel !== "anthropic/claude-sonnet-4.5" &&
    isAllowedOpenRouterModel(requestedModel);

  const openRouterModel = isAllowedOpenRouterModel(requestedModel)
    ? requestedModel
    : DEFAULT_OPENROUTER_MODEL;

  const rawMax = Number(body?.max_tokens);
  const maxTokens = Math.min(
    200,
    Math.max(
      16,
      Math.round(Number.isFinite(rawMax) && rawMax > 0 ? rawMax : 130),
    ),
  );
  const rawTemp = Number(body?.temperature);
  const temperature = Number.isFinite(rawTemp)
    ? Math.min(1.5, Math.max(0, rawTemp))
    : 1.0;

  const deadline = Date.now() + 12000;
  let hit = null;
  if (explicitOpenRouter && openrouterKey) {
    hit = await tryOpenRouter(
      openrouterKey,
      messages,
      openRouterModel,
      maxTokens,
      temperature,
      deadline,
    );
  }

  if (!hit) {
    hit = await tryGroq(groqKey, messages, maxTokens, temperature, deadline);
  }
  if (!hit) {
    hit = await tryGoogle(
      geminiKey,
      messages,
      maxTokens,
      temperature,
      deadline,
    );
  }
  if (!hit && openrouterKey) {
    hit = await tryOpenRouter(
      openrouterKey,
      messages,
      openRouterModel,
      maxTokens,
      temperature,
      deadline,
    );
  }

  if (hit) {
    return json({ text: hit.text });
  }

  return json({ text: null, error: "upstream" }, { status: 502 });
}
