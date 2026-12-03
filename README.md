# iconmakeit

Make a little guy. Dress him up. Ship a full set of app icons in a minute flat.

Drop a drawing or bend a shape with sliders, stack hats and gradients, and export crisp favicons, PWA icons, and SVG mascots right from your browser.

**[Try it live at iconmakeit.app](https://iconmakeit.app)**

![iconmakeit](docs/media/screenshot-hero.png)

## What it does

- **Two ways in:** Drop a hand-drawn PNG to trace, or sculpt a round, heart, star, or blob mascot live with Roundness, Squish, and Wonk sliders.
- **Dress-up stage:** Layer hats, eyewear, expressions, outlines, and custom gradients with instant preview.
- **One-click export:** Outputs full favicon, Apple touch icon, PWA manifest icon sets, and reusable SVG mascots.

## Run it locally

```bash
git clone https://github.com/pibulus/iconmakeit.git
cd iconmakeit
npm install
npm run dev
```

Runs at `http://localhost:3003`. Requires Node 20+.

## Deep dive

- CLI pipeline, mascot SVG contract, and shape engine notes live in [`docs/GUIDE.md`](./docs/GUIDE.md).

## License

[MIT](LICENSE). Built by [Pablo](https://madebypablo.app) in Melbourne and Bangkok.
