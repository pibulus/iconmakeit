// ===================================================================
// server/resvg.js — portable WASM SVG→PNG rasterizer with bundled
// OFL Inter-Black font (works identically on Vite, adapter-node, & Netlify).
// ===================================================================

import { read } from "$app/server";
import { Resvg, initWasm } from "@resvg/resvg-wasm";
import wasmAsset from "@resvg/resvg-wasm/index_bg.wasm?url";
import interFontAsset from "$lib/server/fonts/Inter-Black.ttf?url";

let readyPromise = null;
let fontBytes = null;

async function ensureReady() {
  if (!readyPromise) {
    readyPromise = (async () => {
      const [wasmBuf, fontBuf] = await Promise.all([
        read(wasmAsset).arrayBuffer(),
        read(interFontAsset).arrayBuffer(),
      ]);
      fontBytes = new Uint8Array(fontBuf);
      await initWasm(wasmBuf);
    })().catch((err) => {
      readyPromise = null;
      throw err;
    });
  }
  await readyPromise;
}

/** Rasterize any safe SVG string to a PNG Buffer using @resvg/resvg-wasm. */
export async function rasterizeSvg(svg, width) {
  await ensureReady();
  const resvg = new Resvg(String(svg || ""), {
    fitTo: { mode: "width", value: Number(width) || 192 },
    font: {
      fontBuffers: fontBytes ? [fontBytes] : [],
      loadSystemFonts: false,
      defaultFontFamily: "Inter",
      sansSerifFamily: "Inter",
    },
  });
  try {
    const rendered = resvg.render();
    try {
      return Buffer.from(rendered.asPng());
    } finally {
      rendered.free();
    }
  } finally {
    resvg.free();
  }
}
