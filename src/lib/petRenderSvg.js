// ===================================================================
// petRenderSvg.js — pure SVG builders for /pet/<id>/icon-<size>.png
// and /pet/<id>/og-image.png (square -90 -175 1204 1204 viewBox fits hats).
// ===================================================================

import { buildShapeContract, shapeBBox } from "$lib/shapeEngine.js";
import { contractToRender } from "$lib/export.js";
import {
  autoAnchors,
  accessoryFitTransform,
  REFERENCE_ANCHORS,
} from "$lib/components/mascot/anchors.js";
import { getAccessory } from "$lib/components/mascot/accessories.js";
import { iconThemes } from "$lib/mascotThemes.js";
import ghostSvgRaw from "$lib/components/mascot/art/ghost.svg?raw";

const INK = "#1e1714";
const SQUARE_VB = "-90 -175 1204 1204";

export function stopsForConfig(cfg) {
  const t = iconThemes[cfg.theme] || iconThemes.purple;
  return cfg.customGradient
    ? cfg.customGradient.split(",")
    : [t.start, `${t.mid2}@0.5`, t.end];
}

export function primaryThemeHex(cfg) {
  const stops = stopsForConfig(cfg);
  return String(stops[0] || "#7c5cdb")
    .split("@")[0]
    .trim();
}

function buildStopElements(stops) {
  return (stops || ["#c98bff", "#7fd6ff"])
    .map((s, i, a) => {
      const [color, off] = String(s).split("@");
      const offset = off !== undefined ? +off : i / Math.max(1, a.length - 1);
      return `<stop offset="${offset}" stop-color="${color}"/>`;
    })
    .join("");
}

function accessoryGroupSvg(cfg, anchors) {
  const worn = (cfg.accessories || []).filter((n) => n && n !== "none");
  if (!worn.length) return "";
  const inner = worn
    .map((n) => {
      const a = getAccessory(n);
      if (!a.svg) return "";
      const fit = accessoryFitTransform(anchors, a.anchor);
      return fit ? `<g transform="${fit}">${a.svg}</g>` : `<g>${a.svg}</g>`;
    })
    .join("");
  const pl = cfg.placement || {};
  const s = pl.accessoryScale ?? 1;
  const x = pl.accessoryX ?? 0;
  const y = pl.accessoryY ?? 0;
  const r = pl.accessoryRotate ?? 0;
  return `<g transform="translate(${x} ${y}) translate(512 512) rotate(${r}) scale(${s}) translate(-512 -512)">${inner}</g>`;
}

