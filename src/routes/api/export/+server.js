// =============================================================================
// POST /api/export — render a mascot SVG into a full PWA icon set, zipped.
// =============================================================================
//
// Accepts JSON or multipart/form-data:
//   renderSvg    (string, required)  the standalone gradient render SVG
//                                    (from /api/trace's renderSvg)
//   contractSvg  (string, opt)       the family-contract library SVG (bundled
//                                    in the zip as <name>.svg for re-import)
//   name         (string, opt)       basename, default "mascot"
//
// Pipeline (server has rsvg-convert + magick + zip — the Pi):
//   renderSvg --(rsvg-convert -w S -h S)--> PNG  for every target size.
//   The maskable variant gets an 80%-safe-zone composite via magick.
//   Everything is zipped (via `zip` from a temp dir) and streamed back.
//
// Size list mirrors riffrap's export:
//   favicon 16/32, PWA 72/96/128/144/152/192/384/512,
//   maskable 512 (safe-zone), apple-touch 180.
// =============================================================================

import { error } from "@sveltejs/kit";
import { spawn } from "node:child_process";
import { mkdtemp, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

// --- the icon set -----------------------------------------------------------
// PWA sizes from riffrap (ICON_SIZES) + favicons + apple-touch.
const PWA_SIZES = [72, 96, 128, 144, 152, 192, 384, 512];
const FAVICON_SIZES = [16, 32];

function plan(name) {
  const jobs = [];
  for (const s of FAVICON_SIZES)
    jobs.push({ file: `favicon-${s}x${s}.png`, size: s });
  for (const s of PWA_SIZES)
    jobs.push({ file: `${name}-${s}x${s}.png`, size: s });
  jobs.push({ file: "apple-touch-icon.png", size: 180 });
  // maskable is special-cased (safe zone), handled separately
  return jobs;
}

function safeName(raw) {
  const cleaned = String(raw || "")
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return cleaned || "mascot";
}

// run a command (no shell), reject on non-zero / spawn error.
function run(cmd, args, opts = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, {
      stdio: ["ignore", "pipe", "pipe"],
      ...opts,
    });
    let err = "";
    child.stderr.on("data", (d) => (err += d));
    child.on("error", reject);
    child.on("close", (code) =>
      code === 0
        ? resolve()
        : reject(new Error(err.trim() || `${cmd} exit ${code}`)),
    );
  });
}

// rsvg-convert reads the SVG from stdin, writes a PNG of size×size to `out`.
function rasterize(svg, size, out) {
  return new Promise((resolve, reject) => {
    const child = spawn(
      "rsvg-convert",
      ["-w", String(size), "-h", String(size), "-o", out],
      {
        stdio: ["pipe", "ignore", "pipe"],
      },
    );
    let err = "";
    child.stderr.on("data", (d) => (err += d));
    child.on("error", reject);
    child.on("close", (code) =>
      code === 0
        ? resolve()
        : reject(new Error(err.trim() || `rsvg-convert exit ${code}`)),
    );
    child.stdin.write(svg);
    child.stdin.end();
  });
}

async function readBody(request) {
  const ct = request.headers.get("content-type") || "";
  if (ct.includes("application/json")) {
    const b = await request.json();
    return { renderSvg: b.renderSvg, contractSvg: b.contractSvg, name: b.name };
  }
  const form = await request.formData();
  return {
    renderSvg: form.get("renderSvg"),
    contractSvg: form.get("contractSvg"),
    name: form.get("name"),
  };
}

export async function POST({ request }) {
  let body;
  try {
    body = await readBody(request);
  } catch {
    throw error(400, "send JSON or form-data with a renderSvg");
  }

  const renderSvg = String(body.renderSvg || "");
  if (!renderSvg.includes("<svg")) {
    throw error(400, "missing or invalid renderSvg");
  }
  const contractSvg = body.contractSvg ? String(body.contractSvg) : "";
  const name = safeName(body.name);

  let dir;
  try {
    dir = await mkdtemp(path.join(tmpdir(), "iconmakeit-export-"));
    const members = []; // basenames to put in the zip, kept flat

    // 1. rasterize every flat size in parallel.
    const jobs = plan(name);
    await Promise.all(
      jobs.map((j) => rasterize(renderSvg, j.size, path.join(dir, j.file))),
    );
    for (const j of jobs) members.push(j.file);

    // 2. maskable 512: render at 80% then composite onto a 512 transparent
    //    canvas (Android safe zone), matching riffrap's maskable approach.
    const inner = Math.round(512 * 0.8); // 410
    const innerPng = path.join(dir, "_maskable-inner.png"); // temp, not zipped
    const maskableFile = `${name}-maskable-512x512.png`;
    await rasterize(renderSvg, inner, innerPng);
    await run("magick", [
      "-size",
      "512x512",
      "xc:none",
      innerPng,
      "-gravity",
      "center",
      "-composite",
      path.join(dir, maskableFile),
    ]);
    await rm(innerPng, { force: true }).catch(() => {});
    members.push(maskableFile);

    // 3. drop the contract SVG in too (re-importable family-contract library).
    if (contractSvg) {
      const contractFile = `${name}.svg`;
      await writeFile(path.join(dir, contractFile), contractSvg, "utf8");
      members.push(contractFile);
    }

    // 4. zip the members by basename, cwd=dir, -j to keep the archive flat.
    //    (Passing explicit basenames avoids glob/`.` expansion gotchas.)
    const zipPath = path.join(tmpdir(), `iconmakeit-${name}-${Date.now()}.zip`);
    await run("zip", ["-q", "-j", zipPath, ...members], { cwd: dir });

    const zipBuf = await readFile(zipPath);
    await rm(zipPath, { force: true }).catch(() => {});

    return new Response(zipBuf, {
      status: 200,
      headers: {
        "content-type": "application/zip",
        "content-disposition": `attachment; filename="${name}-icons.zip"`,
        "content-length": String(zipBuf.length),
        "cache-control": "no-store",
      },
    });
  } catch (e) {
    throw error(500, `export failed: ${String(e?.message || e)}`);
  } finally {
    if (dir) await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}
