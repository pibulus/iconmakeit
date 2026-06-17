// ===================================================================
// SUPPORTER — iconmakeit Contributor, $9/year (soft 1-year, code-gated)
// ===================================================================
//
// iconmakeit is free to play: pick any shape/character/gradient, tune behaviour,
// and COPY the SVG — all free, forever. Contributors chip in $9/year to keep it
// ad-free + tracking-free and unlock the power features (the "ship it" payoff +
// bring-your-own-art, which also cost real server CPU to trace/render).
//
// No real payment wired yet — `isSupporter` is a localStorage flag with a soft
// 1-year expiry, so the gating structure exists and codes work. Wire a real
// checkout later (the rest of the app already respects these gates). Mirrors the
// DrShrink supporter mold + the talktype/ziplist soft-expiry pattern.

import { writable } from "svelte/store";
import { browser } from "$app/environment";

const KEY = "iconmakeit-supporter";
const EXPIRES_KEY = "iconmakeit-supporter-expires";
const TERM_DAYS = 365;
const TERM_MS = TERM_DAYS * 24 * 60 * 60 * 1000;

export const PRICING = {
  currentPrice: 9,
  termDays: TERM_DAYS,
  productName: "iconmakeit Contributor",
  get displayPrice() {
    return `$${this.currentPrice}`;
  },
};

// What Contributors unlock. Keep this list HONEST — only what's actually gated
// (downloadIconSet + tracePng below), plus the genuine "you're supporting it" perks.
export const CONTRIBUTOR_PERKS = [
  "Download the full PNG icon set (every size, zipped)",
  "Drop your own PNG — trace any drawing into a mascot",
  "Custom colours — any gradient you like",
  "First crack at new shapes, hats & themes",
  "Keep iconmakeit ad-free & tracking-free 💜",
];

export const FREE_BLURB =
  "Free forever: every shape, mascot, accessory & behaviour, the 4 gradient presets — and copy the SVG anytime.";

// Soft 1-year expiry — honest framing for a $9 app, not DRM. Missing stamp =
// legacy unlock, treated as valid.
function expiryOk() {
  if (!browser) return true;
  const raw = localStorage.getItem(EXPIRES_KEY);
  if (!raw) return true;
  const expires = Number(raw);
  return !Number.isFinite(expires) || Date.now() < expires;
}

function readInitial() {
  if (!browser) return false;
  return localStorage.getItem(KEY) === "true" && expiryOk();
}

export const isSupporter = writable(readInitial());

export function setSupporter(on) {
  if (browser) {
    localStorage.setItem(KEY, on ? "true" : "false");
    if (on) {
      localStorage.setItem(EXPIRES_KEY, String(Date.now() + TERM_MS));
    } else {
      localStorage.removeItem(EXPIRES_KEY);
    }
  }
  isSupporter.set(!!on);
}

// Contributor codes (gifts / your other devices). Placeholder set until real
// codes are issued with the payment integration.
const VALID_CODES = new Set([
  "iconmakeit-friend",
  "make-a-little-guy",
  "pablo-sent-me",
]);

/** Try to redeem a contributor code. Returns true if it unlocked supporter. */
export function redeemCode(code) {
  const c = (code || "").trim().toLowerCase();
  if (VALID_CODES.has(c)) {
    setSupporter(true);
    return true;
  }
  return false;
}

// Feature gates the UI checks. Only these two are actually enforced — they're the
// server-cost features (magick/potrace/rsvg) and the "ship it" payoff. Everything
// else (shapes, characters, gradients, accessory stacking, behaviour, copy-SVG)
// stays free, so the making always feels generous.
export const GATES = {
  downloadIconSet: true, // PNG icon-set zip → contributor
  tracePng: true, // drop-your-own-PNG → contributor
  customColors: true, // custom gradient stops → contributor (4 presets stay free)
};
