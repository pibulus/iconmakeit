// ===================================================================
// iconState — the single source of truth for the editor.
// ===================================================================
//
// One tiny writable store the whole UI reads from: the drop-zone feeds it,
// the control panel mutates it, the stage renders it. Keep it small — this is
// just the editor's current dress-up state, nothing clever.
//
// Shape:
//   source       — { name, dataUrl } of the uploaded PNG (null = use a built-in
//                   character instead). Lets the panel show a thumbnail.
//   contractSvg  — family-contract SVG STRING returned by /api/trace for an
//                   uploaded source (ids: mascot-background / -body-path /
//                   -eye-left-path / -eye-right-path). null when using a roster
//                   character. The stage turns this into a blob URL for <use>.
//   renderSvg    — standalone gradient preview SVG string from /api/trace
//                   (handy for export / quick eyeball). null when none.
//   character    — roster character name (used when contractSvg is null).
//   accessory    — hat/accessory name (accessories.js), 'none' = bare.
//   theme        — named palette from mascotThemes.js.
//   customGradient — optional override gradient string like
//                   '#a,#b@0.5,#c'. null = use the named theme.
//   behavior     — per-field overrides on top of DEFAULT_BEHAVIOR
//                   (blinkGap, blinkSpeed, wobbleSpeed, eyeTracking, …).
//                   Only the keys the user has nudged; {} = pure defaults.

import { writable } from "svelte/store";
import { buildShapeContract, BASE_SHAPES, SHAPE_ORDER } from "./shapeEngine.js";
import { getAccessoryNames } from "./components/mascot/index.js";
import { iconThemes } from "./mascotThemes.js";
import { onShuffle as rerollSoul } from "./soul/statSheet.js";

// iconmakeit's brand/default face IS a generated shape — the app's mascot is made
// by its own machine. A friendly round badge with gentle wonk.
export const BRAND_SHAPE = {
  base: "round",
  roundness: 0.9,
  squish: 0.5,
  wonk: 0.4,
  eyes: { size: 0.5, width: 0.5, slant: 0.5, spacing: 0.5 },
};

/** Factory so tests / multiple editors can each get a fresh slate. */
export function createInitialState() {
  return {
    source: null, // { name, dataUrl } | null
    contractSvg: buildShapeContract(BRAND_SHAPE), // open on the engine-made brand face
    renderSvg: null, // string | null
    character: "ghost", // engine fallback only (a contractSvg is active by default)
    shape: { ...BRAND_SHAPE }, // generative shape params (the default)
    accessories: [], // array of accessory names — STACK them (sombrero + moustache)
    accessoryScale: 1, // uniform size for accessories (slider, 0.6–1.6)
    accessoryX: 0, // accessory placement nudge — horizontal (1024-space)
    accessoryY: 0, // accessory placement nudge — vertical (1024-space)
    accessoryRotate: 0, // accessory rotation in degrees
    theme: "purple",
    customGradient: null, // '#a,#b@0.5,#c' | null
    behavior: {}, // partial overrides on DEFAULT_BEHAVIOR
  };
}

/** THE editor store. Subscribe with $iconState; mutate via the helpers below. */
export const iconState = writable(createInitialState());

// --- helpers ---------------------------------------------------------------
// Tiny, named mutations so call sites stay readable and intent is obvious.

/** Shallow-merge an arbitrary patch into the state. */
export function patchState(patch) {
  iconState.update((s) => ({ ...s, ...patch }));
}

/** Record the uploaded PNG (for the thumbnail). Pass null to clear. */
export function setSource(source) {
  patchState({ source });
}

/**
 * Store a freshly traced result. Sets both SVGs and clears the generated
 * shape so the stage knows to render the custom contract.
 */
export function setTraced({ contractSvg, renderSvg }) {
  patchState({ contractSvg, renderSvg, shape: null });
}

/** Switch to a built-in roster character (drops any traced custom art + shape). */
export function setCharacter(character) {
  patchState({
    character,
    contractSvg: null,
    renderSvg: null,
    source: null,
    shape: null, // a character isn't a generated shape — clear it so the picker reads clean
  });
}

/**
 * Generative shape: store the params + the contract SVG built from them. Same
 * slot as a traced PNG, but regenerated live as the morph sliders move.
 */
export function setShape({ shape, contractSvg }) {
  patchState({
    shape,
    contractSvg,
    renderSvg: null,
    source: null,
  });
}

/** Set the full list of worn accessories (stackable). */
export function setAccessories(accessories) {
  patchState({ accessories: Array.isArray(accessories) ? accessories : [] });
}

/** Set the uniform accessory size (slider). */
export function setAccessoryScale(accessoryScale) {
  patchState({ accessoryScale });
}

/** Nudge accessory placement (X/Y in 1024-space, rotate in degrees). */
export function setAccessoryPlacement(patch) {
  patchState(patch);
}

/** Pick a named palette; clears any custom gradient override. */
export function setTheme(theme) {
  patchState({ theme, customGradient: null });
}

