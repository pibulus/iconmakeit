#!/usr/bin/env node
// =============================================================================
// flatten-v2.mjs — generalized PNG→mascot assembler (Node-only, copy-portable)
// =============================================================================
//
// Supersedes flatten.mjs. Same job (assemble the 4-ID family-contract SVG from
// potrace output) but adds the three things the reference gravestone needed and
// flatten.mjs could not do:
//
//   (a) BEVEL  — emit an offset contour as an extra body subpath, so the navy
//                even-odd ring also paints the 3D side-bevel. Two ways to make it:
//                  * trace a separately-rendered bevel mask  (--bevel-svg)
//                  * synthesize a tapered band from a centerline (--bevel-band)
//   (b) DETAIL — trace a posterized interior-detail mask (cracks, daisy, logo…)
//                into its OWN tinted group, NOT fused into the black linework.
//                (--detail-svg, with --detail-fill / --detail-opacity)
//   (c) EYES   — eye geometry comes from CLI/config, not hardcoded constants.
//                Either ellipses by coords (--eyes 461,555,38,52 586,555,...)
//                or traced from eye masks (--eye-left-svg / --eye-right-svg).
//
// Everything is driven by a small JSON config OR CLI flags. With zero extras it
// behaves exactly like flatten.mjs (outer+inner ring + two ellipse eyes), so it
// is a drop-in replacement.
//
// It emits TWO files (or stdout):
//   1. <out>.svg          the hidden family-contract library (4 bound IDs +
//                         optional tinted detail group as a sibling)
//   2. <out>.render.svg   a STANDALONE gradient-filled SVG for rsvg-convert
//                         (ImageMagick can't render gradients — always rsvg).
//
// ---------------------------------------------------------------------------
// USAGE
//   node flatten-v2.mjs --config gravestone.json
//   node flatten-v2.mjs \
//     --outer outer.svg --inner inner.svg \
//     --bevel-svg bevel.svg \
//     --detail-svg details.svg --detail-fill '#1a1730' --detail-opacity 0.34 \
//     --eyes 461,555,38,52 586,555,38,52 \
//     --grad '#f1cba8,#e8bdb0@0.45,#c6a6d2' \
//     --ink '#1a1730' \
//     --out cryptkeep
//
// CONFIG (gravestone.json) — every field optional except outer/inner:
//   {
//     "outer":   "outer.svg",          // solid silhouette trace (REQUIRED)
//     "inner":   "inner.svg",          // eroded trace            (REQUIRED)
//     "bevelSvg":  "bevel.svg",        // (a) traced bevel mask  -> body subpath
//     "bevelBand": {                   // (a') OR synthesize a band from a centerline
//        "centerline": [[149,872],[149,470],[156,373],[226,175],[348,104],[452,82]],
//        "halfWidth": 14,
//        "taperEnds": true
//     },
//     "detailSvg": "details.svg",      // (b) posterized interior detail trace
//     "detailFill": "#1a1730",
//     "detailOpacity": 0.34,
//     "eyes": [                        // (c) ellipse eyes by coords [cx,cy,rx,ry]
//        [461,555,38,52],
//        [586,555,38,52]
//     ],
//     "eyeLeftSvg":  "eyeL.svg",       // (c') OR trace eyes from masks instead
//     "eyeRightSvg": "eyeR.svg",
//     "ink":     "#1a1730",            // linework + eye fill
//     "gradient": ["#f1cba8", "#e8bdb0@0.45", "#c6a6d2"],
//     "cream":   "#f4f1e4",            // render-only backdrop rect
//     "name":    "cryptkeep",          // comment label
//     "out":     "cryptkeep"           // basename for the two output files
//   }
//
// dropFrame: potrace emits a full-canvas frame rect as the first subpath of any
// inverted-then-traced mask. It is auto-detected and dropped from EVERY traced
// layer; pass --keep-frame to disable.
// =============================================================================

import { readFileSync, writeFileSync } from "fs";

// ----------------------------------------------------------------------------
// arg / config plumbing
// ----------------------------------------------------------------------------
const argv = process.argv.slice(2);
function flag(name) {
  const i = argv.indexOf("--" + name);
  return i >= 0 ? argv[i + 1] : undefined;
}
function bool(name) {
  return argv.includes("--" + name);
}
function multi(name) {
  // collect all values after --name up to the next --flag
  const i = argv.indexOf("--" + name);
  if (i < 0) return undefined;
  const out = [];
  for (let j = i + 1; j < argv.length && !argv[j].startsWith("--"); j++)
    out.push(argv[j]);
  return out;
}

