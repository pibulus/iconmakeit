# iconmakeit — Glossary 📖

Shared vocabulary for humans and AIs working on this codebase.

## The big nouns

- **The machine** — the CLI trace pipeline (`tools/make-icon.sh`): PNG in,
  family-contract SVG out. Runs on the Pi.
- **The studio** — the webapp's design mode: stage left, ControlPanel right.
- **Family contract** — the SVG shape every mascot conforms to: hidden library,
  four bound ids (`mascot-background/-body-path/-eye-left-path/-eye-right-path`).
- **Contract SVG vs render SVG** — hidden library the engine binds, vs
  standalone gradient-baked 1024² file for rasterizing.
- **The canonical eyes** — THE franchise teardrop eye paths (from TalkType's
  ghost). Never redrawn, only transformed.
- **Shape engine** — generates the silhouette from params
  (`base/roundness/squish/wonk/points` + eye params) in the browser.
- **The soul** — `src/lib/soul/`: the brain that wakes the designed icon
  (mood, memory, voice, senses). Additive + reversible (see the
  reversibility contract in ARCHITECTURE Layer 4).
- **Alive mode** — the stage state where the soul is awake (vs design mode).
- **Glitch pet / hatched pet** — a design living at its own `/pet/<id>` URL as
  an installable PWA. The URL IS the pet (petCodec).

## Soul organs

- **Stat sheet / standing soul** — rolled-at-birth identity: one life
  obsession (interest), six leanings, four TASTES. Drifts hourly.
- **Tastes** — arbitrary birth-rolled opinions: favourite colour (never a
  colour name), favourite food, a small irrational fear, a lucky number (d20).
- **Daily fascination** — the 1d20-style obsession rerolled each calendar day.
- **Diary / moments** — episodic memory ("the day you first woke up"), capped
  at 30, age-worded. Third memory kind next to Hebbian + history.
- **Hebbian memory** — learned tendencies over the sense vector ("my human
  visits when it rains").
- **World senses** — the free/ethical live feeds: city-from-timezone, weather
  (open-meteo), battery, network, dark-mode, wikipedia on-this-day.
- **Registers** — the utterance dice: every idle line rolls a gear —
  banter / noticing / profound / goofy / interestFact / horoscope / askUser.
- **Noticing** — the register that riffs on ONE real world fact (the
  likeability engine).
- **Traits** — RimWorld-style costume voices (pirate patch → cuddly pirate),
  stacked from accessories + shape + eye extremes.
- **Reason-first / THINK-SAY** — the voice protocol: private scratch line,
  then one spoken SAY line; only SAY is shown.
- **Presence block** — the "right here, right now" prompt section (time, gap
  since last visit, moon, world bits).
- **Mood look** — mood → behavior dials (+ eyelid posture via `--mascot-lid`).
- **Impulse / spike** — a sudden colour flash decaying over the slow mood
  tint: poke blush, tasting a fed image, overstim pop.
- **Reincarnation** — Surprise-me reroll: new body + new standing soul; diary
  and fascination wiped.

## Engine & juice

- **Anchors** — per-silhouette accessory fit points (headTop/faceCenter/chin)
  + head-width scale; measured live via getBBox (studio) or shapeBBox (server).
- **Hat lag** — accessories' secondary motion (they sway a beat behind the body).
- **Directional squish** — poke a side, he leans away, squash pinned at the base.
- **Boop** — the side-pitched squishy poke sound (boopL/boopR).
- **Floaters / flayer** — kaomoji/glitch fragments drifting in a ring around
  the body (NOT speech — the bubble is the one speech channel).
- **Weightless** — the zero-asset procedural audio engine behind soundService.
- **Wobble group / spin pivot** — the mascot's static-class transform layers.
  JS-added classes must target THESE (reactive class templates wipe
  externally-added classes — see the memory note / Mascot.pulse comment).

## Commerce

- **Contributor** — the $9/year supporter tier gating trace, icon-set
  download, and custom colours. Hatching pets is free (growth loop).
