// ===================================================================
// SHAPE ENGINE — generate a silhouette from parameters, live.
// ===================================================================
//
// The real modular utility: instead of static template files, the body outline
// is GENERATED from a few sliders. Pick a base feel, then bend it:
//
//   roundness : square ⟷ circle      (superellipse exponent)
//   squish    : tall ⟷ wide          (aspect ratio)
//   wonk      : smooth ⟷ wavy/organic (sinusoidal edge wobble)
//
// All in the 1024 viewBox, centred, ~820 across at neutral, leaving the eyes'
// native slot (~y462) clear. Output is a closed path string usable as both
// mascot-background and (stroked) mascot-body-path.
//
// Math: a SUPERELLIPSE  |x/a|^n + |y/b|^n = 1.
//   n = 2   → ellipse / circle
//   n → ∞   → rectangle
//   n = 4ish → squircle
// We sample it as a polar-ish sweep and convert to smooth cubic béziers, with an
// optional sinusoidal radius wobble for "wonk".

const CX = 512;
const CY = 512;
const BASE = 360; // neutral half-extent (≈720 across — chunky outline brings it to ~820)

// Base presets: a `kind` the point function dispatches on, seed slider values,
// and `sliders` — which controls actually DO something for that shape (so the UI
// shows only the relevant ones; e.g. Roundness is meaningless on a blob, "Points"
// only matters for a star). label overrides rename a slider per shape.
//   Universal sliders: roundness, squish, wonk.
//   Star adds: points (3..8 via the same 'roundness' slider repurposed) — handled
//   by the per-shape slider map below.
export const BASE_SHAPES = {
  round: {
    kind: "super",
    roundness: 1.0,
    squish: 0.5,
    wonk: 0.2,
    sliders: ["roundness", "squish", "wonk"],
  },
  squarish: {
    kind: "super",
    roundness: 0.15,
    squish: 0.5,
    wonk: 0.0,
    sliders: ["roundness", "squish", "wonk"],
  },
  pill: {
    kind: "super",
    roundness: 1.0,
    squish: 0.8,
    wonk: 0.0,
    sliders: ["roundness", "squish", "wonk"],
  },
  blob: {
    kind: "super",
    roundness: 0.9,
    squish: 0.5,
    wonk: 0.6,
    // roundness barely matters once it's a wobbly blob — expose squish + wonk.
    sliders: ["squish", "wonk"],
  },
  heart: {
    kind: "heart",
    roundness: 0.5,
    squish: 0.5,
    wonk: 0.0,
    // roundness = how deep the dip / how sharp the point; squish + wonk too.
    sliders: ["roundness", "squish", "wonk"],
    labels: { roundness: "Cuteness" },
  },
  star: {
    kind: "star",
    roundness: 0.35,
    squish: 0.5,
    wonk: 0.0,
    points: 5,
    // roundness = spiky↔soft; points = how many; squish stretches; wonk wobbles.
    sliders: ["roundness", "points", "squish", "wonk"],
    labels: { roundness: "Spikiness" },
  },
};

// Display order of the chips (6 = balanced 2×3 grid).
export const SHAPE_ORDER = [
  "round",
  "squarish",
  "pill",
  "blob",
  "heart",
  "star",
];

// Map roundness 0..1 → superellipse exponent n (square→circle).
// 0 → n≈8 (very square/squircle), 1 → n=2 (circle).
function roundnessToN(r) {
  const t = Math.max(0, Math.min(1, r));
  return 2 + (1 - t) * 6; // 1→2 (circle), 0→8 (boxy)
}

// Superellipse point at angle θ for exponent n, half-axes a,b.
function superPoint(theta, n, a, b) {
  const c = Math.cos(theta);
  const s = Math.sin(theta);
  // |cosθ|^(2/n) * sign, scaled by a (and same for sin/b)
  const x = Math.sign(c) * Math.pow(Math.abs(c), 2 / n) * a;
  const y = Math.sign(s) * Math.pow(Math.abs(s), 2 / n) * b;
  return [x, y];
}

/**
 * Generate a silhouette path from params.
 * @param {{roundness:number, squish:number, wonk:number, seed?:number}} p
 *   roundness 0..1, squish 0..1 (0.5 = square aspect), wonk 0..1
 * @returns {string} closed SVG path (absolute, cubic-smoothed)
 */
