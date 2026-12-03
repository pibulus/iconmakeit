// ===================================================================
// /pet/<id>/og-image.png — live 1200x630 Toybrut share card per pet.
// ===================================================================

import { error } from "@sveltejs/kit";
import { decodePetConfig } from "$lib/petCodec.js";
import { petCardOgSvg } from "$lib/petRenderSvg.js";
import { rasterizeSvg } from "$lib/server/resvg.js";
import { checkRateLimit, getClientIp } from "$lib/server/perimeter.js";

export const GET = async (event) => {
  const { params } = event;
  if (!checkRateLimit(`pet-og:${getClientIp(event)}`, 30, 60_000)) {
    throw error(429, "rate limited");
  }
  if (!params.id || params.id.length > 2048) {
    throw error(404, "no such pet");
  }
  const cfg = decodePetConfig(params.id);
  if (!cfg) throw error(404, "no such pet");

  try {
    const png = await rasterizeSvg(petCardOgSvg(cfg), 1200);
    return new Response(png, {
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch (err) {
    console.error("[pet-render] og error:", err?.message || err);
    throw error(500, "og card render failed");
  }
};
