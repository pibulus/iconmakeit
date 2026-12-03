// ===================================================================
// gardenRoster.js — The Gang's Chao Garden roster + local hatched pets.
// ===================================================================

import { encodePetConfig, decodePetConfig } from "$lib/petCodec.js";
import { iconThemes } from "$lib/mascotThemes.js";

function accentForState(state) {
  return iconThemes[state?.theme]?.start || "#7c5cdb";
}

const GARDEN_KEY = "iconmakeit.garden.pets.v1";
const MAX_CUSTOM_PETS = 12;

const GANG_DEFS = [
  {
    name: "Gloop-404",
    owner: "Bumblefuzz",
    vibe: "chaos QA bee critter",
    state: {
      shape: {
        base: "squarish",
        kind: "super",
        roundness: 0.36,
        squish: 0.44,
        wonk: 0.72,
        points: 5,
        eyes: { size: 0.62, width: 0.48, slant: 0.54, spacing: 0.5 },
      },
      accessories: ["top-hat", "pipe"],
      theme: "sunset",
    },
  },
  {
    name: "Monocle",
    owner: "Vince",
    vibe: "boulevardier gallery critic",
    state: {
      shape: {
        base: "round",
        kind: "super",
        roundness: 0.7,
        squish: 0.48,
        wonk: 0.4,
        points: 5,
        eyes: { size: 0.48, width: 0.5, slant: 0.46, spacing: 0.5 },
      },
      accessories: ["fedora", "monocle", "pipe"],
      theme: "mint",
    },
  },
  {
    name: "Sparklepop",
    owner: "Stacey",
    vibe: "pocket crown icon queen",
    state: {
      shape: {
        base: "round",
        kind: "super",
        roundness: 0.76,
        squish: 0.52,
        wonk: 0.2,
        points: 5,
        eyes: { size: 0.6, width: 0.52, slant: 0.5, spacing: 0.52 },
      },
      accessories: ["crown"],
      theme: "purple",
    },
  },
  {
    name: "Butler",
    owner: "Serena",
    vibe: "wizard-fang spirit guard",
    state: {
      character: "ghost",
      shape: { base: "ghost", kind: "ghost" },
      accessories: ["wizard-hat", "fang-smile"],
      theme: "purple",
    },
  },
  {
    name: "Bodega",
    owner: "Cole",
    vibe: "chill beanie static listener",
    state: {
      shape: {
        base: "round",
        kind: "super",
        roundness: 0.68,
        squish: 0.56,
        wonk: 0.25,
        points: 5,
        eyes: { size: 0.54, width: 0.5, slant: 0.5, spacing: 0.5 },
      },
      accessories: ["beanie"],
      theme: "bubblegum",
    },
  },
];

export const GANG_CRITTERS = GANG_DEFS.map((def) => {
  const id = encodePetConfig(def.state, def.name);
  const config = decodePetConfig(id);
  return {
    id,
    name: def.name,
    owner: def.owner,
    vibe: def.vibe,
    gangRegular: true,
    config,
    accent: accentForState(def.state),
  };
});

export function loadCustomGardenPets() {
  if (typeof localStorage === "undefined") return [];
  try {
    const raw = localStorage.getItem(GARDEN_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr
      .map((item) => {
        const id = typeof item === "string" ? item : item?.id;
        if (!id) return null;
        const config = decodePetConfig(id);
        if (!config) return null;
        return {
          id,
          name: config.name || item?.name || "Little Guy",
          owner: "Hatched",
          vibe: "custom pocket pet",
          gangRegular: false,
          config,
          accent: config.customGradient
            ? config.customGradient.split(",")[0].split("@")[0].trim()
            : accentForState({ theme: config.theme }),
        };
      })
      .filter(Boolean);
  } catch {
    return [];
  }
}

export function loadGardenPets(maxTotal = Infinity) {
  const seen = new Set();
  const gang = [];
  for (const pet of GANG_CRITTERS) {
    if (!pet?.id || seen.has(pet.id)) continue;
    seen.add(pet.id);
    gang.push(pet);
  }
  const custom = [];
  for (const pet of loadCustomGardenPets()) {
    if (!pet?.id || seen.has(pet.id)) continue;
    seen.add(pet.id);
    custom.push(pet);
  }
  const customLimit = Number.isFinite(maxTotal)
    ? Math.max(0, maxTotal - gang.length)
    : custom.length;
  return [...gang, ...custom.slice(0, customLimit)];
}

export function saveGardenPet(id, name = "") {
  if (typeof localStorage === "undefined" || !id) return;
  if (!decodePetConfig(id)) return;
  if (GANG_CRITTERS.some((g) => g.id === id)) return;
  try {
    const existing = loadCustomGardenPets()
      .filter((p) => p.id !== id)
      .map((p) => ({ id: p.id, name: p.name }));
    const next = [
      { id, name: String(name || "").slice(0, 24) },
      ...existing,
    ].slice(0, MAX_CUSTOM_PETS);
    localStorage.setItem(GARDEN_KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
}

export function removeGardenPet(id) {
  if (typeof localStorage === "undefined" || !id) return;
  try {
    const next = loadCustomGardenPets()
      .filter((p) => p.id !== id)
      .map((p) => ({ id: p.id, name: p.name }));
    localStorage.setItem(GARDEN_KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
}
