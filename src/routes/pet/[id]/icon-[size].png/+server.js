// ===================================================================
// /pet/<id>/icon-<size>.png — the pet's home-screen icon, rendered live.
// ===================================================================
//
// Rebuilds the pet from its URL config (shape contract → render SVG with the
// worn accessories baked in) and rasterizes with rsvg-convert — the same tool
// /api/export already relies on. Icons are immutable per-id, so cache hard.
//
// buttonspa gotcha honoured: manifest icons must be REAL PNGs (foreignObject
// SVG data-URIs silently fail on home screens).

import { error } from "@sveltejs/kit";
import { spawn } from "node:child_process";
import { decodePetConfig } from "$lib/petCodec.js";
import { buildShapeContract, shapeBBox } from "$lib/shapeEngine.js";
import { contractToRender } from "$lib/export.js";
import { autoAnchors } from "$lib/components/mascot/anchors.js";
import { iconThemes } from "$lib/mascotThemes.js";
import { checkRateLimit, getClientIp } from "$lib/server/perimeter.js";

const SIZES = new Set(["180", "192", "512"]);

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

  const contractSvg = buildShapeContract(cfg.shape);
  const anchors = autoAnchors(shapeBBox(cfg.shape));
  const t = iconThemes[cfg.theme] || iconThemes.purple;
  const stops = cfg.customGradient
    ? cfg.customGradient.split(",")
    : [t.start, `${t.mid2}@0.5`, t.end];

  const renderSvg = contractToRender(contractSvg, stops, {
    accessories: cfg.accessories,
    anchors,
    placement: cfg.placement,
  });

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
