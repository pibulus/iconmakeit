# iconmakeit — Architecture

## The two-layer mental model

iconmakeit is two things at once:

1. **The machine** (`tools/`) — a CLI pipeline that takes a PNG drawing and
   produces a gold-class mascot SVG conforming to the family contract. This is
   the primary internal path for minting new characters; it runs on the Pi
   where the native tools live.

2. **The webapp** (`src/`) — a SvelteKit app that wraps the machine behind an
   HTTP API and gives users a live dress-up stage: build a shape or drop a PNG,
   add a hat, pick a gradient, tune behavior, export. The webapp is the
   shareable face; the machine is the engine underneath it.

---

## Layer 0: The shape engine (`src/lib/shapeEngine.js`)

This is new in v1.0. Instead of static template SVG files fetched from
`static/templates/`, the body silhouette is **generated in the browser from
parameters**. No server round-trip. Drag a slider, the mascot redraws.

```
BASE_SHAPES (Round / Squarish / Blob / Heart / Star)
  |
  v
generateShapePath({ kind, roundness, squish, wonk })
  |
  +-- superellipse family (round/squarish/blob)
  |     roundness 0..1 → exponent n (2=circle, 8=boxy)
  |     squish 0..1    → aspect ratio stretch (0.5 = neutral square)
  |     wonk 0..1      → sinusoidal edge wobble (6–10 lobes, up to 11% radius)
  |
  +-- heart  (parametric heart formula, widened + vertically compressed)
  +-- star   (5-point radius oscillation, notch depth from roundness)
  |
  v
smoothClosedPath(pts)   ← Catmull-Rom → cubic bézier, 96–120 sample points
  |
  v
buildShapeContract({ kind, roundness, squish, wonk })
  |
  embeds canonical eye paths verbatim (franchise constant — same paths
  as tools/eyes.svg, inlined as constants so no fetch is needed)
  |
  v
complete family-contract SVG string (width=0 height=0 display:none,
four bound IDs) — slots straight into iconState.contractSvg
```

The shape engine is the engine-as-brand-face principle in code: the app's
own mascot is produced by `buildShapeContract(BRAND_SHAPE)` in
`iconState.js`. The same function that makes the user's icon makes the
app's face.

---

## Layer 1: The machine (`tools/`)

```
tools/
  make-icon.sh       — the outer shell: PNG in, three files out
  flatten-v2.mjs     — the assembler: trace output -> family-contract SVG
  eyes.svg           — THE canonical eyes (franchise constant, never redrawn)
  png-to-mascot.md   — the manual trace recipe (make-icon.sh automates this)
  EXPORT.md          — documents the webapp's export actions
  README.md          — documents the machine and the contract
  examples/          — reference renders for existing characters
```

### Pipeline: PNG to mascot

```
Your PNG
  |
  v
[magick] floodfill bg -> white, subject -> black
  |
  v
crop to subject, center in 1024x1024 canvas, threshold
  |
  +-- outer.pbm (solid silhouette)
  |
  +-- [magick Erode Disk] -> inner.pbm (eroded by --thickness px)
  |
  v
[potrace] outer.pbm -> outer.svg  (vectorized solid silhouette)
[potrace] inner.pbm -> inner.svg  (vectorized eroded version)
  |
  v
[flatten-v2.mjs]
  reads outer.svg + inner.svg (+ optional bevel, detail, eye masks)
  pastes canonical eyes from eyes.svg  <-- THE KEY STEP
  emits two files:
    <name>.svg         — family-contract library (hidden, engine binds it)
    <name>.render.svg  — standalone gradient-baked preview
  |
  v
[rsvg-convert] render.svg -> <name>.png  (1024px preview, eyeball check)
```

The even-odd body ring trick: `outer - inner = ring`. Fill-rule `evenodd` on
a single path with both contours draws only the donut between them — the
chunky navy outline. The gradient-filled background uses only the outer
silhouette.

### The eyes — franchise constant

