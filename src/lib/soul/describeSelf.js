// ===================================================================
// describeSelf.js — the little guy's body-awareness.
// ===================================================================
//
// Reads the WHOLE iconState and turns it into plain language the model can use
// to talk about itself: its shape (+ how lumpy/squished/spiky it is), its real
// colours (hex → rough human names), and every accessory it's wearing. Updated
// live — the moment a hat goes on or the gradient changes, the next thing it
// says knows. This is what makes it feel "in there", not just emitting vibes.

import { get } from "svelte/store";
import { iconState } from "$lib/iconState.js";
import { getAccessory } from "$lib/components/mascot/index.js";
import { iconThemes } from "$lib/mascotThemes.js";

// —— colour naming: hex → a rough human colour word ——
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

// name a single colour from its hue/lightness/saturation — coarse on purpose
// (the creature is dim; "purpley pink" is more in-character than "#c026d3").
function colourName(hex) {
  const [r, g, b] = hexToRgb(hex);
  const max = Math.max(r, g, b),
    min = Math.min(r, g, b);
  const l = (max + min) / 510; // 0..1 lightness
  const sat = max === 0 ? 0 : (max - min) / max;
  if (sat < 0.12) return l < 0.2 ? "almost black" : l > 0.85 ? "white" : "grey";
  // hue in degrees
  let h = 0;
  const d = max - min;
  if (d !== 0) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const named =
    h < 15
      ? "red"
      : h < 40
        ? "orange"
        : h < 65
          ? "yellow"
          : h < 95
            ? "lime green"
            : h < 150
              ? "green"
              : h < 185
                ? "teal"
                : h < 210
                  ? "sky blue"
                  : h < 255
                    ? "blue"
                    : h < 280
                      ? "purple"
                      : h < 320
                        ? "magenta"
                        : "pink";
  const shade = l > 0.7 ? "light " : l < 0.32 ? "deep " : "";
  return shade + named;
}

// the two anchor colours of whatever palette is active (named theme or custom)
function paletteColours(s) {
  if (s.customGradient) {
    const stops = s.customGradient
      .split(",")
      .map((x) => x.split("@")[0].trim());
    return [stops[0], stops[stops.length - 1]].filter(Boolean);
  }
  const t = iconThemes[s.theme];
  if (!t) return ["#c98bff", "#7fd6ff"];
  return [t.start, t.end];
}

// describe the gradient: one colour, or "X fading into Y"
function describeColour(s) {
  const [a, b] = paletteColours(s);
  const na = colourName(a),
    nb = b ? colourName(b) : na;
  return na === nb ? na : `${na} fading into ${nb}`;
}

// describe the body shape, leaning on the morph params for texture words
export function describeShape(s = get(iconState)) {
  const base = s.shape?.base || (s.character === "ghost" ? "ghost" : "round");
  if (base === "ghost") return "a floaty little ghost";
  const { roundness = 0.5, squish = 0.5, wonk = 0 } = s.shape || {};
  const baseWord =
    {
      round: "round blob",
      squarish: "boxy square",
      pill: "stretched pill",
      blob: "wobbly blob",
      heart: "heart",
      star: "spiky star",
    }[base] || "blob";
  const bits = [];
  if (wonk > 0.6) bits.push("very lumpy");
  else if (wonk > 0.3) bits.push("a bit lumpy");
  if (squish > 0.66) bits.push("squished wide");
  else if (squish < 0.34) bits.push("stretched tall");
  if (base === "star" && roundness > 0.6) bits.push("extra spiky");
  if (base === "round" && roundness < 0.4) bits.push("kind of boxy");
  return bits.length ? `a ${bits.join(", ")} ${baseWord}` : `a ${baseWord}`;
}

// list worn accessories by their human labels
function describeAccessories(s) {
  const worn = (s.accessories || [])
    .filter((n) => n && n !== "none")
    .map((n) => getAccessory(n).label?.toLowerCase())
    .filter(Boolean);
  if (!worn.length) return null;
  if (worn.length === 1) return worn[0];
  if (worn.length === 2) return `${worn[0]} and ${worn[1]}`;
  return `${worn.slice(0, -1).join(", ")}, and ${worn[worn.length - 1]}`;
}

/**
 * The live self-portrait the voice hands to the model. Pure read of iconState.
 * Returns { shape, colour, wearing, summary } — `summary` is a ready-to-drop
 * sentence; the parts are there if you want to phrase it differently.
 */
export function describeSelf(petName = "") {
  const s = get(iconState);
  const shape = describeShape(s);
  const colour = describeColour(s);
  const wearing = describeAccessories(s);
  const namePrefix = String(petName || "").trim()
    ? `your name is ${String(petName).trim()}; `
    : "";
  const summary = `${namePrefix}you are ${shape}, coloured ${colour}${wearing ? `, wearing ${wearing}` : ", wearing nothing"}`;
  return { shape, colour, wearing, summary };
}

// —— change detection: a compact signature of the visible self, so the soul can
// tell WHEN the body changed (to react) and WHAT changed (hat? colour? shape?).
export function selfSignature() {
  const s = get(iconState);
  return {
    shape: `${s.shape?.base}|${(s.shape?.roundness ?? 0).toFixed(1)}|${(s.shape?.squish ?? 0).toFixed(1)}|${(s.shape?.wonk ?? 0).toFixed(1)}`,
    colour: s.customGradient || s.theme || "",
    accessories: (s.accessories || [])
      .filter((n) => n && n !== "none")
      .join(","),
  };
}