let cfg = {};
const configFile = flag("config");
if (configFile) cfg = JSON.parse(readFileSync(configFile, "utf8"));

// CLI flags override config fields
const cli = {
  outer: flag("outer"),
  inner: flag("inner"),
  bevelSvg: flag("bevel-svg"),
  detailSvg: flag("detail-svg"),
  detailFill: flag("detail-fill"),
  detailOpacity:
    flag("detail-opacity") !== undefined ? +flag("detail-opacity") : undefined,
  eyeLeftSvg: flag("eye-left-svg"),
  eyeRightSvg: flag("eye-right-svg"),
  eyesSvg: flag("eyes-svg"),
  ink: flag("ink"),
  cream: flag("cream"),
  name: flag("name"),
  out: flag("out"),
};
for (const k in cli) if (cli[k] !== undefined) cfg[k] = cli[k];

// --eyes "461,555,38,52" "586,555,38,52"
const eyesCli = multi("eyes");
if (eyesCli) cfg.eyes = eyesCli.map((s) => s.split(",").map(Number));

// --grad "#f1cba8,#e8bdb0@0.45,#c6a6d2"
const gradCli = flag("grad");
if (gradCli) cfg.gradient = gradCli.split(",").map((s) => s.trim());

const keepFrame = bool("keep-frame");

// defaults
cfg.ink ??= "#1a1730";
cfg.cream ??= "#f4f1e4";
cfg.detailFill ??= cfg.ink;
cfg.detailOpacity ??= 0.34;
cfg.gradient ??= ["#f1cba8", "#e8bdb0@0.45", "#c6a6d2"];
cfg.name ??= cfg.out ?? "mascot";
cfg.out ??= "out";

if (!cfg.outer || !cfg.inner) {
  console.error(
    "error: outer + inner traces are required (config or --outer/--inner)",
  );
  process.exit(1);
}

// ----------------------------------------------------------------------------
// CORE: potrace transform flattener (multi-path, multi-subpath, frame-aware)
//   potrace header transform: translate(0,1024) scale(0.1,-0.1)
//     => X' = 0.1*x ,  Y' = 1024 - 0.1*y
//   The scale denominator is read from the potrace header so this also works if
//   the source was traced at a different resolution.
// ----------------------------------------------------------------------------
function makeTransforms(svg) {
  // potrace prints e.g.  transform="translate(0.000000,1024.000000) scale(0.100000,-0.100000)"
  const m = svg.match(
    /translate\(([\d.eE+-]+),\s*([\d.eE+-]+)\)\s*scale\(([\d.eE+-]+),\s*([-\d.eE+]+)\)/,
  );
  const tX = m ? +m[1] : 0;
  const tY = m ? +m[2] : 1024;
  const sX = m ? +m[3] : 0.1;
  const sY = m ? +m[4] : -0.1;
  const r = (v) => Math.round(v * 100) / 100;
  return {
    tx: (x) => r(tX + sX * x),
    ty: (y) => r(tY + sY * y),
  };
}

