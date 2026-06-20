// =============================================================================
// POST /api/soul — the little guy's voice, proxied so the key never leaks.
// =============================================================================
//
// iconmakeit's alive mode talks via OpenRouter. This is a client-side app, so
// we must NOT ship the API key to the browser. This thin server proxy reads the
// key from a server-side env var (OPENROUTER_API_KEY — loaded from your shell in
// dev, set as a deploy secret in prod) and forwards the chat completion.
//
// Body: { messages, model?, max_tokens?, temperature? }
// Returns: { text }  (or { text: null } so the client falls back to kaomoji)
//
// If no server key is configured, returns 503 — the client treats that as
// "offline" and BYO-key-in-localStorage (voice.js direct path) still works.
// =============================================================================

import { json } from "@sveltejs/kit";

const ENDPOINT = "https://openrouter.ai/api/v1/chat/completions";
const DEFAULT_MODEL = "anthropic/claude-sonnet-4.5";

// GET /api/soul — cheap capability probe. 200 { ready:true } if a server key is
// configured, else { ready:false }. Used by the client so it never has to fire a
// console-noisy 400 just to learn whether the proxy can talk.
export function GET() {
  return json({ ready: !!process.env.OPENROUTER_API_KEY });
}

export async function POST({ request }) {
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) {
    // No server key → tell the client to use offline / BYO-key path.
    return json({ text: null, offline: true }, { status: 503 });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ text: null, error: "bad json" }, { status: 400 });
  }

  const { messages, model, max_tokens = 40, temperature = 1.0 } = body || {};
  if (!Array.isArray(messages) || !messages.length) {
    return json({ text: null, error: "no messages" }, { status: 400 });
  }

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
        model: model || DEFAULT_MODEL,
        max_tokens,
        temperature,
        messages,
      }),
    });
    const data = await res.json();
    const txt = data?.choices?.[0]?.message?.content?.trim() || null;
    return json({ text: txt ? txt.replace(/^["']|["']$/g, "") : null });
  } catch {
    // Network/upstream failure → null so the client falls back to kaomoji.
    return json({ text: null, error: "upstream" }, { status: 502 });
  }
}
