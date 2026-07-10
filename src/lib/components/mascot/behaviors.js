// ===================================================================
// BEHAVIOR PROFILES — per-mascot character through MOTION, not geometry.
// ===================================================================
//
// Pablo's call: don't move the eyes around per character (the canonical placement
// is good — leave it). Character comes from how a mascot BEHAVES:
//   blink rate & speed · hover/float feel · shake/wobble speed · eye-following
//   intensity · colour/gradient motion.
//
// So a behavior profile is a small set of MULTIPLIERS over the shared base config
// in animationConfig.js. 1.0 = the family default. >1 blinks/moves/follows more;
// <1 calmer. This keeps one source of truth for the base timings and lets each
// character lean a direction with a few numbers. All optional — an unlisted
// character just runs the base config (profile = DEFAULT_BEHAVIOR, all 1.0).
//
// Apply with resolveBehavior(character) -> merged config the services read.

import {
  BLINK_CONFIG,
  WOBBLE_CONFIG,
  EYE_CONFIG,
  ANIMATION_TIMING,
} from "./animationConfig.js";

// All multipliers default to 1.0 (= family base). Lower = calmer, higher = livelier.
export const DEFAULT_BEHAVIOR = {
  blinkGap: 1.0, // time between ambient blinks (higher = blinks LESS often)
  blinkSpeed: 1.0, // blink duration (higher = slower, sleepier lid)
  doubleBlinkChance: 1.0, // likelihood of a double-blink (playfulness)
  wobbleSpeed: 1.0, // shake/wobble duration (higher = slower, looser)
  eyeTracking: 1.0, // how strongly eyes follow the cursor (0 = stare ahead)
  eyeSmoothing: 1.0, // eye-follow responsiveness
  gradientMotion: 1.0, // colour shimmer/shift tempo (higher = slower, calmer)
  mood: "default", // tag the personality layer can read
};

// Named profiles — pick one per character, or hand-tune the numbers.
export const BEHAVIOR_PROFILES = {
  // The franchise baseline — TalkType ghost feel.
  ghost: { ...DEFAULT_BEHAVIOR, mood: "friendly" },

  // CryptKeep: a wary little guardian. Blinks slowly, eyes track warily (a bit
  // less), colours drift calm. Stoic, watchful.
  gravestone: {
    ...DEFAULT_BEHAVIOR,
    blinkGap: 1.35, // blinks less often
    blinkSpeed: 1.3, // slower, heavier blink
    doubleBlinkChance: 0.6, // rarely double-blinks
    wobbleSpeed: 1.2, // slower, weightier wobble (it's stone)
    eyeTracking: 0.7, // watchful but reserved
    gradientMotion: 1.25, // calm, slow colour drift
    mood: "wary",
  },

  // Metaflush toiletroll: cheery, alert, bouncy. Blinks often + snappy, eyes
  // track eagerly, lively wobble.
  toiletroll: {
    ...DEFAULT_BEHAVIOR,
    blinkGap: 0.8, // blinks more often
    blinkSpeed: 0.85, // snappy blink
    doubleBlinkChance: 1.4, // playful double-blinks
    wobbleSpeed: 0.85, // quick, lively wobble
    eyeTracking: 1.2, // eager eye-follow
    gradientMotion: 0.85, // a touch more colour energy
    mood: "cheery",
  },
};

/** Resolve a character's behavior profile (named entry, else family default). */
export function getBehavior(character) {
  return BEHAVIOR_PROFILES[character] || DEFAULT_BEHAVIOR;
}

/**
 * Merge behavior multipliers into the shared base config. Returns a config object
 * shaped like animationConfig's exports, that the blink / wobble / eye-tracking
 * services read instead of the raw globals — so one character blinks sleepy and
 * another snappy, all off the same base timings.
 *
 * Accepts either a character name (string → its named profile) OR a behavior
 * object (partial overrides merged over DEFAULT_BEHAVIOR), so live tuner sliders
 * flow straight through.
 */
export function resolveBehavior(input) {
  const b =
    typeof input === "string" || input == null
      ? getBehavior(input)
      : { ...DEFAULT_BEHAVIOR, ...input };
  return {
    mood: b.mood,
    blink: {
      ...BLINK_CONFIG,
      MIN_GAP: Math.round(BLINK_CONFIG.MIN_GAP * b.blinkGap),
      MAX_GAP: Math.round(BLINK_CONFIG.MAX_GAP * b.blinkGap),
      SINGLE_DURATION: Math.round(BLINK_CONFIG.SINGLE_DURATION * b.blinkSpeed),
      DOUBLE_CHANCE: Math.min(
        1,
        BLINK_CONFIG.DOUBLE_CHANCE * b.doubleBlinkChance,
      ),
    },
    wobble: {
      ...WOBBLE_CONFIG,
      DURATION: Math.round(WOBBLE_CONFIG.DURATION * b.wobbleSpeed),
      CLEANUP_DELAY: Math.round(WOBBLE_CONFIG.CLEANUP_DELAY * b.wobbleSpeed),
    },
    eye: {
      ...EYE_CONFIG,
      X_MULTIPLIER: EYE_CONFIG.X_MULTIPLIER * b.eyeTracking,
      Y_MULTIPLIER: EYE_CONFIG.Y_MULTIPLIER * b.eyeTracking,
      SMOOTHING: Math.min(1, EYE_CONFIG.SMOOTHING * b.eyeSmoothing),
    },
    timing: {
      ...ANIMATION_TIMING,
      GRADIENT_SHIFT_DURATION: scaleDuration(
        ANIMATION_TIMING.GRADIENT_SHIFT_DURATION,
        b.gradientMotion,
      ),
      SHIMMER_DURATION: scaleDuration(
        ANIMATION_TIMING.SHIMMER_DURATION,
        b.gradientMotion,
      ),
      COLOR_PULSE_DURATION: scaleDuration(
        ANIMATION_TIMING.COLOR_PULSE_DURATION,
        b.gradientMotion,
      ),
    },
  };
}

// "12s" * 1.25 -> "15s"
function scaleDuration(str, mult) {
  const m = String(str).match(/^([\d.]+)(m?s)$/);
  if (!m) return str;
  return `${formatTrim(parseFloat(m[1]) * mult)}${m[2]}`;
}
function formatTrim(n) {
  return Number.isInteger(n) ? n : Math.round(n * 100) / 100;
}
