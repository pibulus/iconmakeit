# iconmakeit 🎨

**Dress up a little mascot.** Pick a character, give it a hat, recolor it — make a
cute animated guy in seconds. A tiny icon-making playground built on the modular
[softstack-mascot](https://github.com/pibulus/softstack-mascot) system.

The living mascot does the rest: cursor eye-tracking, animated gradient, daily mood,
blink, easter eggs. You just pick character × hat × color.

## Stack
SvelteKit · Svelte 5 · Tailwind + DaisyUI · `@sveltejs/adapter-node`.
Mascot kit copied from softstack-mascot (characters, accessories, themes).

## Dev
```bash
npm install
npm run dev      # http://localhost:3003
npm run build
npm run check
```

## Roadmap
- Export the finished mascot as SVG / PNG (so people can take their little guy).
- More characters + hats. Shareable links.

## Deploy
Self-hosted on a Raspberry Pi. Target domain: **iconmakeit.app**.

---
Part of the drag-into-mascot micro-app family (DrShrink · metaflush · cryptkeep · iconmakeit).
