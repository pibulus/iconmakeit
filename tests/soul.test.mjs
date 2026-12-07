import { registerHooks } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "node:test";
import assert from "node:assert/strict";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

// Resolve SvelteKit & Vite virtual aliases cleanly for standalone Node tests
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "$app/environment") {
      return {
        shortCircuit: true,
        url: "data:text/javascript,export const browser = false; export const dev = false;",
      };
    }
    if (specifier === "@sveltejs/kit") {
      return {
        shortCircuit: true,
        url: "data:text/javascript,export const json = (v) => v; export const error = (s, m) => new Error(`${s}:${m}`);",
      };
    }
    if (
      specifier.endsWith(".svg?raw") &&
      context.parentURL?.startsWith("file:")
    ) {
      const clean = specifier.slice(0, -4);
      const base = clean.startsWith("$lib/")
        ? path.join(rootDir, "src", "lib", clean.slice("$lib/".length))
        : path.resolve(path.dirname(fileURLToPath(context.parentURL)), clean);
      return {
        shortCircuit: true,
        url: `${pathToFileURL(base).href}?raw`,
      };
    }
    if (specifier.endsWith(".svelte") || specifier.endsWith(".css")) {
      return {
        shortCircuit: true,
        url: "data:text/javascript,export default {};",
      };
    }
    if (specifier.endsWith("characters.js")) {
      return {
        shortCircuit: true,
        url: 'data:text/javascript,export const CHARACTERS={ghost:"ghost.svg"};export const getCharacterNames=()=>["ghost"];export const getCharacterUrl=()=>"ghost.svg";',
      };
    }
    if (specifier.startsWith("$lib/")) {
      const rel = specifier.slice("$lib/".length);
      let targetPath = path.join(rootDir, "src", "lib", rel);
      if (!path.extname(targetPath) && fs.existsSync(`${targetPath}.js`)) {
        targetPath = `${targetPath}.js`;
      }
      return nextResolve(pathToFileURL(targetPath).href, context);
    }
    if (
      (specifier.startsWith("./") || specifier.startsWith("../")) &&
      !path.extname(specifier) &&
      context.parentURL?.startsWith("file:")
    ) {
      const parentDir = path.dirname(fileURLToPath(context.parentURL));
      const candidate = path.resolve(parentDir, `${specifier}.js`);
      if (fs.existsSync(candidate)) {
        return nextResolve(pathToFileURL(candidate).href, context);
      }
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.endsWith("?raw")) {
      const fileUrl = new URL(url.slice(0, -4));
      const text = fs.readFileSync(fileUrl, "utf8");
      return {
        shortCircuit: true,
        format: "module",
        source: `export default ${JSON.stringify(text)};`,
      };
    }
    return nextLoad(url, context);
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
const { cadenceFor } = await import("../src/lib/soul/traits.js");
const { encodePetConfig, decodePetConfig } =
  await import("../src/lib/petCodec.js");
const { setSoulScope, getSoulScope, scopedKey, onScopeChange } =
  await import("../src/lib/soul/storageScope.js");
const { SNACKS, GREMLIN_NAMES, getDailySpecialSnack, hexForFavColour } =
  await import("../src/lib/soul/snacks.js");
const { makeQrDataUrl } = await import("../src/lib/qrSigil.js");
const { GANG_CRITTERS, loadGardenPets, saveGardenPet } =
  await import("../src/lib/soul/gardenRoster.js");
const { melodyForPet, instrumentForCfg } =
  await import("../src/lib/soul/musicBox.js");
const { petSvgForConfig, petCardOgSvg } =
  await import("../src/lib/petRenderSvg.js");
const { _normalizeText } = await import("../src/routes/api/soul/+server.js");
const { FLEET_MASCOTS } = await import("../src/lib/soul/fleetRoster.js");
const {
  buildDemoFleetStats,
  normalizeFleetStats,
  classifyMood,
  speechForFleetApp,
} = await import("../src/lib/soul/fleetPulse.js");
const { petTransparentSvg } = await import("../src/lib/petMiniSvg.js");
const { getAccessory } = await import(
  "../src/lib/components/mascot/accessories.js"
);
const { autoAnchors, accessoryFitTransform } = await import(
  "../src/lib/components/mascot/anchors.js"
);
const { iconState, rollGremlin } = await import("../src/lib/iconState.js");
const { get } = await import("svelte/store");
const { GET: getFleetStats } = await import(
  "../src/routes/api/fleet-stats/+server.js"
);
const { initWasm, Resvg } = await import("@resvg/resvg-wasm");
const jsQrMod = await import("jsqr");
const jsQR = jsQrMod.default || jsQrMod;

