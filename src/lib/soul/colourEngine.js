// ===================================================================
// colourEngine.js — the live colour blender. YOUR gradient is the truth.
// ===================================================================
//
// THE FIX: the user's chosen gradient is the creature's RESTING identity. It
// idles on YOUR colours (with a faint breathing hue-shimmer). Emotions don't
// replace that — they TINT toward a mood colour by intensity, and the harder
// you poke (or the longer you neglect it), the stronger the pull. Calm down and
// it glides home to your true colours.
//
// Three cadences (see soul.js wiring):
//   - resting colours: captured ONCE at wake()
//   - mood target + intensity: set at 1Hz from the tick()
//   - eased blend + hue-flow + push: every animation FRAME (hosted by the
//     existing creatureFx RAF — no second loop, dies on sleep)
//
// Self-contained: mascotThemes.js doesn't export its hex maths, and we need
// HSL hue-shifting anyway, so all colour helpers live here.

import { iconThemes } from "$lib/mascotThemes.js";

// —— hex / rgb / hsl helpers (self-contained) ——
function hexToRgb(hex) {
  const h = String(hex).replace("#", "");
  const n =
    h.length === 3
      ? h
          .split("")
          .map((c) => c + c)
          .join("")
      : h;
  return [0, 2, 4].map((i) => parseInt(n.slice(i, i + 2), 16) || 0);
}
function rgbToHex([r, g, b]) {
  return (
    "#" +
    [r, g, b]
      .map((v) =>
        Math.max(0, Math.min(255, Math.round(v)))
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
  );
}
function mixHex(a, b, t) {
  const ca = hexToRgb(a),
    cb = hexToRgb(b);
  return rgbToHex(ca.map((v, i) => v + (cb[i] - v) * t));
}
function rgbToHsl([r, g, b]) {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b),
    min = Math.min(r, g, b);
  let h = 0,
    s = 0;
  const l = (max + min) / 2;
  const d = max - min;
  if (d !== 0) {
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return [h, s, l];
}
function hslToRgb([h, s, l]) {
  h = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0,
    g = 0,
    b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255];
}
// shift a hex colour's hue by `deg` degrees
function shiftHue(hex, deg) {
  const [h, s, l] = rgbToHsl(hexToRgb(hex));
  return rgbToHex(hslToRgb([h + deg, s, l]));
}
// scale a hex colour's saturation (1 = unchanged, <1 washed out, >1 vivid)
function scaleSat(hex, mult) {
  const [h, s, l] = rgbToHsl(hexToRgb(hex));
  return rgbToHex(hslToRgb([h, clamp01(s * mult), l]));
}

const clamp01 = (x) => Math.max(0, Math.min(1, x));

// —— pure exports ——

// "#a,#b@0.5,#c" | [hex,hex] | {start,end} → [startHex, endHex]
export function parseStops(input) {
  if (Array.isArray(input)) return [input[0], input[input.length - 1]];
  if (input && input.start) return [input.start, input.end];
  const hex = String(input)
    .split(",")
    .map((s) => s.split("@")[0].trim())
    .filter(Boolean);
  return [hex[0], hex[hex.length - 1] || hex[0]];
}

// resting = the user's chosen colours (customGradient wins, else their theme's endpoints)
export function restingStopsFrom(s) {
  if (s.customGradient) return parseStops(s.customGradient);
  const th = iconThemes[s.theme] || iconThemes.purple;
  return [th.start, th.end];
}

// mood → tint colour + how hard it pulls. content/sleepy ~0 → resting shows.
// base = floor; effective intensity is scaled UP by the relevant mood vector so
// heavy poking (stim↑) reddens MORE, chronic neglect (neg↑) greys MORE.
const MOOD_TINT = {
  content: { tint: ["#ffffff", "#ffffff"], base: 0.0, by: null },
  sleepy: {
    tint: ["#9aa6ff", "#6b7bd6"],
    base: 0.08,
    by: ["sleepiness", 0.25],
  },
  gleeful: { tint: ["#ffd24c", "#ff9ecf"], base: 0.22, by: ["energy", 0.3] },
  needy: { tint: ["#9fb0c4", "#b9a9d0"], base: 0.3, by: ["neg", 0.4] },
  hungry: { tint: ["#ffc24c", "#e87a3a"], base: 0.3, by: ["hunger", 0.45] },
  sulking: { tint: ["#8b97a0", "#7d7a93"], base: 0.4, by: ["neg", 0.45] },
  feral: { tint: ["#ff3b3b", "#ff1fb0"], base: 0.55, by: ["stim", 0.45] },
  dizzy: { tint: ["#ff5bd0", "#7b5bff"], base: 0.55, by: ["stim", 0.45] },
  glitching: { tint: ["#c6ff2e", "#ff2ec6"], base: 0.6, by: ["glitch", 0.5] },
};

export function moodTint(mood) {
  const m = MOOD_TINT[mood?.name] || MOOD_TINT.content;
  const scaled = m.by ? (mood[m.by[0]] || 0) * m.by[1] : 0;
  return { tint: m.tint, intensity: clamp01(m.base + scaled) };
}

// lerp each resting stop toward the tint stop by t
export function blendStops([rs, re], [ts, te], t) {
  return [mixHex(rs, ts, t), mixHex(re, te, t)];
}

