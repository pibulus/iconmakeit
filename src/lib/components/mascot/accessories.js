// ===================================================================
// MASCOT ACCESSORIES — the "new hat" wardrobe (à la Malibu Stacey)
// ===================================================================
//
// STYLE CONTRACT (the inspo): every accessory is SOLID INK — the same warm
// near-black as the body outline, same chunky weight — so it reads as part of
// the SAME drawing, not a sticker. Hats OVERLAP the crown (their bottom edge
// dips slightly into the head outline) and sit naturally. No colour fills;
// the only non-ink allowed is translucent "glass" (monocle, head-mirror).
//
// Each accessory is SVG markup authored in the SAME 0 0 1024 1024 viewBox as
// the mascot art. Accessories render in a layer ABOVE the body but INSIDE the
// wobble group, so they ride the float/wobble/spin with the mascot.
//
// Canonical coordinates (1024 viewBox, art centered ~512,512):
//   - ghost reference crown line: y ≈ 104
//   - canonical left eye center:  (388, 462)
//   - canonical right eye center: (638, 464)
//   - faceCenter reference:       (513, 463)
//   - chin / mouth sweet spot:    y ≈ 600 … 670
//
// `anchor` declares which anchor point the accessory hangs off (anchors.js):
//   "headTop"    — hats; auto-fits the crown of ANY silhouette
//   "faceCenter" — aligns directly with the canonical eyes (patch, monocle)
//   "chin"       — below-the-eyes mouth/chin props (moustache, fangs, pipe)
//
// `slot` classifies semantic wear slots ("hat" | "eye" | "mouth") so curated
// gremlin rolls combine 1 hat + optional eye/mouth prop without colliding hats.

const INK = "#1e1714"; // shared Soft Neo Toybrut warm near-black outline ink

