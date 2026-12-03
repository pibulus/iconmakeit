<script>
  // ===================================================================
  // /garden — The Gang's Chao Garden: wandering critters, snack toss,
  // Choir Jam, and Raya Pocket Radio in Soft Neo Toybrut.
  // ===================================================================
  import { onMount, onDestroy } from "svelte";
  import { petTransparentSvg } from "$lib/petMiniSvg.js";
  import { loadGardenPets, removeGardenPet } from "$lib/soul/gardenRoster.js";
  import { SNACKS, getDailySpecialSnack } from "$lib/soul/snacks.js";
  import { worldStore, startWorldSense, stopWorldSense } from "$lib/soul/worldSense.js";
  import { parseSay } from "$lib/soul/voice.js";
  import { instrumentForCfg, createChoirLoop } from "$lib/soul/musicBox.js";
  import { stopRadio, radioState } from "$lib/soul/pocketRadio.js";
  import PocketRadio from "$lib/soul/PocketRadio.svelte";
  import {
    playBoop,
    playNote,
    playSnack,
    soundEnabled,
    toggleSound,
  } from "$lib/soundService.js";

  const GARDEN_FALLBACKS = {
    beanie: ["meadow breeze hits kinda nice...", "eh, grass is comfy today."],
    crown: [
      "as sovereign of this lawn, i decree snacks.",
      "royal picnic check!!",
    ],
    "wizard-hat": [
      "the clover whispers ancient numbers...",
      "ooh, starry blades of grass!",
    ],
    fedora: [
      "someone dropped a crumb near bench three...",
      "case update: grass is suspiciously green.",
    ],
    "top-hat": [
      "splendid afternoon for a little stroll!",
      "good day to the neighbouring blobs!",
    ],
  };

  let critters = [];
  let selectedId = "";
  let positions = {}; // id -> { x: number (pct), y: number (pct), flip: number }
  let homePositions = {}; // id -> { x: number (pct), y: number (pct) }
  let hopping = {}; // id -> { sym: string }
  let activeSpeech = null; // { petId, text, id }
  let showSnacks = false;
  let choirActive = false;
  let droppedSnack = null; // { x, y, snack }

  let choirHandle = null;
  let wanderTimer = null;
  let speechAbort = null;
  let speechTimer = null;
  let snackTimer = null;
  let speechSeq = 0;
  let noteTimers = new Set();

  $: specialSnack = getDailySpecialSnack($worldStore);
  $: allSnacks = [specialSnack, ...SNACKS];
  $: selectedCritter =
    critters.find((c) => c.id === selectedId) || critters[0] || null;

  // When radio starts playing, automatically yield any separate Choir Jam loop
  $: if ($radioState.playing && choirActive) {
    stopChoir();
  }

  function layoutInitialPositions(list) {
    const next = {};
    const home = {};
    const n = list.length;
    if (!n) {
      homePositions = {};
      positions = {};
      return;
    }
    const topCount = Math.ceil(n / 2);
    const botCount = n - topCount;
    list.forEach((pet, i) => {
      const inTop = i < topCount;
      const count = inTop ? topCount : botCount;
      const col = inTop ? i : i - topCount;
      const startX = inTop ? 10 : 12;
      const x =
        count <= 1 ? 50 : startX + (col / (count - 1)) * 78;
      const y = inTop ? 56 : 83;
      home[pet.id] = { x, y };
      next[pet.id] = {
        x: Math.round(x * 10) / 10,
        y: Math.round(y * 10) / 10,
        flip: i % 2 === 0 ? 1 : -1,
      };
    });
    homePositions = home;
    positions = next;
  }

  function wanderStep() {
    if (!critters.length) return;
    const pick = critters[(Math.random() * critters.length) | 0];
    if (!pick) return;
    const prev = positions[pick.id] || { x: 50, y: 58, flip: 1 };
    const home = homePositions[pick.id] || prev;
    const nx = Math.max(
      10,
      Math.min(90, home.x + (Math.random() - 0.5) * 2.8),
    );
    const ny = Math.max(
      54,
      Math.min(86, home.y + (Math.random() - 0.5) * 4.4),
    );
    // Guarantee non-overlapping meadow grid slots even on 390px mobile
    for (const other of critters) {
      if (other.id === pick.id) continue;
      const op = positions[other.id];
      if (!op) continue;
      if (Math.abs(nx - op.x) < 16.5 && Math.abs(ny - op.y) < 22) {
        return;
      }
    }
    positions = {
      ...positions,
      [pick.id]: {
        x: Math.round(nx * 10) / 10,
        y: Math.round(ny * 10) / 10,
        flip: nx < prev.x ? -1 : 1,
      },
    };
  }

  function popNote(petId, sym = "♪") {
    hopping = { ...hopping, [petId]: { sym } };
    const id = setTimeout(() => {
      noteTimers.delete(id);
      if (hopping[petId]?.sym === sym) {
        const copy = { ...hopping };
        delete copy[petId];
        hopping = copy;
      }
    }, 340);
    noteTimers.add(id);
  }

  function fallbackLine(pet) {
    const acc = pet.config?.accessories || [];
    for (const key of acc) {
      if (GARDEN_FALLBACKS[key]) {
        const list = GARDEN_FALLBACKS[key];
        return list[(Math.random() * list.length) | 0];
      }
    }
    return `${pet.name} did a happy little garden hop!!`;
  }

  function setBubble(petId, text) {
    clearTimeout(speechTimer);
    activeSpeech = { petId, text, id: ++speechSeq };
    speechTimer = setTimeout(() => {
      activeSpeech = null;
    }, 5200);
  }

  async function askCritterSpeak(pet, promptLine) {
    speechAbort?.cancel();
    const ctrl = new AbortController();
    let cancelled = false;
    speechAbort = {
      cancel: () => {
        cancelled = true;
        ctrl.abort();
      },
    };
    const tid = setTimeout(() => ctrl.abort(), 12000);
    const hats = (pet.config?.accessories || []).join(", ") || "none";
    try {
      const res = await fetch("/api/soul", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: ctrl.signal,
        body: JSON.stringify({
          max_tokens: 90,
          temperature: 1.0,
          messages: [
            {
              role: "system",
              content:
                `You are ${pet.name} (${pet.vibe}, wearing ${hats}) hanging out with friends in a sunny Chao Garden meadow. ` +
                "Reply with ONE tiny playful spoken line starting with SAY: (under 11 words). Keep it adorable and in-character.",
            },
            { role: "user", content: promptLine },
          ],
        }),
      });
      if (cancelled) return;
      if (res.ok) {
        const data = await res.json();
        const line = parseSay(data?.text || "");
        if (line) {
          setBubble(pet.id, line);
          return;
        }
      }
    } catch {
      if (cancelled) return;
    } finally {
      clearTimeout(tid);
    }
    if (cancelled) return;
    setBubble(pet.id, fallbackLine(pet));
  }

  function tapCritter(pet) {
    selectedId = pet.id;
    playBoop(Math.random() < 0.5 ? "left" : "right", "gleeful");
    const inst = instrumentForCfg(pet.config);
    playNote(
      inst.scale[(Math.random() * inst.scale.length) | 0],
      inst.voice,
      0.16,
      0.02,
    );
    popNote(pet.id, "♥");
    askCritterSpeak(
      pet,
      "(your friend tapped you hello in the Chao Garden meadow! say something cute)",
    );
  }

  function tossSnack(snack) {
    if (!critters.length) return;
    // Pick selected critter or random, and land the snack right in its own lane
    const eater =
      selectedCritter || critters[(Math.random() * critters.length) | 0];
    selectedId = eater.id;
    const home = homePositions[eater.id] || positions[eater.id] || { x: 50, y: 68 };
    const hopX = Math.max(10, Math.min(90, home.x + (Math.random() - 0.5) * 3));
    const hopY = Math.max(54, Math.min(86, home.y + (Math.random() - 0.5) * 4));
    const snackX = Math.max(
      12,
      Math.min(88, hopX + (hopX < 50 ? 3 : -3)),
    );
    const snackY = Math.max(52, Math.min(88, hopY + 4));
    droppedSnack = { x: Math.round(snackX * 10) / 10, y: Math.round(snackY * 10) / 10, snack };
    positions = {
      ...positions,
      [eater.id]: {
        x: Math.round(hopX * 10) / 10,
        y: Math.round(hopY * 10) / 10,
        flip: snackX < (positions[eater.id]?.x ?? 50) ? -1 : 1,
      },
    };

    clearTimeout(snackTimer);
    snackTimer = setTimeout(() => {
      droppedSnack = null;
      playSnack();
      popNote(eater.id, "♥");
      askCritterSpeak(
        eater,
        `(you caught a tossed ${snack.name} snack on the grass! react with joy)`,
      );
    }, 650);
  }

  function startChoir() {
    stopRadio();
    choirHandle?.stop();
    choirActive = true;
    choirHandle = createChoirLoop(critters, (petId, sym) => {
      popNote(petId, sym);
    });
  }

  function stopChoir() {
    choirHandle?.stop();
    choirHandle = null;
    choirActive = false;
  }

  function toggleChoir() {
    if (choirActive) stopChoir();
    else startChoir();
  }

  function benchCustomPet(pet) {
    removeGardenPet(pet.id);
    const byId = new Map(critters.map((c) => [c.id, c.svg]));
    critters = loadGardenPets(10).map((p, i) => ({
      ...p,
      svg: byId.get(p.id) || petTransparentSvg(p.config, `g-${i}`),
    }));
    layoutInitialPositions(critters);
    if (!critters.some((c) => c.id === selectedId)) {
      selectedId = critters[0]?.id || "";
    }
  }

  onMount(() => {
    startWorldSense();
    critters = loadGardenPets(10).map((p, i) => ({
      ...p,
      svg: petTransparentSvg(p.config, `g-${i}`),
    }));
    selectedId = critters[0]?.id || "";
    layoutInitialPositions(critters);
    wanderTimer = setInterval(wanderStep, 2600);
  });

  onDestroy(() => {
    stopChoir();
    stopRadio();
    stopWorldSense();
    clearInterval(wanderTimer);
    clearTimeout(speechTimer);
    clearTimeout(snackTimer);
    for (const id of noteTimers) clearTimeout(id);
    noteTimers.clear();
    speechAbort?.cancel();
  });
