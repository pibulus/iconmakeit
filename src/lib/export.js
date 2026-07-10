// ===================================================================
// export.js — client-side export actions for the iconmakeit playground
// ===================================================================
//
// Small, dependency-free, browser-safe helpers the playground wires to its
// Export panel. These operate on plain strings produced upstream (the
// family-contract SVG + the gradient render SVG). They do NOT trace or assemble
// anything — that is the CLI's job (tools/make-icon.sh, the primary internal
// path). The webapp is the cute, shareable face on top.
//
// Every function guards on `typeof window` so importing this module is safe in
// SSR / during prerender; the actions only do work in the browser.

const IS_BROWSER =
  typeof window !== "undefined" && typeof document !== "undefined";

import { getAccessory } from "$lib/components/mascot/accessories.js";
import { accessoryFitTransform } from "$lib/components/mascot/anchors.js";

/**
 * Bake a gradient into a family-contract SVG to make a standalone render SVG
 * (cream bg → gradient silhouette → tinted detail → navy body → eyes → worn
 * accessories). Used when there's no server render — i.e. shape templates, or
 * a traced icon whose gradient was changed in the UI — so they're exportable
 * too. Accessories bake with the same two-layer transform the live Mascot
 * uses (per-accessory anchor fit inside the user's group fine-tune), so the
 * downloaded icon wears exactly what the stage shows.
 *
 * @param {string} contractSvg  the hidden family-contract SVG string
 * @param {string[]} stops      gradient stops, e.g. ['#a','#b@0.5','#c']
 * @param {object} opts { ink, cream,
 *                        accessories: string[] (worn accessory names),
 *                        anchors: autoAnchors() output or null,
 *                        placement: {accessoryScale, accessoryX, accessoryY, accessoryRotate} }
 * @returns {string} a standalone 1024² render SVG
 */
export function contractToRender(contractSvg, stops, opts = {}) {
  const ink = opts.ink || "#1a1730";
  const cream = opts.cream || "#f4f1e4";
  const grab = (id) => {
    const m = contractSvg.match(
      new RegExp(`<(?:path|g)[^>]*id="${id}"[\\s\\S]*?(?:/>|</g>)`, ""),
    );
    return m ? m[0] : "";
  };
  const dOf = (id) => {
    const m = contractSvg.match(
      new RegExp(`id="${id}"[^>]*?\\bd="([^"]*)"`, "s"),
    );
    return m ? m[1] : "";
  };
  const bg = dOf("mascot-background");
  const stopEls = (stops || ["#c98bff", "#7fd6ff"])
    .map((s, i, a) => {
      const [color, off] = String(s).split("@");
      const offset = off !== undefined ? +off : i / Math.max(1, a.length - 1);
      return `<stop offset="${offset}" stop-color="${color}"/>`;
    })
    .join("");
  // body + eyes: reuse the contract's own nodes so detail/bevel ride along.
  // Force fill="none" on the body so its STROKE shows over the gradient bg —
  // a missing/black fill would cover the gradient (invisible-icon bug).
  let body = grab("mascot-body-path");
  body = /\bfill="[^"]*"/.test(body)
    ? body.replace(/\bfill="[^"]*"/, 'fill="none"')
    : body.replace(/<path/, '<path fill="none"');
  const eyeL = `<path d="${dOf("mascot-eye-left-path")}" fill="${ink}"/>`;
  const eyeR = `<path d="${dOf("mascot-eye-right-path")}" fill="${ink}"/>`;

  // Worn accessories — same transform stack as the live Mascot render.
  let accLayer = "";
  const worn = (opts.accessories || []).filter((n) => n && n !== "none");
  if (worn.length) {
    const inner = worn
      .map((n) => {
        const a = getAccessory(n);
        if (!a.svg) return "";
        const fit = accessoryFitTransform(opts.anchors || null, a.anchor);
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
  <path d="${bg}" fill="url(#g)"/>
  ${body}
  ${eyeL}
  ${eyeR}
  ${accLayer}
</svg>`;
}

/** Slugify a name into something safe for a filename (no extension). */
function safeName(name, fallback = "mascot") {
  const slug = String(name || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || fallback;
}

/** Click a transient <a download> to save a Blob, then revoke its URL. */
function triggerBlobDownload(blob, filename) {
  if (!IS_BROWSER) return false;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Give the browser a tick to start the download before revoking.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}

// ───────────────────────────────────────────────────────────────────────────
// 1. Copy the family-contract SVG string to the clipboard.
//    Returns a Promise<boolean> — true if the copy succeeded.
// ───────────────────────────────────────────────────────────────────────────
export async function copyContractSvg(svg) {
  if (!IS_BROWSER || !svg) return false;

  // Preferred path: the async Clipboard API (needs a secure context).
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(svg);
      return true;
    } catch {
      // fall through to the legacy path below
    }
  }

  // Legacy fallback: hidden textarea + execCommand('copy').
  try {
    const ta = document.createElement("textarea");
    ta.value = svg;
    ta.setAttribute("readonly", "");
    ta.style.position = "absolute";
    ta.style.left = "-9999px";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

// ───────────────────────────────────────────────────────────────────────────
// 2. Trigger a .svg file download of the family-contract SVG string.
//    Returns true if the download was kicked off.
// ───────────────────────────────────────────────────────────────────────────
export function downloadSvg(svg, name = "mascot") {
  if (!IS_BROWSER || !svg) return false;
  const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
  return triggerBlobDownload(blob, `${safeName(name)}.svg`);
}

// ───────────────────────────────────────────────────────────────────────────
// 3. POST the render SVG to /api/export and download the returned icon-set zip.
//    The server (adapter-node on the Pi) rasterizes via rsvg-convert/magick and
//    bundles PNGs + the SVG into a zip. Returns a Promise<boolean>.
// ───────────────────────────────────────────────────────────────────────────
export async function downloadIconSet(renderSvg, name = "mascot") {
  if (!IS_BROWSER || !renderSvg) return false;

  const slug = safeName(name);
  const res = await fetch("/api/export", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ svg: renderSvg, name: slug }),
  });

  if (!res.ok) {
    let detail = "";
    try {
      detail = (await res.text()).slice(0, 300);
    } catch {
      /* ignore */
    }
    throw new Error(
      `export failed (${res.status})${detail ? `: ${detail}` : ""}`,
    );
  }

  const blob = await res.blob();
  return triggerBlobDownload(blob, `${slug}-iconset.zip`);
}

// ───────────────────────────────────────────────────────────────────────────
// 4. Build a ready-to-paste component snippet + a one-line install note.
//    Pure string work — safe anywhere.
// ───────────────────────────────────────────────────────────────────────────
export function componentSnippet(character = "ghost", theme = "purple") {
  const char = safeName(character, "ghost");
  const thm = safeName(theme, "purple");

  const snippet = `<Mascot character="${char}" theme="${thm}" />`;
  const install =
    'Copy src/lib/components/mascot/ into your SvelteKit app, register your palettes with defineMascotThemes(iconThemes), then import { Mascot } from "$lib/components/mascot".';

  return { snippet, install };
}