/** Set a custom gradient string ('#a,#b@0.5,#c'), or null to fall back to theme. */
export function setCustomGradient(customGradient) {
  patchState({ customGradient });
}

/** Nudge a single behavior multiplier (e.g. setBehavior('blinkGap', 1.3)). */
export function setBehavior(key, value) {
  iconState.update((s) => ({
    ...s,
    behavior: { ...s.behavior, [key]: value },
  }));
}

/** Replace the whole behavior-overrides object at once. */
export function setBehaviorOverrides(behavior) {
  patchState({ behavior });
}

/** Wipe everything back to a clean slate. */
export function resetState() {
  iconState.set(createInitialState());
}

// --- shuffle ---------------------------------------------------------------
const rand = (n) => Math.floor(Math.random() * n);
const pick = (arr) => arr[rand(arr.length)];
const rng = (lo, hi) => lo + Math.random() * (hi - lo);

/**
 * Surprise me — randomize a fresh little guy: a random shape base + morph params,
 * a random gradient, and 0–2 random accessories with a slight placement jiggle.
 * Stays inside sane ranges so the result is always cute, never broken.
 */
export function shuffleState() {
  const base = pick(SHAPE_ORDER);
  const def = BASE_SHAPES[base] ?? BASE_SHAPES.round;
  const shape = {
    base,
    kind: def.kind ?? "super",
    roundness: +rng(0, 1).toFixed(2),
    squish: +rng(0.32, 0.68).toFixed(2), // avoid extreme stretch
    wonk: +rng(0, 0.7).toFixed(2),
    points: 4 + rand(4), // 4–7 for stars (ignored by other kinds)
    // expressive but not silly: keep eyes near-default with a little character
    eyes: {
      size: +rng(0.4, 0.7).toFixed(2),
      width: +rng(0.35, 0.7).toFixed(2),
      slant: +rng(0.3, 0.7).toFixed(2),
      spacing: +rng(0.35, 0.65).toFixed(2),
    },
  };

  const themeNames = Object.keys(iconThemes);
  const accNames = getAccessoryNames().filter((n) => n !== "none");
  // 0–2 distinct accessories
  const count = rand(3);
  const accessories = [];
  const pool = [...accNames];
  for (let i = 0; i < count && pool.length; i++) {
    accessories.push(pool.splice(rand(pool.length), 1)[0]);
  }

  patchState({
    shape,
    contractSvg: buildShapeContract(shape),
    renderSvg: null,
    source: null,
    theme: pick(themeNames),
    customGradient: null,
    accessories,
    accessoryScale: +rng(0.85, 1.2).toFixed(2),
    accessoryX: Math.round(rng(-40, 40)),
    accessoryY: Math.round(rng(-30, 30)),
    accessoryRotate: Math.round(rng(-12, 12)),
  });

  // Re-shuffle = reincarnation: roll a brand-new standing soul (interest +
  // leanings) to go with the new body. (Pure localStorage write; no circular
  // dep — statSheet.js imports nothing.)
  rerollSoul();
}

/**
 * Gremlinize — maximum harmless chaos: pushes wonkiness, wild eye proportions,
 * stacks 2–3 accessories at a jaunty angle, and rolls a fresh soul.
 */
export function gremlinizeState() {
  const base = pick(SHAPE_ORDER);
  const def = BASE_SHAPES[base] ?? BASE_SHAPES.round;
  const wideEyed = Math.random() < 0.5;
  const shape = {
    base,
    kind: def.kind ?? "super",
    roundness: +rng(0.05, 0.95).toFixed(2),
    squish: +rng(0.24, 0.78).toFixed(2),
    wonk: +rng(0.55, 0.96).toFixed(2),
    points: 3 + rand(6),
    eyes: wideEyed
      ? {
          size: +rng(0.75, 0.98).toFixed(2),
          width: +rng(0.45, 0.85).toFixed(2),
          slant: +rng(0.15, 0.85).toFixed(2),
          spacing: +rng(0.68, 0.94).toFixed(2),
        }
      : {
          size: +rng(0.22, 0.42).toFixed(2),
          width: +rng(0.45, 0.9).toFixed(2),
          slant: +rng(0.12, 0.88).toFixed(2),
          spacing: +rng(0.22, 0.55).toFixed(2),
        },
  };

  const themeNames = Object.keys(iconThemes);
  const accNames = getAccessoryNames().filter((n) => n !== "none");
  const count = 2 + rand(2); // 2 or 3 accessories
  const accessories = [];
  const pool = [...accNames];
  for (let i = 0; i < count && pool.length; i++) {
    accessories.push(pool.splice(rand(pool.length), 1)[0]);
  }

  patchState({
    shape,
    contractSvg: buildShapeContract(shape),
    renderSvg: null,
    source: null,
    theme: pick(themeNames),
    customGradient: null,
    accessories,
    accessoryScale: +rng(0.88, 1.3).toFixed(2),
    accessoryX: Math.round(rng(-55, 55)),
    accessoryY: Math.round(rng(-42, 32)),
    accessoryRotate: Math.round(rng(-22, 22)),
  });

  rerollSoul();
}
