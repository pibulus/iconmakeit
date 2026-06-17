// ===================================================================
// SHAPE TEMPLATES — start from a ready-made silhouette, no PNG needed.
// ===================================================================
//
// The third on-ramp into the machine (alongside PNG-drop → trace, and the roster
// characters). Each template is a pre-authored family-contract SVG in
// static/templates/<name>.svg: a clean silhouette + the canonical gold eyes baked
// in. Picking one is exactly like a traced PNG result — it sets iconState's
// contractSvg — but it's instant, server-free, and needs no drawing.
//
// Flow: pick a shape → style it (gradient) → tweak behavior → export. The same
// canonical eyes + family contract as everything else, so a template icon drops
// into any app identically.
//
// To add a template: author static/templates/<name>.svg with the four ids
// (mascot-background, mascot-body-path, mascot-eye-left-path, mascot-eye-right-path,
// viewBox 0 0 1024 1024) and add an entry here. Keep silhouettes ~820px tall,
// centered, leaving the eyes' native slot (~y462) clear.

// Vite resolves every template SVG to a URL at build time.
const templateUrls = import.meta.glob("/static/templates/*.svg", {
  query: "?url",
  import: "default",
  eager: true,
});

// Friendly labels (order = display order in the picker).
const LABELS = {
  "rounded-square": "Rounded square",
  circle: "Circle",
  squircle: "Squircle",
  blob: "Blob",
  shield: "Shield",
  tag: "Tag",
  capsule: "Capsule",
  heart: "Heart",
};

/** name → resolved url, e.g. { "rounded-square": "/.../rounded-square.svg" } */
export const TEMPLATES = Object.fromEntries(
  Object.entries(templateUrls).map(([path, url]) => [
    path.replace("/static/templates/", "").replace(".svg", ""),
    url,
  ]),
);

/** [{ value, label, url }] in LABELS order, for the picker. */
export function getTemplateList() {
  const known = Object.keys(LABELS).filter((n) => TEMPLATES[n]);
  const extra = Object.keys(TEMPLATES).filter((n) => !(n in LABELS));
  return [...known, ...extra].map((name) => ({
    value: name,
    label: LABELS[name] || name.replace(/-/g, " "),
    url: TEMPLATES[name],
  }));
}

/** Resolve a template's SVG url by name. */
export function getTemplateUrl(name) {
  return TEMPLATES[name] || null;
}

/**
 * Fetch a template's family-contract SVG text (so it can be set as iconState's
 * contractSvg, identical to a traced PNG). Browser only.
 */
export async function loadTemplateSvg(name) {
  const url = getTemplateUrl(name);
  if (!url || typeof fetch === "undefined") return null;
  const res = await fetch(url);
  if (!res.ok) return null;
  return await res.text();
}