`tools/eyes.svg` contains the two canonical teardrop eye paths (copied from
TalkType's `ghost-paths.svg`, only the id prefix changed: `ghost-` to
`mascot-`). `flatten-v2.mjs` pastes them verbatim by default.

The shape engine uses the same paths, inlined as string constants in
`shapeEngine.js`. The resolution order for traced characters:

```
1. --eye-left-svg + --eye-right-svg  -> traced from per-icon masks (explicit opt-in)
2. --eyes cx,cy,rx,ry cx,cy,rx,ry   -> explicit ellipses (explicit opt-in)
3. DEFAULT: paste from eyes.svg      <- always use this
```

Do not use options 1 or 2 unless there is a specific documented reason.
The canonical eyes are already gold-class; redrawing them produces worse code.

---

## Layer 2: The webapp (`src/`)

### File map

```
src/
  app.html              — HTML shell (SvelteKit entry)
  app.css               — Global design tokens + resets
  routes/
    +layout.svelte      — Registers themes + injects gradient SVG defs
    +page.svelte         — The two-column stage (mascot LEFT, panel RIGHT)
    api/
      trace/+server.js  — POST: PNG -> runs make-icon.sh -> {contractSvg, renderSvg}
      export/+server.js — POST: renderSvg -> rasterize -> zip download
  lib/
    iconState.js        — Svelte writable store: single source of truth for editor
    shapeEngine.js      — Generates silhouette SVG from params (roundness/squish/wonk)
    mascotThemes.js     — The four named gradient palettes (purple/sunset/mint/bubblegum)
    export.js           — Browser-safe export helpers (copy, download, contractToRender)
    supporterService.js — Contributor gate (isSupporter store)
    components/
      DropZone.svelte   — Drag-and-drop PNG upload, calls /api/trace
      mascot/           — The portable mascot engine (copy-portable folder)
      panel/
        ControlPanel.svelte    — Four-step editor panel (owns all state mutations)
        Picker.svelte          — Generic grid picker (shapes / accessories / themes)
        BehaviorSliders.svelte — Motion multiplier sliders (no presets)
static/
  favicon.svg
  manifest.webmanifest
tools/                  — The CLI machine (separate from the webapp)
```

Note: `static/templates/` and `src/lib/shapes.js` are **gone**. The shape
engine replaced them entirely. There is no static template registry.

### Data flow

```
TWO ON-RAMPS:

(A) Drop PNG  [Contributor-gated]
    User drops PNG onto DropZone
      -> DropZone POSTs multipart to /api/trace
           -> server writes PNG to tmpdir, runs bash make-icon.sh
           -> server reads back <name>.svg + <name>.render.svg
           -> returns { contractSvg, renderSvg, name }
      -> DropZone emits on:traced
      -> ControlPanel calls setTraced({ contractSvg, renderSvg })

(B) Make a shape  [free, live in browser]
    User picks a base (Round/Squarish/Blob/Heart/Star)
      -> ControlPanel calls pickBase(base)  [seeds slider values]
    User drags Roundness / Squish / Wonk sliders
      -> ControlPanel calls onMorph()
           -> buildShapeContract({ kind, roundness, squish, wonk })  [no server]
           -> setShape({ shape, contractSvg })

On first load, the brand shape (BRAND_SHAPE = wonky round) is pre-loaded —
the user already has a mascot before they touch anything.

                    |
                    v
              iconState (writable store)
              {
                source, contractSvg, renderSvg,
                character, shape,
                accessories[], accessoryScale,
                accessoryX, accessoryY, accessoryRotate,
                theme, customGradient,
                behavior: { partial overrides }
              }
                    |
                    v
            +page.svelte (reactive on iconState)
                    |
              +------+------+
              |             |
              v             v
        register custom  set engine
        contract as      theme via
        blob URL         setTheme()
        -> CHARACTERS    (mascot engine
           [__traced__]   re-renders)
              |
              v
        <Mascot character={stageCharacter}
                accessories={accessories}
                accessoryScale={accessoryScale}
                accessoryX={accessoryX}
                accessoryY={accessoryY}
                accessoryRotate={accessoryRotate}
                behavior={behavior} />
```

