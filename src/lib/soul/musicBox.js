// ===================================================================
// musicBox.js — procedural pastel pentatonic synth, Toy Kalimba,
// solo motifs & the Chao Garden Choir Jam powered by Weightless.
// ===================================================================

import { playNote } from "$lib/soundService.js";
import { fnv1a8 } from "./storageScope.js";

export const KALIMBA_LABELS = ["do", "re", "mi", "so", "la"];
const NOTE_SYMBOLS = ["♪", "♫", "✦", "♬", "♪"];

const SCALES = {
  bright: [523.25, 587.33, 659.25, 783.99, 880.0], // C major pentatonic
  warm: [392.0, 440.0, 493.88, 587.33, 659.25], // G cozy marimba
  mystic: [440.0, 523.25, 622.25, 659.25, 783.99], // C lydian sparkle
  spooky: [392.0, 466.16, 523.25, 587.33, 739.99], // harmonic twilight box
  regal: [587.33, 659.25, 739.99, 880.0, 987.77], // D major court harp
};

export function instrumentForCfg(cfg) {
  const acc = cfg?.accessories || [];
  if (
    acc.includes("beanie") ||
    acc.includes("sombrero") ||
    acc.includes("pipe")
  ) {
    return {
      name: "warm marimba",
      scale: SCALES.warm,
      voice: "knock",
    };
  }
  if (acc.includes("wizard-hat") || acc.includes("floppy-hat")) {
    return {
      name: "starlight celesta",
      scale: SCALES.mystic,
      voice: "sparkle",
    };
  }
  if (
    acc.includes("crown") ||
    acc.includes("monocle") ||
    acc.includes("top-hat")
  ) {
    return {
      name: "toy harp",
      scale: SCALES.regal,
      voice: "bloom",
    };
  }
  if (acc.includes("fang-smile")) {
    return {
      name: "midnight music box",
      scale: SCALES.spooky,
      voice: "sparkle",
    };
  }
  if (acc.includes("party-hat") || acc.includes("cap")) {
    return {
      name: "chippy synth",
      scale: SCALES.bright,
      voice: "tap",
    };
  }
  return {
    name: "pastel kalimba",
    scale: SCALES.bright,
    voice: "bloom",
  };
}

/** Deterministic 8-step motif for any critter's name + accessories. */
export function melodyForPet(name = "", accessories = []) {
  const seedHex = fnv1a8(
    `${name}|${(accessories || []).filter((a) => a && a !== "none").join(",")}`,
  );
  let seed = parseInt(seedHex, 16) || 1337;
  const steps = [];
  for (let i = 0; i < 8; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const rest = i > 0 && seed % 7 === 0;
    const idx = (seed >>> 8) % 5;
    steps.push({
      idx,
      rest,
      symbol: NOTE_SYMBOLS[idx],
    });
  }
  return steps;
}

/** Play one Toy Kalimba key and schedule a gentle reply note from the pet. */
export function playKalimbaKey(keyIndex, cfg, onReply) {
  const inst = instrumentForCfg(cfg);
  const idx = ((keyIndex % 5) + 5) % 5;
  const freq = inst.scale[idx];
  playNote(freq, inst.voice, 0.2, 0.028, 0);

  const replyIdx = (idx + 2) % 5;
  const replyFreq = inst.scale[replyIdx] * (replyIdx < idx ? 1.5 : 1);
  const timer = setTimeout(() => {
    playNote(replyFreq, "sparkle", 0.18, 0.02, 0);
    onReply?.(NOTE_SYMBOLS[replyIdx]);
  }, 220);

  return {
    label: KALIMBA_LABELS[idx],
    symbol: NOTE_SYMBOLS[idx],
    cancel: () => clearTimeout(timer),
  };
}

/** Play a critter's 8-step solo motif with per-step callbacks. Returns { stop }. */
export function singPetSong(cfg, onStep) {
  const inst = instrumentForCfg(cfg);
  const steps = melodyForPet(cfg?.name || "pet", cfg?.accessories || []);
  const timers = [];

  steps.forEach((step, i) => {
    const id = setTimeout(() => {
      if (!step.rest) {
        const freq = inst.scale[step.idx];
        playNote(freq, inst.voice, 0.2, 0.025, 0);
      }
      onStep?.(i, step.rest ? null : step.symbol, i === steps.length - 1);
    }, i * 195);
    timers.push(id);
  });

  return {
    stop() {
      for (const id of timers) clearTimeout(id);
    },
  };
}

/**
 * Shared-key pentatonic Chao Garden Choir Jam!
 * Critters take turns singing gentle interlocking notes at ~104 BPM.
 */
export function createChoirLoop(pets, onStep) {
  const list = Array.isArray(pets) && pets.length ? pets : [];
  if (!list.length) return { stop() {} };

  const sharedScale = SCALES.bright;
  let step = 0;

  const fire = () => {
    const pet = list[step % list.length];
    const motif = melodyForPet(pet.name, pet.config?.accessories || []);
    const note = motif[step % motif.length];
    if (!note.rest) {
      const inst = instrumentForCfg(pet.config);
      const oct = step % 16 >= 12 ? 1.5 : 1;
      playNote(sharedScale[note.idx] * oct, inst.voice, 0.24, 0.021, 0);
      onStep?.(pet.id, note.symbol);
    }
    step++;
  };

  fire();
  const interval = setInterval(fire, 288);
  return {
    stop() {
      clearInterval(interval);
    },
  };
}
