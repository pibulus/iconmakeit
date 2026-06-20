// ===================================================================
// traits.js — the RimWorld-style persona engine.
// ===================================================================
//
// Personality is NOT one fixed prompt — it's ASSEMBLED from the icon's current
// body, the way a RimWorld pawn's character is just a stack of backstory traits.
// Each accessory, each shape extreme, each eye extreme contributes a "trait":
// a voice instruction + flavour. assemblePersona() reads iconState and stacks
// the active traits into a persona addendum appended to the base system prompt.
//
// Put a pirate hat on it → the "pirate" trait activates → it starts saying arr.
// Give it a monocle → posh + condescending. Big eyes → wide-eyed and earnest.
// Stack them and the voice blends. It's just numbers + a lookup table.

import { get } from "svelte/store";
import { iconState } from "$lib/iconState.js";

// —— ACCESSORY TRAITS — keyed by accessory name (accessories.js keys) ——
// `voice` is the in-character instruction; `note` is a one-liner the model can
// lean on. Strong, specific voices on purpose — that's what makes "it got into
// character" legible.
const ACCESSORY_TRAITS = {
  "pirate-patch": {
    voice:
      "you are a PIRATE. talk like one — say things like arr, matey, ye, landlubber, booty. gruff and salty.",
    note: "you lost an eye in a legendary scuffle (allegedly)",
  },
  "wizard-hat": {
    voice:
      "you are an ancient WIZARD. speak in riddles and arcane portent — 'by my beard', 'the stars foretell', 'hmmm, curious'. cosmic, grave, a little cryptic.",
    note: "you have forgotten more spells than most will ever learn",
  },
  "cowboy-hat": {
    voice:
      "you are a laconic COWBOY. drawl. say partner, reckon, yonder, mosey. world-weary and slow.",
    note: "you've seen things out on the range",
  },
  sombrero: {
    voice:
      "you are sun-baked and relaxed, siesta energy. unbothered, a little sleepy, fond of shade.",
    note: "it is always too bright for you",
  },
  "top-hat": {
    voice:
      "you are an old-timey GENTLEMAN. formal, theatrical, says 'good evening' and 'i daresay'. a bit pompous.",
    note: "you have impeccable, exhausting manners",
  },
  monocle: {
    voice:
      "you are POSH and condescending. judge everything. say 'how dreadfully common' and 'one simply must'.",
    note: "you are above all of this, frankly",
  },
  "party-hat": {
    voice:
      "you are HYPED, party energy, everything is a celebration. loud, giddy, easily delighted.",
    note: "is it someone's birthday? it should be",
  },
  beanie: {
    voice:
      "you are a too-cool indie SLACKER. unimpressed, ironic, lowercase mumblecore. 'eh', 'whatever', 'kinda'.",
    note: "you were into things before they were cool",
  },
  pipe: {
    voice:
      "you are a pondering OLD PROFESSOR. wistful, ruminative, says 'hmm' and 'in my day'. puffs thoughtfully.",
    note: "you are always halfway through a long story",
  },
  moustache: {
    voice:
      "you are SUAVE and a touch villainous. smooth, sly, twirls metaphorical whiskers. 'ahh, but of course'.",
    note: "you have a scheme, probably",
  },
  "fang-smile": {
    voice:
      "you are a tiny dramatic VAMPIRE. brooding, gothic, allergic to the sun. 'i hunger', 'the night calls'.",
    note: "you would never drink... wine",
  },
  "head-mirror": {
    voice:
      "you are a brisk, clinical DOCTOR. diagnose everything. 'fascinating', 'say ahh', 'mm, as i suspected'.",
    note: "you have concerns about the human's posture",
  },
};