### Export flow

```
User clicks "Download icon set"  [Contributor-gated]
  -> ControlPanel dispatches on:download
  -> +page.svelte handles:
       if no renderSvg: contractToRender(contractSvg, gradientStops)  <- client bake
       POST /api/export  { svg: renderSvg, name }
           -> server rasterizes with rsvg-convert (all sizes in parallel)
           -> server builds maskable variant with magick (80% safe zone)
           -> server zips everything + optionally includes contractSvg
           -> returns application/zip
       -> browser downloads <name>-iconset.zip

User clicks "Copy SVG"  [free]
  -> ControlPanel dispatches on:copy with { svg: exportSvg }
  -> +page.svelte calls copyContractSvg(svg)
       -> Clipboard API (or legacy execCommand fallback)
```

### iconState — the single source of truth

All state mutations go through named helpers in `src/lib/iconState.js`. The
panel reads and writes this store; the page reacts to it.

| Field             | Type                      | Meaning                                                                                 |
| ----------------- | ------------------------- | --------------------------------------------------------------------------------------- |
| `source`          | `{name, dataUrl}` or null | Uploaded PNG (for thumbnail display)                                                    |
| `contractSvg`     | string                    | Family-contract SVG — set by shape engine (default), trace, or null for roster fallback |
| `renderSvg`       | string or null            | Standalone gradient-baked SVG from /api/trace                                           |
| `character`       | string                    | Engine fallback character name (used only when contractSvg is null)                     |
| `shape`           | object                    | Current generative shape params `{base, kind, roundness, squish, wonk}`                 |
| `accessories`     | string[]                  | Array of worn accessory names (stackable)                                               |
| `accessoryScale`  | number                    | Uniform accessory size multiplier (0.6–1.6)                                             |
| `accessoryX`      | number                    | Accessory group horizontal nudge (1024-space)                                           |
| `accessoryY`      | number                    | Accessory group vertical nudge (1024-space)                                             |
| `accessoryRotate` | number                    | Accessory group rotation in degrees                                                     |
| `theme`           | string                    | Named palette from mascotThemes.js                                                      |
| `customGradient`  | string or null            | Override gradient string `'#a,#b'`, Contributor perk                                    |
| `behavior`        | object                    | Partial overrides on DEFAULT_BEHAVIOR (only nudged keys)                                |

The `stageCharacter` logic in `+page.svelte`:

- If `contractSvg` is set (shape engine or traced PNG): register it as a blob
  URL under the synthetic key `__traced__` in the `CHARACTERS` map, then
  render that.
- Otherwise: render `iconState.character` (the roster name directly).

The default state has `contractSvg` populated (the brand shape), so the
mascot is always visible on load.

---

## Layer 3: The mascot engine (`src/lib/components/mascot/`)

The engine is a **copy-portable folder**: it imports nothing outside itself
except `svelte`, `svelte/store`, and `$app/environment`. To use it in a
sibling app: `cp -r src/lib/components/mascot /other-app/src/lib/components/`.

```
mascot/
  index.js              — Public API (re-exports everything the app needs)
  Mascot.svelte         — The top-level component (renders the SVG stage)
  DisplayMascot.svelte  — Simplified display-only variant
  GradientDefs.svelte   — Injects gradient <defs> into the layout SVG
  mascotTheme.js        — Theme store: defineMascotThemes, setTheme, getThemeColor
  characters.js         — CHARACTERS map: name -> Vite-resolved art URL
  accessories.js        — ACCESSORIES map: name -> { label, svg, personality }
  anchors.js            — Accessory anchor system (auto-fit accessories to any silhouette)
  behaviors.js          — DEFAULT_BEHAVIOR, BEHAVIOR_PROFILES, resolveBehavior
  gradients.js          — Gradient stop computation
  gradientConfig.js     — Gradient configuration
  gradientAnimator.js   — RAF-based gradient animation
  eyeTracking.js        — Mouse/pointer tracking -> eye offset
  animationConfig.js    — All timing constants, state machine definitions
  personality.js        — Mood/personality layer
  mascot-animations.css — CSS keyframes for wobble, float, pulse, blink
  mascot-paths.svg      — Hidden path library for built-in characters
  art/
    ghost.svg           — The franchise character
    gravestone.svg      — CryptKeep character
  stores/
    mascotState.js      — Module-level state store (one instance per page)
    index.js
  services/
    animationService.js — Animation state machine
    blinkService.js     — Blink scheduler (random/rhythmic/expression patterns)
    index.js
  actions/
    initialMascotAnimation.js — Svelte action for the load-in animation
  utils/
    animationUtils.js   — Shared timing helpers
```