export function ghostToRender(stops, opts = {}) {
  const cream = "#f4f1e4";
  const dOf = (id) => {
    const m = ghostSvgRaw.match(
      new RegExp(`id="${id}"[^>]*?\\bd="([^"]*)"`, "s"),
    );
    return m ? m[1] : "";
  };
  const stopEls = buildStopElements(stops);
  const accLayer = accessoryGroupSvg(opts, REFERENCE_ANCHORS);
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="${SQUARE_VB}" width="1024" height="1024">
  <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">${stopEls}</linearGradient></defs>
  <rect x="-90" y="-175" width="1204" height="1204" fill="${cream}"/>
  <path d="${dOf("mascot-background")}" fill="url(#g)"/>
  <path d="${dOf("mascot-body-path")}" fill="${INK}"/>
  <path d="${dOf("mascot-eye-left-path")}" fill="${INK}"/>
  <path d="${dOf("mascot-eye-right-path")}" fill="${INK}"/>
  ${accLayer}
</svg>`;
}

export function petSvgForConfig(cfg) {
  const stops = stopsForConfig(cfg);
  let raw;
  if (cfg.shape.kind === "ghost") {
    raw = ghostToRender(stops, {
      accessories: cfg.accessories,
      placement: cfg.placement,
    });
  } else {
    const contractSvg = buildShapeContract(cfg.shape);
    const anchors = autoAnchors(shapeBBox(cfg.shape));
    raw = contractToRender(contractSvg, stops, {
      accessories: cfg.accessories,
      anchors,
      placement: cfg.placement,
    })
      .replace(/viewBox="0 0 1024 1024"/i, `viewBox="${SQUARE_VB}"`)
      .replace(
        /<rect width="1024" height="1024" fill="([^"]*)"\s*\/>/i,
        '<rect x="-90" y="-175" width="1204" height="1204" fill="$1"/>',
      );
  }
  return raw;
}

function layoutOgName(rawName) {
  const chars = [...String(rawName || "little guy").trim()];
  const len = chars.length || 1;
  if (len <= 10) {
    return { lines: [chars.join("")], size: 64, y: 288, step: 0 };
  }
  if (len <= 14) {
    return { lines: [chars.join("")], size: 46, y: 282, step: 0 };
  }
  // Wrap cleanly into two lines for up to 24 wide glyphs (e.g. 24 W's)
  const mid = Math.ceil(len / 2);
  let splitAt = mid;
  for (let d = 0; d <= 4; d++) {
    if (chars[mid - d] === " ") {
      splitAt = mid - d;
      break;
    }
    if (chars[mid + d] === " ") {
      splitAt = mid + d;
      break;
    }
  }
  const line1 =
    chars.slice(0, splitAt).join("").trim() || chars.slice(0, mid).join("");
  const line2 =
    chars.slice(splitAt).join("").trim() || chars.slice(mid).join("");
  const size = len <= 19 ? 40 : 32;
  return {
    lines: [line1, line2].filter(Boolean),
    size,
    y: 256,
    step: size + 8,
  };
}

export function petCardOgSvg(cfg) {
  const petSvg = petSvgForConfig(cfg);
  const inner = petSvg
    .replace(/^<\?xml[^>]*>\s*/i, "")
    .replace(/^<svg[^>]*>/i, "")
    .replace(/<\/svg>\s*$/i, "")
    .replace(/<rect[^>]*fill="#f4f1e4"[^>]*\/>/i, "");

  const esc = (str) =>
    String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  const nameLayout = layoutOgName(cfg.name || "little guy");
  const accent = primaryThemeHex(cfg);
  const titleNodes = nameLayout.lines
    .map(
      (ln, idx) =>
        `<text x="580" y="${nameLayout.y + idx * nameLayout.step}" font-family="Inter, sans-serif" font-size="${nameLayout.size}" font-weight="900" fill="#2b2440">${esc(ln)}</text>`,
    )
    .join("");
  const subY = nameLayout.lines.length > 1 ? 356 : 346;

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630" width="1200" height="630">
  <rect width="1200" height="630" fill="#f6f2fc"/>
  <rect x="44" y="44" width="1112" height="542" rx="34" fill="#fff9ee" stroke="#2b2440" stroke-width="6"/>
  <rect x="86" y="94" width="442" height="442" rx="28" fill="#fffef7" stroke="#2b2440" stroke-width="5"/>
  <svg x="102" y="106" width="410" height="410" viewBox="${SQUARE_VB}">
    ${inner}
  </svg>
  <rect x="580" y="140" width="268" height="46" rx="23" fill="${esc(accent)}" stroke="#2b2440" stroke-width="4"/>
  <text x="714" y="170" text-anchor="middle" font-family="Inter, sans-serif" font-size="20" font-weight="900" fill="#fffef7">POCKET GLITCH PET</text>
  ${titleNodes}
  <text x="580" y="${subY}" font-family="Inter, sans-serif" font-size="25" font-weight="900" fill="#554c68">Poke, stretch, sing, or drop a snack.</text>
  <rect x="580" y="424" width="348" height="64" rx="32" fill="#ffe9a8" stroke="#2b2440" stroke-width="4"/>
  <text x="754" y="464" text-anchor="middle" font-family="Inter, sans-serif" font-size="23" font-weight="900" fill="#2b2440">made on iconmakeit.app</text>
</svg>`;
}