// Sample the silhouette's outline points for a param set. Shared by
// generateShapePath (draws them) and shapeBBox (measures them — used by the
// server pet-icon routes, which have no DOM to getBBox() against).
function shapeSamples(p = {}) {
  const kind = p.kind ?? "super";
  const roundness = clamp01(p.roundness ?? 1);
  const squish = clamp01(p.squish ?? 0.5);
  const wonk = clamp01(p.wonk ?? 0);
  const seed = p.seed ?? 7;
  const points = Math.max(3, Math.min(8, Math.round(p.points ?? 5)));

  const n = roundnessToN(roundness);
  // squish 0.5 = neutral; <0.5 taller, >0.5 wider. Keep area roughly constant.
  const stretch = 0.55 + squish * 0.9; // 0→0.55, 0.5→1.0, 1→1.45
  let a = BASE * stretch; // half-width
  let b = BASE / Math.sqrt(stretch); // half-height (area-ish preserved)

  // wonk: number of lobes + amplitude. More lobes at higher wonk = organic blob.
  const lobes = wonk > 0 ? 6 + Math.round(wonk * 4) : 0; // 6..10 bumps
  // heart/star push past their box (parametric x/star points), so wonk is gentler
  // there to keep them inside the viewBox.
  const amp = wonk * (kind === "heart" || kind === "star" ? 0.06 : 0.11);

  // Clamp so the shape (incl. wonk wobble + half the stroke) never leaves the
  // 1024 viewBox — at squish extremes a/b would otherwise overflow + hard-clip.
  const MARGIN = 24; // 17px half-stroke + breathing room
  const wobbleRoom = 1 + amp; // wonk can push points outward by ~amp
  const heartBulge = kind === "heart" ? 1.18 : 1; // heart x is scaled up
  a = Math.min(a, (CX - MARGIN) / (wobbleRoom * heartBulge));
  b = Math.min(b, (CY - MARGIN) / wobbleRoom);

  // For stars, sample a whole-number multiple of 2×points so vertices land EXACTLY
  // on every tip and notch — that's what lets spiky stars actually read spiky
  // (otherwise the sampler misses the tips and the smoother rounds them away).
  const STEPS = kind === "star" ? points * 2 * 12 : 96;
  const pts = [];
  for (let i = 0; i < STEPS; i++) {
    const theta = (i / STEPS) * Math.PI * 2 - Math.PI / 2; // start at top
    let [x, y] = shapePoint(kind, theta, { n, a, b, roundness, points });
    if (wonk > 0) {
      // radius wobble — pseudo-random phase per lobe so it's organic, not a gear
      const w =
        1 +
        amp * Math.sin(lobes * theta + seed) * 0.7 +
        amp * Math.sin((lobes + 2) * theta + seed * 1.7) * 0.3;
      x *= w;
      y *= w;
    }
    pts.push([CX + x, CY + y]);
  }
  return { pts, kind, roundness };
}

export function generateShapePath(p = {}) {
  const { pts, kind, roundness } = shapeSamples(p);
  // Star tips stay crisp with lighter smoothing; everything else gets the full
  // Catmull-Rom for buttery curves. Tension scales with spikiness.
  const tension = kind === "star" ? 0.18 + roundness * 0.4 : 1;
  return smoothClosedPath(pts, tension);
}

/** Bounding box of the generated silhouette, in 1024 space — no DOM needed. */
export function shapeBBox(p = {}) {
  const { pts } = shapeSamples(p);
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  for (const [x, y] of pts) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  return { minX, minY, maxX, maxY };
}

// Point at angle θ for a given shape kind. Every shape now USES its relevant
// params (heart: roundness=cuteness; star: roundness=spikiness + points count).
function shapePoint(kind, theta, { n, a, b, roundness, points }) {
  if (kind === "heart") {
    // Parametric heart, with roundness driving cute↔classic: high roundness =
    // wider lobes + a softer, higher bottom point (chubby); low = taller, pointier.
    const t = theta + Math.PI / 2; // re-zero so the dip is at top
    const hx = 16 * Math.pow(Math.sin(t), 3);
    const hy =
      13 * Math.cos(t) -
      5 * Math.cos(2 * t) -
      2 * Math.cos(3 * t) -
      Math.cos(4 * t);
    const widen = 1.05 + roundness * 0.28; // 1.05 → 1.33 wider lobes as cuteness ↑
    const squashY = 0.74 + roundness * 0.2; // 0.74 → 0.94 shorter as cuteness ↑
    return [(hx / 17) * a * widen, (-hy / 17) * b * squashY - b * 0.06];
  }
  if (kind === "star") {
    // N-point star. roundness=spikiness: 0 = deep notches (very spiky), 1 = shallow
    // (soft puffy star). points = how many arms. Sharp tips preserved by the
    // sampler putting vertices exactly on peaks/valleys + no over-smoothing.
    const p = points ?? 5;
    const inner = 0.4 + roundness * 0.42; // 0.4 spiky → 0.82 soft
    const k = (Math.cos(p * theta) + 1) / 2; // 1 at arm tips, 0 in the notches
    const rr = inner + (1 - inner) * k;
    return [Math.cos(theta) * a * rr, Math.sin(theta) * b * rr];
  }
  // default: superellipse
  return superPoint(theta, n, a, b);
}

