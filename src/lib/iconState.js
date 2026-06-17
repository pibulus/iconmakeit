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

/** Factory so tests / multiple editors can each get a fresh slate. */
export function createInitialState() {
  return {
    source: null, // { name, dataUrl } | null
    contractSvg: null, // string | null
    renderSvg: null, // string | null
    character: "ghost",
    template: null, // shape-template name | null (when started from a template)
    accessories: [], // array of accessory names — STACK them (sombrero + moustache)
    accessoryScale: 1, // uniform size for accessories (slider, 0.6–1.6)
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
 * Store a freshly traced result. Sets both SVGs and clears the roster
 * character selection so the stage knows to render the custom contract.
 */
export function setTraced({ contractSvg, renderSvg }) {
  patchState({ contractSvg, renderSvg, template: null });
}

/** Switch to a built-in roster character (drops any traced custom art). */
export function setCharacter(character) {
  patchState({
    character,
    contractSvg: null,
    renderSvg: null,
    source: null,
    template: null,
  });
}

/**
 * Start from a shape template: its family-contract SVG becomes the active art
 * (same slot as a traced PNG), tagged so the UI knows which template is selected.
 * No renderSvg yet — the stage recolours live; export builds the render on demand.
 */
export function setTemplate({ name, contractSvg }) {
  patchState({
    template: name,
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
