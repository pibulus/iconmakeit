// ===================================================================
// CHARACTER ANCHORS — so accessories sit right on ANY silhouette.
// ===================================================================
//
// The problem: accessories (accessories.js) are authored in absolute 1024 coords
// tuned for a round ghost. A top-hat at y≈118 sits perfectly on the ghost's crown
// but floats wrong on a TALL headstone or a SHORT toiletroll. We don't want to
// re-tune every hat × every character by hand.
//
// The fix: each character declares a few anchor points. Accessories declare which
// anchor they hang off. The component shifts the accessory by the delta between
// the character's anchor and the ghost's reference anchor. Author hats ONCE
// (against the ghost), and they auto-fit every character.
//
// PHILOSOPHY (Pablo's call): auto-default from the silhouette bbox so an unset
// character "just works", and only override the 1–2 numbers that look off for a
// given mascot. No per-combo grind.
//
//   anchors = {
//     headTop:    [x, y],   // crown of the head — hats hang here
//     faceCenter: [x, y],   // midpoint between the eyes — monocle/patch ref
//     chin:       [x, y],   // below the face — moustache/pipe ref
//   }
//
// We DELIBERATELY do not touch eye position here (Pablo: the canonical eye
// placement is good, leave it). Anchors are for accessories only. Character
// individuation lives in behavior, not geometry — see behaviors.js.

// The reference character every accessory was authored against (the ghost).
// Deltas are measured relative to these.
export const REFERENCE_ANCHORS = {
  headTop: [512, 104], // ghost crown (top of ghost-background)
  faceCenter: [513, 463], // midpoint of the canonical eyes
  chin: [512, 660], // below the ghost face
};

// Per-character overrides. Anything omitted falls back to autoAnchors(bbox).
// Keep these tiny — only the numbers that actually need nudging.
export const CHARACTER_ANCHORS = {
  ghost: REFERENCE_ANCHORS,

  // Tall arch headstone: crown is higher/narrower, face sits a touch higher.
  gravestone: {
    headTop: [512, 122],
    faceCenter: [512, 462],
    chin: [512, 760],
  },

  // Toiletroll: shorter, face sits high; crown is the roll top.
  toiletroll: {
    headTop: [512, 150],
    faceCenter: [378, 380],
    chin: [512, 560],
  },
};

// Reference head width (the ghost silhouette) — accessories scale relative to
// this so a squished pill gets a proportional hat, not a ghost-sized one.
export const REFERENCE_HEAD_WIDTH = 705;

/**
 * Auto-derive sane anchors from a silhouette bounding box. Used when a character
 * has no explicit entry — gets accessories into the right ballpark for free.
 *
 * faceCenter stays CANONICAL (the eyes are a franchise constant — both the
 * shape engine and the trace machine paste the same eye paths), so eye-aligned
 * accessories (patch, monocle) must not drift with the silhouette.
 *
 * Also returns `scale`: the head-width ratio vs the reference, clamped so
 * accessories never shrink/grow absurdly.
 * @param {{minX:number,minY:number,maxX:number,maxY:number}} bbox
 */
export function autoAnchors(bbox) {
  const cx = (bbox.minX + bbox.maxX) / 2;
  const w = bbox.maxX - bbox.minX;
  const h = bbox.maxY - bbox.minY;
  return {
    headTop: [cx, bbox.minY],
    faceCenter: REFERENCE_ANCHORS.faceCenter,
    chin: [cx, bbox.minY + h * 0.72],
    scale: Math.min(1.3, Math.max(0.6, w / REFERENCE_HEAD_WIDTH)),
  };
}

/** Resolve a character's anchors (explicit entry, else reference fallback). */
export function getAnchors(character, bbox) {
  return (
    CHARACTER_ANCHORS[character] ||
    (bbox ? autoAnchors(bbox) : REFERENCE_ANCHORS)
  );
}

/**
 * Translation (dx, dy) to move an accessory authored against the reference onto
 * `character`, using the accessory's anchor kind ("headTop" | "faceCenter" |
 * "chin"). Returns an SVG transform string ready to drop on the accessory <g>.
 *
 *   <g transform={accessoryTransform('gravestone', 'headTop')}> …hat… </g>
 */
export function accessoryTransform(character, anchorKind = "headTop", bbox) {
  const ref = REFERENCE_ANCHORS[anchorKind] || REFERENCE_ANCHORS.headTop;
  const a = getAnchors(character, bbox)[anchorKind] || ref;
  const dx = Math.round(a[0] - ref[0]);
  const dy = Math.round(a[1] - ref[1]);
  return dx || dy ? `translate(${dx} ${dy})` : "";
}

/**
 * Full per-accessory fit: move the accessory's reference anchor point onto the
 * target anchor AND scale it about that point by the head-width ratio.
 * `anchors` is the resolved anchor set (autoAnchors output or a
 * CHARACTER_ANCHORS entry); falls back to identity when absent.
 *
 *   <g transform={accessoryFitTransform(anchors, 'headTop')}> …hat… </g>
 */
export function accessoryFitTransform(anchors, anchorKind = "headTop") {
  const ref = REFERENCE_ANCHORS[anchorKind] || REFERENCE_ANCHORS.headTop;
  const a = (anchors && anchors[anchorKind]) || ref;
  const s = (anchors && anchors.scale) || 1;
  const [ax, ay] = a;
  const [rx, ry] = ref;
  if (s === 1 && ax === rx && ay === ry) return "";
  // translate anchor→target, scaling the artwork about its reference anchor
  return `translate(${Math.round(ax - rx * s)} ${Math.round(ay - ry * s)}) scale(${s.toFixed(4)})`;
}
