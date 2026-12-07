// ===================================================================
// fleetPulse.js — Pure telemetry → Chao Garden mood, sparklines &
// speech-bubble engine for hits.madebypablo.app/stats.
// Zero browser/Node dependencies so server, client, and tests share it.
// ===================================================================

import { FLEET_MASCOTS } from "./fleetRoster.js";

const DWELL_LABELS = {
  "10s": "quick peek",
  "1m": "under a min",
  "5m": "2–5 min",
  "15m": "5–15 min",
  "1h": "up to an hr",
  over1h: "over an hr",
};

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function isoDate(d) {
  return d.toISOString().slice(0, 10);
}

function lastNDates(todayStr, n = 7) {
  const base = new Date(`${todayStr}T12:00:00Z`);
  if (Number.isNaN(base.getTime())) {
    return lastNDates(isoDate(new Date()), n);
  }
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const dt = new Date(base.getTime() - i * 86_400_000);
    out.push({
      date: isoDate(dt),
      label: DAY_NAMES[dt.getUTCDay()],
    });
  }
  return out;
}

function topEntry(map) {
  if (!map || typeof map !== "object") return null;
  let bestKey = "";
  let bestVal = 0;
  for (const [k, v] of Object.entries(map)) {
    const n = Number(v) || 0;
    if (k && n > bestVal) {
      bestKey = k;
      bestVal = n;
    }
  }
  return bestKey ? { key: bestKey, count: bestVal } : null;
}

export function prettyTimezone(tz) {
  if (!tz) return "";
  const parts = String(tz).split("/");
  return parts[parts.length - 1].replace(/_/g, " ");
}