### Accessories — placement model

Accessories are authored in absolute 1024 coordinates against the ghost
(the reference character), in SOLID INK matching the body outline (the
style contract at the top of `accessories.js`). Each entry declares an
`anchor` kind: `headTop` (hats), `faceCenter` (eye-aligned: patch,
monocle) or `chin` (moustache, fangs, pipe).

Two transform layers stack in `Mascot.svelte`:

```
OUTER <g>  — the user's fine-tune, moves ALL accessories as a group:
  translate(accessoryX, accessoryY) rotate(accessoryRotate) scale(accessoryScale)

INNER <g> per accessory — the auto-fit:
  accessoryFitTransform(anchors, accessory.anchor)   [anchors.js]
  = move the reference anchor onto the silhouette's anchor
    + scale by head-width ratio (clamped 0.6–1.3)
```

The `anchors` prop comes from the page: it measures the injected contract
defs (`#mascot-background`.getBBox()) and runs `autoAnchors(bbox)` — so a
hat lands on the crown of ANY silhouette (star spike, heart lobes, squished
pill, traced PNG) before the user touches a slider. `faceCenter` stays
canonical because the eyes are a franchise constant. Named roster
characters fall back to `CHARACTER_ANCHORS`.

Worn accessories also nudge the mascot's BEHAVIOR in design mode
(`accessoryBehaviorNudges` in accessories.js — crown = regal stillness,
party hat = blinky bounce). Merge order: character profile → hat nudges →
user sliders (the user always wins).

### Behaviors — no presets in the UI

`behaviors.js` still defines `BEHAVIOR_PROFILES` (ghost, gravestone,
toiletroll) as reference multiplier sets, but the webapp no longer exposes
them as preset buttons. `BehaviorSliders.svelte` only shows the six raw
sliders plus a reset. The profiles remain useful for minting new characters
with a documented personality baseline.

### Single-instance constraint

`stores/mascotState.js` and the blink/animation/gradient services hold
module-level state. This means **one `<Mascot>` per page**. The mascot is a
hero element. If multiple instances are needed, the stores would need to be
refactored to accept an instance key.

### Theme injection

The layout (`+layout.svelte`) calls `defineMascotThemes(iconThemes)` once at
module evaluation time, then `ensureMascotThemeStyles()` in `onMount` to
inject CSS variables into the document. The hidden gradient `<svg>` in the
layout makes `<GradientDefs />` available to any `<use>` inside `<Mascot>`.

Custom gradients (Contributor perk) go through `registerMascotTheme()` at
interaction time, registering the `__custom__` key dynamically.

### Eyes as franchise constant — why this matters

The canonical eye paths are organic teardrops with specific proportions and
placement tuned to read correctly at all sizes. They are not ellipses.
Replacing them with `<ellipse>` elements (or redrawn paths) breaks blink
(the scaleY transform on blink needs a path, not an SVG primitive) and
loses the visual character.

The separation of `mascot-eye-left-path` and `mascot-eye-right-path` as
**distinct top-level paths** (not children of the body group) is what lets
the engine translate and scale each eye independently for tracking and
blinking.

The shape engine carries these paths as string constants (`EYE_LEFT`,
`EYE_RIGHT` in `shapeEngine.js`) — same data, inlined so the browser can
build a complete contract SVG without a fetch.