export const ACCESSORIES = {
  none: {
    label: "No hat",
    anchor: "headTop",
    slot: "hat",
    svg: "",
  },

  // ── HATS — solid ink, snug on the crown ─────────────────────────────

  // Party cone — jaunty tilt, pom on top.
  "party-hat": {
    label: "Party hat",
    anchor: "headTop",
    slot: "hat",
    svg: `
      <g transform="rotate(-10 512 165)" stroke="${INK}" stroke-width="22" stroke-linejoin="round" stroke-linecap="round">
        <path d="M 512 -64 L 652 178 Q 512 224 372 178 Z" fill="${INK}"/>
        <circle cx="512" cy="-76" r="34" fill="${INK}"/>
      </g>
    `,
  },

  // Top hat — tall, proud, brim resting right on the crown.
  "top-hat": {
    label: "Top hat",
    anchor: "headTop",
    slot: "hat",
    svg: `
      <g stroke="${INK}" stroke-width="22" stroke-linejoin="round">
        <rect x="298" y="114" width="428" height="66" rx="28" fill="${INK}"/>
        <path d="M 372 146 L 372 -84 Q 372 -112 400 -112 L 624 -112 Q 652 -112 652 -84 L 652 146 Z" fill="${INK}"/>
      </g>
    `,
  },

  // Fedora — pinched crown, wide flat brim. Detective energy.
  fedora: {
    label: "Fedora",
    anchor: "headTop",
    slot: "hat",
    svg: `
      <g stroke="${INK}" stroke-width="22" stroke-linejoin="round">
        <path d="M 374 152 L 410 -24 Q 416 -50 442 -50 L 582 -50 Q 608 -50 614 -24 L 650 152 Z" fill="${INK}"/>
        <rect x="256" y="138" width="512" height="56" rx="28" fill="${INK}"/>
      </g>
    `,
  },

  // Bowler — polite dome + short brim. Old-timey.
  bowler: {
    label: "Bowler",
    anchor: "headTop",
    slot: "hat",
    svg: `
      <g stroke="${INK}" stroke-width="22" stroke-linejoin="round">
        <path d="M 362 156 Q 362 -32 512 -32 Q 662 -32 662 156 Z" fill="${INK}"/>
        <rect x="306" y="142" width="412" height="52" rx="26" fill="${INK}"/>
      </g>
    `,
  },

  // Cap — round dome with a stubby brim flicked to the side.
  cap: {
    label: "Cap",
    anchor: "headTop",
    slot: "hat",
    svg: `
      <g stroke="${INK}" stroke-width="22" stroke-linejoin="round" stroke-linecap="round">
        <path d="M 356 176 Q 356 8 512 8 Q 668 8 668 176 Q 512 216 356 176 Z" fill="${INK}"/>
        <path d="M 642 74 Q 782 84 778 152 Q 708 188 642 170 Z" fill="${INK}"/>
        <circle cx="512" cy="0" r="20" fill="${INK}"/>
      </g>
    `,
  },

  // Crown — royalty, zigzag points with little ball tips.
  crown: {
    label: "Crown",
    anchor: "headTop",
    slot: "hat",
    svg: `
      <g stroke="${INK}" stroke-width="22" stroke-linejoin="round" stroke-linecap="round">
        <path d="M 370 186 L 356 34 L 444 114 L 512 2 L 580 114 L 668 34 L 654 186 Q 512 224 370 186 Z" fill="${INK}"/>
        <circle cx="354" cy="26" r="20" fill="${INK}"/>
        <circle cx="512" cy="-8" r="20" fill="${INK}"/>
        <circle cx="670" cy="26" r="20" fill="${INK}"/>
      </g>
    `,
  },

  // Floppy hat — breezy wide brim resting cleanly on the crown (clear of eyes).
  "floppy-hat": {
    label: "Floppy hat",
    anchor: "headTop",
    slot: "hat",
    svg: `
      <g transform="rotate(-5 512 166)" stroke="${INK}" stroke-width="22" stroke-linejoin="round">
        <path d="M 386 164 Q 402 10 512 10 Q 622 10 638 164 Z" fill="${INK}"/>
        <path d="M 196 172 Q 512 108 828 172 Q 760 236 512 232 Q 264 236 196 172 Z" fill="${INK}"/>
      </g>
    `,
  },

  // Wizard hat — tall bent cone + wide brim.
  "wizard-hat": {
    label: "Wizard hat",
    anchor: "headTop",
    slot: "hat",
    svg: `
      <g stroke="${INK}" stroke-width="22" stroke-linejoin="round" stroke-linecap="round">
        <ellipse cx="512" cy="172" rx="254" ry="46" fill="${INK}"/>
        <path d="M 512 180
                 C 468 180 416 172 398 158
                 C 430 52 470 -38 548 -118
                 C 588 -86 594 -40 588 4
                 C 610 38 630 92 644 148
                 C 612 174 558 180 512 180 Z" fill="${INK}"/>
        <circle cx="556" cy="-120" r="22" fill="${INK}"/>
      </g>
    `,
  },

  // Beanie — slouchy knit with a pom.
  beanie: {
    label: "Beanie",
    anchor: "headTop",
    slot: "hat",
    svg: `
      <g stroke="${INK}" stroke-width="22" stroke-linejoin="round">
        <path d="M 338 176 Q 338 30 512 30 Q 686 30 686 176 Z" fill="${INK}"/>
        <rect x="316" y="160" width="392" height="52" rx="26" fill="${INK}"/>
        <circle cx="512" cy="18" r="34" fill="${INK}"/>
      </g>
    `,
  },

  // Sombrero — tall crown, huge brim swept up at the edges. Festive.
  sombrero: {
    label: "Sombrero",
    anchor: "headTop",
    slot: "hat",
    svg: `
      <g stroke="${INK}" stroke-width="22" stroke-linejoin="round" stroke-linecap="round">
        <path d="M 166 164 Q 156 136 188 140 Q 512 112 836 140 Q 868 136 858 164 Q 820 232 512 240 Q 204 232 166 164 Z" fill="${INK}"/>
        <path d="M 406 154 Q 420 2 512 2 Q 604 2 618 154 Z" fill="${INK}"/>
      </g>
    `,
  },

  // Doctor's head-mirror — pale glass disc on a snug forehead band.
  "head-mirror": {
    label: "Head mirror",
    anchor: "headTop",
    slot: "hat",
    svg: `
      <g stroke="${INK}" stroke-width="24" stroke-linecap="round">
        <path d="M 272 228 Q 512 164 752 228" fill="none"/>
        <circle cx="566" cy="188" r="76" fill="rgba(255,254,247,0.86)" stroke-width="22"/>
        <circle cx="566" cy="188" r="24" fill="${INK}" stroke="none"/>
      </g>
    `,
  },

  // ── FACE — aligned straight onto the canonical eyes (388,462) & (638,464) ──

  // Pirate eye-patch — centered squarely over the left eye + crisp diagonal strap.
  "pirate-patch": {
    label: "Pirate patch",
    anchor: "faceCenter",
    slot: "eye",
    svg: `
      <g stroke="${INK}" stroke-width="18" stroke-linecap="round" stroke-linejoin="round">
        <path d="M 248 338 L 388 442 L 764 366" fill="none" stroke-width="22"/>
        <path d="M 314 414
                 q 0 -22 22 -22 l 104 0 q 22 0 22 22 l 0 82
                 q 0 30 -26 42 l -40 16 q -20 8 -40 0 l -18 -8
                 q -24 -10 -24 -42 z" fill="${INK}"/>
      </g>
    `,
  },

  // Monocle — centered right over the canonical right eye (638, 464) + dangling chain.
  monocle: {
    label: "Monocle",
    anchor: "faceCenter",
    slot: "eye",
    svg: `
      <g stroke="${INK}" fill="none" stroke-linecap="round">
        <circle cx="638" cy="464" r="96" stroke-width="22" fill="rgba(255,254,247,0.28)"/>
        <path d="M 730 492 Q 764 592 706 664" stroke-width="14"/>
      </g>
    `,
  },

  // ── MOUTH / CHIN — sits cleanly right under the eyes (y ≈ 595–675) ──

  // Moustache — bold curled handlebar directly under the eyes.
  moustache: {
    label: "Moustache",
    anchor: "chin",
    slot: "mouth",
    svg: `
      <g fill="${INK}" stroke="none">
        <path d="M 512 598
                 C 486 614 452 622 412 620
                 C 356 617 318 598 296 564
                 C 286 594 296 626 330 644
                 C 300 642 280 626 272 598
                 C 268 634 290 666 332 676
                 C 388 688 452 672 492 634
                 C 504 624 510 612 512 598 Z"/>
        <path d="M 512 598
                 C 538 614 572 622 612 620
                 C 668 617 706 598 728 564
                 C 738 594 728 626 694 644
                 C 724 642 744 626 752 598
                 C 756 634 734 666 692 676
                 C 636 688 572 672 532 634
                 C 520 624 514 612 512 598 Z"/>
      </g>
    `,
  },

  // Fanged smile — tidy grin with two crisp little fangs right under the eyes.
  "fang-smile": {
    label: "Fangs",
    anchor: "chin",
    slot: "mouth",
    svg: `
      <g fill="none" stroke="${INK}" stroke-width="22" stroke-linecap="round" stroke-linejoin="round">
        <path d="M 418 598 Q 512 668 606 598" />
        <path d="M 434 616 L 456 616 L 445 660 Z" fill="${INK}" stroke="none"/>
        <path d="M 568 616 L 590 616 L 579 660 Z" fill="${INK}" stroke="none"/>
      </g>
    `,
  },

  // Pipe — tucked neatly at the right side of the mouth + cute ink smoke puffs.
  pipe: {
    label: "Pipe",
    anchor: "chin",
    slot: "mouth",
    svg: `
      <g stroke="${INK}" stroke-width="20" stroke-linejoin="round" stroke-linecap="round">
        <path d="M 604 626 L 752 626 Q 790 626 790 664 L 790 680 Q 790 728 742 728 L 696 728 Q 640 728 622 680 Z" fill="${INK}"/>
        <path d="M 604 626 L 486 646" fill="none" stroke-width="24"/>
        <g class="acc-smoke">
          <circle cx="812" cy="566" r="18" fill="none" stroke-width="14"/>
          <circle cx="850" cy="504" r="24" fill="none" stroke-width="14"/>
        </g>
      </g>
    `,
  },
};