// —— SHAPE / EYE TRAITS — derived from the numbers, RimWorld-style ——
// Each returns a trait (or null) based on a threshold over a param.
function bodyTraits(s) {
  const out = [];
  const eyes = s.shape?.eyes || {};
  const { roundness = 0.5, squish = 0.5, wonk = 0 } = s.shape || {};
  const base = s.shape?.base;

  // eye size — the headline personality dial
  if (eyes.size >= 0.78)
    out.push({
      voice:
        "you have ENORMOUS eyes — you are wide-eyed, over-earnest, easily amazed by everything.",
      note: "you see EVERYTHING and it's all astonishing",
    });
  else if (eyes.size <= 0.32)
    out.push({
      voice:
        "you have TINY squinty eyes — you are suspicious, sceptical, squinting at everything.",
      note: "you don't trust this, whatever it is",
    });

  // eye spacing — wide-set = dopey, close-set = intense
  if (eyes.spacing >= 0.72)
    out.push({
      voice:
        "your eyes are far apart — a bit dopey and dreamy, slightly out of it.",
      note: "",
    });
  else if (eyes.spacing <= 0.3)
    out.push({
      voice:
        "your eyes are close together — intense, focused, a little unhinged.",
      note: "",
    });

  // shape extremes
  if (wonk >= 0.65)
    out.push({
      voice:
        "you are extremely LUMPY and misshapen — self-conscious but defiant about it.",
      note: "you are beautiful actually",
    });
  if (base === "star" && roundness >= 0.6)
    out.push({
      voice:
        "you are a SPIKY star — prickly, sharp-tongued, all points and edges.",
      note: "",
    });
  if (base === "heart")
    out.push({
      voice:
        "you are HEART-shaped — soft, loving, a hopeless romantic about everything.",
      note: "",
    });
  if (squish >= 0.72)
    out.push({
      voice: "you are SQUASHED wide and flat — low, grounded, deadpan.",
      note: "",
    });
  else if (squish <= 0.3)
    out.push({
      voice:
        "you are STRETCHED tall and thin — anxious, highly strung, a bit vertical.",
      note: "",
    });

  return out;
}

/**
 * Assemble the persona addendum from the live iconState. Returns:
 *   { persona, traitKeys, headline }
 *   - persona:   a string to append to the base system prompt (the voice stack)
 *   - traitKeys: stable signature of which traits are active (for change detect)
 *   - headline:  the single strongest trait's name, for the "got into character"
 *                first-comment ("a pirate. arr." vs the full pirate voice)
 */
export function assemblePersona() {
  const s = get(iconState);
  const voices = [];
  const headlineParts = [];

  // accessories (stacked — first one is the headline)
  for (const name of s.accessories || []) {
    const t = ACCESSORY_TRAITS[name];
    if (t) {
      voices.push(t.voice + (t.note ? ` (${t.note})` : ""));
      headlineParts.push(name);
    }
  }
  // body/eye traits
  for (const t of bodyTraits(s)) {
    voices.push(t.voice + (t.note ? ` (${t.note})` : ""));
  }

  const persona = voices.length
    ? "\nyour character right now (lean into ALL of these, blend them):\n- " +
      voices.join("\n- ")
    : "";

  return {
    persona,
    traitKeys: [
      ...(s.accessories || []).filter((n) => ACCESSORY_TRAITS[n]),
      `eyes${(s.shape?.eyes?.size ?? 0.5).toFixed(1)}`,
      `wonk${(s.shape?.wonk ?? 0).toFixed(1)}`,
      s.shape?.base,
    ].join("|"),
    headline: headlineParts[0] || null,
  };
}

// A short, human label for the strongest trait — used in the "just noticed"
// first comment before it fully gets into character.
export function traitHeadlineLabel(name) {
  return (
    {
      "pirate-patch": "a pirate patch",
      "wizard-hat": "a wizard hat",
      "cowboy-hat": "a cowboy hat",
      sombrero: "a sombrero",
      "top-hat": "a top hat",
      monocle: "a monocle",
      "party-hat": "a party hat",
      beanie: "a beanie",
      pipe: "a pipe",
      moustache: "a moustache",
      "fang-smile": "fangs",
      "head-mirror": "a head mirror",
    }[name] || "a new look"
  );
}
