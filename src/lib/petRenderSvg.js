// ===================================================================
// petRenderSvg.js — shared SVG builders & rsvg-convert rasterizer for
// /pet/<id>/icon-<size>.png and /pet/<id>/og-image.png.
// ===================================================================

import { spawn } from "node:child_process";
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
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">
  <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">${stopEls}</linearGradient></defs>
  <rect width="1024" height="1024" fill="${cream}"/>
  <path d="${dOf("mascot-background")}" fill="url(#g)"/>
  <path d="${dOf("mascot-body-path")}" fill="${INK}"/>
  <path d="${dOf("mascot-eye-left-path")}" fill="${INK}"/>
  <path d="${dOf("mascot-eye-right-path")}" fill="${INK}"/>
  ${accLayer}
</svg>`;
}

export function petSvgForConfig(cfg) {
  const stops = stopsForConfig(cfg);
  if (cfg.shape.kind === "ghost") {
    return ghostToRender(stops, {
      accessories: cfg.accessories,
      placement: cfg.placement,
    });
  }
  const contractSvg = buildShapeContract(cfg.shape);
  const anchors = autoAnchors(shapeBBox(cfg.shape));
  return contractToRender(contractSvg, stops, {
    accessories: cfg.accessories,
    anchors,
    placement: cfg.placement,
  });
}

export function petCardOgSvg(cfg) {
  const petSvg = petSvgForConfig(cfg);
  const inner = petSvg
    .replace(/^<\?xml[^>]*>\s*/i, "")
    .replace(/^<svg[^>]*>/i, "")
    .replace(/<\/svg>\s*$/i, "");

  const esc = (str) =>
    String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  const petName = esc(cfg.name || "little guy");
  const accent = primaryThemeHex(cfg);

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630" width="1200" height="630">
  <rect width="1200" height="630" fill="#f6f2fc"/>
  <rect x="44" y="44" width="1112" height="542" rx="34" fill="#fff9ee" stroke="#2b2440" stroke-width="6"/>
  <rect x="86" y="94" width="442" height="442" rx="28" fill="#fffef7" stroke="#2b2440" stroke-width="5"/>
  <svg x="107" y="115" width="400" height="400" viewBox="0 0 1024 1024">
    ${inner}
  </svg>
  <rect x="580" y="150" width="248" height="46" rx="23" fill="${esc(accent)}" stroke="#2b2440" stroke-width="4"/>
  <text x="704" y="181" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="22" font-weight="800" fill="#fffef7">POCKET GLITCH PET</text>
  <text x="580" y="290" font-family="Inter, Arial, sans-serif" font-size="68" font-weight="900" fill="#2b2440">${petName}</text>
  <text x="580" y="352" font-family="Inter, Arial, sans-serif" font-size="28" font-weight="700" fill="#554c68">Poke, stretch, sing, or drop a snack.</text>
  <rect x="580" y="424" width="332" height="64" rx="32" fill="#ffe9a8" stroke="#2b2440" stroke-width="4"/>
  <text x="746" y="465" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="25" font-weight="800" fill="#2b2440">made on iconmakeit.app</text>
</svg>`;
}

export function rasterizeSvg(svg, width, height = width) {
  return new Promise((resolve, reject) => {
    const child = spawn(
      "rsvg-convert",
      ["-w", String(width), "-h", String(height)],
      {
        stdio: ["pipe", "pipe", "pipe"],
      },
    );
    const out = [];
    let err = "";
    child.stdout.on("data", (d) => out.push(d));
    child.stderr.on("data", (d) => (err += d));
    child.on("error", reject);
    child.on("close", (code) =>
      code === 0
        ? resolve(Buffer.concat(out))
        : reject(new Error(err.trim() || `rsvg-convert exit ${code}`)),
    );
    child.stdin.end(svg);
  });
}
