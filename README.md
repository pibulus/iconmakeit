# iconmakeit

The center-of-truth icon machine for the SoftStack mascot family — and a cute,
shareable webapp face on top. Drop a drawing or pick a shape, dress it up, and
ship a full PWA icon set in seconds.

![iconmakeit](docs/media/screenshot-hero.png)

## The one lesson

> **Copy the parts that don't change. Trace the one part that does.**

Every SoftStack mascot shares the same eyes, the same gradient engine, the same
blink and eye-tracking machinery. None of that is rewritten per icon — it is
**copied** verbatim from `tools/eyes.svg` (the gold-class ghost eyes from
TalkType). The only thing that changes per character is the body silhouette.
That is the one thing we trace.

The gravestone went wrong once because someone redrew the eyes as plain ellipses
instead of copying the ghost's eye paths. `tools/eyes.svg` exists to make that
mistake impossible. `flatten-v2.mjs` defaults to pasting the canonical eyes;
you have to opt in deliberately to anything else.

## Three on-ramps into the machine

All three resolve to the same thing: a family-contract SVG loaded into `iconState`.
The stage and export pipeline do not care which on-ramp you used.

| On-ramp | How | When to use |
|---|---|---|
| Drop a PNG | Upload your drawing; `/api/trace` runs `make-icon.sh`, returns contract + render SVG | You drew a unique silhouette |
| Pick a shape template | Choose from 8 pre-authored shapes (circle, squircle, blob, shield, tag, capsule, heart, rounded-square) | No drawing, just want a styled icon |
| Pick a signature mascot | Select `ghost` or `gravestone` from the built-in library | Franchise characters / quick test |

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
deploys as a plain Node process. On the Pi it runs behind nginx; target domain
is **iconmakeit.app**.

### Environment variable

| Variable | Purpose |
|---|---|
| `ICONMAKEIT_TOOLS` | Path to the `tools/` directory when running from the built bundle (the server auto-discovers it otherwise) |

## Quickstart — CLI (primary internal path)

The CLI is how new characters are actually minted. The webapp does not trace or
reassemble anything — it dresses up an already-correct mascot.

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

| Flag | Default | Effect |
|---|---|---|
| `--name` | `icon` | Basename for output files |
| `--grad` | sandstone-amethyst | Gradient stops: `#hex` or `#hex@0.5` |
| `--ink` | `#1a1730` | Linework and eye colour |
| `--thickness` | `22` | Erode Disk radius (outline chunkiness) |
| `--scale` | `940` | Subject size in the 1024 canvas |
| `--fuzz` | `20` | Background separation % for floodfill |
| `--bg` | `252,254,243` | Source background colour as `R,G,B` |
| `--out` | mascot art dir | Output directory |

## The family contract

Every character SVG produced by this machine has the same shape. The Mascot
engine binds **four required IDs** in a `viewBox="0 0 1024 1024"` canvas:

| ID | Role |
|---|---|
| `mascot-background` | Solid silhouette, gradient-filled, rendered behind the body |
| `mascot-body-path` | Outer + inner contour, `fill-rule="evenodd"`, chunky navy ring |
| `mascot-eye-left-path` | Left eye — separate path so blink and eye-tracking work |
| `mascot-eye-right-path` | Right eye — separate path |

An optional `mascot-detail-path` carries tinted interior detail (cracks, logos)
above the gradient but below the eyes. The engine ignores it; it is purely visual.

**The canonical eyes** (`mascot-eye-left-path` and `mascot-eye-right-path`) are
the gold-class TalkType ghost teardrop paths, copied verbatim from `tools/eyes.svg`
with only the id prefix changed. Do not redraw them.

## Themes (gradients)

Four named palettes live in `src/lib/mascotThemes.js`:

| Name | Feel |
|---|---|
| `purple` | Violet to pink — the family default |
| `sunset` | Orange to gold |
| `mint` | Cyan to lime |
| `bubblegum` | Hot pink to sky blue |

The gradient picker in the webapp selects one of these. Custom gradient strings
(`#hex,#hex@0.5,#hex`) can also be entered via the state store.

## Behaviors

Behavior profiles are multipliers over shared base timings — they express
character through **motion**, not geometry. All unlisted characters run the
`DEFAULT_BEHAVIOR` (all 1.0). Named profiles in `behaviors.js`:

| Character | Mood | Feel |
|---|---|---|
| `ghost` | friendly | The franchise baseline |
| `gravestone` | wary | Slow, heavy blink; reserved eye-follow; calm colour drift |
| `toiletroll` | cheery | Frequent, snappy blink; eager eye-follow; lively wobble |

The behavior sliders in the webapp expose these as real-time multipliers.

## Accessories

Modular hats and face adornments authored in the same 1024 viewBox, layered
above the body but inside the wobble group (they ride the float with the mascot).
Built-in: `pirate-patch`, `top-hat`, `party-hat`, `cowboy-hat`, `sombrero`,
`beanie`, `pipe`, `moustache`, `monocle`, `head-mirror`.

They **stack** — `<Mascot>` accepts an array, so you can wear a sombrero *and* a
moustache at once. The webapp's "Accessories — mix & match" picker is multi-select,
and an **accessory-size slider** (`accessoryScale`, 0.6–1.6×) scales them in place.
Each accessory can declare a `personality` tag to nudge the mascot's mood when
worn. Positions are auto-adjusted per character via `anchors.js`.

## Export

| Action | What you get |
|---|---|
| Copy SVG | The family-contract SVG on your clipboard (drop it into any family app) |
| Download icon set | Full PWA icon bundle (favicons 16/32, PWA 72–512, maskable 512, apple-touch 180) as a zip |

The icon set export requires `rsvg-convert`, `magick`, and `zip` on the server
(all present on the Pi). The contract SVG copy works entirely in the browser.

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
