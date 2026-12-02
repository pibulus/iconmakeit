// ===================================================================
// qrSigil.js — zero-network local SVG QR sigils in Soft Neo Toybrut ink.
// ===================================================================

import qrcode from "qrcode-generator";

/**
 * Render a local SVG QR code data URI for a pet link so URLs never leave
 * the device via third-party QR image servers.
 */
export function makeQrDataUrl(text) {
  if (!text) return "";
  try {
    const qr = qrcode(0, "M");
    qr.addData(String(text));
    qr.make();

    const count = qr.getModuleCount();
    const pad = 2;
    const size = count + pad * 2;
    const rects = [];
    for (let r = 0; r < count; r++) {
      for (let c = 0; c < count; c++) {
        if (qr.isDark(r, c)) {
          rects.push(
            `<rect x="${c + pad}" y="${r + pad}" width="0.92" height="0.92" rx="0.22"/>`,
          );
        }
      }
    }

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="200" height="200" shape-rendering="geometricPrecision"><rect width="${size}" height="${size}" fill="#fff9ee"/><g fill="#2b2440">${rects.join("")}</g></svg>`;
    return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
  } catch {
    return "";
  }
}