// ── BEHAVIOR NUDGES — the hat changes him before he's even alive ──────
const ACCESSORY_BEHAVIOR = {
  "party-hat": { wobbleSpeed: 0.8, blinkGap: 0.85, gradientMotion: 0.85 },
  "top-hat": { wobbleSpeed: 1.2, blinkGap: 1.15 },
  fedora: { eyeTracking: 1.3, wobbleSpeed: 1.1 },
  bowler: { doubleBlinkChance: 1.4, wobbleSpeed: 1.05 },
  cap: { wobbleSpeed: 0.85, doubleBlinkChance: 1.2 },
  crown: { wobbleSpeed: 1.35, blinkGap: 1.3, eyeTracking: 0.85 },
  "floppy-hat": { eyeTracking: 0.7, blinkGap: 1.1, wobbleSpeed: 1.15 },
  "wizard-hat": { gradientMotion: 0.75, wobbleSpeed: 1.2, blinkGap: 1.2 },
  beanie: { blinkSpeed: 1.25, wobbleSpeed: 1.25 },
  sombrero: { wobbleSpeed: 1.3, blinkGap: 1.25, blinkSpeed: 1.2 },
  "pirate-patch": { eyeTracking: 1.25, blinkGap: 0.9 },
  monocle: { eyeTracking: 1.35, doubleBlinkChance: 1.3 },
  "head-mirror": { eyeTracking: 1.2, blinkSpeed: 0.85 },
  moustache: { wobbleSpeed: 1.1 },
  "fang-smile": { blinkGap: 0.85, gradientMotion: 0.9 },
  pipe: { wobbleSpeed: 1.25, blinkGap: 1.25 },
};

/**
 * Compose the behavior nudges of the worn accessories into one partial
 * behavior object (multiplied together, clamped to the tuner's 0.5–1.6 range).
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

/** List accessory names belonging to a specific slot ("hat" | "eye" | "mouth"). */
export function getAccessoriesBySlot(slot) {
  return Object.entries(ACCESSORIES)
    .filter(([name, def]) => name !== "none" && def.slot === slot)
    .map(([name]) => name);
}

/** Resolve an accessory by name (falls back to none). */
export function getAccessory(name) {
  return ACCESSORIES[name] || ACCESSORIES.none;
}
