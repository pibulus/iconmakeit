# iconmakeit

Make a little guy. Dress him up. Ship a full icon set in a minute flat.

Drop your drawing, or build a shape with sliders — then stack hats, pick a
gradient, and export. The machine eats a PNG or a path and spits out
favicons, PWA icons, and an SVG contract that any sibling app can wear.

![iconmakeit](docs/media/screenshot-hero.png)

## The one lesson

> **Copy the parts that don't change. Trace the one part that does.**

Every SoftStack mascot shares the same eyes, the same gradient engine, the
same blink and eye-tracking machinery. None of that is rewritten per icon —
it is **copied** verbatim from `tools/eyes.svg` (the gold-class ghost eyes
from TalkType). The only thing that changes per character is the body
silhouette. That is the one thing we trace — or now, generate.

The gravestone went wrong once because someone redrew the eyes as plain
ellipses instead of copying the ghost's eye paths. `tools/eyes.svg` exists
to make that mistake impossible. The shape engine inlines those same paths
verbatim for every generated silhouette. `flatten-v2.mjs` defaults to
pasting them too; you have to opt in deliberately to anything else.

## The app's face IS the machine

The mascot on the homepage is not a hand-crafted character — it is built
by the shape engine itself. A wonky round badge generated live from params
(`roundness: 0.9, squish: 0.5, wonk: 0.4`). The brand face and the user's
icon come off the same conveyor belt. That is the point.

## Two on-ramps, one destination

Both on-ramps produce a **family-contract SVG** loaded into `iconState`.
The stage and export pipeline do not care which path you took.

| On-ramp      | How                                                                                                                                                               | When to use                         |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------- |
| Drop a PNG   | Upload your drawing; `/api/trace` runs `make-icon.sh`, returns contract + render SVG                                                                              | You drew a unique silhouette        |
| Make a shape | Pick a base (Round / Squarish / Blob / Heart / Star) then bend it with Roundness / Squish / Wonk sliders — `shapeEngine.js` generates the SVG live in the browser | No drawing, just want a shaped icon |

The old static template files and the "pick a signature mascot" roster
picker are gone. The shape engine does that job better — every shape is
tuneable, not fixed.

## Quickstart — webapp

Requirements: Node >= 20.18.1, npm >= 10.8.0.

```bash
npm install
npm run dev        # http://localhost:3003
npm run build      # adapter-node → build/
npm run check      # svelte-check type pass
npm run lint       # prettier + eslint
```

The webapp runs on `@sveltejs/adapter-node` (the output in `build/`) so it
deploys as a plain Node process. On the Pi it runs behind nginx; target
domain is **iconmakeit.app**.

### Environment variable

| Variable           | Purpose                                                                                                    |
| ------------------ | ---------------------------------------------------------------------------------------------------------- |
| `ICONMAKEIT_TOOLS` | Path to the `tools/` directory when running from the built bundle (the server auto-discovers it otherwise) |

## Quickstart — CLI (primary internal path)

The CLI is how new characters are actually minted. The webapp does not trace
or reassemble anything — it dresses up an already-correct mascot.

Requirements: `magick` (ImageMagick), `potrace`, `rsvg-convert`, `node`.

```bash
# Basic: PNG in, family-contract SVG out
tools/make-icon.sh ~/Desktop/myicon.png \
  --name myicon \
  --grad '#fcd9a8,#e8b9c8@0.5,#bca7e0' \
  --ink '#1a1730'
```

Outputs into `src/lib/components/mascot/art/`:

- `myicon.svg` — the family-contract library (background + body + canonical eyes)
- `myicon.render.svg` — standalone gradient preview (for rsvg-convert)
- `myicon.png` — 1024px render so you can eyeball it

### Tuning flags

| Flag          | Default            | Effect                                 |
| ------------- | ------------------ | -------------------------------------- |
| `--name`      | `icon`             | Basename for output files              |
| `--grad`      | sandstone-amethyst | Gradient stops: `#hex` or `#hex@0.5`   |
| `--ink`       | `#1a1730`          | Linework and eye colour                |
| `--thickness` | `22`               | Erode Disk radius (outline chunkiness) |
| `--scale`     | `940`              | Subject size in the 1024 canvas        |
| `--fuzz`      | `20`               | Background separation % for floodfill  |
| `--bg`        | `252,254,243`      | Source background colour as `R,G,B`    |
| `--out`       | mascot art dir     | Output directory                       |

## The shape engine

`src/lib/shapeEngine.js` generates silhouettes from three sliders, live in
the browser. No server round-trip, no static files to manage.

**Base shapes** seed the slider positions:

| Base     | Feel                                                      |
| -------- | --------------------------------------------------------- |
| Round    | Superellipse at n=2 — pure circle energy                  |
| Squarish | Superellipse at n≈8 — boxy, squircle-ish                  |
| Blob     | Round + wonk pre-loaded — organic from the jump           |
| Heart    | Chubby parametric heart — lobes, soft point               |
| Star     | 5-point radius oscillation — notch depth set by Roundness |

**Morph sliders** bend any base in real time:

| Slider    | What it does                                               |
| --------- | ---------------------------------------------------------- |
| Roundness | Square → circle (superellipse exponent)                    |
| Squish    | Tall → wide (aspect ratio, area roughly preserved)         |
| Wonk      | Smooth → wavy/organic (sinusoidal edge wobble, 6–10 lobes) |

