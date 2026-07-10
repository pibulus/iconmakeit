# Contributing to iconmakeit

iconmakeit is the center of truth for the SoftStack mascot family. Changes
here ripple outward to every sibling app. Read this before adding anything.

## The one rule before everything else

> **Never redraw the eyes.**

The canonical eye paths (the gold-class TalkType ghost teardrops) live in
`tools/eyes.svg`. The Mascot engine blinks and tracks by applying transforms
to `mascot-eye-left-path` and `mascot-eye-right-path` as separate path
elements. If you replace them with `<ellipse>` primitives, plain circles, or
redrawn paths, blink breaks and the visual character degrades.

The same eye paths are also inlined as string constants (`EYE_LEFT`,
`EYE_RIGHT`) in `src/lib/shapeEngine.js`, so every generated shape carries
the franchise eyes without a fetch. Do not change those constants.

When `tools/make-icon.sh` runs, it calls `flatten-v2.mjs --eyes-svg eyes.svg`.
That flag pastes the canonical paths verbatim. Do not replace it with `--eyes`
(ellipses) or `--eye-left-svg / --eye-right-svg` (traced masks) unless you
have a documented, specific reason that the canonical eyes genuinely do not
work for the character in question.

---

## How to add a character

A character is a family-contract SVG in `src/lib/components/mascot/art/`.
The simplest path is through the CLI machine.

**Step 1 — draw and trace**

Draw your character on a plain background, export as PNG, then:

```bash
tools/make-icon.sh ~/Desktop/mycharacter.png \
  --name mycharacter \
  --grad '#hex1,#hex2@0.5,#hex3' \
  --ink '#1a1730'
```

Tune `--thickness` (outline chunkiness, default 22), `--scale` (subject size
in the 1024 canvas, default 940), and `--fuzz` (background separation %,
default 20) until the trace looks right. Check the rendered `mycharacter.png`.

The command writes `mycharacter.svg` into `src/lib/components/mascot/art/`.
Vite's `import.meta.glob` auto-discovers it and `characters.js` maps it to
the friendly name `mycharacter` — no registration step needed.

**Step 2 — verify the contract**

Open `mycharacter.svg` and confirm:

- `viewBox="0 0 1024 1024"`
- `id="mascot-background"` is present
- `id="mascot-body-path"` is present with `fill-rule="evenodd"`
- `id="mascot-eye-left-path"` and `id="mascot-eye-right-path"` are present
  and contain the canonical teardrop paths (not ellipses)
- The file has `width="0" height="0" style="display: none;"` (it is a hidden
  path library, not a visible SVG)

**Step 3 — add a behavior profile (optional but encouraged)**

In `src/lib/components/mascot/behaviors.js`, add an entry to
`BEHAVIOR_PROFILES`:

```js
mycharacter: {
  ...DEFAULT_BEHAVIOR,
  blinkGap: 1.1,        // slightly less frequent blinks
  wobbleSpeed: 0.9,     // a bit bouncier
  mood: "friendly",
},
```

All keys are multipliers over the base timings (1.0 = family default). Only
set the keys that meaningfully differ from the default. The character's
personality lives here — not in geometry.

**Step 4 — add character anchors (optional)**

If you add accessories and they sit wrong on your new character, add an entry
to `CHARACTER_ANCHORS` in `src/lib/components/mascot/anchors.js`:

```js
mycharacter: {
  headTop:    [512, 130],   // where the crown of the head is
  faceCenter: [512, 460],   // midpoint between the eyes
  chin:       [512, 680],   // below the face
},
```

Only set values that differ from the ghost reference. Unspecified characters
get `autoAnchors(bbox)` which derives sane positions from the silhouette
bounding box. Most characters will not need an explicit entry.

---

## How the shape engine works (don't touch, but do understand)

`src/lib/shapeEngine.js` is the new heart of the on-ramp. It generates
silhouette paths in the browser from three slider values. The output is a
complete family-contract SVG with the canonical eyes inlined.

You should not need to modify the engine math. If you add a new base shape,
add an entry to `BASE_SHAPES`:

```js
export const BASE_SHAPES = {
  // existing entries…
  myshape: { kind: "super", roundness: 0.6, squish: 0.5, wonk: 0.2 },
};
```

And add a label chip in ControlPanel's `SHAPE_BASES` array:

```js
const SHAPE_BASES = [
  // existing entries…
  { value: "myshape", label: "My shape" },
];
```

The `kind` field routes to either the superellipse family (`"super"`), heart
(`"heart"`), or star (`"star"`) formula in `shapePoint()`. Custom polar
shapes that the superellipse cannot express go there.

**Do not add static template SVG files to `static/templates/`.** That pattern
is retired. All shapes come from the engine now.

---

## How to add an accessory

Accessories are SVG markup authored in the 1024 viewBox coordinate space,
defined in `src/lib/components/mascot/accessories.js`.

