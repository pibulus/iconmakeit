// ===================================================================
// soulThemeEngine.js — how the soul's live colour reaches the mascot.
// ===================================================================
//
// Extracted from soul.js so the controller isn't the place that knows the gritty
// recolour / animator-handshake contract. This module is the single owner of
// "make the live mascot wear the soul's colour".
//
// THE APPROACH (settled after the gradient investigation + live verification):
// The mascot's gradient stops carry their colour as a `stop-color` ATTRIBUTE. The
// gradientAnimator writes that attribute every frame; once it has, the attribute
// is a literal hex (not a `var()`), so CSS-variable tricks can't reach it. The
// reliable way to recolour live is therefore to write the `stop-color` ATTRIBUTE
// ourselves — exactly the channel the animator uses — on the stops the mascot is
// actually rendering. We expand the soul's 2-stop "#start,#end" into the 5 named
// palette colours and set them on the 5 stops.
//
// THE HANDSHAKE: we call setColourOwnedExternally(true) so the animator STOPS
// writing stop-color (it would fight us every frame) but KEEPS the position flow.
// Released on sleep so the animator's ambient stop-pulse resumes.

import { setColourOwnedExternally } from "$lib/components/mascot/gradientAnimator.js";
import { paletteFromStops } from "$lib/mascotThemes.js";

// the 5 palette keys in stop order (matches buildStops in gradients.js)
const STOP_KEYS = ["start", "mid1", "mid2", "mid3", "end"];

let targetTheme = null;
let lastPushedStr = "";

// find the live gradient <stop> elements for the theme the mascot is rendering.
function soulStops() {
  if (!targetTheme) return [];
  const g = document.getElementById(`${targetTheme}Gradient`);
  return g ? [...g.querySelectorAll("stop")] : [];
}

// Claim colour: remember the theme + tell the animator to yield stop-color.
export function ensureSoulTheme(theme) {
  targetTheme = theme || "purple";
  setColourOwnedExternally(true);
}

const cleanHex = (s) =>
  String(s || "")
    .split("@")[0]
    .trim();

// The colourEngine's per-frame push: "#start,#end" → live stop-color attributes
// on the mascot's actual gradient stops. Direct, wins over the (now-paused)
// animator, instantly visible.
export function pushColour(str) {
  if (!str || str === lastPushedStr) return;
  const parts = String(str).split(",");
  const start = cleanHex(parts[0]);
  const end = cleanHex(parts[parts.length - 1]);
  if (!start || !end) return;
  const stops = soulStops();
  if (!stops.length) return;
  lastPushedStr = str;
  const pal = paletteFromStops(start, end);
  STOP_KEYS.forEach((key, i) => {
    const stop = stops[i];
    if (stop && pal[key]) {
      stop.setAttribute("stop-color", pal[key]);
      stop.setAttribute("stop-opacity", "1");
    }
  });
}

// On sleep: hand colour back to the animator (it resumes writing the user theme's
// stop colours on its next frame, restoring the resting look).
export function clearSoulColour() {
  lastPushedStr = "";
  setColourOwnedExternally(false);
  targetTheme = null;
}