</script>

<svelte:head>
  <title>Chao Garden — iconmakeit</title>
  <meta
    name="description"
    content="Hang out with the Gang and every critter you hatched — toss snacks, spark a Chao Choir Jam, or tune in to KPAB pocket radio."
  />
  <meta name="theme-color" content="#fff9ee" />
  <link rel="canonical" href="https://iconmakeit.app/garden" />
  <meta property="og:title" content="Chao Garden — iconmakeit" />
  <meta
    property="og:description"
    content="Hang out with the Gang and every critter you hatched — toss snacks, spark a Chao Choir Jam, or tune in to KPAB pocket radio."
  />
  <meta property="og:type" content="website" />
  <meta property="og:url" content="https://iconmakeit.app/garden" />
  <meta property="og:image" content="https://iconmakeit.app/og-image.png" />
  <meta property="og:image:alt" content="iconmakeit Chao Garden preview" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:image" content="https://iconmakeit.app/og-image.png" />
</svelte:head>

<a class="skip-link" href="#main-content">Skip to main content</a>

<main id="main-content" class="garden-page" tabindex="-1">
  <header class="garden-head">
    <a class="btn btn-sm" href="/">
      <span aria-hidden="true">←</span> Studio
    </a>
    <div class="head-title">
      <h1>🌿 Chao Garden</h1>
      <p>The Gang plus your newest hatched friends</p>
    </div>
    <button
      type="button"
      class="btn btn-ghost btn-sm sound-chip"
      on:click={toggleSound}
      aria-pressed={$soundEnabled}
      aria-label={$soundEnabled ? "Mute sounds" : "Enable sounds"}
    >
      {$soundEnabled ? "🔊" : "🔇"}
    </button>
  </header>

  <section class="meadow" aria-label="Critter meadow">
    <div class="meadow-sky">
      <div class="sun" aria-hidden="true"></div>
      <div class="sky-dots" aria-hidden="true"></div>
    </div>
    <div class="meadow-grass" aria-hidden="true"></div>

    {#if droppedSnack}
      <div
        class="snack-puck"
        style="left:{droppedSnack.x}%;top:{droppedSnack.y}%;background:{droppedSnack
          .snack.hex}"
        aria-hidden="true"
      ></div>
    {/if}

    {#if activeSpeech}
      {@const speaker = critters.find((c) => c.id === activeSpeech.petId)}
      <div class="garden-bubble" role="status" aria-live="polite">
        <span class="bubble-who">{speaker?.name || "friend"}:</span>
        {activeSpeech.text}
      </div>
    {/if}

    {#each critters as pet (pet.id)}
      {@const pos = positions[pet.id] || { x: 50, y: 58, flip: 1 }}
      {@const hop = hopping[pet.id]}
      <button
        type="button"
        class="critter-spot"
        class:selected={selectedId === pet.id}
        class:speaking={activeSpeech?.petId === pet.id}
        class:is-hopping={!!hop}
        style="left:{pos.x}%;top:{pos.y}%;--flip:{pos.flip}"
        on:click={() => tapCritter(pet)}
        aria-label={`Play with ${pet.name}`}
      >
        {#if hop}
          <span class="hop-note" aria-hidden="true">{hop.sym}</span>
        {/if}
        <span class="critter-sprite" aria-hidden="true">{@html pet.svg}</span>
        <span class="critter-tag">{pet.name}</span>
      </button>
    {/each}
  </section>

  <div class="garden-deck">
    <div class="deck-row">
      <button
        type="button"
        class="btn btn-sm"
        class:pill-active={showSnacks}
        on:click={() => (showSnacks = !showSnacks)}
        aria-pressed={showSnacks}
      >
        <span aria-hidden="true">🥟</span> Toss snack
      </button>
      <button
        type="button"
        class="btn btn-sm"
        class:pill-active={choirActive}
        on:click={toggleChoir}
        aria-pressed={choirActive}
      >
        <span aria-hidden="true">🎵</span>
        {choirActive ? "Stop choir" : "Choir jam"}
      </button>
      <PocketRadio onBeat={(petId, sym) => popNote(petId, sym)} />
    </div>

    {#if showSnacks}
      <div class="snack-tray" role="group" aria-label="Meadow snack tray">
        {#each allSnacks as snack (snack.id)}
          <button
            type="button"
            class="snack-chip"
            on:click={() => tossSnack(snack)}
          >
            <span
              class="snack-dot"
              style="background:{snack.hex}"
              aria-hidden="true"
            ></span>
            <span>{snack.special ? `★ ${snack.name}` : snack.name}</span>
          </button>
        {/each}
      </div>
    {/if}

    {#if selectedCritter}
      <div class="plinth-card">
        <div class="plinth-info">
          <strong>{selectedCritter.name}</strong>
          <span class="plinth-meta">
            {selectedCritter.owner} · {selectedCritter.vibe}
          </span>
        </div>
        <div class="plinth-actions">
          <a class="btn btn-magic btn-sm" href={`/pet/${selectedCritter.id}`}>
            Visit room →
          </a>
          {#if !selectedCritter.gangRegular}
            <button
              type="button"
              class="btn btn-ghost btn-sm"
              on:click={() => benchCustomPet(selectedCritter)}
            >
              Remove
            </button>
          {/if}
        </div>
      </div>
    {/if}
  </div>
</main>

<style>
  .garden-page {
    min-height: 100dvh;
    padding: var(--sp-4);
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--sp-4);
    background: var(--color-cream);
  }

  .garden-head {
    width: min(860px, 100%);
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--sp-3);
  }

  .garden-head :global(.btn) {
    min-height: 44px;
  }

  .head-title {
    text-align: center;
  }

  .head-title h1 {
    margin: 0;
    font-size: 1.45rem;
    font-weight: var(--fw-heavy);
    color: var(--color-ink);
  }

  .head-title p {
    margin: 2px 0 0;
    font-size: 0.78rem;
    font-weight: var(--fw-body);
    color: var(--color-ink-muted);
  }

  .sound-chip {
    min-width: 44px;
    min-height: 44px;
  }

  .meadow {
    position: relative;
    width: min(860px, 100%);
    height: min(440px, 58vh);
    min-height: 310px;
    border-radius: var(--radius-2xl);
    border: var(--border-stage) solid var(--color-ink);
    box-shadow: var(--shadow-stage);
    overflow: clip;
    background: var(--color-white);
  }

  .meadow-sky {
    position: absolute;
    inset: 0 0 42% 0;
    background: linear-gradient(180deg, #fffdf2 0%, #f5edfb 100%);
  }

  .sky-dots {
    position: absolute;
    inset: 10px;
    background-image: radial-gradient(
      rgba(124, 92, 219, 0.12) 1.2px,
      transparent 1.2px
    );
    background-size: 18px 18px;
  }

  .sun {
    position: absolute;
    top: 22px;
    right: 32px;
    width: 48px;
    height: 48px;
    border-radius: 50%;
    background: var(--color-butter);
    border: 2.5px solid var(--color-ink);
    box-shadow: 0 3px 0 0 var(--color-ink);
  }

  .meadow-grass {
    position: absolute;
    inset: 42% 0 0 0;
    border-top: 3px solid var(--color-ink);
    border-radius: 50% 50% 0 0 / 28px 28px 0 0;
    background: linear-gradient(180deg, #daf0da 0%, #c4e4c7 100%);
  }

  .snack-puck {
    position: absolute;
    width: 22px;
    height: 22px;
    border-radius: 50%;
    border: 2.5px solid var(--color-ink);
    box-shadow: 0 3px 0 0 var(--color-ink);
    transform: translate(-50%, -50%);
    z-index: 5;
    animation: snack-drop 0.35s var(--ease-bounce) both;
  }

  @keyframes snack-drop {
    from {
      transform: translate(-50%, -140%) scale(0.7);
    }
    to {
      transform: translate(-50%, -50%) scale(1);
    }
  }

  .garden-bubble {
    position: absolute;
    top: 12px;
    left: 14px;
    right: 92px;
    margin: 0 auto;
    width: fit-content;
    z-index: 20;
    max-width: min(380px, 100%);
    padding: 7px 12px;
    border-radius: var(--radius-md);
    border: 2.5px solid var(--color-ink);
    background: var(--color-cream);
    color: var(--color-ink);
    font-size: 0.82rem;
    font-weight: var(--fw-label);
    line-height: 1.3;
    text-align: center;
    box-shadow: 0 3px 0 0 var(--color-ink);
    pointer-events: none;
  }

  .bubble-who {
    font-weight: var(--fw-heavy);
  }

  .critter-spot {
    position: absolute;
    transform: translate(-50%, -50%);
    width: 78px;
    min-height: 82px;
    padding: 0;
    border: 0;
    background: transparent;
    cursor: pointer;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    z-index: 10;
    transition:
      left 1.8s ease-in-out,
      top 1.8s ease-in-out,
      transform 180ms var(--ease-bounce);
  }

  .critter-spot:hover,
  .critter-spot.selected {
    z-index: 15;
  }

  .critter-spot.is-hopping .critter-sprite {
    transform: translateY(-14px) scale(1.08);
  }

  .critter-sprite {
    width: 68px;
    height: 68px;
    display: block;
    transition: transform 180ms var(--ease-bounce);
    transform: scaleX(var(--flip, 1));
    filter: drop-shadow(0 3px 0 rgba(43, 36, 64, 0.2));
  }

  .critter-tag {
    max-width: 78px;
    overflow: hidden;
    text-overflow: ellipsis;
    padding: 1px 7px;
    border-radius: var(--radius-full);
    background: var(--color-white);
    border: 1.5px solid var(--color-ink);
    font-size: 0.65rem;
    font-weight: var(--fw-heavy);
    color: var(--color-ink);
    white-space: nowrap;
  }

  .critter-spot.selected .critter-tag,
  .critter-spot.speaking .critter-tag {
    background: var(--color-butter);
  }

  .hop-note {
    position: absolute;
    top: -16px;
    font-size: 1rem;
    font-weight: 900;
    color: var(--color-purple-deep);
    pointer-events: none;
  }

  .garden-deck {
    width: min(860px, 100%);
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--sp-3);
  }

  .deck-row {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-2);
    justify-content: center;
    align-items: center;
  }

  .deck-row :global(.btn) {
    min-height: 44px;
  }

  .pill-active {
    background: var(--color-butter);
  }

  .snack-tray {
    width: min(560px, 100%);
    box-sizing: border-box;
    padding: var(--sp-3);
    background: var(--color-white);
    border: 2px solid var(--color-ink);
    border-radius: var(--radius-lg);
    box-shadow: 0 3px 0 0 var(--color-ink);
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-2);
    justify-content: center;
  }

  .snack-chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-height: 44px;
    padding: 6px 12px;
    border-radius: var(--radius-full);
    border: 2px solid var(--color-ink);
    background: var(--color-cream);
    color: var(--color-ink);
    font-family: inherit;
    font-size: 0.78rem;
    font-weight: var(--fw-label);
    cursor: pointer;
    box-shadow: 0 2px 0 0 var(--color-ink);
  }

  .snack-dot {
    width: 11px;
    height: 11px;
    border-radius: 50%;
    border: 1.5px solid var(--color-ink);
    flex-shrink: 0;
  }

  .plinth-card {
    width: min(560px, 100%);
    box-sizing: border-box;
    padding: var(--sp-3) var(--sp-4);
    background: var(--color-white);
    border: 2px solid var(--color-ink);
    border-radius: var(--radius-lg);
    box-shadow: 0 3px 0 0 var(--color-ink);
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--sp-2);
  }

  .plinth-info {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .plinth-meta {
    font-size: 0.76rem;
    color: var(--color-ink-muted);
  }

  .plinth-actions {
    display: flex;
    gap: var(--sp-2);
    align-items: center;
  }

  .plinth-actions :global(.btn) {
    min-height: 44px;
  }

  @media (max-width: 520px) {
    .critter-spot {
      width: 56px;
      min-height: 62px;
    }
    .critter-sprite {
      width: 48px;
      height: 48px;
    }
    .critter-tag {
      max-width: 66px;
      padding: 1px 5px;
      font-size: 0.59rem;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .critter-spot {
      transition: none;
    }
    .snack-puck {
      animation: none;
    }
  }
</style>
