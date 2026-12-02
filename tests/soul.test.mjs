import { registerHooks } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "node:test";
import assert from "node:assert/strict";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

// Resolve SvelteKit's $lib/ alias for standalone Node unit tests
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("$lib/")) {
      const rel = specifier.slice("$lib/".length);
      const targetUrl = pathToFileURL(
        path.join(rootDir, "src", "lib", rel),
      ).href;
      return nextResolve(targetUrl, context);
    }
    return nextResolve(specifier, context);
  },
});

// Minimal localStorage shim so browser soul modules work cleanly in Node
const memStorage = new Map();
globalThis.localStorage = {
  getItem: (k) => (memStorage.has(k) ? memStorage.get(k) : null),
  setItem: (k, v) => {
    memStorage.set(k, String(v));
  },
  removeItem: (k) => {
    memStorage.delete(k);
  },
  clear: () => memStorage.clear(),
};

const { parseSay } = await import("../src/lib/soul/voice.js");
const { encodePetConfig, decodePetConfig } =
  await import("../src/lib/petCodec.js");
const { setSoulScope, getSoulScope, scopedKey, onScopeChange } =
  await import("../src/lib/soul/storageScope.js");
const { SNACKS, GREMLIN_NAMES } = await import("../src/lib/soul/snacks.js");

test("parseSay handles THINK:/SAY:, <think>, stage directions, and clamping", () => {
  assert.equal(
    parseSay(
      "THINK: wizard hat + rain!\nSAY: BY MY BEARD THE PUDDLES ARE SHINY!!",
    ),
    "BY MY BEARD THE PUDDLES ARE SHINY!!",
  );
  assert.equal(
    parseSay(
      '<think>internal reasoning</think>\nSAY: "gloop *bounces* hello!!"',
    ),
    "gloop hello!!",
  );
  assert.equal(parseSay("<think>unclosed reasoning that ran out"), "");
  assert.equal(
    parseSay("THINK: cut off mid thought before reaching answer"),
    "",
  );
  assert.equal(
    parseSay("(tilts hat) **Gremlin:** *waves* 'oh hi!!'"),
    "oh hi!!",
  );
  assert.equal(parseSay('Pet: "snacks NOW!!"'), "snacks NOW!!");

  const long = "hello ".repeat(35).trim();
  const clamped = parseSay(`SAY: ${long}`);
  assert.ok(clamped.length <= 140);
  assert.ok(!clamped.endsWith(" "));
});

test("petCodec round-trips generated shapes, ghost, custom names, and clamps bad inputs", () => {
  const id = encodePetConfig(
    {
      shape: {
        base: "star",
        kind: "star",
        roundness: 0.4,
        squish: 0.6,
        wonk: 0.85,
        points: 6,
        eyes: { size: 0.9, width: 0.6, slant: 0.2, spacing: 0.8 },
      },
      accessories: ["wizard-hat", "pirate-patch"],
      accessoryScale: 1.25,
      accessoryX: 20,
      accessoryY: -16,
      accessoryRotate: 12,
      theme: "mint",
      customGradient: "#ff7eb6,#5b7cff",
      behavior: { blinkGap: 1.3 },
    },
    "Gubbins",
  );
  const decoded = decodePetConfig(id);
  assert.ok(decoded);
  assert.equal(decoded.name, "Gubbins");
  assert.equal(decoded.shape.base, "star");
  assert.equal(decoded.shape.points, 6);
  assert.equal(decoded.shape.wonk, 0.85);
  assert.deepEqual(decoded.accessories, ["wizard-hat", "pirate-patch"]);
  assert.equal(decoded.customGradient, "#ff7eb6,#5b7cff");
  assert.equal(decoded.behavior.blinkGap, 1.3);

  const ghostId = encodePetConfig(
    {
      shape: null,
      character: "ghost",
      accessories: ["crown"],
      theme: "bubblegum",
    },
    "Boo",
  );
  const ghost = decodePetConfig(ghostId);
  assert.ok(ghost);
  assert.equal(ghost.name, "Boo");
  assert.equal(ghost.shape.base, "ghost");
  assert.equal(ghost.shape.kind, "ghost");
  assert.deepEqual(ghost.accessories, ["crown"]);

  // Bad URL ids return null; hostile values clamp cleanly
  assert.equal(decodePetConfig("not-valid-base64!!!"), null);
  const hostile = btoa(
    JSON.stringify({
      v: 1,
      n: "<script>alert(1)</script>1234567890",
      s: { b: "unknown", r: 99, q: -5, w: 4, p: 999 },
      a: ["wizard-hat", "evil-xss", "crown"],
      p: [99, -999, 999, 180],
      t: "evil-theme",
      g: "nothex,bad",
      h: { blinkGap: 99, evilKey: 5 },
    }),
  );
  const safe = decodePetConfig(hostile);
  assert.ok(safe);
  assert.ok(!safe.name.includes("<"));
  assert.equal(safe.shape.base, "round");
  assert.equal(safe.shape.roundness, 1);
  assert.equal(safe.shape.squish, 0);
  assert.deepEqual(safe.accessories, ["wizard-hat", "crown"]);
  assert.equal(safe.placement.accessoryScale, 1.6);
  assert.equal(safe.placement.accessoryX, -260);
  assert.equal(safe.theme, "purple");
  assert.equal(safe.customGradient, null);
  assert.equal(safe.behavior.blinkGap, 1.6);
  assert.equal(safe.behavior.evilKey, undefined);
});

test("storageScope isolates per-pet keys and fires change listeners", () => {
  const seen = [];
  const off = onScopeChange((s) => seen.push(s));

  setSoulScope("studio");
  assert.equal(getSoulScope(), "studio");
  assert.equal(
    scopedKey("iconmakeit.soul.diary.v1"),
    "iconmakeit.soul.diary.v1",
  );

  const a = setSoulScope("pet-alpha-123");
  const b = setSoulScope("pet-beta-456");
  assert.notEqual(a, b);
  assert.match(a, /^pet:[0-9a-f]{8}$/);
  assert.equal(
    scopedKey("iconmakeit.soul.diary.v1"),
    `iconmakeit.soul.diary.v1:${b}`,
  );
  assert.ok(seen.includes(a));
  assert.ok(seen.includes(b));

  off();
  setSoulScope("studio");
});

test("SNACKS and GREMLIN_NAMES contain valid pastel-punk data", () => {
  assert.ok(SNACKS.length >= 6);
  const ids = new Set();
  for (const s of SNACKS) {
    assert.ok(s.id && !ids.has(s.id));
    ids.add(s.id);
    assert.ok(s.name && s.colourName);
    assert.match(s.hex, /^#[0-9a-f]{6}$/i);
  }
  assert.ok(GREMLIN_NAMES.length >= 20);
  assert.ok(
    GREMLIN_NAMES.every(
      (n) => typeof n === "string" && n.length > 0 && n.length <= 24,
    ),
  );
});
