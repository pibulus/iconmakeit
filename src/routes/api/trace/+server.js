// =============================================================================
// POST /api/trace — turn an uploaded PNG into a mascot.
// =============================================================================
//
// Accepts a multipart/form-data upload:
//   png   (File, required)  the silhouette PNG the user drew/dropped
//   grad  (string, opt)     gradient stops, e.g. "#fcd9a8,#e8b9c8@0.5,#bca7e0"
//   ink   (string, opt)     linework / eye colour, default #1a1730
//   name  (string, opt)     basename for the generated files, default "icon"
//
// We write the PNG to a temp file, shell out to tools/make-icon.sh (which traces
// the silhouette, pastes the canonical eyes, applies the gradient), then read
// back the two SVGs it generates and hand them to the client:
//   { contractSvg, renderSvg }
//
// The machine already exists — this endpoint is a thin, robust wrapper.
// =============================================================================

import { json } from "@sveltejs/kit";
import { spawn } from "node:child_process";
import { mkdtemp, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  checkRateLimit,
  getClientIp,
  isAllowedOrigin,
} from "$lib/server/perimeter.js";

// Resolve the tools/ dir robustly.
//   dev:  this file is <repo>/src/routes/api/trace/+server.js
//   prod: adapter-node bundles into build/, so import.meta.url no longer maps
//         back to the source tree — fall back to ICONMAKEIT_TOOLS env, then cwd.
function resolveMakeIcon() {
  const candidates = [];
  if (process.env.ICONMAKEIT_TOOLS) {
    candidates.push(path.join(process.env.ICONMAKEIT_TOOLS, "make-icon.sh"));
  }
  const here = path.dirname(fileURLToPath(import.meta.url));
  candidates.push(path.resolve(here, "../../../../tools/make-icon.sh"));
  candidates.push(path.resolve(process.cwd(), "tools/make-icon.sh"));
  candidates.push(path.resolve(process.cwd(), "../tools/make-icon.sh"));
  return (
    candidates.find((p) => existsSync(p)) || candidates[candidates.length - 1]
  );
}
const MAKE_ICON = resolveMakeIcon();

const HEX = /^#[0-9a-fA-F]{3,8}$/;
// gradient stop: "#hex" or "#hex@0.5"
const STOP = /^#[0-9a-fA-F]{3,8}(@(0|1|0?\.\d+))?$/;

// Keep names filesystem-safe and predictable (no traversal, no spaces).
function safeName(raw) {
  const cleaned = String(raw || "")
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return cleaned || "icon";
}

// Validate / normalise a gradient string. Returns undefined if absent/empty so
// make-icon.sh falls back to its sane default.
function safeGrad(raw) {
  const s = String(raw || "").trim();
  if (!s) return undefined;
  const stops = s
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  if (!stops.length || stops.length > 8) return null; // null = invalid
  if (!stops.every((p) => STOP.test(p))) return null;
  return stops.join(",");
}

// Run a command, collecting stdout/stderr. Rejects on non-zero exit or spawn err.
function run(cmd, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    let err = "";
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (err += d));
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve({ out, err });
      else reject(new Error(err.trim() || out.trim() || `exit ${code}`));
    });
  });
}

export async function POST(event) {
  const { request } = event;
  if (!isAllowedOrigin(request)) {
    return json({ error: "forbidden origin" }, { status: 403 });
  }
  if (!checkRateLimit(`trace:${getClientIp(event)}`, 10, 60_000)) {
    return json({ error: "rate limited" }, { status: 429 });
  }
  const cl = Number(request.headers.get("content-length") || 0);
  if (cl > 14 * 1024 * 1024) {
    return json({ error: "file too large (max 12MB)" }, { status: 413 });
  }
  let form;
  try {
    form = await request.formData();
  } catch {
    return json({ error: "expected multipart/form-data" }, { status: 400 });
  }

  const file = form.get("png");
  if (
    !file ||
    typeof file === "string" ||
    typeof file.arrayBuffer !== "function"
  ) {
    return json({ error: "missing PNG upload (field 'png')" }, { status: 400 });
  }
  if (file.size === 0) {
    return json({ error: "uploaded file is empty" }, { status: 400 });
  }
  if (file.size > 12 * 1024 * 1024) {
    return json({ error: "file too large (max 12MB)" }, { status: 413 });
  }

  const name = safeName(form.get("name"));

  const grad = safeGrad(form.get("grad"));
  if (grad === null) {
    return json(
      { error: "invalid gradient (use '#hex' or '#hex@0.5' stops)" },
      { status: 400 },
    );
  }

  let ink = String(form.get("ink") || "").trim();
  if (ink && !HEX.test(ink)) {
    return json({ error: "invalid ink colour (use a #hex)" }, { status: 400 });
  }

  let dir;
  try {
    dir = await mkdtemp(path.join(tmpdir(), "iconmakeit-"));
    const srcPng = path.join(dir, "src.png");
    const buf = Buffer.from(await file.arrayBuffer());
    await writeFile(srcPng, buf);

    const args = [MAKE_ICON, srcPng, "--name", name, "--out", dir];
    if (grad) args.push("--grad", grad);
    if (ink) args.push("--ink", ink);

    // make-icon.sh has a shebang + is executable; invoke via bash to be safe
    // across environments (Pi + dev) regardless of exec bit / PATH.
    await run("bash", args);

    const [contractSvg, renderSvg] = await Promise.all([
      readFile(path.join(dir, `${name}.svg`), "utf8"),
      readFile(path.join(dir, `${name}.render.svg`), "utf8"),
    ]);

    return json({ contractSvg, renderSvg, name });
  } catch (e) {
    console.error("[iconmakeit/trace]", e?.message || e);
    return json({ error: "trace failed" }, { status: 500 });
  } finally {
    if (dir) await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}