// Flatten one d-string -> array of {d, isFrame}. Handles M/m L/l H/h V/v C/c Z.
function flattenD(d, T) {
  const t = d.match(/[MmLlHhVvCcSsQqTtAaZz]|-?\d*\.?\d+(?:[eE]-?\d+)?/g);
  let i = 0,
    px = 0,
    py = 0,
    sx = 0,
    sy = 0;
  const n = () => parseFloat(t[i++]);
  const num = () => i < t.length && /^-?[\d.]/.test(t[i]);
  const subpaths = [];
  let cur = [];
  const closeSub = () => {
    if (!cur.length) return;
    // frame = straight-line-only loop spanning the whole canvas
    const xs = [],
      ys = [];
    let allStraight = true;
    for (const seg of cur) {
      if (!/^[MLZ]/.test(seg)) {
        allStraight = false;
        continue;
      }
      const m = seg.match(/^[ML] (-?[\d.]+) (-?[\d.]+)$/);
      if (m) {
        xs.push(+m[1]);
        ys.push(+m[2]);
      }
    }
    const spanX = xs.length ? Math.max(...xs) - Math.min(...xs) : 0;
    const spanY = ys.length ? Math.max(...ys) - Math.min(...ys) : 0;
    const isFrame = allStraight && spanX > 1000 && spanY > 1000;
    subpaths.push({ d: cur.join(" "), isFrame });
    cur = [];
  };
  while (i < t.length) {
    const c = t[i++];
    if (c === "M") {
      closeSub();
      px = n();
      py = n();
      sx = px;
      sy = py;
      cur.push(`M ${T.tx(px)} ${T.ty(py)}`);
      while (num()) {
        px = n();
        py = n();
        cur.push(`L ${T.tx(px)} ${T.ty(py)}`);
      }
    } else if (c === "m") {
      closeSub();
      px += n();
      py += n();
      sx = px;
      sy = py;
      cur.push(`M ${T.tx(px)} ${T.ty(py)}`);
      while (num()) {
        px += n();
        py += n();
        cur.push(`L ${T.tx(px)} ${T.ty(py)}`);
      }
    } else if (c === "L") {
      while (num()) {
        px = n();
        py = n();
        cur.push(`L ${T.tx(px)} ${T.ty(py)}`);
      }
    } else if (c === "l") {
      while (num()) {
        px += n();
        py += n();
        cur.push(`L ${T.tx(px)} ${T.ty(py)}`);
      }
    } else if (c === "H") {
      while (num()) {
        px = n();
        cur.push(`L ${T.tx(px)} ${T.ty(py)}`);
      }
    } else if (c === "h") {
      while (num()) {
        px += n();
        cur.push(`L ${T.tx(px)} ${T.ty(py)}`);
      }
    } else if (c === "V") {
      while (num()) {
        py = n();
        cur.push(`L ${T.tx(px)} ${T.ty(py)}`);
      }
    } else if (c === "v") {
      while (num()) {
        py += n();
        cur.push(`L ${T.tx(px)} ${T.ty(py)}`);
      }
    } else if (c === "C") {
      while (num()) {
        const a = n(),
          b = n(),
          cc = n(),
          d2 = n(),
          e = n(),
          f = n();
        cur.push(
          `C ${T.tx(a)} ${T.ty(b)} ${T.tx(cc)} ${T.ty(d2)} ${T.tx(e)} ${T.ty(f)}`,
        );
        px = e;
        py = f;
      }
    } else if (c === "c") {
      while (num()) {
        const a = px + n(),
          b = py + n(),
          cc = px + n(),
          d2 = py + n(),
          e = px + n(),
          f = py + n();
        cur.push(
          `C ${T.tx(a)} ${T.ty(b)} ${T.tx(cc)} ${T.ty(d2)} ${T.tx(e)} ${T.ty(f)}`,
        );
        px = e;
        py = f;
      }
    } else if (c === "Z" || c === "z") {
      cur.push("Z");
      px = sx;
      py = sy;
    }
  }
  closeSub();
  return subpaths;
}

// Read a potrace SVG file -> flattened combined d-string (all paths, all subpaths).
function traceToD(file, { dropFrame = true } = {}) {
  const svg = readFileSync(file, "utf8");
  const T = makeTransforms(svg);
  const ds = [...svg.matchAll(/<path[^>]*\bd="([^"]*)"/g)].map((m) => m[1]);
  if (!ds.length) {
    console.error(`no <path> in ${file}`);
    process.exit(1);
  }
  const subs = [];
  for (const d of ds) for (const sp of flattenD(d, T)) subs.push(sp);
  const kept = subs.filter((sp) => !(dropFrame && !keepFrame && sp.isFrame));
  return kept.map((sp) => sp.d).join(" ");
}