`buildShapeContract()` emits a complete family-contract SVG — the four
required IDs including the canonical eyes — so the output slots straight
into the Mascot engine exactly like a traced PNG would.

## The family contract

Every character SVG produced by this machine (traced or generated) has the
same shape. The Mascot engine binds **four required IDs** in a
`viewBox="0 0 1024 1024"` canvas:

| ID                      | Role                                                           |
| ----------------------- | -------------------------------------------------------------- |
| `mascot-background`     | Solid silhouette, gradient-filled, rendered behind the body    |
| `mascot-body-path`      | Outer + inner contour, `fill-rule="evenodd"`, chunky navy ring |
| `mascot-eye-left-path`  | Left eye — separate path so blink and eye-tracking work        |
| `mascot-eye-right-path` | Right eye — separate path                                      |

An optional `mascot-detail-path` carries tinted interior detail above the
gradient but below the eyes. The engine ignores it; it is purely visual.

**The canonical eyes** (`mascot-eye-left-path` and `mascot-eye-right-path`)
are the gold-class TalkType ghost teardrop paths, copied verbatim from
`tools/eyes.svg` with only the id prefix changed. Do not redraw them. The
shape engine inlines them as constants for the same reason.

## Themes (gradients)

Four named palettes live in `src/lib/mascotThemes.js`:

| Name        | Feel                                |
| ----------- | ----------------------------------- |
| `purple`    | Violet to pink — the family default |
| `sunset`    | Orange to gold                      |
| `mint`      | Cyan to lime                        |
| `bubblegum` | Hot pink to sky blue                |

The gradient picker in the webapp selects one of these. **Custom gradient
colour swatches** (Contributor-gated) let you pick start and end colours
directly — the engine builds and registers a full palette from the two stops.

## Accessories

Modular hats and face adornments authored in the same 1024 viewBox, layered
above the body inside the wobble group (they ride the float with the mascot).

They **stack** — the picker is multi-select, so you can wear a sombrero _and_
a moustache at the same time. Built-in set: `pirate-patch`, `top-hat`,
`party-hat`, `cowboy-hat`, `sombrero`, `beanie`, `pipe`, `moustache`,
`fang-smile`, `monocle`, `head-mirror`.

**Fangs** (`fang-smile`) is a line smile with a sharp fang at each corner —
new in this redesign.

**Placement sliders** move and size all worn accessories as a group:

| Slider | Range             | Effect               |
| ------ | ----------------- | -------------------- |
| Size   | 0.6 – 1.6×        | Uniform scale        |
| X      | ±260 (1024-space) | Horizontal nudge     |
| Y      | ±260 (1024-space) | Vertical nudge       |
| Rotate | ±45°              | Spin the whole stack |

Each accessory can also declare a `personality` tag to nudge the mascot's
mood when worn. Positions auto-adjust per character via `anchors.js`.

## Behaviors

The behavior sliders in Step 3 expose motion multipliers in real time.
1.0 = family default on every key. No presets, no mood field — just the raw
levers.

| Slider           | Controls                                     |
| ---------------- | -------------------------------------------- |
| Blink frequency  | How often the mascot blinks                  |
| Blink snappiness | How fast each blink closes/opens             |
| Double-blinks    | Chance of a double-blink on each blink event |
| Wobble           | Float/bob speed                              |
| Eye-follow       | How closely the eyes track the pointer       |
| Colour shimmer   | Gradient animation speed                     |

## Contributor mode ($9/year)

Two features gate on Contributor status:

| Feature           | What it unlocks                                                                           |
| ----------------- | ----------------------------------------------------------------------------------------- |
| Download icon set | Full PWA icon bundle (favicons 16/32, PWA 72–512, maskable 512, apple-touch 180) as a zip |
| Trace your PNG    | Drop a drawing and run it through the CLI pipeline via `/api/trace`                       |
| Custom colours    | Two-stop colour picker that builds a live gradient palette                                |

Copy SVG to clipboard works for everyone.

## Export

| Action            | What you get                              | Gate        |
| ----------------- | ----------------------------------------- | ----------- |
| Copy SVG          | The family-contract SVG on your clipboard | Free        |
| Download icon set | Full PWA icon bundle as a zip             | Contributor |

The icon set export requires `rsvg-convert`, `magick`, and `zip` on the
server (all present on the Pi). The contract SVG copy works entirely in
the browser.

## Family

```
TalkType (gold source — the ghost eyes + mascot engine)
    |
    +-- iconmakeit (this repo — center of truth for the icon machine)
            |
            +-- cryptkeep   (uses mascot engine, body minted here)
            +-- dr_shrink   (same)
            +-- metaflush   (same)
            +-- ...
```

Every sibling app copies `src/lib/components/mascot/` (the portable engine
folder) and uses `tools/make-icon.sh` to mint its own character SVG.

## Stack

SvelteKit (Svelte 4 syntax) · Tailwind + DaisyUI · `@sveltejs/adapter-node`

> Note: `package.json` lists `svelte: "^5.0.0"` but all component code uses
> Svelte 4 syntax (`export let`, `on:click`, `createEventDispatcher`, `$:`
> reactive statements). Keep it that way.

## Screenshots

Stack accessories, tune behaviour, pick a gradient — all live:

![mix and match accessories](docs/media/screenshot-accessories.png)