---

## The two SVG flavours

The machine produces two SVG files per traced character; the shape engine
produces only the contract (baked via `contractToRender()` for export).

| Flavour          | Where               | What it contains                                                                     | Use                                                           |
| ---------------- | ------------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------- |
| **Contract SVG** | `<name>.svg`        | Hidden library (`width=0 height=0 display:none`), four bound IDs, no inline gradient | Drop into mascot engine, copy to clipboard, sibling apps      |
| **Render SVG**   | `<name>.render.svg` | Standalone 1024x1024, gradient baked as `<defs>`, cream bg rect, all layers visible  | Rasterization with rsvg-convert, icon set export, preview PNG |

`contractToRender()` in `export.js` can bake a contract SVG into a render
SVG client-side (for shape-generated icons that never go through `/api/trace`).

---

## API endpoints

### POST /api/trace [Contributor-gated in the UI]

```
multipart/form-data
  png    File      the silhouette PNG (max 12MB)
  name   string    basename for output files (sanitized)
  grad   string    gradient stops e.g. "#fcd9a8,#e8b9c8@0.5,#bca7e0"
  ink    string    #hex for linework (default #1a1730)

Response 200:
  { contractSvg: string, renderSvg: string, name: string }

Server resolves make-icon.sh via ICONMAKEIT_TOOLS env, then relative paths,
then cwd — so it works in both dev and the adapter-node build.
Inputs are sanitized (name: slug 48 chars, grad: validated stop regex,
ink: hex regex). Temp dir cleaned up in finally block.
```

### POST /api/export [Contributor-gated in the UI]

```
application/json  (or multipart/form-data)
  renderSvg    string    standalone gradient SVG (required)
  contractSvg  string    family-contract SVG (optional, bundled in zip)
  name         string    basename (default "mascot")

Response 200: application/zip
  favicon-16x16.png, favicon-32x32.png
  <name>-72x72.png .. <name>-512x512.png  (PWA sizes)
  apple-touch-icon.png  (180px)
  <name>-maskable-512x512.png  (80% safe zone via magick composite)
  <name>.svg  (if contractSvg provided)

Requires rsvg-convert, magick, zip on the server.
Rasterization runs in parallel (Promise.all). Temp dirs cleaned in finally.
```

---

## Accessory anchor system

Accessories are authored in absolute 1024 coordinates against the ghost (the
reference character). The anchor system in `anchors.js` lets them auto-fit
any other silhouette without per-combo tuning.

```
REFERENCE_ANCHORS (ghost geometry)        CHARACTER_ANCHORS (per-character overrides)
  headTop:    [512, 104]      ->  delta  ->  gravestone.headTop: [512, 122]
  faceCenter: [513, 463]      ->  delta  ->  gravestone.faceCenter: [512, 462]
  chin:       [512, 660]      ->  delta  ->  gravestone.chin: [512, 760]

accessoryTransform(character, anchorKind)
  -> "translate(dx dy)" string to apply to the accessory <g>
  -> characters with no explicit entry fall back to autoAnchors(bbox)
     which derives sane positions from the silhouette bounding box
```

For generative shapes (no named character), `autoAnchors(bbox)` derives
positions from the bounding box of the generated silhouette path.

---

## Behavior resolution

```
User drags a slider
  -> BehaviorSliders emits on:change with full behavior object
  -> ControlPanel calls setBehaviorOverrides(behavior)
  -> iconState.behavior updated (partial overrides map)

+page.svelte passes behavior={$iconState.behavior} to <Mascot>
  -> Mascot passes to services
  -> resolveBehavior(behaviorOverrides)
       merges with DEFAULT_BEHAVIOR
       scales BLINK_CONFIG, WOBBLE_CONFIG, EYE_CONFIG timings
       returns a full merged config object the services consume
```

---

## Contributor gate

`src/lib/supporterService.js` exports `isSupporter` (a Svelte readable
store). Three features check this store before acting:

- **Trace PNG** — DropZone emits `on:locked` if not a supporter; ControlPanel
  dispatches `requireContributor` up to the page.
- **Download icon set** — same pattern via ControlPanel's `onDownload`.
- **Custom colours** — `onCustomColor()` in ControlPanel checks `$isSupporter`
  before calling `applyCustomGradient()`.

The ContributorModal handles the gate UI; the page wires it to the
`requireContributor` event.

---

## Layer 4: The soul (`src/lib/soul/`) — alive mode

The designed icon can WAKE UP. The soul is a pure-JS brain (ported from
glitchpet) that drives the same iconState/Mascot the editor renders — it
renders nothing itself. `soul.js` is the controller (wake/sleep/tick);
every other module is a focused organ:

```
senses.js      — moon/time/heat + the Hebbian feature vector
worldSense.js  — REAL world feeds: city (from the IANA timezone, no GPS),
                 weather (open-meteo, keyless), battery, network, dark-mode,
                 wikipedia on-this-day. All free/ethical/permissionless.
memory.js      — Hebbian tendencies ("my human visits when it rains")
diary.js       — episodic MOMENTS ("the day you first woke up"), capped 30
statSheet.js   — the standing soul: interest + leanings + arbitrary TASTES
                 (fav colour/food, a small fear, a lucky number), all rolled
                 at birth with real extremity; drifts hourly; reroll = reincarnation
fascination.js — the DAILY dice: a fresh obsession per calendar day
userProfile.js — the dossier on the human (askUser slots; starsign unlocks
                 the horoscope register)
traits.js      — RimWorld costume traits (accessory/shape/eyes → voice)
register.js    — the utterance dice: banter/noticing/profound/goofy/
                 interestFact/horoscope/askUser, weighted by soul+mood+world
voice.js       — layered prompt assembly + reason-first protocol → OpenRouter
                 (server proxy /api/soul, BYO key, or kaomoji offline)
mood.js        — the 6-axis mood vector from body stats
colourEngine.js— identity gradient + mood tint + IMPULSE flashes (poke blush,
                 tasting fed images) + saturation posture + glitch snaps
soulThemeEngine.js — writes the soul's colours onto the live theme's stops
creatureFx.js  — bounce spring + floater ring + thinking dots
presence.js    — "right here, right now" block (time/gap/moon + world bits)
SoulStage.svelte / SoulBubble.svelte — the UI shells (controls / bubble)
```

Reversibility contract: wake() snapshots the user's design; sleep() restores
it exactly. Alive mode never costs the look they dialed in.

---

## Layer 5: Hatched pets (`/pet/<id>`) — the hosted-PWA export

buttonspa's pattern: **the URL is the storage.** `petCodec.js` encodes the
whole design (shape params, accessories, placement, theme, behavior) into a
URL-safe base64 id and sanitizes it hard on decode (clamped numbers,
whitelisted names — the id is untrusted input). Three routes regenerate
everything from it per-request, no database:

```
pet/[id]/+page.svelte                  — the standalone always-alive pet page
pet/[id]/manifest.webmanifest/+server  — per-pet manifest (scope = this pet →
                                         every hatch is a distinct installable app)
pet/[id]/icon-[size].png/+server       — icons rendered live: buildShapeContract
                                         → contractToRender (accessories baked via
                                         shapeBBox anchors) → rsvg-convert
```

The Hatch button (Export step) + HatchModal (link + QR) live in the studio.
Shape-engine mascots only — traced PNGs are too big for a URL.

---

## What is intentionally outside this document

- The internals of the Mascot animation state machine (`animationService.js`,
  `blinkService.js`) — documented in `src/lib/components/mascot/README.md`.
- The mascot theme CSS variable injection (`mascotTheme.js`) — follow the
  pattern in `+layout.svelte`.
- The TalkType golden source — this codebase diffs against that to pick up
  upstream improvements to the engine.
- The shape engine math internals — the comments in `shapeEngine.js` are the
  reference; the formulas are straightforward and self-contained.