// Catmull-Rom → cubic bézier for a smooth closed loop. `tension` 0..1 scales the
// control-handle length: 1 = full buttery curves; low values pull handles in so
// vertices read as sharper corners (lets star tips stay pointed).
function smoothClosedPath(pts, tension = 1) {
  const n = pts.length;
  const r = (v) => Math.round(v * 10) / 10;
  const k = tension / 6;
  let d = `M ${r(pts[0][0])} ${r(pts[0][1])}`;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    const c1x = p1[0] + (p2[0] - p0[0]) * k;
    const c1y = p1[1] + (p2[1] - p0[1]) * k;
    const c2x = p2[0] - (p3[0] - p1[0]) * k;
    const c2y = p2[1] - (p3[1] - p1[1]) * k;
    d += ` C ${r(c1x)} ${r(c1y)} ${r(c2x)} ${r(c2y)} ${r(p2[0])} ${r(p2[1])}`;
  }
  return d + " Z";
}

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

// Canonical eyes, pasted verbatim (the franchise constant). Inlined here so the
// shape engine can emit a complete family-contract SVG without a fetch — drag a
// slider and the live mascot regenerates instantly.
const EYE_LEFT =
  "M445.338440,471.851562 C443.176758,493.788635 436.942841,513.715637 422.903229,530.550293 C414.712860,540.371216 404.428955,546.983215 391.426178,547.988098 C380.129303,548.861206 370.128235,544.991821 361.551147,537.658081 C346.242279,524.568481 338.807251,507.057800 334.925110,487.966980 C330.108337,464.279877 331.868622,440.935730 341.490295,418.566833 C348.688934,401.831055 359.017548,387.645721 377.318176,381.896362 C395.780701,376.096130 410.714722,383.333527 422.873901,396.788544 C435.662811,410.940399 441.511841,428.347931 444.441101,446.954803 C445.723877,455.103149 445.097168,463.233063 445.338440,471.851562 z";
const EYE_RIGHT =
  "M580.705505,471.768982 C579.774292,452.215668 582.605713,433.818390 590.797302,416.428589 C595.017090,407.470551 600.340088,399.277374 607.772888,392.579346 C627.716553,374.607117 653.145935,376.202209 670.873657,396.487671 C682.259460,409.516235 688.856201,424.818604 691.954407,441.620636 C696.671631,467.203156 693.889832,491.915649 682.163452,515.365479 C678.942444,521.806519 674.902405,527.726013 669.904602,532.915588 C649.577148,554.023315 621.761536,553.062683 602.886780,530.571594 C591.909119,517.490662 585.759705,502.182648 582.712219,485.533203 C581.906189,481.129486 581.375549,476.675323 580.705505,471.768982 z";

/**
 * Build a complete family-contract SVG (the 4 bound ids) from shape params, so it
 * can be dropped straight into iconState.contractSvg and rendered by the stage —
 * exactly like a traced PNG or template, but generated live from sliders.
 * @param {object} params  { roundness, squish, wonk }
 * @param {object} [opts]  { ink = '#2b2440' }
 */
// Canonical eye geometry centres (from eyes.svg) — used to transform, never redraw.
const EYE_L_C = [388, 462];
const EYE_R_C = [638, 464];
const EYE_MID_X = 513;

/**
 * Build an SVG transform for one eye from the eye params. The canonical paths are
 * never redrawn — only scaled/skewed/moved, so they stay the franchise eyes.
 *   size 0..1 (0.5 = default), width 0..1, slant 0..1, spacing 0..1
 *   side = -1 (left) | +1 (right) so slant tilts symmetrically + spacing pushes out.
 */
export function eyeTransform(side, eyes = {}) {
  const size = (eyes.size ?? 0.5) * 1.2 + 0.4; // 0.4 → 1.6 scale
  const widthMul = (eyes.width ?? 0.5) * 1.2 + 0.4; // 0.4 → 1.6 x-scale
  const slantDeg = ((eyes.slant ?? 0.5) - 0.5) * 36; // ±18° tilt
  const spacingPx = ((eyes.spacing ?? 0.5) - 0.5) * 160; // ±80px out/in
  const c = side < 0 ? EYE_L_C : EYE_R_C;
  const dx = side * spacingPx; // push outward (left eye left, right eye right)
  const tilt = side * slantDeg; // mirror so both tilt "inward/outward" together
  // translate spacing → about-centre: rotate(tilt) scale(widthMul*size, size)
  return [
    `translate(${dx.toFixed(1)} 0)`,
    `translate(${c[0]} ${c[1]})`,
    `rotate(${tilt.toFixed(2)})`,
    `scale(${(widthMul * size).toFixed(3)} ${size.toFixed(3)})`,
    `translate(${-c[0]} ${-c[1]})`,
  ].join(" ");
}

export function buildShapeContract(params, opts = {}) {
  const ink = opts.ink || "#2b2440";
  const d = generateShapePath(params);
  const eyes = params.eyes || {};
  const tL = eyeTransform(-1, eyes);
  const tR = eyeTransform(1, eyes);
  return `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0" style="display:none">
  <path id="mascot-background" d="${d}"/>
  <path id="mascot-body-path" d="${d}" fill="none" stroke="${ink}" stroke-width="34" stroke-linejoin="round"/>
  <path id="mascot-eye-left-path" transform="${tL}" d="${EYE_LEFT}"/>
  <path id="mascot-eye-right-path" transform="${tR}" d="${EYE_RIGHT}"/>
</svg>`;
}
