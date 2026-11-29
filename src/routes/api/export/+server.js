// =============================================================================
// POST /api/export — render a mascot SVG into a full PWA icon set, zipped.
// Hardened perimeter (2026-11-30): origin gate, rate limit, body cap, SVG
// safety validation, bounded concurrency, and generic error responses.
// =============================================================================

import { error } from "@sveltejs/kit";
import { spawn } from "node:child_process";
import { mkdtemp, writeFile, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  checkRateLimit,
  getClientIp,
  isAllowedOrigin,
  isSafeSvg,
} from "$lib/server/perimeter.js";

const PWA_SIZES = [72, 96, 128, 144, 152, 192, 384, 512];
const FAVICON_SIZES = [16, 32];
const MAX_BODY_BYTES = 1_048_576;

function plan(name) {
  const jobs = [];
  for (const s of FAVICON_SIZES)
    jobs.push({ file: `favicon-${s}x${s}.png`, size: s });
  for (const s of PWA_SIZES)
    jobs.push({ file: `${name}-${s}x${s}.png`, size: s });
  jobs.push({ file: "apple-touch-icon.png", size: 180 });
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

function rasterize(svg, size, out) {
  return new Promise((resolve, reject) => {
    const child = spawn(
      "rsvg-convert",
      ["-w", String(size), "-h", String(size), "-o", out],
      { stdio: ["pipe", "ignore", "pipe"] },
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
  const cl = Number(request.headers.get("content-length") || 0);
  if (cl > MAX_BODY_BYTES) throw error(413, "payload too large");
  const ct = request.headers.get("content-type") || "";
  if (ct.includes("application/json")) {
    const text = await request.text();
    if (text.length > MAX_BODY_BYTES) throw error(413, "payload too large");
    const b = JSON.parse(text);
    return { renderSvg: b.renderSvg, contractSvg: b.contractSvg, name: b.name };
  }
  const form = await request.formData();
  return {
    renderSvg: form.get("renderSvg"),
    contractSvg: form.get("contractSvg"),
    name: form.get("name"),
  };
}

export async function POST(event) {
  const { request } = event;
  if (!isAllowedOrigin(request)) {
    throw error(403, "forbidden origin");
  }
  if (!checkRateLimit(`export:${getClientIp(event)}`, 10, 60_000)) {
    throw error(429, "rate limited");
  }

  let body;
  try {
    body = await readBody(request);
  } catch (e) {
    if (e?.status) throw e;
    throw error(400, "send JSON or form-data with a renderSvg");
  }

  const renderSvg = String(body.renderSvg || "");
  if (!isSafeSvg(renderSvg)) {
    throw error(400, "missing or invalid renderSvg");
  }
  const contractSvg = body.contractSvg ? String(body.contractSvg) : "";
  if (contractSvg && !isSafeSvg(contractSvg)) {
    throw error(400, "invalid contractSvg");
  }
  const name = safeName(body.name);

  let dir;
  try {
    dir = await mkdtemp(path.join(tmpdir(), "iconmakeit-export-"));
    const members = [];

    // Rasterize in bounded batches of 3 to avoid CPU/fork storms.
    const jobs = plan(name);
    for (let i = 0; i < jobs.length; i += 3) {
      const batch = jobs.slice(i, i + 3);
      await Promise.all(
        batch.map((j) => rasterize(renderSvg, j.size, path.join(dir, j.file))),
      );
      for (const j of batch) members.push(j.file);
    }

    const inner = Math.round(512 * 0.8);
    const innerPng = path.join(dir, "_maskable-inner.png");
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

    if (contractSvg) {
      const contractFile = `${name}.svg`;
      await writeFile(path.join(dir, contractFile), contractSvg, "utf8");
      members.push(contractFile);
    }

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
    console.error("[iconmakeit/export]", e?.message || e);
    throw error(500, "export failed");
  } finally {
    if (dir) await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}
