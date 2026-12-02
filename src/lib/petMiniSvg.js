// ===================================================================
// petMiniSvg.js — browser-safe transparent SVG renderer for secondary
// critters (Visitor companions on /pet/[id] + Chao Garden meadow).
// Zero Node imports; uses unique per-instance gradient IDs to avoid collisions.
// ===================================================================

import { buildShapeContract, shapeBBox } from "$lib/shapeEngine.js";
import { contractToRender } from "$lib/export.js";
import {
  accessoryFitTransform,
  REFERENCE_ANCHORS,
} from "$lib/components/mascot/anchors.js";
import { getAccessory } from "$lib/components/mascot/accessories.js";
import { iconThemes } from "$lib/mascotThemes.js";
import ghostSvgRaw from "$lib/components/mascot/art/ghost.svg?raw";

const INK = "#1e1714";

function ghostTransparentSvg(stops, opts = {}) {
  const dOf = (id) => {
    const m = ghostSvgRaw.match(
      new RegExp(`id="${id}"[^>]*?\\bd="([^"]*)"`, "s"),
    );
    return m ? m[1] : "";
  };
  const stopEls = (stops || ["#c98bff", "#7fd6ff"])
    .map((s, i, a) => {
      const [color, off] = String(s).split("@");
      const offset = off !== undefined ? +off : i / Math.max(1, a.length - 1);
      return `<stop offset="${offset}" stop-color="${color}"/>`;
    })
    .join("");
  let accLayer = "";
  const worn = (opts.accessories || []).filter((n) => n && n !== "none");
  if (worn.length) {
    const inner = worn
      .map((n) => {
        const a = getAccessory(n);
        if (!a.svg) return "";
        const fit = accessoryFitTransform(REFERENCE_ANCHORS, a.anchor);
        return fit ? `<g transform="${fit}">${a.svg}</g>` : `<g>${a.svg}</g>`;
      })
      .join("");
    const pl = opts.placement || {};
    const s = pl.accessoryScale ?? 1;
    const x = pl.accessoryX ?? 0;
    const y = pl.accessoryY ?? 0;
    const r = pl.accessoryRotate ?? 0;
    accLayer = `<g transform="translate(${x} ${y}) translate(512 512) rotate(${r}) scale(${s}) translate(-512 -512)">${inner}</g>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">
    <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">${stopEls}</linearGradient></defs>
    <path d="${dOf("mascot-background")}" fill="url(#g)"/>
    <path d="${dOf("mascot-body-path")}" fill="${INK}"/>
    <path d="${dOf("mascot-eye-left-path")}" fill="${INK}"/>
    <path d="${dOf("mascot-eye-right-path")}" fill="${INK}"/>
    ${accLayer}
  </svg>`;
}

/**
 * Render any decoded pet config into an inline, transparent-background SVG
 * string safe to embed multiple times on the same DOM document.
 */
export function petTransparentSvg(cfg, uid = "p0") {
  if (!cfg) return "";
  const t = iconThemes[cfg.theme] || iconThemes.purple;
  const stops = cfg.customGradient
    ? cfg.customGradient.split(",")
    : [t.start, `${t.mid2}@0.5`, t.end];

  let raw;
  if (cfg.shape?.kind === "ghost") {
    raw = ghostTransparentSvg(stops, {
      accessories: cfg.accessories,
      placement: cfg.placement,
    });
  } else {
    const contractSvg = buildShapeContract(cfg.shape);
    raw = contractToRender(contractSvg, stops, {
      ink: INK,
      accessories: cfg.accessories,
      placement: cfg.placement,
      anchors: shapeBBox(cfg.shape)
        ? {
            ...REFERENCE_ANCHORS,
            scale: Math.max(
              0.7,
              Math.min(
                1.25,
                (shapeBBox(cfg.shape).maxX - shapeBBox(cfg.shape).minX) / 740,
              ),
            ),
          }
        : REFERENCE_ANCHORS,
    });
  }

  const safeUid = String(uid).replace(/[^a-zA-Z0-9_-]/g, "");
  return raw
    .replace(/^<\?xml[^>]*>\s*/i, "")
    .replace(/<rect width="1024" height="1024" fill="[^"]*"\s*\/>/i, "")
    .replace(/viewBox="0 0 1024 1024"/i, 'viewBox="-40 -140 1104 1164"')
    .replace(/<svg\b/i, '<svg width="100%" height="100%" overflow="visible"')
    .replace(/\bid="g"/g, `id="petg-${safeUid}"`)
    .replace(/url\(#g\)/g, `url(#petg-${safeUid})`);
}
