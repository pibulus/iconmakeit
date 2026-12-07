<script>
  // ===================================================================
  // /garden — Chao Garden:
  //   1. Fleet Sanctuary ("PostHog as a Chao Garden") — all 16 canonical
  //      MadeByPablo app mascots whose mood, energy & speech bubbles
  //      reflect live hits.madebypablo.app visitor activity.
  //   2. Hatched & Gang — the Gang regulars plus your hatched gremlins.
  // ===================================================================
  import { onMount, onDestroy } from "svelte";
  import { petTransparentSvg } from "$lib/petMiniSvg.js";
  import { loadGardenPets, removeGardenPet } from "$lib/soul/gardenRoster.js";
  import { FLEET_MASCOTS } from "$lib/soul/fleetRoster.js";
  import {
    buildDemoFleetStats,
    speechForFleetApp,
  } from "$lib/soul/fleetPulse.js";
  import { SNACKS, getDailySpecialSnack } from "$lib/soul/snacks.js";
  import {
    worldStore,
    startWorldSense,
    stopWorldSense,
  } from "$lib/soul/worldSense.js";
  import { parseSay } from "$lib/soul/voice.js";
  import { instrumentForCfg, createChoirLoop } from "$lib/soul/musicBox.js";
  import { stopRadio, radioState } from "$lib/soul/pocketRadio.js";
  import PocketRadio from "$lib/soul/PocketRadio.svelte";
  import {
    play,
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

  let gardenMode = "fleet"; // "fleet" | "gang"
  let fleetCritters = [];
  let gangCritters = [];
  let fleetStats = buildDemoFleetStats();
  let loadingPulse = false;

  let selectedId = "";
  let positions = {}; // id -> { x, y, flip, depth }
  let homePositions = {}; // id -> { x, y, depth }
  let hopping = {}; // id -> { sym: string }
  let activeSpeech = null; // { petId, text, id }
  let showSnacks = false;
  let choirActive = false;
  let droppedSnack = null; // { x, y, snack }

  let choirHandle = null;
  let wanderTimer = null;
  let pulsePollTimer = null;
  let speechAbort = null;
  let speechTimer = null;
  let snackTimer = null;
  let speechSeq = 0;
  let noteTimers = new Set();

  $: critters = gardenMode === "fleet" ? fleetCritters : gangCritters;
  $: specialSnack = getDailySpecialSnack($worldStore);
  $: allSnacks = [specialSnack, ...SNACKS];
  $: selectedCritter =
    critters.find((c) => c.id === selectedId) || critters[0] || null;
  $: selectedStats =
    selectedCritter?.isFleetApp && fleetStats?.apps
      ? fleetStats.apps[selectedCritter.domain] || null
      : null;
  $: selectedSparkMax = selectedStats?.spark7
    ? Math.max(1, ...selectedStats.spark7.map((d) => d.count))
    : 1;

  // When radio starts playing, automatically yield any separate Choir Jam loop
  $: if ($radioState.playing && choirActive) {
    stopChoir();
  }

  function statsFor(pet) {
    if (!pet?.isFleetApp || !fleetStats?.apps) return null;
    return fleetStats.apps[pet.domain] || null;
  }

  function layoutInitialPositions(list, mode = gardenMode) {
    const next = {};
    const home = {};
    const n = list.length;
    if (!n) {
      homePositions = {};
      positions = {};
      return;
    }

    if (mode === "fleet" && n > 8) {
      // Three rolling meadow tiers (back hill, mid lawn, foreground)
      const rowSizes = [Math.floor(n / 3), Math.ceil(n / 3)];
      rowSizes.push(n - rowSizes[0] - rowSizes[1]);
      const rowY = [46, 66, 85];
      const rowDepth = [0.88, 0.96, 1.04];

      let idx = 0;
      rowSizes.forEach((count, r) => {
        const margin = r === 1 ? 8 : 11;
        const span = 100 - margin * 2;
        for (let c = 0; c < count && idx < n; c++, idx++) {
          const pet = list[idx];
          const x = count <= 1 ? 50 : margin + (c / (count - 1)) * span;
          const y = rowY[r] + (c % 2 === 0 ? -1.4 : 1.4);
          home[pet.id] = { x, y, depth: rowDepth[r] };
          next[pet.id] = {
            x: Math.round(x * 10) / 10,
            y: Math.round(y * 10) / 10,
            flip: idx % 2 === 0 ? 1 : -1,
            depth: rowDepth[r],
          };
        }
      });
    } else {
      const topCount = Math.ceil(n / 2);
      const botCount = n - topCount;
      list.forEach((pet, i) => {
        const inTop = i < topCount;
        const count = inTop ? topCount : botCount;
        const col = inTop ? i : i - topCount;
        const startX = inTop ? 12 : 14;
        const x = count <= 1 ? 50 : startX + (col / (count - 1)) * 76;
        const y = inTop ? 55 : 81;
        const depth = inTop ? 0.94 : 1.02;
        home[pet.id] = { x, y, depth };
        next[pet.id] = {
          x: Math.round(x * 10) / 10,
          y: Math.round(y * 10) / 10,
          flip: i % 2 === 0 ? 1 : -1,
          depth,
        };
      });
    }

    homePositions = home;
    positions = next;
  }

  function wanderStep() {
    if (!critters.length) return;
    // Energetic fleet mascots wander more often than snoozing ones
    const pool =
      gardenMode === "fleet"
        ? critters.filter((c) => {
            const mood = statsFor(c)?.mood;
            return mood === "buzzing" || mood === "lively" || Math.random() < 0.45;
          })
        : critters;
    const pick =
      (pool.length ? pool : critters)[
        (Math.random() * (pool.length ? pool.length : critters.length)) | 0
      ];
    if (!pick) return;

    const prev = positions[pick.id] || { x: 50, y: 64, flip: 1, depth: 1 };
    const home = homePositions[pick.id] || prev;
    const mood = statsFor(pick)?.mood;
    const rangeX = mood === "buzzing" ? 3.8 : mood === "snoozing" ? 1.0 : 2.4;
    const rangeY = mood === "buzzing" ? 3.4 : mood === "snoozing" ? 1.2 : 2.6;

    const nx = Math.max(8, Math.min(92, home.x + (Math.random() - 0.5) * rangeX));
    const ny = Math.max(43, Math.min(88, home.y + (Math.random() - 0.5) * rangeY));
    const minGapX = gardenMode === "fleet" ? 11.5 : 16;
    const minGapY = gardenMode === "fleet" ? 14 : 20;

    for (const other of critters) {
      if (other.id === pick.id) continue;
      const op = positions[other.id];
      if (!op) continue;
      if (Math.abs(nx - op.x) < minGapX && Math.abs(ny - op.y) < minGapY) {
        return;
      }
    }

    positions = {
      ...positions,
      [pick.id]: {
        x: Math.round(nx * 10) / 10,
        y: Math.round(ny * 10) / 10,
        flip: nx < prev.x ? -1 : 1,
        depth: home.depth ?? 1,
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
    }, 360);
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
    return `${pet.name} did a happy little garden hop!`;
  }

  function setBubble(petId, text) {
    clearTimeout(speechTimer);
    activeSpeech = { petId, text, id: ++speechSeq };
    speechTimer = setTimeout(() => {
      activeSpeech = null;
    }, 5600);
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
    const st = statsFor(pet);
    const moodKey = st?.mood === "buzzing" ? "gleeful" : "content";
    playBoop(Math.random() < 0.5 ? "left" : "right", moodKey);
    const inst = instrumentForCfg(pet.config);
    playNote(
      inst.scale[(Math.random() * inst.scale.length) | 0],
      inst.voice,
      0.16,
      0.02,
    );
    popNote(pet.id, st?.mood === "buzzing" ? "✦" : "♥");

    if (pet.isFleetApp) {
      setBubble(pet.id, speechForFleetApp(pet, st));
      return;
    }

    askCritterSpeak(
      pet,
      "(your friend tapped you hello in the Chao Garden meadow! say something cute)",
    );
  }

  function tossSnack(snack) {
    if (!critters.length) return;
    const eater =
      selectedCritter || critters[(Math.random() * critters.length) | 0];
    selectedId = eater.id;
    const home = homePositions[eater.id] ||
      positions[eater.id] || { x: 50, y: 68, depth: 1 };
    const hopX = Math.max(10, Math.min(90, home.x + (Math.random() - 0.5) * 3));
    const hopY = Math.max(46, Math.min(86, home.y + (Math.random() - 0.5) * 3));
    const snackX = Math.max(12, Math.min(88, hopX + (hopX < 50 ? 3 : -3)));
    const snackY = Math.max(46, Math.min(88, hopY + 3));
    droppedSnack = {
      x: Math.round(snackX * 10) / 10,
      y: Math.round(snackY * 10) / 10,
      snack,
    };
    positions = {
      ...positions,
      [eater.id]: {
        x: Math.round(hopX * 10) / 10,
        y: Math.round(hopY * 10) / 10,
        flip: snackX < (positions[eater.id]?.x ?? 50) ? -1 : 1,
        depth: home.depth ?? 1,
      },
    };

    clearTimeout(snackTimer);
    snackTimer = setTimeout(() => {
      droppedSnack = null;
      playSnack();
      popNote(eater.id, "♥");
      if (eater.isFleetApp) {
        const st = statsFor(eater);
        const hitsNote =
          st?.today > 0 ? ` (+${st.today} visitors cheering!)` : "";
        setBubble(
          eater.id,
          `caught the ${snack.name}! pure fuel for ${eater.domain}${hitsNote}`,
        );
      } else {
        askCritterSpeak(
          eater,
          `(you caught a tossed ${snack.name} snack on the grass! react with joy)`,
        );
      }
    }, 620);
  }

  async function fetchFleetPulse(force = false) {
    loadingPulse = true;
    try {
      const res = await fetch(
        force ? "/api/fleet-stats?refresh=1" : "/api/fleet-stats",
        { headers: { Accept: "application/json" } },
      );
      if (res.ok) {
        const data = await res.json();
        if (data && data.apps) {
          fleetStats = data;
          if (force) {
            play("select");
            const active =
              fleetCritters.find((c) => c.id === selectedId) ||
              fleetCritters[0];
            if (active && gardenMode === "fleet") {
              popNote(active.id, "✦");
              setBubble(
                active.id,
                speechForFleetApp(active, fleetStats.apps[active.domain]),
              );
            }
          }
        }
      }
    } catch {
      // Keep current fleetStats (demo or previous live snapshot)
    } finally {
      loadingPulse = false;
    }
  }

  function switchMode(nextMode) {
    if (gardenMode === nextMode) return;
    stopChoir();
    gardenMode = nextMode;
    activeSpeech = null;
    play("click");
    const nextList = nextMode === "fleet" ? fleetCritters : gangCritters;
    selectedId = nextList[0]?.id || "";
    layoutInitialPositions(nextList, nextMode);
    if (nextMode === "fleet" && nextList[0]) {
      setBubble(
        nextList[0].id,
        speechForFleetApp(nextList[0], fleetStats?.apps?.[nextList[0].domain]),
      );
    }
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
    const byId = new Map(gangCritters.map((c) => [c.id, c.svg]));
    gangCritters = loadGardenPets(10).map((p, i) => ({
      ...p,
      svg: byId.get(p.id) || petTransparentSvg(p.config, `g-${i}`),
    }));
    if (gardenMode === "gang") {
      layoutInitialPositions(gangCritters, "gang");
      if (!gangCritters.some((c) => c.id === selectedId)) {
        selectedId = gangCritters[0]?.id || "";
      }
    }
  }

  onMount(() => {
    startWorldSense();

    fleetCritters = FLEET_MASCOTS.map((m, i) => ({
      ...m,
      svg: petTransparentSvg(m.config, `f-${i}`),
    }));

    gangCritters = loadGardenPets(10).map((p, i) => ({
      ...p,
      svg: petTransparentSvg(p.config, `g-${i}`),
    }));

    selectedId = fleetCritters[0]?.id || "";
    layoutInitialPositions(fleetCritters, "fleet");
    fetchFleetPulse(false).then(() => {
      if (gardenMode === "fleet" && fleetCritters.length) {
        // Highlight whichever app is busiest today on first load
        const busiest = [...fleetCritters].sort(
          (a, b) =>
            (fleetStats?.apps?.[b.domain]?.today ?? 0) -
            (fleetStats?.apps?.[a.domain]?.today ?? 0),
        )[0];
        if (busiest) {
          selectedId = busiest.id;
          setBubble(
            busiest.id,
            speechForFleetApp(busiest, fleetStats?.apps?.[busiest.domain]),
          );
        }
      }
    });

    wanderTimer = setInterval(wanderStep, 2200);
    pulsePollTimer = setInterval(() => {
      if (gardenMode === "fleet") fetchFleetPulse(false);
    }, 60_000);
  });

  onDestroy(() => {
    stopChoir();
    stopRadio();
    stopWorldSense();
    clearInterval(wanderTimer);
    clearInterval(pulsePollTimer);
    clearTimeout(speechTimer);
    clearTimeout(snackTimer);
    for (const id of noteTimers) clearTimeout(id);
    noteTimers.clear();
    speechAbort?.cancel();
  });
</script>

<svelte:head>
  <title>Chao Garden — MadeByPablo Fleet Sanctuary · iconmakeit</title>
  <meta
    name="description"
    content="The living Chao Garden for every MadeByPablo app mascot — live visitor pulse, mood bubbles, snacks, Choir Jam, and Pocket Radio."
  />
  <meta name="theme-color" content="#fff9ee" />
  <link rel="canonical" href="https://iconmakeit.app/garden" />
  <meta
    property="og:title"
    content="Chao Garden — MadeByPablo Fleet Sanctuary"
  />
  <meta
    property="og:description"
    content="Every MadeByPablo app mascot living in one Chao Garden — moods wired to live visitor activity, plus your hatched gremlins."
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
      <h1>Chao Garden</h1>
      <p>
        {#if gardenMode === "fleet"}
          Living sanctuary for the MadeByPablo fleet
        {:else}
          The Gang plus hatched pocket gremlins
        {/if}
      </p>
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

  <!-- Mode switch + live telemetry status strip -->
  <div class="sanctuary-bar">
    <div class="mode-switch" role="tablist" aria-label="Garden sanctuary mode">
      <button
        type="button"
        role="tab"
        class="mode-btn"
        class:active={gardenMode === "fleet"}
        aria-selected={gardenMode === "fleet"}
        on:click={() => switchMode("fleet")}
      >
        Fleet Sanctuary
        <span class="mode-count">{fleetCritters.length || 16}</span>
      </button>
      <button
        type="button"
        role="tab"
        class="mode-btn"
        class:active={gardenMode === "gang"}
        aria-selected={gardenMode === "gang"}
        on:click={() => switchMode("gang")}
      >
        Hatched &amp; Gang
        <span class="mode-count">{gangCritters.length || 5}</span>
      </button>
    </div>

    {#if gardenMode === "fleet" && fleetStats?.summary}
      <div class="pulse-ribbon" aria-label="Fleet pulse summary">
        <span
          class="source-pill"
          class:is-live={fleetStats.source === "live"}
          title={fleetStats.source === "live"
            ? "Reading live hits from hits.madebypablo.app"
            : "Sample pulse active until FLEETCOUNT_TOKEN is set on the server"}
        >
          <span class="source-dot" aria-hidden="true"></span>
          {fleetStats.source === "live"
            ? "Live · hits.madebypablo.app"
            : "Preview pulse"}
        </span>
        <span class="pulse-chip">
          <strong>+{fleetStats.summary.todayTotal}</strong> today
        </span>
        <span class="pulse-chip">
          <strong>{fleetStats.summary.weekTotal}</strong> / 7d
        </span>
        <span class="pulse-chip">
          <strong>{fleetStats.summary.awakeCount}</strong>/{fleetStats.summary
            .fleetCount} awake
        </span>
        <button
          type="button"
          class="btn btn-ghost btn-sm refresh-chip"
          on:click={() => fetchFleetPulse(true)}
          disabled={loadingPulse}
          aria-label="Refresh fleet stats"
        >
          {loadingPulse ? "Syncing…" : "Refresh"}
        </button>
      </div>
    {/if}
  </div>

  <section
    class="meadow"
    class:meadow-fleet={gardenMode === "fleet"}
    aria-label={gardenMode === "fleet"
      ? "MadeByPablo fleet mascot meadow"
      : "Critter meadow"}
  >
    <div class="meadow-sky">
      <div
        class="sun"
        class:sun-bright={gardenMode === "fleet" &&
          (fleetStats?.summary?.todayTotal ?? 0) >= 20}
        aria-hidden="true"
      ></div>
      <div class="sky-dots" aria-hidden="true"></div>
    </div>
    <div class="meadow-hill-back" aria-hidden="true"></div>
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
      {@const pos = positions[pet.id] || { x: 50, y: 60, flip: 1, depth: 1 }}
      {@const hop = hopping[pet.id]}
      {@const st = statsFor(pet)}
      {@const mood = st?.mood || "warm"}
      <button
        type="button"
        class="critter-spot"
        class:fleet-spot={pet.isFleetApp}
        class:selected={selectedId === pet.id}
        class:speaking={activeSpeech?.petId === pet.id}
        class:is-hopping={!!hop}
        class:mood-buzzing={pet.isFleetApp && mood === "buzzing"}
        class:mood-lively={pet.isFleetApp && mood === "lively"}
        class:mood-snoozing={pet.isFleetApp &&
          (mood === "snoozing" || mood === "hibernating")}
        style="left:{pos.x}%;top:{pos.y}%;--flip:{pos.flip};--depth:{pos.depth ??
          1}"
        on:click={() => tapCritter(pet)}
        aria-label={pet.isFleetApp
          ? `Inspect ${pet.name} (${st?.today ?? 0} visits today)`
          : `Play with ${pet.name}`}
      >
        {#if hop}
          <span class="hop-note" aria-hidden="true">{hop.sym}</span>
        {:else if pet.isFleetApp && st}
          {#if st.today > 0}
            <span
              class="hit-pill"
              class:hit-hot={mood === "buzzing"}
              aria-hidden="true"
            >
              +{st.today}
            </span>
          {:else}
            <span class="zzz-pill" aria-hidden="true">z</span>
          {/if}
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
        Toss snack
      </button>
      <button
        type="button"
        class="btn btn-sm"
        class:pill-active={choirActive}
        on:click={toggleChoir}
        aria-pressed={choirActive}
      >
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
      {#if selectedCritter.isFleetApp && selectedStats}
        <!-- Crisp Live Stats Card for the selected MadeByPablo app mascot -->
        <article
          class="stats-card"
          aria-label={`Live stats for ${selectedCritter.name}`}
        >
          <div class="stats-head">
            <div class="stats-identity">
              <span class="stats-portrait" aria-hidden="true">
                {@html selectedCritter.svg}
              </span>
              <div>
                <div class="stats-name-row">
                  <h2>{selectedCritter.name}</h2>
                  <span
                    class="mood-badge mood-{selectedStats.mood}"
                    title={`Energy ${selectedStats.energy}/100`}
                  >
                    {selectedStats.moodLabel}
                  </span>
                  {#if selectedStats.spike}
                    <span class="spike-badge">Spike</span>
                  {/if}
                </div>
                <p class="stats-role">
                  {selectedCritter.role} ·
                  <span class="stats-domain">{selectedCritter.domain}</span>
                </p>
              </div>
            </div>

            <div class="stats-cta-group">
              <a
                class="btn btn-magic btn-sm"
                href={selectedCritter.url}
                target="_blank"
                rel="noopener noreferrer"
              >
                Visit {selectedCritter.domain} ↗
              </a>
              <a
                class="btn btn-ghost btn-sm"
                href={`/pet/${selectedCritter.petId}`}
              >
                Pet room →
              </a>
            </div>
          </div>

          <div class="stats-body">
            <div class="metric-grid">
              <div class="metric-tile">
                <span class="metric-label">Today</span>
                <strong class="metric-val">+{selectedStats.today}</strong>
              </div>
              <div class="metric-tile">
                <span class="metric-label">Last 7d</span>
                <strong class="metric-val">{selectedStats.week}</strong>
              </div>
              <div class="metric-tile">
                <span class="metric-label">All time</span>
                <strong class="metric-val">
                  {selectedStats.total.toLocaleString()}
                </strong>
              </div>
            </div>

            <div class="spark-panel" aria-label="7 day visit sparkline">
              <div class="spark-head">
                <span class="metric-label">7-day pulse</span>
                <span class="spark-avg">avg {selectedStats.avg7}/day</span>
              </div>
              <div class="spark-bars">
                {#each selectedStats.spark7 as day, i (day.date)}
                  {@const pct =
                    day.count > 0
                      ? Math.max(
                          14,
                          Math.round((day.count / selectedSparkMax) * 100),
                        )
                      : 6}
                  <div
                    class="spark-col"
                    title={`${day.date}: ${day.count} visits`}
                  >
                    <div class="spark-track">
                      <div
                        class="spark-fill"
                        class:spark-today={i ===
                          selectedStats.spark7.length - 1}
                        class:spark-zero={day.count === 0}
                        style="height:{pct}%"
                      ></div>
                    </div>
                    <span class="spark-day">{day.label.slice(0, 2)}</span>
                  </div>
                {/each}
              </div>
            </div>
          </div>

          {#if selectedStats.topTzPretty || selectedStats.topRefPretty || selectedStats.topDwellPretty}
            <div class="signal-row">
              {#if selectedStats.topTzPretty}
                <span class="signal-pill">
                  Region: <strong>{selectedStats.topTzPretty}</strong>
                </span>
              {/if}
              {#if selectedStats.topRefPretty}
                <span class="signal-pill">
                  Via: <strong>{selectedStats.topRefPretty}</strong>
                </span>
              {/if}
              {#if selectedStats.topDwellPretty}
                <span class="signal-pill">
                  Dwell: <strong>{selectedStats.topDwellPretty}</strong>
                </span>
              {/if}
            </div>
          {/if}
        </article>
      {:else}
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
    gap: var(--sp-3);
    background: var(--color-cream);
  }

  .garden-head {
    width: min(920px, 100%);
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
    font-size: 1.5rem;
    font-weight: var(--fw-heavy);
    color: var(--color-ink);
    letter-spacing: -0.02em;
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

  /* ── Mode switch + pulse strip ── */
  .sanctuary-bar {
    width: min(920px, 100%);
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--sp-2);
  }

  .mode-switch {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 4px;
    border-radius: var(--radius-full);
    background: var(--color-card);
    border: 2px solid var(--color-ink);
    box-shadow: 0 3px 0 0 var(--color-ink);
  }

  .mode-btn {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-height: 36px;
    padding: 0 14px;
    border-radius: var(--radius-full);
    border: 2px solid transparent;
    background: transparent;
    color: var(--color-ink-muted);
    font-family: inherit;
    font-size: 0.78rem;
    font-weight: var(--fw-label);
    cursor: pointer;
    transition:
      background var(--t-fast),
      color var(--t-fast),
      border-color var(--t-fast);
  }

  .mode-btn:hover {
    color: var(--color-ink);
  }

  .mode-btn.active {
    background: var(--color-butter);
    border-color: var(--color-ink);
    color: var(--color-ink);
  }

  .mode-count {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 20px;
    height: 20px;
    padding: 0 5px;
    border-radius: var(--radius-full);
    background: var(--color-white);
    border: 1.5px solid var(--color-ink);
    font-size: 0.66rem;
    font-weight: var(--fw-heavy);
    color: var(--color-ink);
  }

  .pulse-ribbon {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
  }

  .source-pill,
  .pulse-chip {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 5px 10px;
    border-radius: var(--radius-full);
    border: 2px solid var(--color-ink);
    background: var(--color-white);
    color: var(--color-ink);
    font-size: 0.72rem;
    font-weight: var(--fw-body);
  }

  .source-pill {
    font-weight: var(--fw-label);
    background: var(--color-card);
  }

  .source-dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    border: 1.5px solid var(--color-ink);
    background: var(--color-butter);
  }

  .source-pill.is-live .source-dot {
    background: #34d399;
  }

  .refresh-chip {
    min-height: 32px;
    padding: 0 11px;
    font-size: 0.72rem;
  }

  /* ── Meadow stage ── */
  .meadow {
    position: relative;
    width: min(920px, 100%);
    height: min(440px, 56vh);
    min-height: 320px;
    border-radius: var(--radius-2xl);
    border: var(--border-stage) solid var(--color-ink);
    box-shadow: var(--shadow-stage);
    overflow: clip;
    background: var(--color-white);
  }

  .meadow.meadow-fleet {
    height: min(500px, 60vh);
    min-height: 390px;
  }

  .meadow-sky {
    position: absolute;
    inset: 0 0 56% 0;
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
    top: 20px;
    right: 28px;
    width: 48px;
    height: 48px;
    border-radius: 50%;
    background: var(--color-butter);
    border: 2.5px solid var(--color-ink);
    box-shadow: 0 3px 0 0 var(--color-ink);
    transition: transform 260ms var(--ease-bounce);
  }

  .sun.sun-bright {
    box-shadow:
      0 3px 0 0 var(--color-ink),
      0 0 0 8px rgba(255, 233, 168, 0.45);
  }

  .meadow-hill-back {
    position: absolute;
    inset: 34% -6% 32% -6%;
    border-top: 2.5px solid var(--color-ink);
    border-radius: 50% 50% 0 0 / 34px 34px 0 0;
    background: linear-gradient(180deg, #e4f4e0 0%, #d4ecd4 100%);
  }

  .meadow-grass {
    position: absolute;
    inset: 46% -4% 0 -4%;
    border-top: 3px solid var(--color-ink);
    border-radius: 50% 50% 0 0 / 28px 28px 0 0;
    background: linear-gradient(180deg, #d7efd5 0%, #bfe2c3 100%);
  }

  .snack-puck {
    position: absolute;
    width: 22px;
    height: 22px;
    border-radius: 50%;
    border: 2.5px solid var(--color-ink);
    box-shadow: 0 3px 0 0 var(--color-ink);
    transform: translate(-50%, -50%);
    z-index: 6;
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
    right: 88px;
    margin: 0 auto;
    width: fit-content;
    z-index: 24;
    max-width: min(460px, 100%);
    padding: 7px 14px;
    border-radius: var(--radius-md);
    border: 2.5px solid var(--color-ink);
    background: var(--color-white);
    color: var(--color-ink);
    font-size: 0.82rem;
    font-weight: var(--fw-label);
    line-height: 1.32;
    text-align: center;
    box-shadow: 0 3px 0 0 var(--color-ink);
    pointer-events: none;
  }

  .bubble-who {
    font-weight: var(--fw-heavy);
    color: var(--color-purple-deep);
  }

  /* ── Critters & Fleet mascots ── */
  .critter-spot {
    position: absolute;
    transform: translate(-50%, -50%) scale(var(--depth, 1));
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

  .critter-spot.fleet-spot {
    width: 74px;
    min-height: 76px;
  }

  .critter-spot:hover,
  .critter-spot.selected {
    z-index: 18;
    transform: translate(-50%, -54%) scale(calc(var(--depth, 1) * 1.07));
  }

  .critter-spot.is-hopping .critter-sprite {
    transform: translateY(-14px) scale(1.1);
  }

  .critter-sprite {
    width: 66px;
    height: 66px;
    display: block;
    transition: transform 180ms var(--ease-bounce);
    transform: scaleX(var(--flip, 1));
    filter: drop-shadow(0 3px 0 rgba(30, 23, 20, 0.22));
  }

  .critter-spot.fleet-spot .critter-sprite {
    width: 58px;
    height: 58px;
  }

  /* Mood-driven life */
  .critter-spot.mood-buzzing .critter-sprite {
    animation: chao-buzz 1.3s ease-in-out infinite;
    filter: drop-shadow(0 3px 0 rgba(30, 23, 20, 0.22))
      drop-shadow(0 0 8px rgba(255, 214, 102, 0.65));
  }

  .critter-spot.mood-lively .critter-sprite {
    animation: chao-bob 2.2s ease-in-out infinite;
  }

  .critter-spot.mood-snoozing .critter-sprite {
    opacity: 0.86;
    animation: chao-snooze 3.6s ease-in-out infinite;
  }

  @keyframes chao-buzz {
    0%,
    100% {
      transform: scaleX(var(--flip, 1)) translateY(0) scaleY(1);
    }
    40% {
      transform: scaleX(var(--flip, 1)) translateY(-6px) scaleY(1.04);
    }
    70% {
      transform: scaleX(var(--flip, 1)) translateY(1px) scaleY(0.96);
    }
  }

  @keyframes chao-bob {
    0%,
    100% {
      transform: scaleX(var(--flip, 1)) translateY(0);
    }
    50% {
      transform: scaleX(var(--flip, 1)) translateY(-3px);
    }
  }

  @keyframes chao-snooze {
    0%,
    100% {
      transform: scaleX(var(--flip, 1)) scaleY(1);
    }
    50% {
      transform: scaleX(var(--flip, 1)) scaleY(0.95);
    }
  }

  .critter-tag {
    max-width: 82px;
    overflow: hidden;
    text-overflow: ellipsis;
    padding: 1px 7px;
    border-radius: var(--radius-full);
    background: var(--color-white);
    border: 1.5px solid var(--color-ink);
    font-size: 0.64rem;
    font-weight: var(--fw-heavy);
    color: var(--color-ink);
    white-space: nowrap;
  }

  .critter-spot.selected .critter-tag,
  .critter-spot.speaking .critter-tag {
    background: var(--color-butter);
    box-shadow: 0 2px 0 0 var(--color-ink);
  }

  .hit-pill,
  .zzz-pill {
    position: absolute;
    top: -11px;
    right: 0;
    padding: 0 5px;
    min-width: 20px;
    height: 17px;
    border-radius: var(--radius-full);
    border: 1.5px solid var(--color-ink);
    background: #d8f8e8;
    color: var(--color-ink);
    font-size: 0.6rem;
    font-weight: var(--fw-heavy);
    line-height: 14px;
    text-align: center;
    pointer-events: none;
  }

  .hit-pill.hit-hot {
    background: var(--color-butter);
    box-shadow: 0 1.5px 0 0 var(--color-ink);
  }

  .zzz-pill {
    background: var(--color-card);
    color: var(--color-ink-muted);
    font-style: italic;
  }

  .hop-note {
    position: absolute;
    top: -18px;
    font-size: 1.05rem;
    font-weight: 900;
    color: var(--color-purple-deep);
    pointer-events: none;
  }

  /* ── Deck controls ── */
  .garden-deck {
    width: min(920px, 100%);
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
    width: min(620px, 100%);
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
    min-height: 40px;
    padding: 5px 12px;
    border-radius: var(--radius-full);
    border: 2px solid var(--color-ink);
    background: var(--color-card);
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

  /* ── Crisp Live Fleet Stats Card ── */
  .stats-card {
    width: min(740px, 100%);
    box-sizing: border-box;
    padding: var(--sp-4);
    background: var(--color-white);
    border: 2.5px solid var(--color-ink);
    border-radius: var(--radius-xl);
    box-shadow: 0 4px 0 0 var(--color-ink);
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
  }

  .stats-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--sp-3);
  }

  .stats-identity {
    display: flex;
    align-items: center;
    gap: var(--sp-3);
  }

  .stats-portrait {
    width: 56px;
    height: 56px;
    flex-shrink: 0;
    padding: 4px;
    border-radius: var(--radius-lg);
    background: var(--color-card);
    border: 2px solid var(--color-ink);
    box-sizing: border-box;
  }

  .stats-name-row {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
  }

  .stats-name-row h2 {
    margin: 0;
    font-size: 1.15rem;
    font-weight: var(--fw-heavy);
    color: var(--color-ink);
  }

  .stats-role {
    margin: 2px 0 0;
    font-size: 0.78rem;
    color: var(--color-ink-muted);
  }

  .stats-domain {
    font-weight: var(--fw-label);
    color: var(--color-purple-deep);
  }

  .mood-badge,
  .spike-badge {
    padding: 2px 9px;
    border-radius: var(--radius-full);
    border: 1.5px solid var(--color-ink);
    font-size: 0.68rem;
    font-weight: var(--fw-heavy);
    color: var(--color-ink);
  }

  .mood-buzzing {
    background: var(--color-butter);
  }

  .mood-lively {
    background: #d8f8e8;
  }

  .mood-warm {
    background: var(--color-lavender-pale);
  }

  .mood-snoozing,
  .mood-hibernating {
    background: var(--color-card);
    color: var(--color-ink-muted);
  }

  .spike-badge {
    background: #ffd6ec;
  }

  .stats-cta-group {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-2);
    align-items: center;
  }

  .stats-body {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.15fr);
    gap: var(--sp-3);
    align-items: stretch;
  }

  .metric-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--sp-2);
  }

  .metric-tile {
    padding: var(--sp-2) var(--sp-3);
    border-radius: var(--radius-md);
    background: var(--color-card);
    border: 2px solid var(--color-ink);
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 2px;
  }

  .metric-label {
    font-size: 0.66rem;
    font-weight: var(--fw-label);
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--color-ink-muted);
  }

  .metric-val {
    font-size: 1.2rem;
    font-weight: var(--fw-heavy);
    color: var(--color-ink);
    line-height: 1.15;
  }

  .spark-panel {
    padding: var(--sp-2) var(--sp-3);
    border-radius: var(--radius-md);
    background: var(--color-card);
    border: 2px solid var(--color-ink);
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .spark-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  .spark-avg {
    font-size: 0.7rem;
    font-weight: var(--fw-label);
    color: var(--color-ink-muted);
  }

  .spark-bars {
    display: grid;
    grid-template-columns: repeat(7, minmax(0, 1fr));
    gap: 6px;
    align-items: end;
    height: 54px;
  }

  .spark-col {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 3px;
    height: 100%;
  }

  .spark-track {
    width: 100%;
    flex: 1 1 auto;
    display: flex;
    align-items: flex-end;
    justify-content: center;
  }

  .spark-fill {
    width: 100%;
    max-width: 24px;
    border-radius: 6px 6px 3px 3px;
    background: var(--color-purple-mid);
    border: 1.5px solid var(--color-ink);
    transition: height 220ms var(--ease-bounce);
  }

  .spark-fill.spark-today {
    background: var(--color-butter);
  }

  .spark-fill.spark-zero {
    background: rgba(30, 23, 20, 0.14);
    border-color: rgba(30, 23, 20, 0.28);
  }

  .spark-day {
    font-size: 0.62rem;
    font-weight: var(--fw-label);
    color: var(--color-ink-muted);
  }

  .signal-row {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .signal-pill {
    padding: 4px 10px;
    border-radius: var(--radius-full);
    background: var(--color-lavender-pale);
    border: 1.5px solid var(--color-ink);
    font-size: 0.72rem;
    color: var(--color-ink);
  }

  /* ── Gang Plinth Card ── */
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

  @media (max-width: 720px) {
    .stats-body {
      grid-template-columns: 1fr;
    }
    .sanctuary-bar {
      justify-content: center;
    }
  }

  @media (max-width: 520px) {
    .meadow.meadow-fleet {
      height: min(460px, 56vh);
      min-height: 360px;
    }
    .critter-spot,
    .critter-spot.fleet-spot {
      width: 52px;
      min-height: 58px;
    }
    .critter-sprite,
    .critter-spot.fleet-spot .critter-sprite {
      width: 44px;
      height: 44px;
    }
    .critter-tag {
      max-width: 56px;
      font-size: 0.56rem;
      padding: 1px 4px;
    }
    .hit-pill,
    .zzz-pill {
      font-size: 0.54rem;
      height: 15px;
      line-height: 12px;
      top: -9px;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .critter-spot,
    .critter-sprite,
    .snack-puck,
    .spark-fill {
      transition: none;
      animation: none;
    }
  }
</style>
