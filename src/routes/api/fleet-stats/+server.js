// =============================================================================
// GET /api/fleet-stats — server-side proxy for hits.madebypablo.app/stats.
// Avoids browser CORS & keeps FLEETCOUNT_TOKEN strictly on the server.
// Falls back cleanly to deterministic preview data (`source: "demo"`) when
// FLEETCOUNT_TOKEN is absent or upstream is unreachable.
// =============================================================================

import { json } from "@sveltejs/kit";
import { checkRateLimit, getClientIp } from "$lib/server/perimeter.js";
import {
  normalizeFleetStats,
  buildDemoFleetStats,
} from "$lib/soul/fleetPulse.js";

const CACHE_TTL_MS = 30_000;
const FETCH_TIMEOUT_MS = 6_000;

let cachedLive = null;
let cachedAt = 0;

function getFleetConfig() {
  const token = (process.env.FLEETCOUNT_TOKEN || "").trim();
  const host = (
    process.env.FLEETCOUNT_HOST || "https://hits.madebypablo.app"
  )
    .trim()
    .replace(/\/+$/, "");
  return { token, host };
}

export async function GET(event) {
  const ip = getClientIp(event);
  if (!checkRateLimit(`fleet-stats:${ip}`, 30, 60_000)) {
    return json({ error: "rate limited" }, { status: 429 });
  }

  const forceRefresh = event.url.searchParams.get("refresh") === "1";
  const now = Date.now();

  if (!forceRefresh && cachedLive && now - cachedAt < CACHE_TTL_MS) {
    return json(cachedLive, {
      headers: { "Cache-Control": "private, max-age=20" },
    });
  }

  const { token, host } = getFleetConfig();
  if (!token) {
    return json(buildDemoFleetStats(), {
      headers: { "Cache-Control": "private, max-age=20" },
    });
  }

  try {
    const res = await fetch(`${host}/stats`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });

    if (res.ok) {
      const raw = await res.json();
      if (raw && typeof raw === "object" && raw.sites) {
        const normalized = normalizeFleetStats(raw, "live");
        cachedLive = normalized;
        cachedAt = Date.now();
        return json(normalized, {
          headers: { "Cache-Control": "private, max-age=20" },
        });
      }
    }
  } catch {
    // Graceful degradation below — never surface raw upstream errors or credentials
  }

  if (cachedLive) {
    return json(
      { ...cachedLive, stale: true },
      { headers: { "Cache-Control": "private, max-age=10" } },
    );
  }

  return json(buildDemoFleetStats(), {
    headers: { "Cache-Control": "private, max-age=15" },
  });
}
