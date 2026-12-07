// ===================================================================
// fleetRoster.js — The canonical MadeByPablo app mascots living in
// the Chao Garden Fleet Sanctuary ("PostHog as a Chao Garden").
// ===================================================================

import { encodePetConfig, decodePetConfig } from "$lib/petCodec.js";
import { iconThemes } from "$lib/mascotThemes.js";

function accentForState(state) {
  if (state?.customGradient) {
    return state.customGradient.split(",")[0].split("@")[0].trim();
  }
  return iconThemes[state?.theme]?.start || "#7c5cdb";
}

/**
 * Canonical MadeByPablo fleet mascots.
 * Each domain matches the key reported by hits.madebypablo.app/stats.
 */
const FLEET_DEFS = [
  {
    domain: "talktype.app",
    name: "TalkType",
    role: "voice notes, zero cloud lock-in",
    url: "https://talktype.app",
    quip: {
      buzzing: "mic's hot, ghosts are taking dictation",
      lively: "fresh transcripts floating in all afternoon",
      warm: "quiet hum on the tape deck",
      snoozing: "phantom tape parked in standby",
    },
    state: {
      character: "ghost",
      shape: { base: "ghost", kind: "ghost" },
      accessories: [],
      theme: "purple",
    },
  },
  {
    domain: "promapper.app",
    name: "ProMapper",
    role: "meeting maps & detective boards",
    url: "https://promapper.app",
    quip: {
      buzzing: "red yarn everywhere, board is lit up",
      lively: "pinning fresh threads onto the corkboard",
      warm: "a few clues drifting across the desk",
      snoozing: "magnifying glass resting on warm paper",
    },
    state: {
      shape: {
        base: "squarish",
        kind: "super",
        roundness: 0.34,
        squish: 0.52,
        wonk: 0.18,
        points: 5,
        eyes: { size: 0.54, width: 0.5, slant: 0.48, spacing: 0.5 },
      },
      accessories: ["monocle"],
      theme: "sunset",
      customGradient: "#f59e0b,#fb7185@0.5,#d946ef",
    },
  },
  {
    domain: "ziplist.app",
    name: "ZipList",
    role: "snappy pocket checklists",
    url: "https://ziplist.app",
    quip: {
      buzzing: "checkmarks flying off the clipboard",
      lively: "steady grocery runs and midnight lists",
      warm: "a couple tidy lists ticked clean",
      snoozing: "clipboard tucked under one arm",
    },
    state: {
      shape: {
        base: "round",
        kind: "super",
        roundness: 0.84,
        squish: 0.56,
        wonk: 0.16,
        points: 5,
        eyes: { size: 0.56, width: 0.52, slant: 0.5, spacing: 0.52 },
      },
      accessories: ["cap"],
      theme: "mint",
      customGradient: "#22d3ee,#34d399@0.5,#fde047",
    },
  },
  {
    domain: "drshrink.app",
    name: "DrShrink",
    role: "squeeze giant files tiny",
    url: "https://drshrink.app",
    quip: {
      buzzing: "the clinic is packed, megabytes trembling",
      lively: "prescribing crisp compression all day",
      warm: "a few heavy files stopped by for a trim",
      snoozing: "stethoscope off, floating on a purple cloud",
    },
    state: {
      shape: {
        base: "blob",
        kind: "super",
        roundness: 0.88,
        squish: 0.56,
        wonk: 0.62,
        points: 5,
        eyes: { size: 0.55, width: 0.5, slant: 0.5, spacing: 0.5 },
      },
      accessories: ["head-mirror"],
      theme: "purple",
      customGradient: "#7c3aed,#a855f7@0.5,#d8b4fe",
    },
  },
  {
    domain: "qrbuddy.app",
    name: "QRBuddy",
    role: "chunky risograph QR prints",
    url: "https://qrbuddy.app",
    quip: {
      buzzing: "posters printing hot off the press",
      lively: "fresh links minted into neat little squares",
      warm: "a couple camera lenses pointed this way",
      snoozing: "ink rollers cooling down on warm paper",
    },
    state: {
      shape: {
        base: "squarish",
        kind: "super",
        roundness: 0.16,
        squish: 0.5,
        wonk: 0.08,
        points: 5,
        eyes: { size: 0.52, width: 0.5, slant: 0.5, spacing: 0.48 },
      },
      accessories: ["bowler"],
      theme: "sunset",
      customGradient: "#ff6a3d,#f472b6@0.5,#ffd24c",
    },
  },
  {
    domain: "corruptor.app",
    name: "Corruptor",
    role: "databend pixels & cursed text",
    url: "https://corruptor.app",
    quip: {
      buzzing: "bit-rot peaking, posters melting nicely",
      lively: "chewing through JPEGs with delight",
      warm: "nibbling a quiet byte or two",
      snoozing: "humming softly inside a CRT tube",
    },
    state: {
      shape: {
        base: "squarish",
        kind: "super",
        roundness: 0.28,
        squish: 0.48,
        wonk: 0.72,
        points: 5,
        eyes: { size: 0.58, width: 0.5, slant: 0.58, spacing: 0.52 },
      },
      accessories: ["pirate-patch", "fang-smile"],
      theme: "purple",
      customGradient: "#ec4899,#9333ea@0.5,#4ade80",
    },
  },
  {
    domain: "daysay.app",
    name: "DaySay",
    role: "tactile pocket journal",
    url: "https://daysay.app",
    quip: {
      buzzing: "pages turning fast, hearts wide open",
      lively: "collecting little moments from the day",
      warm: "one gentle entry tucked in safe",
      snoozing: "bookmark resting between soft pages",
    },
    state: {
      shape: {
        base: "heart",
        kind: "heart",
        roundness: 0.62,
        squish: 0.52,
        wonk: 0.1,
        points: 5,
        eyes: { size: 0.52, width: 0.5, slant: 0.5, spacing: 0.48 },
      },
      accessories: ["crown"],
      theme: "sunset",
      customGradient: "#fb923c,#fde047@0.5,#f472b6",
    },
  },
  {
    domain: "riffrap.app",
    name: "RiffRap",
    role: "sing, chop & stack lyrics",
    url: "https://riffrap.app",
    quip: {
      buzzing: "chorus locked in, verses bouncing hard",
      lively: "catching hook lines out of thin air",
      warm: "humming a loose bar on the porch",
      snoozing: "notebook closed beside the mic stand",
    },
    state: {
      shape: {
        base: "round",
        kind: "super",
        roundness: 0.78,
        squish: 0.5,
        wonk: 0.24,
        points: 5,
        eyes: { size: 0.54, width: 0.52, slant: 0.46, spacing: 0.5 },
      },
      accessories: ["fedora"],
      theme: "bubblegum",
    },
  },
  {
    domain: "hexbloop.app",
    name: "Hexbloop",
    role: "batch WAV alchemy for Mac",
    url: "https://hexbloop.app",
    quip: {
      buzzing: "tape reels spinning, demos getting covers",
      lively: "polishing bedroom WAVs into crisp MP3s",
      warm: "a stray demo dropped by for tags",
      snoozing: "VU meters idling in the warm dark",
    },
    state: {
      shape: {
        base: "star",
        kind: "star",
        roundness: 0.48,
        squish: 0.5,
        wonk: 0.12,
        points: 6,
        eyes: { size: 0.5, width: 0.5, slant: 0.52, spacing: 0.48 },
      },
      accessories: ["pipe"],
      theme: "sunset",
      customGradient: "#f97316,#ec4899@0.5,#38bdf8",
    },
  },
  {
    domain: "spellbreak.app",
    name: "Spellbreak",
    role: "ambient screen pause for Mac",
    url: "https://spellbreak.app",
    quip: {
      buzzing: "half the room just took a breath",
      lively: "lava lamps glowing across fresh desktops",
      warm: "a quiet pause drifted through",
      snoozing: "star projector spinning slow on the ceiling",
    },
    state: {
      shape: {
        base: "round",
        kind: "super",
        roundness: 0.92,
        squish: 0.54,
        wonk: 0.14,
        points: 5,
        eyes: { size: 0.5, width: 0.5, slant: 0.48, spacing: 0.5 },
      },
      accessories: ["floppy-hat"],
      theme: "bubblegum",
      customGradient: "#f472b6,#a855f7@0.5,#fde68a",
    },
  },
  {
    domain: "stargram.app",
    name: "Stargram",
    role: "entropy sky horoscopes",
    url: "https://stargram.app",
    quip: {
      buzzing: "constellations rattling, fresh omens hot",
      lively: "pulling weird geometry straight from the sky",
      warm: "a quiet transit crossed the horizon",
      snoozing: "chart folded under a velvet hat",
    },
    state: {
      shape: {
        base: "star",
        kind: "star",
        roundness: 0.44,
        squish: 0.5,
        wonk: 0.08,
        points: 5,
        eyes: { size: 0.5, width: 0.5, slant: 0.5, spacing: 0.48 },
      },
      accessories: ["top-hat"],
      theme: "purple",
      customGradient: "#6366f1,#c084fc@0.5,#67e8f9",
    },
  },
  {
    domain: "cryptkeep.app",
    name: "CryptKeep",
    role: "zero-knowledge link vault",
    url: "https://cryptkeep.app",
    quip: {
      buzzing: "keys hashing clean, secrets sealed tight",
      lively: "guarding encrypted drops without peeking",
      warm: "a quiet cipher passed through the gate",
      snoozing: "lantern low by the iron padlock",
    },
    state: {
      shape: {
        base: "squarish",
        kind: "super",
        roundness: 0.36,
        squish: 0.34,
        wonk: 0.12,
        points: 5,
        eyes: { size: 0.52, width: 0.48, slant: 0.5, spacing: 0.46 },
      },
      accessories: ["wizard-hat"],
      theme: "purple",
      customGradient: "#4f46e5,#7c3aed@0.5,#2dd4bf",
    },
  },
  {
    domain: "metaflush.app",
    name: "MetaFlush",
    role: "scrub hidden EXIF clean",
    url: "https://metaflush.app",
    quip: {
      buzzing: "GPS tags vanished in a clean sweep",
      lively: "wiping camera crumbs spotless",
      warm: "rinsed a photo clean just now",
      snoozing: "squeaky clean on the grass",
    },
    state: {
      shape: {
        base: "squarish",
        kind: "super",
        roundness: 0.42,
        squish: 0.54,
        wonk: 0.14,
        points: 5,
        eyes: { size: 0.52, width: 0.5, slant: 0.5, spacing: 0.5 },
      },
      accessories: ["beanie"],
      theme: "mint",
      customGradient: "#06b6d4,#2dd4bf@0.5,#a7f3d0",
    },
  },
  {
    domain: "metasplash.app",
    name: "MetaSplash",
    role: "stamp EXIF & ID3 art back in",
    url: "https://metasplash.app",
    quip: {
      buzzing: "stamping fresh artist credits everywhere",
      lively: "splashing lush tags onto tracks and photos",
      warm: "a tidy cover tag landed cleanly",
      snoozing: "rubber stamp resting in its tray",
    },
    state: {
      shape: {
        base: "blob",
        kind: "super",
        roundness: 0.85,
        squish: 0.5,
        wonk: 0.52,
        points: 5,
        eyes: { size: 0.54, width: 0.5, slant: 0.48, spacing: 0.5 },
      },
      accessories: ["party-hat"],
      theme: "sunset",
      customGradient: "#fb7185,#fb923c@0.5,#fde047",
    },
  },
  {
    domain: "slideomatic.app",
    name: "Slide-o-matic",
    role: "risograph browser slide decks",
    url: "https://slideomatic.app",
    quip: {
      buzzing: "projector clicking through fresh decks",
      lively: "framing crisp slides with zero bloat",
      warm: "a deck popped open down the hall",
      snoozing: "carousel lamp resting warm",
    },
    state: {
      shape: {
        base: "pill",
        kind: "super",
        roundness: 0.9,
        squish: 0.72,
        wonk: 0.1,
        points: 5,
        eyes: { size: 0.52, width: 0.5, slant: 0.5, spacing: 0.54 },
      },
      accessories: ["moustache"],
      theme: "mint",
      customGradient: "#34d399,#38bdf8@0.5,#a78bfa",
    },
  },
  {
    domain: "iconmakeit.app",
    name: "IconMakeIt",
    role: "gremlin maker & fleet sanctuary",
    url: "https://iconmakeit.app",
    quip: {
      buzzing: "fresh gremlins hatching all over the studio",
      lively: "hats flying onto brand-new silhouettes",
      warm: "tending the meadow and polishing crowns",
      snoozing: "keeping the sanctuary gates warm",
    },
    state: {
      shape: {
        base: "round",
        kind: "super",
        roundness: 0.9,
        squish: 0.5,
        wonk: 0.4,
        points: 5,
        eyes: { size: 0.52, width: 0.5, slant: 0.5, spacing: 0.5 },
      },
      accessories: ["crown"],
      theme: "purple",
    },
  },
];

export const FLEET_MASCOTS = FLEET_DEFS.map((def) => {
  const petId = encodePetConfig(def.state, def.name);
  const config = decodePetConfig(petId);
  return {
    id: `fleet:${def.domain}`,
    petId,
    domain: def.domain,
    name: def.name,
    owner: def.domain,
    vibe: def.role,
    role: def.role,
    url: def.url,
    quip: def.quip,
    isFleetApp: true,
    config,
    accent: accentForState(def.state),
  };
});

export const FLEET_DOMAINS = FLEET_MASCOTS.map((m) => m.domain);