```js
"my-accessory": {
  label: "My Accessory",     // shown in the picker
  personality: "spry",       // optional: nudges mood when worn
  svg: `
    <g stroke="#0e1512" stroke-width="20" stroke-linejoin="round">
      <!-- your paths here, in 1024 coords -->
    </g>
  `,
},
```

**Coordinate reference** (1024 viewBox, art centered around 512,512):

- Hats / head adornments: `y ≈ -40 to 240`, centered `x ≈ 512`
- Over the eyes (patch/monocle): left eye sits around (430, 540), right around (600, 540)
- Below the face (moustache/pipe): `y ≈ 600 to 720`

Author your accessory against the ghost silhouette. If it sits wrong on
other characters, add entries to `CHARACTER_ANCHORS` in `anchors.js` (see
above). The `accessoryTransform()` function shifts the accessory `<g>` by
the delta between the reference anchors and the character's anchors — so
accessories authored once auto-fit every character.

Accessories are **stackable** — users can wear multiple at the same time.
Author each one to look good on its own; placement conflicts between items
are resolved via the Size / X / Y / Rotate sliders in the panel.

Use the shared ink constant (`const INK = "#0e1512"`) for outlines to
maintain the neo-brutalist look.

---

## How to add a theme

Themes are gradient palette objects in `src/lib/mascotThemes.js`. Each theme
needs a full set of color stop keys for the gradient engine.

```js
export const iconThemes = {
  // ... existing themes ...
  mytheme: {
    start: "#hex",
    startBright: "#hex",
    mid1: "#hex",
    mid1Bright: "#hex",
    mid2: "#hex",
    mid2Bright: "#hex",
    mid3: "#hex",
    mid3Bright: "#hex",
    end: "#hex",
    endBright: "#hex",
    glowPrimary: "rgba(r,g,b,1)",
    glowSecondary: "rgba(r,g,b,0.9)",
    glowTertiary: "rgba(r,g,b,0.8)",
    shadowColor: "rgba(r,g,b,0.3)",
    shadowColorBright: "rgba(r,g,b,0.4)",
    shadowColorBrightest: "rgba(r,g,b,0.5)",
  },
};
```

The theme name automatically appears in the webapp's gradient picker. The
`+layout.svelte` passes all themes to `defineMascotThemes()` at load time.

---

## How to add a behavior profile

See "How to add a character" Step 3. The behavior profiles in `behaviors.js`
serve as documented reference personalities for new characters. They are no
longer exposed as preset buttons in the UI — the panel only shows raw sliders.

If a new character has a strongly distinct personality worth preserving, add
a profile entry there. It documents intent and can be copy-pasted as a
starting point when minting the character.

---

## Svelte 4 conventions

All component code uses Svelte 4 syntax. Do not introduce Svelte 5 runes
(`$state`, `$derived`, `$props`, `$effect`, etc.).

| Pattern             | Correct                                           |
| ------------------- | ------------------------------------------------- |
| Component props     | `export let propName = defaultValue;`             |
| Reactive statements | `$: derivedValue = someExpression;`               |
| Event handlers      | `on:click={handler}`                              |
| Event dispatch      | `import { createEventDispatcher } from 'svelte';` |
| Slots               | `<slot />`                                        |
| Stores              | `import { writable } from 'svelte/store';`        |

Keep components in PascalCase (`ControlPanel.svelte`). Keep functions in
camelCase. Keep state mutation in named helper functions (see `iconState.js`
pattern: `setShape`, `setTheme`, `setAccessories`, etc.) so call sites stay
readable.

---

## The iconState contract

The editor's state lives in `src/lib/iconState.js`. If you add a new
configurable field, follow the established pattern:

1. Add the field to `createInitialState()` with a sensible default.
2. Add a named mutation helper function (`export function setMyField(value)`).
3. Update `resetState()` if the field should clear on reset.
4. Do not mutate the store directly from a component — always use the helpers.

---

## Running and checking

```bash
npm run dev       # dev server on localhost:3003
npm run build     # production build (adapter-node -> build/)
npm run check     # svelte-check (type checking)
npm run lint      # prettier + eslint
npm run format    # auto-format
```

Before submitting a change: run `npm run check` and `npm run lint`. They
must pass clean.

---

## What not to touch

- `src/lib/shapeEngine.js` math — the formulas, the eye constants, the
  smoothing function. Document a reason if you genuinely need to change
  something here.
- `src/lib/components/mascot/` internals — the engine is copy-portable and
  synced from TalkType (the golden source). Changes here should come from
  upstream diffs, not local one-offs.
- `tools/make-icon.sh` and `tools/flatten-v2.mjs` — the CLI machine. If the
  machine needs a new feature, document the reason; these files affect all
  future character minting.
- The four required SVG IDs (`mascot-background`, `mascot-body-path`,
  `mascot-eye-left-path`, `mascot-eye-right-path`) — the whole engine binds
  to these by name. Renaming or restructuring them breaks everything.
- The Contributor gate logic in `supporterService.js` — changes here affect
  revenue and should be discussed first.
