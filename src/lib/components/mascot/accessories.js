// ===================================================================
// MASCOT ACCESSORIES — the "new hat" wardrobe (à la Malibu Stacey)
// ===================================================================
//
// STYLE CONTRACT (the inspo): every accessory is SOLID INK — the same black
// as the body outline, same chunky weight — so it reads as part of the SAME
// drawing, not a sticker. Hats OVERLAP the crown (their bottom edge dips
// below the head outline) and many sit slightly tilted. No colour fills;
// the only non-ink allowed is a translucent "glass" (monocle, head-mirror).
//
// Each accessory is SVG markup authored in the SAME 0 0 1024 1024 viewBox as
// the mascot art. Accessories render in a layer ABOVE the body but INSIDE the
// wobble group, so they ride the float/wobble/spin with the mascot.
//
// Coordinate cheat-sheet (1024 viewBox, art centered ~512,512):
//   - the ghost reference crown line is y ≈ 104 — hat bottoms dip to ~170-260
//   - eyes sit ~ (430,540) and (600,540); faceCenter reference is (513,463)
//   - below the face (moustache/pipe): y ≈ 600 … 780
//
// `anchor` declares which anchor point the accessory hangs off (anchors.js):
//   "headTop"    — hats; auto-fits the crown of ANY silhouette
//   "faceCenter" — must align exactly with the canonical eyes (patch, monocle)
//   "chin"       — face-bottom items; scales with body height (moustache, pipe)
//
// Modular: any mascot + any accessory. To add one, append an entry whose `svg`
// draws in the 1024 space and declare its `anchor`.

const INK = "#0e1512"; // shared neo-brutalist outline ink

