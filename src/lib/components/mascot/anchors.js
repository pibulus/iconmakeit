// ===================================================================
// CHARACTER ANCHORS — so accessories sit right on ANY silhouette.
// ===================================================================
//
// Each character declares a few anchor points. Accessories declare which
// anchor they hang off. The component shifts & scales each accessory cleanly
// onto the character's silhouette so hats rest on crowns, monocles/patches
// align straight over the canonical eyes, and moustaches/fangs/pipes sit right
// below the eyes without drifting off the body.

export const REFERENCE_ANCHORS = {
  headTop: [512, 104], // ghost crown (top of ghost-background)
  faceCenter: [513, 463], // midpoint of the canonical eyes (388,462) & (638,464)
  chin: [512, 620], // sweet spot right below the eyes
};

// Per-character overrides. Anything omitted falls back to autoAnchors(bbox).
export const CHARACTER_ANCHORS = {
  ghost: REFERENCE_ANCHORS,

  // Tall arch headstone: crown is higher/narrower, face sits a touch higher.
  gravestone: {
    headTop: [512, 122],
    faceCenter: [512, 462],
    chin: [512, 700],
  },

  // Toiletroll: shorter, face sits high; crown is the roll top.
  toiletroll: {
    headTop: [512, 150],
    faceCenter: [378, 380],
    chin: [512, 560],
  },
};

// Reference head width (the ghost silhouette) — hats scale gently relative to
// this so a narrow gremlin gets a proportional hat without shrinking tiny.
export const REFERENCE_HEAD_WIDTH = 705;

/**
 * Auto-derive sane anchors from a silhouette bounding box.
 * - headTop hugs the real crown of the silhouette (+10px so hats seat snugly)
 * - faceCenter stays CANONICAL so monocle & eye-patch always align with eyes
 * - chin stays cleanly between the eyes (y≈550) and the bottom border
 * @param {{minX:number,minY:number,maxX:number,maxY:number}} bbox
 */
export function autoAnchors(bbox) {
  const cx = (bbox.minX + bbox.maxX) / 2;
  const w = bbox.maxX - bbox.minX;
  const h = bbox.maxY - bbox.minY;
  const chinY = Math.min(bbox.maxY - 120, Math.max(592, bbox.minY + h * 0.65));
  return {
    headTop: [cx, bbox.minY + 10],
    faceCenter: REFERENCE_ANCHORS.faceCenter,
    chin: [cx, chinY],
    scale: Math.min(1.16, Math.max(0.74, w / REFERENCE_HEAD_WIDTH)),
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
 * "chin").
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
 * target anchor AND scale it proportionally.
 * Note: `faceCenter` items (monocle, pirate-patch) keep scale = 1 so they stay
 * locked right over the canonical eyes regardless of body squish!
 */
export function accessoryFitTransform(anchors, anchorKind = "headTop") {
  const ref = REFERENCE_ANCHORS[anchorKind] || REFERENCE_ANCHORS.headTop;
  const a = (anchors && anchors[anchorKind]) || ref;
  const rawScale = (anchors && anchors.scale) || 1;
  const s =
    anchorKind === "faceCenter"
      ? 1
      : anchorKind === "chin"
        ? Math.min(1.08, Math.max(0.84, rawScale))
        : rawScale;
  const [ax, ay] = a;
  const [rx, ry] = ref;
  if (s === 1 && ax === rx && ay === ry) return "";
  return `translate(${Math.round(ax - rx * s)} ${Math.round(ay - ry * s)}) scale(${s.toFixed(4)})`;
}
