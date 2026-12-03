// ===================================================================
// petCodec.js — the pet's whole existence, folded into a URL.
// ===================================================================
//
// buttonspa's hosted-PWA trick (see its hostedConfigCodec): the design is
// base64-encoded INTO the path — /pet/<id> — and the server regenerates
// page + manifest + icons from it per-request. The URL is the storage; no
// database, no accounts. This module is the codec + the sanitizer.
//
// ZERO imports beyond the mascot's own data tables — safe to bundle
// client-side AND import from server routes.
//
// SECURITY: the id arrives from an untrusted URL. decodePetConfig() clamps
// every number, whitelists every name against the real tables, and caps
// every string. Never trust a field you didn't sanitize.

import { ACCESSORIES } from "$lib/components/mascot/accessories.js";
import { iconThemes } from "$lib/mascotThemes.js";
import { BASE_SHAPES } from "$lib/shapeEngine.js";

// —— compact wire format (keep URLs short) ——
// { v:1, n:name, s:{b,k,r,q,w,p,e:{s,w,l,c}}, a:[names], p:[scale,x,y,rot],
//   t:theme, g:"#a,#b"|null, h:[behavior overrides as {key:val}] }

export function encodePetConfig(state, name = "") {
  const sh = state.shape || {
    base: state.character === "ghost" ? "ghost" : "round",
    kind: state.character === "ghost" ? "ghost" : "super",
  };
  const cfg = {
    v: 1,
    n: [...String(name || "")].slice(0, 24).join(""),
    s: {
      b: sh.base,
      k: sh.kind,
      r: sh.roundness,
      q: sh.squish,
      w: sh.wonk,
      p: sh.points,
      e: sh.eyes
        ? {
            s: sh.eyes.size,
            w: sh.eyes.width,
            l: sh.eyes.slant,
            c: sh.eyes.spacing,
          }
        : undefined,
    },
    a: state.accessories || [],
    p: [
      state.accessoryScale ?? 1,
      state.accessoryX ?? 0,
      state.accessoryY ?? 0,
      state.accessoryRotate ?? 0,
    ],
    t: state.theme,
    g: state.customGradient || null,
    h:
      state.behavior && Object.keys(state.behavior).length
        ? state.behavior
        : undefined,
  };
  const json = JSON.stringify(cfg);
  const bytes = new TextEncoder().encode(json);
  const bin = Array.from(bytes, (b) => String.fromCharCode(b)).join("");
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=/g, "");
}

// —— sanitizers ——
const clamp = (v, lo, hi, d) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
};
const gradientStop = (v) => {
  const s = String(v).trim();
  const m = s.match(/^(#[0-9a-fA-F]{3,8})(?:@(0(?:\.\d+)?|1(?:\.0+)?))?$/);
  if (!m) return null;
  return m[2] !== undefined ? `${m[1]}@${Number(m[2])}` : m[1];
};

/**
 * Decode + sanitize a pet id. Returns a safe config or null when the id is
 * garbage. Every field is validated against the real tables — an attacker
 * can make an ugly pet, never markup injection or a broken render.
 */
export function decodePetConfig(id) {
  let cfg;
  try {
    const b64 = String(id).replace(/-/g, "+").replace(/_/g, "/");
    const bin = atob(b64 + "==".slice(0, (4 - (b64.length % 4)) % 4));
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    cfg = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
  if (!cfg || cfg.v !== 1) return null;

  const s = cfg.s || {};
  const isGhost = s.b === "ghost";
  const base = isGhost ? "ghost" : BASE_SHAPES[s.b] ? s.b : "round";
  const def = isGhost
    ? { kind: "ghost", roundness: 0.5, squish: 0.5, wonk: 0, points: 5 }
    : BASE_SHAPES[base];
  const shape = {
    base,
    kind: def.kind ?? "super",
    roundness: clamp(s.r, 0, 1, def.roundness),
    squish: clamp(s.q, 0, 1, def.squish),
    wonk: clamp(s.w, 0, 1, def.wonk),
    points: Math.round(clamp(s.p, 3, 8, def.points ?? 5)),
    eyes: s.e
      ? {
          size: clamp(s.e.s, 0, 1, 0.5),
          width: clamp(s.e.w, 0, 1, 0.5),
          slant: clamp(s.e.l, 0, 1, 0.5),
          spacing: clamp(s.e.c, 0, 1, 0.5),
        }
      : undefined,
  };

  const accessories = (Array.isArray(cfg.a) ? cfg.a : [])
    .filter((n) => n !== "none" && !!ACCESSORIES[n])
    .slice(0, 6);

  const p = Array.isArray(cfg.p) ? cfg.p : [];
  const placement = {
    accessoryScale: clamp(p[0], 0.6, 1.6, 1),
    accessoryX: clamp(p[1], -260, 260, 0),
    accessoryY: clamp(p[2], -260, 260, 0),
    accessoryRotate: clamp(p[3], -45, 45, 0),
  };

  const theme = iconThemes[cfg.t] ? cfg.t : "purple";
  let customGradient = null;
  if (typeof cfg.g === "string") {
    const stops = cfg.g.split(",").map((c) => gradientStop(c));
    if (stops.length >= 2 && stops.length <= 3 && stops.every(Boolean))
      customGradient = stops.join(",");
  }

  // behavior overrides — only known keys, tuner range
  const BEH_KEYS = [
    "blinkGap",
    "blinkSpeed",
    "doubleBlinkChance",
    "wobbleSpeed",
    "eyeTracking",
    "eyeSmoothing",
    "gradientMotion",
  ];
  const behavior = {};
  if (cfg.h && typeof cfg.h === "object") {
    for (const k of BEH_KEYS) {
      if (cfg.h[k] != null) behavior[k] = clamp(cfg.h[k], 0.5, 1.6, 1);
    }
  }

  return {
    name: [...String(cfg.n || "").replace(/[<>&"']/g, "")]
      .slice(0, 24)
      .join(""),
    shape,
    accessories,
    placement,
    theme,
    customGradient,
    behavior,
  };
}
