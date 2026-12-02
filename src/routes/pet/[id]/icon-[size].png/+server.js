// ===================================================================
// /pet/<id>/icon-<size>.png — the pet's home-screen icon, rendered live.
// ===================================================================

import { error } from "@sveltejs/kit";
import { spawn } from "node:child_process";
import { decodePetConfig } from "$lib/petCodec.js";
import { buildShapeContract, shapeBBox } from "$lib/shapeEngine.js";
import { contractToRender } from "$lib/export.js";
import {
  autoAnchors,
  accessoryFitTransform,
  REFERENCE_ANCHORS,
} from "$lib/components/mascot/anchors.js";
import { getAccessory } from "$lib/components/mascot/accessories.js";
import { iconThemes } from "$lib/mascotThemes.js";
import { checkRateLimit, getClientIp } from "$lib/server/perimeter.js";
import ghostSvgRaw from "$lib/components/mascot/art/ghost.svg?raw";

const SIZES = new Set(["180", "192", "512"]);

function ghostToRender(stops, opts = {}) {
  const ink = "#1a1730";
  const cream = "#f4f1e4";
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
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">
  <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">${stopEls}</linearGradient></defs>
  <rect width="1024" height="1024" fill="${cream}"/>
  <path d="${dOf("mascot-background")}" fill="url(#g)"/>
  <path d="${dOf("mascot-body-path")}" fill="${ink}"/>
  <path d="${dOf("mascot-eye-left-path")}" fill="${ink}"/>
  <path d="${dOf("mascot-eye-right-path")}" fill="${ink}"/>
  ${accLayer}
</svg>`;
}

function rasterize(svg, size) {
  return new Promise((resolve, reject) => {
    const child = spawn(
      "rsvg-convert",
      ["-w", String(size), "-h", String(size)],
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

export const GET = async (event) => {
  const { params } = event;
  if (!checkRateLimit(`pet-icon:${getClientIp(event)}`, 30, 60_000)) {
    throw error(429, "rate limited");
  }
  if (!SIZES.has(params.size) || !params.id || params.id.length > 2048) {
    throw error(404, "no such icon");
  }
  const cfg = decodePetConfig(params.id);
  if (!cfg) throw error(404, "no such pet");

  const t = iconThemes[cfg.theme] || iconThemes.purple;
  const stops = cfg.customGradient
    ? cfg.customGradient.split(",")
    : [t.start, `${t.mid2}@0.5`, t.end];

  let renderSvg;
  if (cfg.shape.kind === "ghost") {
    renderSvg = ghostToRender(stops, {
      accessories: cfg.accessories,
      placement: cfg.placement,
    });
  } else {
    const contractSvg = buildShapeContract(cfg.shape);
    const anchors = autoAnchors(shapeBBox(cfg.shape));
    renderSvg = contractToRender(contractSvg, stops, {
      accessories: cfg.accessories,
      anchors,
      placement: cfg.placement,
    });
  }

  try {
    const png = await rasterize(renderSvg, params.size);
    return new Response(png, {
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch {
    throw error(500, "icon render failed");
  }
};
