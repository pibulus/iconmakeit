# iconmakeit — Architecture

## The two-layer mental model

iconmakeit is two things at once:

1. **The machine** (`tools/`) — a CLI pipeline that takes a PNG drawing and
   produces a gold-class mascot SVG conforming to the family contract. This is
   the primary internal path; it runs on the Pi where the native tools live.

2. **The webapp** (`src/`) — a SvelteKit app that wraps the machine behind an
   HTTP API and gives users a live dress-up stage: pick a character (or drop a
   PNG, or choose a shape), add a hat, pick a gradient, tune behavior, export.
   The webapp is the shareable face; the machine is the engine underneath it.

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

The even-odd body ring trick: `outer - inner = ring`. Fill-rule `evenodd` on a
single path with both contours draws only the donut between them — the chunky
navy outline. The gradient-filled background uses only the outer silhouette.

### The eyes — franchise constant

`tools/eyes.svg` contains the two canonical teardrop eye paths (copied from
TalkType's `ghost-paths.svg`, only the id prefix changed: `ghost-` to `mascot-`).
`flatten-v2.mjs` pastes them verbatim by default. The resolution order:

```
1. --eye-left-svg + --eye-right-svg  -> traced from per-icon masks (explicit opt-in)
2. --eyes cx,cy,rx,ry cx,cy,rx,ry   -> explicit ellipses (explicit opt-in)
3. DEFAULT: paste from eyes.svg      <- always use this
```

Do not use options 1 or 2 unless there is a specific documented reason. The
canonical eyes are already gold-class; redrawing them produces worse code.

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
    mascotThemes.js     — The four named gradient palettes (purple/sunset/mint/bubblegum)
    export.js           — Browser-safe export helpers (copy, download, contractToRender)
    shapes.js           — Shape template registry (loads from static/templates/)
    components/
      DropZone.svelte   — Drag-and-drop PNG upload, calls /api/trace
      mascot/           — The portable mascot engine (copy-portable folder)
      panel/
        ControlPanel.svelte   — Four-step editor panel (owns all state mutations)
        Picker.svelte         — Generic grid picker (characters / hats / themes)
        BehaviorSliders.svelte — Motion multiplier sliders + preset buttons
static/
  templates/            — Eight pre-authored shape template SVGs
  favicon.svg
  manifest.webmanifest
tools/                  — The CLI machine (separate from the webapp)
```

### Data flow

```
THREE ON-RAMPS:

(A) Drop PNG
    User drops PNG onto DropZone
      -> DropZone POSTs multipart to /api/trace
           -> server writes PNG to tmpdir, runs bash make-icon.sh
           -> server reads back <name>.svg + <name>.render.svg
           -> returns { contractSvg, renderSvg, name }
      -> DropZone emits on:traced
      -> ControlPanel calls setTraced({ contractSvg, renderSvg })

(B) Pick roster character
    User selects a name from the character grid
      -> ControlPanel calls setCharacter('ghost')
      -> iconState.character = 'ghost', contractSvg = null

(C) Pick shape template
    User selects a shape from the template grid
      -> ControlPanel calls loadTemplateSvg(name)  [fetch from static/templates/]
      -> ControlPanel calls setTemplate({ name, contractSvg })
      -> iconState.template = name, iconState.contractSvg = <svg string>

                    |
                    v
              iconState (writable store)
              {
                source, contractSvg, renderSvg,
                character, template,
                accessory, theme, customGradient,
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
                accessory={accessory}
                behavior={behavior} />
```

### Export flow

```
User clicks "Download icon set"
  -> ControlPanel dispatches on:download
  -> +page.svelte handles:
       if no renderSvg: contractToRender(contractSvg, gradientStops)  <- client bake
       POST /api/export  { svg: renderSvg, name }
           -> server rasterizes with rsvg-convert (all sizes in parallel)
           -> server builds maskable variant with magick (80% safe zone)
           -> server zips everything + optionally includes contractSvg
           -> returns application/zip
       -> browser downloads <name>-iconset.zip

User clicks "Copy SVG"
  -> ControlPanel dispatches on:copy with { svg: exportSvg }
  -> +page.svelte calls copyContractSvg(svg)
       -> Clipboard API (or legacy execCommand fallback)
```

### iconState — the single source of truth

All state mutations go through named helpers in `src/lib/iconState.js`. The
panel reads and writes this store; the page reacts to it.

| Field | Type | Meaning |
|---|---|---|
| `source` | `{name, dataUrl}` or null | Uploaded PNG (for thumbnail display) |
| `contractSvg` | string or null | Family-contract SVG (set by trace OR template) |
| `renderSvg` | string or null | Standalone gradient-baked SVG from /api/trace |
| `character` | string | Active roster character name (when contractSvg is null) |
| `template` | string or null | Active shape template name (when started from a template) |
| `accessory` | string | Accessory name (`'none'` = bare) |
| `theme` | string | Named palette from mascotThemes.js |
| `customGradient` | string or null | Override gradient string `'#a,#b@0.5,#c'` |
| `behavior` | object | Partial overrides on DEFAULT_BEHAVIOR (only nudged keys) |

The `stageCharacter` logic in `+page.svelte`:
- If `contractSvg` is set (traced PNG or template): register it as a blob URL
  under the synthetic key `__traced__` in the `CHARACTERS` map, then render that.
- Otherwise: render `iconState.character` (the roster name directly).

This means the Mascot engine always uses a character name + URL — the difference
between a traced custom icon and a built-in is invisible to the engine.

---

## Layer 3: The mascot engine (`src/lib/components/mascot/`)

The engine is a **copy-portable folder**: it imports nothing outside itself
except `svelte`, `svelte/store`, and `$app/environment`. To use it in a sibling
app: `cp -r src/lib/components/mascot /other-app/src/lib/components/`.

```
mascot/
  index.js              — Public API (re-exports everything the app needs)
  Mascot.svelte         — The top-level component (renders the SVG stage)
  DisplayMascot.svelte  — Simplified display-only variant
  GradientDefs.svelte   — Injects gradient <defs> into the layout SVG
  mascotTheme.js        — Theme store: defineMascotThemes, setTheme, getThemeColor
  characters.js         — CHARACTERS map: name -> Vite-resolved art URL
  accessories.js        — ACCESSORIES map: name -> { label, svg, personality }
  anchors.js            — Accessory anchor system (auto-fit hats to any silhouette)
  behaviors.js          — DEFAULT_BEHAVIOR, BEHAVIOR_PROFILES, resolveBehavior
  gradients.js          — Gradient stop computation
  gradientConfig.js     — Gradient configuration
  gradientAnimator.js   — RAF-based gradient animation
  eyeTracking.js        — Mouse/pointer tracking -> eye offset
  animationConfig.js    — All timing constants, state machine definitions
  personality.js        — Mood/personality layer
  mascot-animations.css — CSS keyframes for wobble, float, pulse, blink
  mascotTheme.css        — (generated) CSS vars per named theme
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

### Single-instance constraint

`stores/mascotState.js` and the blink/animation/gradient services hold
module-level state. This means **one `<Mascot>` per page**. The mascot is a
hero element. If multiple instances are needed, the stores would need to be
refactored to accept an instance key.

### Theme injection

The layout (`+layout.svelte`) calls `defineMascotThemes(iconThemes)` once at
module evaluation time, then `ensureMascotThemeStyles()` in `onMount` to inject
CSS variables into the document. The hidden gradient `<svg>` in the layout makes
`<GradientDefs />` available to any `<use>` inside `<Mascot>`.

### Eyes as franchise constant — why this matters

The canonical eye paths are organic teardrops with specific proportions and
placement tuned to read correctly at all sizes. They are not ellipses. Replacing
them with `<ellipse>` elements (or redrawn paths) breaks blink (the scaleY
transform on blink needs a path, not an SVG primitive) and loses the visual
character.

The separation of `mascot-eye-left-path` and `mascot-eye-right-path` as
**distinct top-level paths** (not children of the body group) is what lets the
engine translate and scale each eye independently for tracking and blinking.

---

## The two SVG flavours

The machine produces two SVG files per character and the webapp uses both:

| Flavour | Where | What it contains | Use |
|---|---|---|---|
| **Contract SVG** | `<name>.svg` | Hidden library (`width=0 height=0 display:none`), four bound IDs, no inline gradient | Drop into mascot engine, copy to clipboard, sibling apps |
| **Render SVG** | `<name>.render.svg` | Standalone 1024x1024, gradient baked as `<defs>`, cream bg rect, all layers visible | Rasterization with rsvg-convert, icon set export, preview PNG |

`contractToRender()` in `export.js` can bake a contract SVG into a render SVG
client-side (for shape templates that never go through `/api/trace`).

---

## API endpoints

### POST /api/trace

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

### POST /api/export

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
reference character). The anchor system in `anchors.js` lets them auto-fit any
other silhouette without per-combo tuning.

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

## What is intentionally outside this document

- The internals of the Mascot animation state machine (`animationService.js`,
  `blinkService.js`) — documented in `src/lib/components/mascot/README.md`.
- The mascot theme CSS variable injection (`mascotTheme.js`,
  `mascotThemes.css`) — follow the pattern in `+layout.svelte`.
- The TalkType golden source — this codebase diffs against that to pick up
  upstream improvements to the engine.
