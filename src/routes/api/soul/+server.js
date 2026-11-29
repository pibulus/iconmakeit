// =============================================================================
// POST /api/soul — the little guy's voice, proxied so the key never leaks.
// =============================================================================
// Hardened perimeter (2026-11-30): strict origin gate, model allowlist,
// message/token caps, and per-IP + global daily ceilings.

import { json } from "@sveltejs/kit";
import {
  checkRateLimit,
  getClientIp,
  isAllowedOrigin,
} from "$lib/server/perimeter.js";

const ENDPOINT = "https://openrouter.ai/api/v1/chat/completions";
const DEFAULT_MODEL =
  process.env.ICONMAKEIT_SOUL_MODEL || "anthropic/claude-sonnet-4.5";
const ALLOWED_MODELS = new Set([
  DEFAULT_MODEL,
  "anthropic/claude-sonnet-4.5",
  "anthropic/claude-haiku-4.5",
  "google/gemini-2.5-flash-lite",
]);
const ALLOWED_ROLES = new Set(["system", "user", "assistant"]);
const MAX_BODY_BYTES = 16_384;
const MAX_MESSAGES = 8;
const MAX_MSG_CHARS = 1_500;

let globalDay = "";
let globalCount = 0;

function checkDailyGlobal(limit = 1500) {
  const today = new Date().toISOString().slice(0, 10);
  if (globalDay !== today) {
    globalDay = today;
    globalCount = 0;
  }
  if (globalCount >= limit) return false;
  globalCount++;
  return true;
}

// GET /api/soul — cheap capability probe.
export function GET() {
  return json({ ready: !!process.env.OPENROUTER_API_KEY });
}

export async function POST(event) {
  const { request } = event;
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) {
    return json({ text: null, offline: true }, { status: 503 });
  }

  if (!isAllowedOrigin(request)) {
    return json({ text: null, error: "forbidden origin" }, { status: 403 });
  }

  const ip = getClientIp(event);
  if (
    !checkRateLimit(`soul:min:${ip}`, 20, 60_000) ||
    !checkRateLimit(`soul:day:${ip}`, 100, 86_400_000) ||
    !checkDailyGlobal(1500)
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
  if (rawText.length > MAX_BODY_BYTES) {
    return json({ text: null, error: "payload too large" }, { status: 413 });
  }

  let body;
  try {
    body = JSON.parse(rawText);
  } catch {
    return json({ text: null, error: "bad json" }, { status: 400 });
  }

  const rawMessages = body?.messages;
  if (!Array.isArray(rawMessages) || !rawMessages.length || rawMessages.length > MAX_MESSAGES) {
    return json({ text: null, error: "invalid messages" }, { status: 400 });
  }

  const messages = [];
  for (const m of rawMessages) {
    if (!m || typeof m !== "object" || !ALLOWED_ROLES.has(m.role) || typeof m.content !== "string") {
      return json({ text: null, error: "invalid message entry" }, { status: 400 });
    }
    const content = m.content.trim().slice(0, MAX_MSG_CHARS);
    if (!content) continue;
    messages.push({ role: m.role, content });
  }
  if (!messages.length) {
    return json({ text: null, error: "no messages" }, { status: 400 });
  }

  const chosenModel =
    typeof body?.model === "string" && ALLOWED_MODELS.has(body.model)
      ? body.model
      : DEFAULT_MODEL;
  const maxTokens = Math.min(80, Math.max(1, Math.round(Number(body?.max_tokens) || 40)));
  const rawTemp = Number(body?.temperature);
  const temperature = Number.isFinite(rawTemp) ? Math.min(1.5, Math.max(0, rawTemp)) : 1.0;

  try {
    const res = await fetch(ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: "Bearer " + key,
        "Content-Type": "application/json",
        "HTTP-Referer": "https://iconmakeit.app",
        "X-Title": "iconmakeit",
      },
      body: JSON.stringify({
        model: chosenModel,
        max_tokens: maxTokens,
        temperature,
        messages,
      }),
    });
    const data = await res.json();
    const txt = data?.choices?.[0]?.message?.content?.trim() || null;
    return json({ text: txt ? txt.replace(/^["']|["']$/g, "") : null });
  } catch {
    return json({ text: null, error: "upstream" }, { status: 502 });
  }
}
