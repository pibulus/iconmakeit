// ===================================================================
// qrSigil.js — zero-network scannable local SVG QR sigils.
// ===================================================================

import qrcode from "qrcode-generator";

/**
 * Render a local SVG QR code data URI with a standard 4-module quiet zone
 * and solid 1:1 dark modules so phone cameras and jsQR decode reliably.
 */
export function makeQrDataUrl(text) {
  if (!text) return "";
  try {
    const qr = qrcode(0, "M");
    qr.addData(String(text));
    qr.make();

    const count = qr.getModuleCount();
    const pad = 4;
    const size = count + pad * 2;
    const rects = [];
    for (let r = 0; r < count; r++) {
      for (let c = 0; c < count; c++) {
        if (qr.isDark(r, c)) {
          rects.push(
            `<rect x="${c + pad}" y="${r + pad}" width="1.02" height="1.02"/>`,
          );
        }
      }
    }

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="240" height="240" shape-rendering="crispEdges"><rect width="${size}" height="${size}" fill="#fff9ee"/><g fill="#2b2440">${rects.join("")}</g></svg>`;
    return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
  } catch {
    return "";
  }
}