await initWasm(
  fs.readFileSync(
    path.join(rootDir, "node_modules/@resvg/resvg-wasm/index_bg.wasm"),
  ),
);
const interFontBuf = fs.readFileSync(
  path.join(rootDir, "src/lib/server/fonts/Inter-Black.ttf"),
);

test("parseSay preserves internal apostrophes while stripping quotes and THINK:", () => {
  assert.equal(
    parseSay(
      "THINK: wizard hat + rain!\nSAY: BY MY BEARD THE PUDDLES ARE SHINY!!",
    ),
    "BY MY BEARD THE PUDDLES ARE SHINY!!",
  );
  assert.equal(
    parseSay("SAY: \"i'm real and don't blink!\""),
    "i'm real and don't blink!",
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

test("petCodec round-trips 3-stop gradients, emojis, ghost, and clamps bad inputs", () => {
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
      customGradient: "#ff7eb6,#ffe9a8@0.5,#5b7cff",
      behavior: { blinkGap: 1.3 },
    },
    "Gubbins🎸🔥💀",
  );
  const decoded = decodePetConfig(id);
  assert.ok(decoded);
  assert.equal(decoded.name, "Gubbins🎸🔥💀");
  assert.equal(decoded.shape.base, "star");
  assert.equal(decoded.shape.points, 6);
  assert.equal(decoded.shape.wonk, 0.85);
  assert.deepEqual(decoded.accessories, ["wizard-hat", "pirate-patch"]);
  assert.equal(decoded.customGradient, "#ff7eb6,#ffe9a8@0.5,#5b7cff");
  assert.equal(decoded.behavior.blinkGap, 1.3);

  const emojiName = "👾".repeat(30);
  const clampedEmoji = decodePetConfig(
    encodePetConfig({ shape: null, character: "ghost" }, emojiName),
  );
  assert.ok(clampedEmoji);
  assert.equal([...clampedEmoji.name].length, 24);
  assert.ok(!/[\uD800-\uDBFF]$/.test(clampedEmoji.name));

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

test("cadenceFor respects mellow hats vs regal vs hyped critters", () => {
  assert.equal(cadenceFor({ accessories: ["beanie"] }), "mumble");
  assert.equal(cadenceFor({ accessories: ["crown"] }), "regal");
  assert.equal(cadenceFor({ accessories: ["party-hat"] }), "hyper");
  assert.equal(cadenceFor({ accessories: ["beanie", "party-hat"] }), "hyper");
});

test("snacks, daily special, local QR sigil, Gang roster & musicBox work cleanly", () => {
  assert.ok(SNACKS.length >= 7);
  const ids = new Set();
  for (const s of SNACKS) {
    assert.ok(s.id && !ids.has(s.id));
    ids.add(s.id);
    assert.ok(s.name && s.colourName);
    assert.match(s.hex, /^#[0-9a-f]{6}$/i);
  }
  assert.ok(SNACKS.some((s) => s.cursed));

  const rainy = getDailySpecialSnack({ weather: { code: 63, temp: 14 } });
  assert.equal(rainy.name, "warm puddle broth");
  assert.match(hexForFavColour("biscuit beige"), /^#[0-9a-f]{6}$/);

  assert.ok(GREMLIN_NAMES.length >= 20);
  const qr = makeQrDataUrl("https://iconmakeit.app/pet/abc");
  assert.ok(qr.startsWith("data:image/svg+xml;utf8,"));

  assert.equal(GANG_CRITTERS.length, 5);
  for (const g of GANG_CRITTERS) {
    assert.ok(decodePetConfig(g.id));
    const motif = melodyForPet(g.name, g.config.accessories);
    assert.equal(motif.length, 8);
    assert.ok(instrumentForCfg(g.config).scale.length === 5);
  }
});

test("QR sigil pixel-decodes cleanly via jsQR when rasterized", () => {
  const url = "https://iconmakeit.app/pet/abc123";
  const dataUrl = makeQrDataUrl(url);
  const svg = decodeURIComponent(
    dataUrl.replace("data:image/svg+xml;utf8,", ""),
  );
  const resvg = new Resvg(svg, { fitTo: { mode: "width", value: 400 } });
  const rendered = resvg.render();
  const decoded = jsQR(rendered.pixels, rendered.width, rendered.height);
  rendered.free();
  resvg.free();
  assert.ok(decoded, "QR pixels should decode");
  assert.equal(decoded.data, url);
});

test("petRenderSvg keeps tall hats unclipped and wraps 24-W names in 1200x630 PNG", () => {
  const baseCfg = {
    name: "W".repeat(24),
    shape: {
      base: "blob",
      kind: "blob",
      roundness: 0.7,
      squish: 0.2,
      wonk: 0.25,
      points: 5,
      eyes: { size: 0.85, width: 0.75, slant: 0, spacing: 0.75 },
    },
    accessories: ["top-hat"],
    placement: {
      accessoryScale: 1,
      accessoryX: 0,
      accessoryY: 0,
      accessoryRotate: 0,
    },
    theme: "sunset",
    customGradient: null,
    behavior: {},
  };

  for (const hat of ["top-hat", "wizard-hat"]) {
    const iconSvg = petSvgForConfig({ ...baseCfg, accessories: [hat] });
    assert.match(iconSvg, /viewBox="-90 -175 1204 1204"/);
    const resvg = new Resvg(iconSvg, {
      fitTo: { mode: "width", value: 192 },
      font: {
        fontBuffers: [interFontBuf],
        loadSystemFonts: false,
        defaultFontFamily: "Inter",
      },
    });
    const rendered = resvg.render();
    const png = Buffer.from(rendered.asPng());
    rendered.free();
    resvg.free();
    assert.equal(png.slice(0, 8).toString("hex"), "89504e470d0a1a0a");
    assert.equal(png.readUInt32BE(16), 192);
    assert.equal(png.readUInt32BE(20), 192);
  }

  const ogSvg = petCardOgSvg(baseCfg);
  const titleLines = ogSvg.match(/>W{12}<\/text>/g) || [];
  assert.equal(titleLines.length, 2, "24-W name should wrap onto 2 lines");
  const ogResvg = new Resvg(ogSvg, {
    fitTo: { mode: "width", value: 1200 },
    font: {
      fontBuffers: [interFontBuf],
      loadSystemFonts: false,
      defaultFontFamily: "Inter",
      sansSerifFamily: "Inter",
    },
  });
  const ogRendered = ogResvg.render();
  const ogPng = Buffer.from(ogRendered.asPng());
  ogRendered.free();
  ogResvg.free();
  assert.equal(ogPng.readUInt32BE(16), 1200);
  assert.equal(ogPng.readUInt32BE(20), 630);
});

test("post-SAY THINK: tail is stripped by both parseSay and _normalizeText", () => {
  assert.equal(parseSay("SAY: hi there\nTHINK: secret"), "hi there");
  assert.equal(_normalizeText("SAY: hi there\nTHINK: secret"), "hi there");
  assert.equal(parseSay("SAY: hi there THINK: secret"), "hi there");
  assert.equal(_normalizeText("SAY: hi there THINK: secret"), "hi there");
});

test("12 custom pets do not evict any of the 5 Gang critters from Garden", () => {
  memStorage.clear();
  for (let i = 0; i < 12; i++) {
    const id = encodePetConfig(
      { shape: null, character: "ghost" },
      `Custom${i + 1}`,
    );
    saveGardenPet(id, `Custom${i + 1}`);
  }
  const visible = loadGardenPets(10);
  assert.equal(visible.length, 10);
  for (const gang of GANG_CRITTERS) {
    assert.ok(
      visible.some((p) => p.id === gang.id),
      `Missing Gang regular ${gang.name}`,
    );
  }
});

test("CSP parity across Netlify/node lanes and absolute pet OG meta URLs", () => {
  const netlifyToml = fs.readFileSync(
    path.join(rootDir, "netlify.toml"),
    "utf8",
  );
  const hooksJs = fs.readFileSync(
    path.join(rootDir, "src/hooks.server.js"),
    "utf8",
  );
  for (const cfgText of [netlifyToml, hooksJs]) {
    assert.match(cfgText, /https:\/\/kpab\.fm/);
    assert.match(cfgText, /https:\/\/ice2\.somafm\.com/);
    assert.match(cfgText, /https:\/\/openrouter\.ai/);
    assert.doesNotMatch(cfgText, /api\.qrserver\.com/);
  }
  const petPage = fs.readFileSync(
    path.join(rootDir, "src/routes/pet/[id]/+page.svelte"),
    "utf8",
  );
  assert.match(petPage, /const SITE_ORIGIN = "https:\/\/iconmakeit\.app"/);
  assert.match(petPage, /property="og:image" content=\{ogImageUrl\}/);
  assert.match(petPage, /property="og:image:alt"/);
  assert.match(petPage, /property="og:url" content=\{canonicalPetUrl\}/);
});

test("Fleet Sanctuary roster renders every MadeByPablo app mascot cleanly", () => {
  assert.ok(FLEET_MASCOTS.length >= 14);
  const domains = new Set();
  for (let i = 0; i < FLEET_MASCOTS.length; i++) {
    const m = FLEET_MASCOTS[i];
    assert.ok(m.domain && !domains.has(m.domain));
    domains.add(m.domain);
    assert.match(m.url, /^https:\/\//);
    assert.ok(decodePetConfig(m.petId), `Invalid petId for ${m.name}`);
    const svg = petTransparentSvg(m.config, `fleet-${i}`);
    assert.match(svg, /<svg\b/);
    assert.match(svg, new RegExp(`id="petg-fleet-${i}"`));
  }
  for (const required of [
    "talktype.app",
    "ziplist.app",
    "drshrink.app",
    "corruptor.app",
    "metaflush.app",
    "metasplash.app",
    "cryptkeep.app",
    "promapper.app",
    "qrbuddy.app",
    "riffrap.app",
    "daysay.app",
    "spellbreak.app",
    "hexbloop.app",
    "stargram.app",
  ]) {
    assert.ok(domains.has(required), `Missing fleet app ${required}`);
  }
});

test("fleetPulse normalizes live fleetcount payloads, detects spikes, and builds truthful bubbles", () => {
  const raw = {
    today: "2026-12-08",
    sites: {
      "talktype.app": {
        total: 500,
        first: "2026-07-01",
        days: {
          "2026-12-02": 3,
          "2026-12-03": 2,
          "2026-12-04": 4,
          "2026-12-05": 3,
          "2026-12-06": 2,
          "2026-12-07": 4,
          "2026-12-08": 14,
        },
        tz: { "Australia/Melbourne": 200 },
        ref: { direct: 180 },
        dwell: { "5m": 120 },
      },
      "metaflush.app": {
        total: 40,
        days: { "2026-12-06": 2 },
      },
    },
  };
  const norm = normalizeFleetStats(raw, "live");
  assert.equal(norm.source, "live");
  assert.equal(norm.apps["talktype.app"].today, 14);
  assert.equal(norm.apps["talktype.app"].spike, true);
  assert.equal(norm.apps["talktype.app"].mood, "buzzing");
  assert.equal(norm.apps["talktype.app"].topTzPretty, "Melbourne");
  assert.equal(norm.apps["talktype.app"].spark7.length, 7);
  assert.equal(norm.apps["metaflush.app"].mood, "snoozing");
  assert.equal(norm.summary.todayTotal, 14);
  assert.equal(norm.summary.awakeCount, 1);

  const talktype = FLEET_MASCOTS.find((m) => m.domain === "talktype.app");
  const bubble = speechForFleetApp(talktype, norm.apps["talktype.app"]);
  assert.match(bubble, /\+14 today/);
  assert.match(bubble, /Melbourne/);

  assert.equal(classifyMood({ today: 0, week: 0 }).mood, "hibernating");
  assert.equal(classifyMood({ today: 2, week: 5 }).mood, "warm");

  const demo = buildDemoFleetStats(new Date("2026-12-08T12:00:00Z"));
  assert.equal(demo.source, "demo");
  assert.ok(demo.summary.todayTotal > 0);
});

test("GET /api/fleet-stats degrades gracefully to demo telemetry when token is absent", async () => {
  const prev = process.env.FLEETCOUNT_TOKEN;
  delete process.env.FLEETCOUNT_TOKEN;
  try {
    const res = await getFleetStats({
      url: new URL("https://iconmakeit.app/api/fleet-stats"),
      request: { headers: new Headers() },
      getClientAddress: () => "127.0.0.1",
    });
    assert.equal(res.source, "demo");
    assert.ok(res.apps["talktype.app"]);
  } finally {
    if (prev !== undefined) process.env.FLEETCOUNT_TOKEN = prev;
  }
});

test("rollGremlin produces curated non-colliding accessories with clean anchor fit", () => {
  for (let i = 0; i < 40; i++) {
    rollGremlin();
    const s = get(iconState);
    const hats = (s.accessories || []).filter(
      (n) => getAccessory(n).slot === "hat",
    );
    assert.ok(
      hats.length <= 1,
      `rollGremlin stacked multiple hats: ${s.accessories.join(", ")}`,
    );
    assert.equal(s.accessoryScale, 1);
    assert.equal(s.accessoryX, 0);
    assert.equal(s.accessoryY, 0);
    assert.equal(s.accessoryRotate, 0);
  }

  // Face-aligned accessories (monocle, pirate-patch) stay at scale 1 even on narrow shapes
  const narrowAnchors = autoAnchors({
    minX: 250,
    minY: 110,
    maxX: 774,
    maxY: 910,
  });
  assert.equal(accessoryFitTransform(narrowAnchors, "faceCenter"), "");
});
