// ===================================================================
// /pet/<id>/icon-<size>.png — the pet's home-screen icon, rendered live.
// ===================================================================

import { error } from "@sveltejs/kit";
import { decodePetConfig } from "$lib/petCodec.js";
import { petSvgForConfig } from "$lib/petRenderSvg.js";
import { rasterizeSvg } from "$lib/server/resvg.js";
import { checkRateLimit, getClientIp } from "$lib/server/perimeter.js";

const SIZES = new Set(["180", "192", "512"]);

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

  try {
    const png = await rasterizeSvg(petSvgForConfig(cfg), params.size);
    return new Response(png, {
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch (err) {
    console.error("[pet-render] icon error:", err?.message || err);
    throw error(500, "icon render failed");
  }
};
