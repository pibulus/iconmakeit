// iconmakeit palette set — a few fun colorways to dress the mascot in.
export const iconThemes = {
  purple: {
    start: "#7c3aed",
    startBright: "#8b5cf6",
    mid1: "#9333ea",
    mid1Bright: "#a855f7",
    mid2: "#c026d3",
    mid2Bright: "#d946ef",
    mid3: "#db2777",
    mid3Bright: "#ec4899",
    end: "#f472b6",
    endBright: "#f9a8d4",
    glowPrimary: "rgba(124,58,237,1)",
    glowSecondary: "rgba(192,38,211,0.9)",
    glowTertiary: "rgba(244,114,182,0.8)",
    shadowColor: "rgba(124,58,237,0.3)",
    shadowColorBright: "rgba(192,38,211,0.4)",
    shadowColorBrightest: "rgba(244,114,182,0.5)",
  },
  sunset: {
    start: "#ff6a3d",
    startBright: "#ff8159",
    mid1: "#ff7e5f",
    mid1Bright: "#ff9472",
    mid2: "#ff9a76",
    mid2Bright: "#ffb088",
    mid3: "#ffb86b",
    mid3Bright: "#ffc885",
    end: "#ffd24c",
    endBright: "#ffe27a",
    glowPrimary: "rgba(255,106,61,1)",
    glowSecondary: "rgba(255,154,118,0.9)",
    glowTertiary: "rgba(255,210,76,0.8)",
    shadowColor: "rgba(255,140,90,0.3)",
    shadowColorBright: "rgba(255,170,120,0.4)",
    shadowColorBrightest: "rgba(255,210,150,0.5)",
  },
  mint: {
    start: "#0ac5ef",
    startBright: "#20d0fa",
    mid1: "#22d3ed",
    mid1Bright: "#30dff8",
    mid2: "#2dd4bf",
    mid2Bright: "#38e0cc",
    mid3: "#4ade80",
    mid3Bright: "#60ea95",
    end: "#a3e635",
    endBright: "#b5f040",
    glowPrimary: "rgba(0,220,150,1)",
    glowSecondary: "rgba(100,255,210,0.9)",
    glowTertiary: "rgba(160,255,230,0.8)",
    shadowColor: "rgba(120,240,200,0.3)",
    shadowColorBright: "rgba(100,230,210,0.4)",
    shadowColorBrightest: "rgba(80,220,180,0.5)",
  },
  bubblegum: {
    start: "#ff5fa2",
    startBright: "#ff77b3",
    mid1: "#ff7ec0",
    mid1Bright: "#ff92cc",
    mid2: "#c98bff",
    mid2Bright: "#d6a0ff",
    mid3: "#9d8bff",
    mid3Bright: "#b0a0ff",
    end: "#7fd6ff",
    endBright: "#9ae0ff",
    glowPrimary: "rgba(255,95,162,1)",
    glowSecondary: "rgba(201,139,255,0.9)",
    glowTertiary: "rgba(127,214,255,0.8)",
    shadowColor: "rgba(255,120,190,0.3)",
    shadowColorBright: "rgba(200,140,240,0.4)",
    shadowColorBrightest: "rgba(140,180,255,0.5)",
  },
};

// ---------------------------------------------------------------------------
// Custom gradient: build a full mascot palette from just two stops (start → end).
// Interpolates the intermediate stops, derives "bright" variants + glow/shadow,
// so a 2-colour pick drives the exact same render path as the named themes.
// ---------------------------------------------------------------------------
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
function mix(a, b, t) {
  const ca = hexToRgb(a),
    cb = hexToRgb(b);
  return rgbToHex(ca.map((v, i) => v + (cb[i] - v) * t));
}
function brighten(hex, amt = 0.12) {
  return rgbToHex(hexToRgb(hex).map((v) => v + (255 - v) * amt));
}
function rgba(hex, a) {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

/** Build a complete mascot palette from a start + end colour. */
export function paletteFromStops(start, end) {
  // Guard: identical stops collapse the gradient → a flat near-black mascot
  // (the body fill matches the outline ink). Keep a visible range.
  if (start.toLowerCase() === end.toLowerCase()) end = brighten(start, 0.35);
  const mid1 = mix(start, end, 0.25);
  const mid2 = mix(start, end, 0.5);
  const mid3 = mix(start, end, 0.75);
  return {
    start,
    startBright: brighten(start),
    mid1,
    mid1Bright: brighten(mid1),
    mid2,
    mid2Bright: brighten(mid2),
    mid3,
    mid3Bright: brighten(mid3),
    end,
    endBright: brighten(end),
    glowPrimary: rgba(start, 1),
    glowSecondary: rgba(mid2, 0.9),
    glowTertiary: rgba(end, 0.8),
    shadowColor: rgba(mid2, 0.3),
    shadowColorBright: rgba(mid2, 0.4),
    shadowColorBrightest: rgba(end, 0.5),
  };
}
