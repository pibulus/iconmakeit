// ===================================================================
// snacks.js — 1-tap weird pastel-punk snacks for feeding pets anywhere.
// ===================================================================

export const SNACKS = [
  {
    id: "blueberry",
    name: "3am blueberry",
    colourName: "midnight blue",
    hex: "#5b7cff",
  },
  {
    id: "dumpling",
    name: "suspicious dumpling",
    colourName: "warm golden",
    hex: "#f4c974",
  },
  {
    id: "static",
    name: "strawberry static",
    colourName: "fizzy pink",
    hex: "#ff7eb6",
  },
  {
    id: "moss",
    name: "moss biscuit",
    colourName: "minty green",
    hex: "#6fd4a0",
  },
  {
    id: "tang",
    name: "cosmic tang",
    colourName: "electric orange",
    hex: "#ff9b54",
  },
  {
    id: "void",
    name: "glitter licorice",
    colourName: "deep violet",
    hex: "#7c5cdb",
  },
  {
    id: "lint",
    name: "pocket lint",
    colourName: "static grey-violet",
    hex: "#9b8bc6",
    cursed: true,
  },
];

export function getDailySpecialSnack(world, now = new Date()) {
  const hour = now.getHours();
  const code = world?.weather?.code ?? 0;
  const temp = world?.weather?.temp ?? 18;

  if (code >= 51) {
    return {
      id: "special",
      special: true,
      name: "warm puddle broth",
      colourName: "steamy amber",
      hex: "#d0a215",
    };
  }
  if (hour >= 22 || hour < 5) {
    return {
      id: "special",
      special: true,
      name: "cold bodega pickle",
      colourName: "midnight brine",
      hex: "#879a39",
    };
  }
  if (hour >= 5 && hour < 10) {
    return {
      id: "special",
      special: true,
      name: "biscuit-crust espresso",
      colourName: "roasty caramel",
      hex: "#bc5215",
    };
  }
  if (temp >= 24) {
    return {
      id: "special",
      special: true,
      name: "sunbeam croissant",
      colourName: "buttery gold",
      hex: "#e6b938",
    };
  }
  if (hour >= 16 && hour < 22) {
    return {
      id: "special",
      special: true,
      name: "neon noodle cup",
      colourName: "lantern coral",
      hex: "#da702c",
    };
  }
  return {
    id: "special",
    special: true,
    name: "steamed tram bun",
    colourName: "warm dough cream",
    hex: "#e6d8bd",
  };
}

export function hexForFavColour(label) {
  const s = String(label || "").toLowerCase();
  if (s.includes("pink")) return "#ce5d97";
  if (s.includes("grey")) return "#878580";
  if (s.includes("green")) return "#66800b";
  if (s.includes("beige")) return "#d9c8a9";
  if (s.includes("blue")) return "#4385be";
  if (s.includes("orange")) return "#da702c";
  if (s.includes("brown")) return "#8c6d46";
  if (s.includes("purple")) return "#8b7ec8";
  return "#7c5cdb";
}

export const GREMLIN_NAMES = [
  "Gubbins",
  "Bloop",
  "Zorp",
  "Crumb",
  "Squib",
  "Splotch",
  "Wobble",
  "Noodle",
  "Fizz",
  "Gloop",
  "Mochi",
  "Biscuit",
  "Kibble",
  "Pip",
  "Snorkel",
  "Tofu",
  "Pebble",
  "Bean",
  "Blep",
  "Nugget",
  "Pickle",
  "Sprout",
  "Toast",
  "Gremlin",
];