export function prettyReferrer(ref) {
  if (!ref) return "";
  if (ref === "direct") return "direct";
  return String(ref)
    .replace(/^https?:\/\//i, "")
    .replace(/^www\./i, "")
    .replace(/\/.*$/, "");
}

export function prettyDwell(key) {
  return DWELL_LABELS[key] || key || "";
}

/**
 * Derive Chao Garden mood & energy (0–100) from an app's live visit pulse.
 */
export function classifyMood({ today = 0, week = 0, avg7 = 0, spike = false }) {
  if (spike || today >= 10) {
    return {
      mood: "buzzing",
      label: "Buzzing",
      energy: Math.min(100, 82 + Math.min(18, today)),
    };
  }
  if (today >= 4) {
    return {
      mood: "lively",
      label: "Lively",
      energy: Math.min(84, 58 + today * 3),
    };
  }
  if (today >= 1) {
    return {
      mood: "warm",
      label: "Warm",
      energy: 36 + today * 7,
    };
  }
  if (week > 0) {
    return {
      mood: "snoozing",
      label: "Snoozing",
      energy: Math.min(28, 12 + Math.round(avg7 * 4)),
    };
  }
  return {
    mood: "hibernating",
    label: "Quiet",
    energy: 8,
  };
}

/**
 * Match a fleet domain to the sites dictionary returned by fleetcount.
 */
function findSiteRecord(sites, domain) {
  if (!sites || typeof sites !== "object") return null;
  if (sites[domain]) return sites[domain];
  const bare = domain.split(".")[0];
  for (const [k, v] of Object.entries(sites)) {
    if (k.toLowerCase() === domain.toLowerCase()) return v;
    if (k.toLowerCase() === bare.toLowerCase()) return v;
  }
  return null;
}

/**
 * Normalize raw fleetcount JSON (`{ today, sites }`) into a clean
 * Sanctuary payload for every canonical MadeByPablo app mascot.
 */
export function normalizeFleetStats(raw, source = "live") {
  const today =
    typeof raw?.today === "string" && /^\d{4}-\d{2}-\d{2}$/.test(raw.today)
      ? raw.today
      : isoDate(new Date());
  const sites = raw?.sites && typeof raw.sites === "object" ? raw.sites : {};
  const dates = lastNDates(today, 7);

  const apps = {};
  const allTz = {};
  const allRef = {};
  let totalAllTime = 0;
  let todayTotal = 0;
  let weekTotal = 0;
  let awakeCount = 0;

  for (const mascot of FLEET_MASCOTS) {
    const rec = findSiteRecord(sites, mascot.domain) || {};
    const days = rec.days && typeof rec.days === "object" ? rec.days : {};
    const total = Number(rec.total) || 0;
    const todayHits = Number(days[today]) || 0;
    const spark7 = dates.map(({ date, label }) => ({
      date,
      label,
      count: Number(days[date]) || 0,
    }));
    const week = spark7.reduce((sum, d) => sum + d.count, 0);
    const prior = spark7.slice(0, -1).map((d) => d.count);
    const priorSum = prior.reduce((s, v) => s + v, 0);
    const avg7 = prior.length ? priorSum / prior.length : 0;
    const spike = todayHits >= 4 && (avg7 === 0 || todayHits >= avg7 * 2);

    const tzTop = topEntry(rec.tz);
    const refTop = topEntry(rec.ref);
    const dwellTop = topEntry(rec.dwell);

    if (rec.tz && typeof rec.tz === "object") {
      for (const [k, v] of Object.entries(rec.tz)) {
        allTz[k] = (allTz[k] || 0) + (Number(v) || 0);
      }
    }
    if (rec.ref && typeof rec.ref === "object") {
      for (const [k, v] of Object.entries(rec.ref)) {
        allRef[k] = (allRef[k] || 0) + (Number(v) || 0);
      }
    }

    const pulse = classifyMood({ today: todayHits, week, avg7, spike });
    totalAllTime += total;
    todayTotal += todayHits;
    weekTotal += week;
    if (todayHits > 0) awakeCount++;

    apps[mascot.domain] = {
      domain: mascot.domain,
      total,
      today: todayHits,
      week,
      first: rec.first || null,
      spark7,
      avg7: Math.round(avg7 * 10) / 10,
      spike,
      mood: pulse.mood,
      moodLabel: pulse.label,
      energy: pulse.energy,
      topTz: tzTop?.key || "",
      topTzPretty: prettyTimezone(tzTop?.key || ""),
      topRef: refTop?.key || "",
      topRefPretty: prettyReferrer(refTop?.key || ""),
      topDwell: dwellTop?.key || "",
      topDwellPretty: prettyDwell(dwellTop?.key || ""),
    };
  }

  const fleetTopTz = topEntry(allTz);
  const fleetTopRef = topEntry(allRef);

  return {
    source,
    today,
    fetchedAt: new Date().toISOString(),
    summary: {
      totalAllTime,
      todayTotal,
      weekTotal,
      awakeCount,
      fleetCount: FLEET_MASCOTS.length,
      topRegion: prettyTimezone(fleetTopTz?.key || ""),
      topReferrer: prettyReferrer(fleetTopRef?.key || ""),
    },
    apps,
  };
}

/**
 * Deterministic preview pulse used only when live hits.madebypablo.app
 * auth is unavailable (offline / local preview without FLEETCOUNT_TOKEN).
 * Clearly tagged `source: "demo"` so the UI stays 100% honest.
 */
export function buildDemoFleetStats(nowDate = new Date()) {
  const today = isoDate(nowDate);
  const dates = lastNDates(today, 7);

  // Curated realistic spread across buzzing, lively, warm, and snoozing
  const seedProfiles = {
    "talktype.app": {
      total: 418,
      curve: [11, 14, 9, 16, 12, 18, 15],
      tz: { "Australia/Melbourne": 214, "America/Los_Angeles": 88, "Europe/London": 64 },
      ref: { direct: 260, "madebypablo.app": 96, "quickcat.club": 42 },
      dwell: { "5m": 162, "15m": 114, "1m": 82 },
    },
    "promapper.app": {
      total: 294,
      curve: [6, 8, 5, 7, 9, 6, 19],
      tz: { "Australia/Melbourne": 148, "America/New_York": 72, "Europe/Berlin": 44 },
      ref: { "madebypablo.app": 134, direct: 112, "quickcat.club": 38 },
      dwell: { "15m": 122, "5m": 94, "1h": 41 },
    },
    "ziplist.app": {
      total: 356,
      curve: [9, 12, 10, 8, 13, 11, 9],
      tz: { "Australia/Melbourne": 210, "Australia/Sydney": 74 },
      ref: { direct: 280, "madebypablo.app": 56 },
      dwell: { "1m": 144, "5m": 118, "10s": 54 },
    },
    "drshrink.app": {
      total: 238,
      curve: [4, 7, 6, 5, 8, 6, 7],
      tz: { "Australia/Melbourne": 110, "Europe/London": 66, "America/Chicago": 34 },
      ref: { "madebypablo.app": 118, direct: 84 },
      dwell: { "1m": 102, "5m": 88 },
    },
    "qrbuddy.app": {
      total: 312,
      curve: [8, 9, 11, 7, 10, 9, 11],
      tz: { "Australia/Melbourne": 142, "Asia/Tokyo": 58, "America/Los_Angeles": 62 },
      ref: { direct: 170, "madebypablo.app": 104 },
      dwell: { "5m": 138, "1m": 96 },
    },
    "corruptor.app": {
      total: 274,
      curve: [5, 4, 6, 9, 7, 11, 13],
      tz: { "Australia/Melbourne": 120, "America/Los_Angeles": 78, "Europe/Berlin": 42 },
      ref: { "quickcat.club": 114, direct: 98, "madebypablo.app": 62 },
      dwell: { "15m": 116, "5m": 92 },
    },
    "daysay.app": {
      total: 186,
      curve: [4, 5, 3, 6, 4, 5, 4],
      tz: { "Australia/Melbourne": 122, "Australia/Sydney": 34 },
      ref: { direct: 132, "madebypablo.app": 44 },
      dwell: { "5m": 86, "15m": 54 },
    },
    "riffrap.app": {
      total: 142,
      curve: [2, 4, 3, 5, 2, 3, 3],
      tz: { "Australia/Melbourne": 88, "Europe/London": 32 },
      ref: { "madebypablo.app": 78, direct: 54 },
      dwell: { "5m": 64, "1m": 48 },
    },
    "hexbloop.app": {
      total: 205,
      curve: [5, 6, 4, 7, 5, 8, 6],
      tz: { "America/Los_Angeles": 84, "Australia/Melbourne": 72, "Europe/London": 36 },
      ref: { "madebypablo.app": 96, direct: 74 },
      dwell: { "5m": 92, "15m": 58 },
    },
    "spellbreak.app": {
      total: 174,
      curve: [3, 5, 4, 3, 6, 4, 2],
      tz: { "Australia/Melbourne": 94, "America/New_York": 48 },
      ref: { "madebypablo.app": 92, direct: 68 },
      dwell: { "1m": 74, "5m": 62 },
    },
    "stargram.app": {
      total: 164,
      curve: [4, 3, 5, 4, 3, 5, 5],
      tz: { "Australia/Melbourne": 96, "America/Mexico_City": 42 },
      ref: { direct: 94, "quickcat.club": 48 },
      dwell: { "5m": 76, "1m": 52 },
    },
    "cryptkeep.app": {
      total: 128,
      curve: [2, 3, 2, 1, 3, 2, 1],
      tz: { "Europe/Berlin": 52, "Australia/Melbourne": 46 },
      ref: { direct: 78, "madebypablo.app": 40 },
      dwell: { "1m": 62, "5m": 44 },
    },
    "metaflush.app": {
      total: 118,
      curve: [3, 2, 1, 3, 2, 1, 0],
      tz: { "Australia/Melbourne": 68, "Europe/London": 34 },
      ref: { "madebypablo.app": 66, direct: 44 },
      dwell: { "1m": 68, "10s": 32 },
    },
    "metasplash.app": {
      total: 92,
      curve: [1, 2, 1, 2, 1, 2, 0],
      tz: { "Australia/Melbourne": 54, "America/Los_Angeles": 24 },
      ref: { "madebypablo.app": 58, direct: 30 },
      dwell: { "1m": 48, "5m": 32 },
    },
    "slideomatic.app": {
      total: 158,
      curve: [3, 4, 5, 3, 4, 3, 2],
      tz: { "Australia/Melbourne": 88, "America/New_York": 42 },
      ref: { direct: 84, "madebypablo.app": 62 },
      dwell: { "15m": 68, "5m": 54 },
    },
    "iconmakeit.app": {
      total: 246,
      curve: [6, 7, 5, 8, 6, 9, 8],
      tz: { "Australia/Melbourne": 134, "America/Los_Angeles": 62, "Asia/Tokyo": 34 },
      ref: { "madebypablo.app": 124, direct: 96 },
      dwell: { "5m": 112, "15m": 78 },
    },
  };

  const sites = {};
  for (const [domain, p] of Object.entries(seedProfiles)) {
    const days = {};
    dates.forEach((d, idx) => {
      days[d.date] = p.curve[idx] ?? 0;
    });
    sites[domain] = {
      total: p.total,
      first: "2026-07-18",
      days,
      tz: p.tz,
      ref: p.ref,
      dwell: p.dwell,
    };
  }

  return normalizeFleetStats({ today, sites }, "demo");
}

/**
 * Craft a snappy, telemetry-truthful speech bubble line for a fleet mascot.
 */
export function speechForFleetApp(mascot, stats) {
  if (!mascot) return "";
  const s = stats || {};
  const today = Number(s.today) || 0;
  const week = Number(s.week) || 0;
  const mood = s.mood || "snoozing";
  const quip =
    mascot.quip?.[mood] ||
    mascot.quip?.snoozing ||
    "watching the clouds drift over the fleet";

  if (mood === "buzzing") {
    const where = s.topTzPretty ? ` · mostly ${s.topTzPretty}` : "";
    return `+${today} today! ${quip}${where}.`;
  }
  if (mood === "lively") {
    const via = s.topRefPretty ? ` via ${s.topRefPretty}` : "";
    return `${today} visitors today${via} — ${quip}.`;
  }
  if (mood === "warm") {
    const noun = today === 1 ? "visitor" : "visitors";
    return `${today} ${noun} peeked in today · ${quip}.`;
  }
  if (week > 0) {
    return `${quip} · ${week} hits this week.`;
  }
  return `${quip} · waiting for the next click.`;
}
