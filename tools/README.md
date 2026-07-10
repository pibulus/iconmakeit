# iconmakeit/tools — the icon machine

**iconmakeit is the center of truth for the SoftStack mascot/icon family.** The
gold-class original lives in TalkType (the `ghost`). This is where it becomes
_reusable_: draw a PNG, get a family-consistent mascot icon.

## The one lesson

> **Copy the parts that don't change. Trace the one part that does.**

What changes per icon: **the body silhouette.** That's it.
What never changes: **the eyes, the gradient engine, blink, eye-tracking, the
whole animation apparatus.** Those are finished, shipped, gold-class code. They
get **copied**, never rewritten.

The committed gravestone went wrong because someone re-drew the eyes as plain
ellipses instead of copying the ghost's eye paths — we hand-rolled a worse version
of code that already existed. `eyes.svg` exists to make that mistake impossible.

## Files

| file               | what it is                                                                                                                                                                                                            |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `eyes.svg`         | **The canonical eyes** — gold ghost teardrop paths, copied verbatim from TalkType's `ghost-paths.svg` (only the id prefix changed `ghost-`→`mascot-`). The franchise constant. The single source. Don't redraw these. |
| `make-icon.sh`     | The machine. PNG in → mascot SVG out, with canonical eyes pasted + gradient applied. One command.                                                                                                                     |
| `flatten-v2.mjs`   | The assembler. Trace output → family-contract SVG. Default eyes = pasted from `eyes.svg`. Supports bevel + tinted detail layers.                                                                                      |
| `png-to-mascot.md` | The trace recipe (magick floodfill → potrace) `make-icon.sh` automates.                                                                                                                                               |

## Use it

```bash
tools/make-icon.sh ~/Desktop/myicon.png \
  --name myicon \
  --grad '#fcd9a8,#e8b9c8@0.5,#bca7e0' \
  --ink '#1a1730'
```

Outputs into `src/lib/components/mascot/art/`:

- `myicon.svg` — the character (background + body + **the canonical eyes**)
- `myicon.render.svg` — gradient preview
- `myicon.png` — 1024px render so you can eyeball it

Tuning flags: `--thickness N` (outline chunkiness), `--scale N` (subject size in
the 1024 canvas), `--fuzz N` (bg separation %), `--bg R,G,B` (source bg color).

## The contract (every character SVG)

viewBox `0 0 1024 1024`, four bound ids the Mascot engine renders:
`mascot-background` (gradient-filled silhouette), `mascot-body-path` (chunky navy
even-odd ring, optional bevel + tinted-detail sibling), `mascot-eye-left-path` /
`mascot-eye-right-path` (**the canonical eyes — separate paths so blink +
eye-tracking work**). An optional `mascot-detail-path` carries tinted engravings
(cracks, logos) over the gradient but under the eyes.

## Family

iconmakeit (center of truth) → cryptkeep, dr_shrink, metaflush, … each copies the
mascot engine + uses this machine to mint its own character. Gold source for the
eyes/engine: TalkType `ghost`.