// ----------------------------------------------------------------------------
// (a') synthesize a tapered band from a polyline centerline (no extra mask)
//     centerline: [[x,y],...] in native 1024 space (top-down or bottom-up).
//     Returns a closed even-odd subpath painting a stone-thickness side-bevel.
// ----------------------------------------------------------------------------
function bandFromCenterline(points, halfWidth = 14, taperEnds = true) {
  const left = [],
    right = [];
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const a = points[Math.max(0, i - 1)];
    const b = points[Math.min(points.length - 1, i + 1)];
    let dx = b[0] - a[0],
      dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    dx /= len;
    dy /= len;
    const nx = -dy,
      ny = dx; // unit normal
    let h = halfWidth;
    if (taperEnds) {
      if (i === 0 || i === points.length - 1) h = halfWidth * 0.5;
      else if (i === 1 || i === points.length - 2) h = halfWidth * 0.8;
    }
    left.push([p[0] + nx * h, p[1] + ny * h]);
    right.push([p[0] - nx * h, p[1] - ny * h]);
  }
  const pts = [...left, ...right.reverse()];
  let d = "M " + pts[0][0].toFixed(1) + " " + pts[0][1].toFixed(1);
  for (let i = 1; i < pts.length; i++)
    d += " L " + pts[i][0].toFixed(1) + " " + pts[i][1].toFixed(1);
  return d + " Z";
}

// ----------------------------------------------------------------------------
// (c) eye geometry
//
//   THE EYES ARE A COPY, NOT A COMPUTATION. The default and intended path is to
//   paste the canonical organic teardrop eyes (gold-class, from TalkType's ghost)
//   verbatim out of tools/eyes.svg. We do NOT redraw them as ellipses per-icon —
//   that drift is the exact bug this rewrite kills. Ellipses / traced-from-mask
//   remain as explicit opt-in overrides only.
//
//   Resolution order:
//     1. cfg.eyeLeftSvg + cfg.eyeRightSvg  -> trace from per-icon masks (rare)
//     2. cfg.eyes = [[cx,cy,rx,ry],...]    -> explicit ellipse override (rare)
//     3. DEFAULT: paste canonical eyes from cfg.eyesSvg (./eyes.svg) verbatim
// ----------------------------------------------------------------------------
const ellipse = (cx, cy, rx, ry) =>
  `M ${cx - rx} ${cy} a ${rx} ${ry} 0 1 0 ${rx * 2} 0 a ${rx} ${ry} 0 1 0 ${-rx * 2} 0 Z`;

// Smallest X of the first M of a d-string (used to order traced eye masks
// left/right). Reads only the absolute-move coord, so arc flags can't poison it.
function minX(d) {
  const m = d.match(/M\s*(-?[\d.]+)\s+(-?[\d.]+)/);
  return m ? +m[1] : Infinity;
}

// Pull a single eye path's d-string verbatim out of the canonical eyes.svg.
function canonicalEye(eyesSvgFile, side) {
  const s = readFileSync(eyesSvgFile, "utf8");
  const m = s.match(
    new RegExp(`id="mascot-eye-${side}-path"[^>]*\\bd="([^"]*)"`, "s"),
  );
  if (!m) {
    console.error(`canonical ${side} eye not found in ${eyesSvgFile}`);
    process.exit(1);
  }
  return m[1].trim();
}

let eyeLeft, eyeRight;
if (cfg.eyeLeftSvg && cfg.eyeRightSvg) {
  // (c') override: traced from per-icon masks
  eyeLeft = traceToD(cfg.eyeLeftSvg);
  eyeRight = traceToD(cfg.eyeRightSvg);
  if (minX(eyeLeft) > minX(eyeRight)) [eyeLeft, eyeRight] = [eyeRight, eyeLeft];
} else if (cfg.eyes) {
  // (c'') override: explicit ellipses
  const sorted = [...cfg.eyes].sort((a, b) => a[0] - b[0]);
  eyeLeft = ellipse(...sorted[0]);
  eyeRight = ellipse(...sorted[1]);
} else {
  // (c) DEFAULT: the franchise eyes, copied verbatim from eyes.svg
  const eyesSvg =
    cfg.eyesSvg ?? new URL("./eyes.svg", import.meta.url).pathname;
  eyeLeft = canonicalEye(eyesSvg, "left");
  eyeRight = canonicalEye(eyesSvg, "right");
}

// ----------------------------------------------------------------------------
// build the layers
// ----------------------------------------------------------------------------
const outer = traceToD(cfg.outer);
const inner = traceToD(cfg.inner);

// (a) bevel: a traced mask OR a synthesized band; appended as an even-odd subpath
let bevel = "";
if (cfg.bevelSvg) {
  bevel = traceToD(cfg.bevelSvg);
} else if (cfg.bevelBand) {
  bevel = bandFromCenterline(
    cfg.bevelBand.centerline,
    cfg.bevelBand.halfWidth ?? 14,
    cfg.bevelBand.taperEnds ?? true,
  );
}