// oscillate the hue of both stops; offset phase → the two ends drift apart = "flow"
export function hueFlow([s, e], phase, amp) {
  return [
    shiftHue(s, Math.sin(phase) * amp),
    shiftHue(e, Math.sin(phase + 2.1) * amp),
  ];
}

// —— tuning ——
const TAU_CALM = 0.6; // s — gentle glide for soft moods
const TAU_HOT = 0.28; // s — snappier for feral/glitch (they should "spike")
const HOT_MOODS = new Set(["feral", "glitching", "dizzy"]);
const FLOW_BASE = 0.25; // rad/s — baseline hue churn
const FLOW_GAIN = 1.2; // extra churn per unit energy
const HUE_AMP_MIN = 4; // ° — subtle breathing at rest
const HUE_AMP_GAIN = 10; // ° — extra swing when agitated (→ ±14° feral)

// mood → saturation posture. Emotion isn't only WHICH colour — it's how ALIVE
// the colour is. Sleepy/sulking wash out; feral/glitching go oversaturated.
const MOOD_SAT = {
  sleepy: 0.72,
  sulking: 0.6,
  needy: 0.85,
  hungry: 0.95,
  content: 1,
  gleeful: 1.12,
  dizzy: 1.12,
  feral: 1.22,
  glitching: 1.3,
};

// glitching mood: rare single-frame hue SNAPS — the colour "skips" like a
// scratched CD, then lands back on the flow next frame. Pure frame-local.
const GLITCH_SNAP_CHANCE = 0.05; // per frame while glitching (~3/sec at 60fps)

// —— the stateful blender (one per wake) ——
export function createColourEngine({ getMood, push }) {
  let resting = ["#7c3aed", "#f472b6"]; // overwritten by setResting
  let target = { tint: ["#ffffff", "#ffffff"], intensity: 0, hot: false };
  let cur = { stops: ["#7c3aed", "#f472b6"], intensity: 0 };
  let huePhase = 0;
  let lastNow = null;
  // SUDDEN colour: a fast-decaying spike laid over the slow mood blend.
  // Poke = a blush; feed = he flashes the colour of the food; overstim = a
  // white-hot pop. Strength decays exponentially (tau seconds) back to zero.
  let spike = null; // { tint: [hexA, hexB], strength, tau }

  return {
    setResting(stops) {
      resting = parseStops(stops);
      cur.stops = [...resting];
    },
    setMood(mood) {
      const mt = moodTint(mood);
      target = { ...mt, hot: HOT_MOODS.has(mood?.name) };
    },
    /**
     * A sudden colour event. `tint` = a hex string (pair derived) or a
     * [hexA, hexB] pair. strength 0..1 = how far the body flashes toward it;
     * tau = decay seconds (0.3 = a blink of a blush, 1.0 = a lingering taste).
     */
    impulse(tint, strength = 0.7, tau = 0.4) {
      const pair = Array.isArray(tint) ? tint : [tint, shiftHue(tint, 24)];
      spike = { tint: pair, strength: clamp01(strength), tau };
    },
    frame(now) {
      if (lastNow == null) lastNow = now;
      const dt = Math.min(0.05, (now - lastNow) / 1000);
      lastNow = now;
      const mood = getMood() || { name: "content", energy: 0.4 };

      // ease intensity toward target (snappier for hot moods)
      const tau = target.hot ? TAU_HOT : TAU_CALM;
      const k = 1 - Math.exp(-dt / tau);
      cur.intensity += (target.intensity - cur.intensity) * k;

      // the blend target this frame = resting lerped toward tint by current intensity
      const blended = blendStops(resting, target.tint, cur.intensity);
      // ease the actual stops toward that target so mood-name flips cross-fade
      cur.stops[0] = mixHex(cur.stops[0], blended[0], k);
      cur.stops[1] = mixHex(cur.stops[1], blended[1], k);

      // continuous hue flow on top — speed scales with energy, amplitude with agitation
      huePhase += dt * (FLOW_BASE + (mood.energy || 0) * FLOW_GAIN);
      const amp = HUE_AMP_MIN + cur.intensity * HUE_AMP_GAIN;
      let out = hueFlow(cur.stops, huePhase, amp);

      // the SPIKE — instant hit, exponential fade. Applied after the slow
      // blend so a blush reads over any mood.
      if (spike) {
        out = blendStops(out, spike.tint, spike.strength);
        spike.strength *= Math.exp(-dt / spike.tau);
        if (spike.strength < 0.02) spike = null;
      }

      // saturation posture: emotion changes how ALIVE the colour is
      const sat = MOOD_SAT[mood.name] ?? 1;
      if (sat !== 1) out = [scaleSat(out[0], sat), scaleSat(out[1], sat)];

      // glitching: rare single-frame hue snaps — a scratched-CD colour skip
      if (mood.name === "glitching" && Math.random() < GLITCH_SNAP_CHANCE) {
        const jump = 90 + Math.random() * 180;
        out = [shiftHue(out[0], jump), shiftHue(out[1], -jump)];
      }

      push(`${out[0]},${out[1]}`);
    },
    reset() {
      cur = { stops: [...resting], intensity: 0 };
      huePhase = 0;
      lastNow = null;
      spike = null;
    },
  };
}
