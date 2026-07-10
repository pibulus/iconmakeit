# iconmakeit — Roadmap 🎨

Living candidate list. North star: **make a little guy and ship a whole icon set in
seconds — drop a drawing or pick a mascot, dress it up, export.**

## ✅ v1 (built — leveled up well, not deployed yet)

- Visual factory: ControlPanel (drop-zone → character → hat → gradient → behavior →
  export), big live mascot STAGE
- **PNG → SVG trace** via `/api/trace` (returns the family-contract SVG)
- Export: copy contract SVG, download full **icon set**, component snippet
- Character × accessory × theme, live recolour, full SEO/OG

## ✅ v2 landed (feat/soul-alive-mode)

- **Alive mode** — the designed icon wakes up: mood/memory/voice (soul engine),
  RimWorld trait stacking, manic-kawaii persona, reason-first protocol
- **World senses** — worldSense.js: city (from the clock's timezone, no GPS),
  live weather (open-meteo, keyless), battery, network, dark-mode. Feeds the
  prompt ("right here right now"), the mood heat, and the Hebbian vector; the
  "noticing" register makes him comment on the REAL world. Transparency
  readout in the brain panel.
- **🐣 Hatch as pet app** — the buttonspa hosted-PWA pattern: the pet is
  base64-encoded INTO the url (/pet/<id>, petCodec.js), the server regenerates
  the page + manifest + PNG icons per-request (no accounts, no DB). Install
  from the link = your glitch pet as its own home-screen app.
- **Solid-ink wardrobe + anchors** — hats sit on the crown of any silhouette,
  scaled to head width; exports (icon set + pet icons) bake the accessories.
- **Identity layer** — arbitrary tastes rolled at birth (fav colour/food, a
  small fear, a lucky d20), DAILY fascination dice, an episodic diary, and a
  starsign-unlocked horoscope register. Soul card in the brain panel.
- **The juice** — directional poke squish (+ the pulse() bug that made pokes
  invisible for months), hat-lag secondary motion, mood eyelids, side-pitched
  boops, dress-up blink reflex.
- **Sudden colours** — impulse flashes (poke blush, TASTING fed images — the
  body flashes the food's colour), mood saturation posture, glitch hue snaps.

## 🎯 next up (pick-up point after feat/soul-alive-mode)

- **Merge feat/soul-alive-mode → main + deploy** — the branch is green (lint 0,
  build ✓, all verified live in-browser). ONE deploy requirement: set
  `OPENROUTER_API_KEY` in the prod env or the pets speak kaomoji-only.
- **Juice wishlist (cheap wins scoped, not built):** drag-to-stretch taffy
  physics (spring exists in creatureFx, needs pointer-move wiring — the
  juiciest remaining thing); cursor-proximity excitement (eyeTracking already
  computes distances, unused); eyes glance UP at a newly-added hat; mood-pitched
  boops (feral squeaks higher — Weightless takes a frequency option).
- **Trait hijack** — let a maxed leaning occasionally override the register
  roll outright ("won't answer, too busy thinking about soup cans today") —
  RimWorld-style visible obsession spirals.
- **Pet PWA polish** — tiny service worker for offline shell; name-your-pet
  field in the HatchModal (codec already carries `n`).

## 🎯 v2 candidates

- **Deploy to iconmakeit.app** (Porkbun → Cloudflare → Pi)
- **Icons** for the app itself from a default mascot
- **More characters + hats** in the shared kit (everything benefits — it's the source)
- **Export presets** — favicon bundle, PWA manifest icons, Apple touch set, social og
  card, all in one zip (it already does icon sets — make the presets one-click)
- **Shareable link** — encode the character/hat/theme in a URL so a "little guy" is shareable
- **Mascot → the family pipeline** — "make a mascot here, get the `mascot-paths.svg`
  ready to drop into a new family app" (closes the loop: iconmakeit feeds the factory)
- **Contributor**: premium hat/character packs, higher-res exports, brand-colour palettes
- Real checkout (shared family supporter system)

## ✋ Not doing

Server-side rendering of icons (it's all client-side), accounts.

---

_Part of the drag-into-mascot family — and the art source for the whole kit.
See `apps/_ideas/`._