// body even-odd ring = outer + inner (+ bevel if present)
const bodyRing = [outer, inner, bevel].filter(Boolean).join(" ");

// background = outer solid silhouette
const bg = outer;

// (b) detail: a posterized trace, kept in its OWN tinted layer (never fused)
let detail = "";
if (cfg.detailSvg) detail = traceToD(cfg.detailSvg);

// ----------------------------------------------------------------------------
// gradient stops:  "#hex" or "#hex@0.45"  (offset 0..1). Auto-spread if none.
// ----------------------------------------------------------------------------
const stops = cfg.gradient
  .map((s, idx, arr) => {
    const [color, off] = s.split("@");
    const offset = off !== undefined ? +off : idx / (arr.length - 1);
    return `<stop offset="${offset}" stop-color="${color}"/>`;
  })
  .join("");

// ----------------------------------------------------------------------------
// EMIT 1 — family-contract library (hidden, engine binds the 4 IDs)
//   detail rides as a SIBLING tinted path inside the body group so it sits over
//   the gradient but under the eyes; engine ignores it (binds only the 4 IDs).
// ----------------------------------------------------------------------------
const detailNode = detail
  ? `\n    <path id="mascot-detail-path" fill="${cfg.detailFill}" fill-opacity="${cfg.detailOpacity}" fill-rule="evenodd" d="${detail}"/>`
  : "";

const lib = `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0" style="display: none;">
  <!-- ===================================================================
       MASCOT PATHS LIBRARY — ${cfg.name}
       Generated by flatten-v2.mjs. viewBox 0 0 1024 1024.
       Flattened native coords (absolute M/L/C, no <g transform>).
       - mascot-background : solid silhouette (gradient-filled, behind)
       - mascot-body-path  : outer + inner${bevel ? " + side-bevel" : ""} contour,
                             fill-rule="evenodd" => chunky ${cfg.ink} ring${bevel ? " + bevel" : ""}
       - mascot-eye-left/right-path : separate paths (engine blink + tracking)${detail ? "\n       - mascot-detail-path : tinted interior detail (decoration, not engine-bound)" : ""}
       =================================================================== -->
  <path id="mascot-background" d="${bg}"/>
  <g id="mascot-body-group">
    <path id="mascot-body-path" fill-rule="evenodd" d="${bodyRing}"/>${detailNode}
  </g>
  <path id="mascot-eye-left-path" d="${eyeLeft}"/>
  <path id="mascot-eye-right-path" d="${eyeRight}"/>
</svg>
`;

// ----------------------------------------------------------------------------
// EMIT 2 — standalone render SVG (rsvg-convert; IM can't do gradients)
//   draw order: cream rect -> gradient silhouette -> tinted detail -> navy ring
//   -> eyes. (detail under the ring so the outline always reads crisp.)
// ----------------------------------------------------------------------------
const render = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">${stops}</linearGradient>
  </defs>
  <rect width="1024" height="1024" fill="${cfg.cream}"/>
  <path d="${bg}" fill="url(#g)"/>${detail ? `\n  <path d="${detail}" fill="${cfg.detailFill}" fill-opacity="${cfg.detailOpacity}" fill-rule="evenodd"/>` : ""}
  <path d="${bodyRing}" fill-rule="evenodd" fill="${cfg.ink}"/>
  <path d="${eyeLeft}"  fill="${cfg.ink}"/>
  <path d="${eyeRight}" fill="${cfg.ink}"/>
</svg>
`;

// ----------------------------------------------------------------------------
// write
// ----------------------------------------------------------------------------
if (cfg.out === "-") {
  process.stdout.write(lib);
} else {
  writeFileSync(`${cfg.out}.svg`, lib);
  writeFileSync(`${cfg.out}.render.svg`, render);
  console.error(`wrote ${cfg.out}.svg  +  ${cfg.out}.render.svg`);
  console.error(
    `  layers: outer+inner${bevel ? "+bevel" : ""}${detail ? " | detail" : ""} | eyes(L minX ${Math.round(minX(eyeLeft))}, R minX ${Math.round(minX(eyeRight))})`,
  );
}