export const ACCESSORIES = {
  none: {
    label: "No hat",
    anchor: "headTop",
    svg: "",
  },

  // ── HATS — solid ink, worn not floating ─────────────────────────────

  // Party cone — tilted like it was put on in a hurry, pom on top.
  "party-hat": {
    label: "Party hat",
    anchor: "headTop",
    svg: `
      <g transform="rotate(-14 512 160)" stroke="${INK}" stroke-width="22" stroke-linejoin="round" stroke-linecap="round">
        <path d="M 512 -78 L 664 196 Q 512 252 360 196 Z" fill="${INK}"/>
        <circle cx="512" cy="-88" r="36" fill="${INK}"/>
      </g>
    `,
  },

  // Top hat — tall, proud, brim resting right on the crown.
  "top-hat": {
    label: "Top hat",
    anchor: "headTop",
    svg: `
      <g stroke="${INK}" stroke-width="22" stroke-linejoin="round">
        <rect x="292" y="116" width="440" height="70" rx="30" fill="${INK}"/>
        <path d="M 366 150 L 366 -88 Q 366 -116 394 -116 L 630 -116 Q 658 -116 658 -88 L 658 150 Z" fill="${INK}"/>
      </g>
    `,
  },

  // Fedora — pinched crown, wide flat brim. Detective energy.
  fedora: {
    label: "Fedora",
    anchor: "headTop",
    svg: `
      <g stroke="${INK}" stroke-width="22" stroke-linejoin="round">
        <path d="M 372 154 L 408 -26 Q 414 -52 440 -52 L 584 -52 Q 610 -52 616 -26 L 652 154 Z" fill="${INK}"/>
        <rect x="248" y="142" width="528" height="58" rx="29" fill="${INK}"/>
      </g>
    `,
  },

  // Bowler — polite dome + short brim. Old-timey.
  bowler: {
    label: "Bowler",
    anchor: "headTop",
    svg: `
      <g stroke="${INK}" stroke-width="22" stroke-linejoin="round">
        <path d="M 360 160 Q 360 -34 512 -34 Q 664 -34 664 160 Z" fill="${INK}"/>
        <rect x="302" y="146" width="420" height="54" rx="27" fill="${INK}"/>
      </g>
    `,
  },

  // Cap — round dome with a stubby brim flicked to the side.
  cap: {
    label: "Cap",
    anchor: "headTop",
    svg: `
      <g stroke="${INK}" stroke-width="22" stroke-linejoin="round" stroke-linecap="round">
        <path d="M 352 186 Q 352 8 512 8 Q 672 8 672 186 Q 512 232 352 186 Z" fill="${INK}"/>
        <path d="M 648 74 Q 792 84 788 156 Q 716 196 646 178 Z" fill="${INK}"/>
        <circle cx="512" cy="0" r="20" fill="${INK}"/>
      </g>
    `,
  },

  // Crown — royalty, zigzag points with little ball tips.
  crown: {
    label: "Crown",
    anchor: "headTop",
    svg: `
      <g stroke="${INK}" stroke-width="22" stroke-linejoin="round" stroke-linecap="round">
        <path d="M 366 204 L 352 44 L 442 128 L 512 8 L 582 128 L 672 44 L 658 204 Q 512 248 366 204 Z" fill="${INK}"/>
        <circle cx="350" cy="36" r="20" fill="${INK}"/>
        <circle cx="512" cy="-2" r="20" fill="${INK}"/>
        <circle cx="674" cy="36" r="20" fill="${INK}"/>
      </g>
    `,
  },

  // Floppy hat — wide brim pulled down over one eye. Mysterious wanderer.
  "floppy-hat": {
    label: "Floppy hat",
    anchor: "headTop",
    svg: `
      <g transform="rotate(-9 512 220)" stroke="${INK}" stroke-width="22" stroke-linejoin="round">
        <path d="M 384 196 Q 402 34 512 34 Q 630 34 648 196 Z" fill="${INK}"/>
        <path d="M 178 214 Q 512 136 846 214 Q 776 300 512 296 Q 248 300 178 214 Z" fill="${INK}"/>
      </g>
    `,
  },

  // Wizard hat — tall bent cone + wide brim. The arcane headwear (pairs with
  // the "wizard" trait — riddles and cosmic nonsense).
  "wizard-hat": {
    label: "Wizard hat",
    anchor: "headTop",
    svg: `
      <g stroke="${INK}" stroke-width="22" stroke-linejoin="round" stroke-linecap="round">
        <ellipse cx="512" cy="188" rx="262" ry="50" fill="${INK}"/>
        <path d="M 512 196
                 C 468 196 416 188 398 172
                 C 430 62 470 -34 548 -120
                 C 588 -88 594 -40 588 4
                 C 610 38 630 96 646 160
                 C 612 190 558 196 512 196 Z" fill="${INK}"/>
        <circle cx="556" cy="-122" r="22" fill="${INK}"/>
      </g>
    `,
  },

  // Beanie — slouchy knit with a pom.
  beanie: {
    label: "Beanie",
    anchor: "headTop",
    svg: `
      <g stroke="${INK}" stroke-width="22" stroke-linejoin="round">
        <path d="M 334 186 Q 334 36 512 36 Q 690 36 690 186 Z" fill="${INK}"/>
        <rect x="312" y="172" width="400" height="56" rx="28" fill="${INK}"/>
        <circle cx="512" cy="24" r="34" fill="${INK}"/>
      </g>
    `,
  },

  // Sombrero — tall crown, huge brim swept up at the edges. Festive.
  sombrero: {
    label: "Sombrero",
    anchor: "headTop",
    svg: `
      <g stroke="${INK}" stroke-width="22" stroke-linejoin="round" stroke-linecap="round">
        <path d="M 158 176 Q 148 148 180 152 Q 512 122 844 152 Q 876 148 866 176 Q 826 250 512 258 Q 198 250 158 176 Z" fill="${INK}"/>
        <path d="M 404 166 Q 418 4 512 4 Q 606 4 620 166 Z" fill="${INK}"/>
      </g>
    `,
  },

  // ── FACE — aligned to the canonical eyes ────────────────────────────

  // Pirate eye-patch — solid patch over the left eye + strap across.
  "pirate-patch": {
    label: "Pirate patch",
    anchor: "faceCenter",
    svg: `
      <g stroke="${INK}" stroke-width="18" stroke-linecap="round" stroke-linejoin="round">
        <path d="M 360 360 L 470 520 M 470 520 L 760 430" fill="none" stroke-width="24"/>
        <path d="M 388 480
                 q 0 -22 22 -22 l 120 0 q 22 0 22 22 l 0 96
                 q 0 30 -28 40 l -56 20 q -24 8 -48 0 l -28 -12
                 q -26 -10 -26 -40 z" fill="${INK}"/>
      </g>
    `,
  },

  // Monocle — over the right eye, with a dangling chain.
  monocle: {
    label: "Monocle",
    anchor: "faceCenter",
    svg: `
      <g stroke="${INK}" fill="none" stroke-linecap="round">
        <circle cx="600" cy="540" r="92" stroke-width="22" fill="rgba(255,255,255,0.2)"/>
        <path d="M 690 560 Q 720 660 660 720" stroke-width="12"/>
      </g>
    `,
  },

  // Doctor's head-mirror — the one non-ink accent: a pale glass disc.
  "head-mirror": {
    label: "Head mirror",
    anchor: "headTop",
    svg: `
      <g stroke="${INK}" stroke-width="26" stroke-linecap="round">
        <path d="M 370 296 Q 560 240 700 296" fill="none"/>
        <circle cx="704" cy="292" r="82" fill="rgba(255,255,255,0.72)" stroke-width="22"/>
        <circle cx="704" cy="292" r="26" fill="${INK}" stroke="none"/>
      </g>
    `,
  },

  // ── BELOW THE FACE — scale with body height ─────────────────────────

  // Moustache — bold curled handlebar under the eyes.
  moustache: {
    label: "Moustache",
    anchor: "chin",
    svg: `
      <g fill="${INK}" stroke="none">
        <path d="M 512 632
                 C 486 648 452 656 412 654
                 C 356 651 318 632 296 596
                 C 286 626 296 658 330 678
                 C 300 676 280 660 272 632
                 C 268 668 290 700 332 710
                 C 388 722 452 706 492 668
                 C 504 658 510 646 512 632 Z"/>
        <path d="M 512 632
                 C 538 648 572 656 612 654
                 C 668 651 706 632 728 596
                 C 738 626 728 658 694 678
                 C 724 676 744 660 752 632
                 C 756 668 734 700 692 710
                 C 636 722 572 706 532 668
                 C 520 658 514 646 512 632 Z"/>
      </g>
    `,
  },

  // Fanged smile — a simple line smile with a tiny sharp fang at each corner.
  "fang-smile": {
    label: "Fangs",
    anchor: "chin",
    svg: `
      <g fill="none" stroke="${INK}" stroke-width="20" stroke-linecap="round" stroke-linejoin="round">
        <path d="M 420 632 Q 512 700 604 632" />
        <path d="M 432 650 L 452 650 L 442 690 Z" fill="${INK}" stroke="none"/>
        <path d="M 572 650 L 592 650 L 582 690 Z" fill="${INK}" stroke="none"/>
      </g>
    `,
  },

  // Pipe — solid ink, classy; smoke puffs are ink outlines.
  pipe: {
    label: "Pipe",
    anchor: "chin",
    svg: `
      <g stroke="${INK}" stroke-width="20" stroke-linejoin="round" stroke-linecap="round">
        <path d="M 600 660 L 760 660 Q 800 660 800 700 L 800 720 Q 800 770 750 770 L 700 770 Q 640 770 620 720 Z" fill="${INK}"/>
        <path d="M 600 660 L 470 690" fill="none" stroke-width="26"/>
        <g class="acc-smoke">
          <circle cx="820" cy="596" r="18" fill="none" stroke-width="14"/>
          <circle cx="858" cy="532" r="26" fill="none" stroke-width="14"/>
        </g>
      </g>
    `,
  },
};

