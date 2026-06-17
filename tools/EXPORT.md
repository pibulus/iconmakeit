# iconmakeit — what the webapp exports

The webapp playground (`src/routes/+page.svelte`) is the **cute, shareable face**
on top of the icon machine. Its export actions live in
`src/lib/export.js` and are deliberately small, dependency-free, and browser-safe
(every function guards on `typeof window`).

> **The CLI is the primary internal path.** `tools/make-icon.sh` is how the
> mascot/icon family actually gets minted — PNG in, gold-class family-contract
> SVG out (background + body + the **canonical eyes** from `eyes.svg`). The
> webapp does not trace or re-assemble; it dresses up an already-correct mascot
> and hands you copy/download conveniences.

## The four export actions (`src/lib/export.js`)

| function                             | what it does                                                                                                                                                                                  |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `copyContractSvg(svg)`               | Copies the **family-contract** SVG string to the clipboard (Clipboard API, with a legacy `execCommand` fallback). Returns `Promise<boolean>`.                                                 |
| `downloadSvg(svg, name)`             | Triggers a `<name>.svg` file download of the family-contract SVG string. Returns `boolean`.                                                                                                   |
| `downloadIconSet(renderSvg, name)`   | POSTs the **render** SVG to `/api/export`; the server rasterizes + zips an icon set and the browser downloads `<name>-iconset.zip`. Returns `Promise<boolean>` (throws on a non-OK response). |
| `componentSnippet(character, theme)` | Pure string helper → `{ snippet, install }`: a paste-ready `<Mascot character="…" theme="…" />` plus a one-line install note.                                                                 |

### Two SVG flavours, on purpose

- **Contract SVG** — the portable character library: `viewBox 0 0 1024 1024` with
  the bound ids `mascot-background`, `mascot-body-path`, `mascot-eye-left-path`,
  `mascot-eye-right-path` (+ optional `mascot-detail-path`). This is what you
  drop into the mascot engine as a new character. `copyContractSvg` /
  `downloadSvg` ship this.
- **Render SVG** — the standalone, gradient-baked preview (the `.render.svg` the
  CLI also emits). This is what `downloadIconSet` sends to the server for
  rasterization, because it stands alone without the live theme engine.

## The `/api/export` endpoint (consumed by `downloadIconSet`)

`downloadIconSet` does:

```
POST /api/export
Content-Type: application/json
{ "svg": "<render svg string>", "name": "myicon" }
→ 200, body = application/zip  (downloaded as myicon-iconset.zip)
```

The server side is expected to run on the Pi (adapter-node) where `magick` +
`rsvg-convert` are available, producing PNG sizes + the SVG bundled into a zip.
That route is built separately; `export.js` only needs it to return a zip blob.

## Why no third-party deps

Clipboard, `Blob`, `URL.createObjectURL`, and `fetch` are all platform APIs.
Keeping `export.js` dependency-free keeps the webapp light and the mascot engine
folder portable — same philosophy as the CLI: copy the parts that don't change.
