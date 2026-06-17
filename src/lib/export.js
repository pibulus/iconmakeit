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