// ── BEHAVIOR NUDGES — the hat changes him before he's even alive ──────
// Multipliers over DEFAULT_BEHAVIOR (behaviors.js semantics: blinkGap higher =
// blinks less; wobbleSpeed higher = slower/looser; eyeTracking higher = follows
// more; gradientMotion higher = calmer colours). Worn accessories compose
// multiplicatively and the user's own sliders still override everything.
const ACCESSORY_BEHAVIOR = {
  "party-hat": { wobbleSpeed: 0.8, blinkGap: 0.85, gradientMotion: 0.85 }, // bouncy, sparkly
  "top-hat": { wobbleSpeed: 1.2, blinkGap: 1.15 }, // dignified calm
  fedora: { eyeTracking: 1.3, wobbleSpeed: 1.1 }, // watchful
  bowler: { doubleBlinkChance: 1.4, wobbleSpeed: 1.05 }, // polite tick-tock
  cap: { wobbleSpeed: 0.85, doubleBlinkChance: 1.2 }, // loose, playful
  crown: { wobbleSpeed: 1.35, blinkGap: 1.3, eyeTracking: 0.85 }, // regal stillness
  "floppy-hat": { eyeTracking: 0.7, blinkGap: 1.1, wobbleSpeed: 1.15 }, // shy
  "wizard-hat": { gradientMotion: 0.75, wobbleSpeed: 1.2, blinkGap: 1.2 }, // mystic shimmer
  beanie: { blinkSpeed: 1.25, wobbleSpeed: 1.25 }, // sleepy slacker
  sombrero: { wobbleSpeed: 1.3, blinkGap: 1.25, blinkSpeed: 1.2 }, // siesta
  "pirate-patch": { eyeTracking: 1.25, blinkGap: 0.9 }, // alert lookout
  monocle: { eyeTracking: 1.35, doubleBlinkChance: 1.3 }, // scrutiny
  "head-mirror": { eyeTracking: 1.2, blinkSpeed: 0.85 }, // clinical focus
  moustache: { wobbleSpeed: 1.1 }, // distinguished
  "fang-smile": { blinkGap: 0.85, gradientMotion: 0.9 }, // spooky glee
  pipe: { wobbleSpeed: 1.25, blinkGap: 1.25 }, // contemplative
};

/**
 * Compose the behavior nudges of the worn accessories into one partial
 * behavior object (multiplied together, clamped to the tuner's 0.5–1.6 range).
 * Merge order: character profile → these nudges → the user's slider overrides.
 */
export function accessoryBehaviorNudges(names) {
  const out = {};
  for (const name of Array.isArray(names) ? names : [names]) {
    const b = ACCESSORY_BEHAVIOR[name];
    if (!b) continue;
    for (const [k, v] of Object.entries(b)) {
      out[k] = Math.min(1.6, Math.max(0.5, (out[k] ?? 1) * v));
    }
  }
  return out;
}

/** List accessory names for pickers. */
export function getAccessoryNames() {
  return Object.keys(ACCESSORIES);
}

/** Resolve an accessory by name (falls back to none). */
export function getAccessory(name) {
  return ACCESSORIES[name] || ACCESSORIES.none;
}
