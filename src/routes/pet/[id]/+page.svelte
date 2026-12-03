<script>
  // ===================================================================
  // /pet/<id> — a hatched glitch pet, living at its own URL.
  // ===================================================================
  import { onMount, onDestroy, tick } from "svelte";
  import { get } from "svelte/store";
  import { iconState, patchState } from "$lib/iconState.js";

  import {
    Mascot,
    setTheme as setEngineTheme,
    registerMascotTheme,
    CHARACTERS,
    autoAnchors,
  } from "$lib/components/mascot";
  import { paletteFromStops, iconThemes } from "$lib/mascotThemes";
  import { buildShapeContract } from "$lib/shapeEngine.js";
  import { playBoop, soundEnabled, toggleSound } from "$lib/soundService.js";
  import { imageColour } from "$lib/imageColour.js";
  import { decodePetConfig } from "$lib/petCodec.js";
  import { petTransparentSvg } from "$lib/petMiniSvg.js";
  import { GANG_CRITTERS, saveGardenPet } from "$lib/soul/gardenRoster.js";
  import {
    KALIMBA_LABELS,
    instrumentForCfg,
    playKalimbaKey,
    singPetSong,
  } from "$lib/soul/musicBox.js";
  import SoulBubble from "$lib/soul/SoulBubble.svelte";
  import BrainDrawer from "$lib/soul/BrainDrawer.svelte";
  import { SNACKS, getDailySpecialSnack } from "$lib/soul/snacks.js";
  import { worldStore } from "$lib/soul/worldSense.js";
  import {
    alive,
    wake,
    sleep,
    pokeSoul,
    feedSoul,
    feedSnack,
    zapChaos,
    tellSoul,
    greetVisitor,
    moodStore,
    speechStore,
    speechThinking,
  } from "$lib/soul/soul.js";

  export let data; // { config, id } from +page.js

  const CUSTOM_KEY = "__traced__";
  CHARACTERS[CUSTOM_KEY] = "";

  const cfg = data.config;
  const isGhost = cfg.shape.kind === "ghost";
  const stageCharacter = isGhost ? "ghost" : CUSTOM_KEY;
  const contractSvg = isGhost ? "" : buildShapeContract(cfg.shape);
  const contractInner = contractSvg
    .replace(/^[\s\S]*?<svg[^>]*>/, "")
    .replace(/<\/svg>\s*$/, "");

  const SITE_ORIGIN = "https://iconmakeit.app";

  let mascot;
  let defsEl;
  let stageAnchors = null;
  let studioBackup = null;
  let utterance = "";
  let showSnacks = false;
  let showSing = false;
  let showBrain = false;
  let copiedShare = false;
  let stageFlayerEl;
  let visitor = null; // { id, name, svg, owner }
  let visitorTimer = null;
  let songStopper = null;
  let isSinging = false;
  let activeKey = -1;
  let copiedShareTimer = null;
  let activeKeyTimer = null;
  const kalimbaCancels = new Set();
  const floaterTimers = new Set();

  $: specialSnack = getDailySpecialSnack($worldStore);
  $: allSnacks = [specialSnack, ...SNACKS];
  $: petInstrument = instrumentForCfg(cfg);
  $: petThemeHex = cfg.customGradient
    ? cfg.customGradient.split(",")[0].split("@")[0].trim()
    : iconThemes[cfg.theme]?.start || "#7c5cdb";
  $: petTitle = `${cfg.name || "little guy"} — glitch pet`;
  $: canonicalPetUrl = `${SITE_ORIGIN}/pet/${data.id}`;
  $: ogImageUrl = `${SITE_ORIGIN}/pet/${data.id}/og-image.png`;
  $: ogImageAlt = `${cfg.name || "little guy"} pocket glitch pet card`;

  async function sharePetPage() {
    const url = typeof window !== "undefined" ? window.location.href : "";
    if (!url) return;
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({
          title: petTitle,
          text: `poke or feed ${cfg.name || "this little guy"} on your home screen`,
          url,
        });
        return;
      } catch (err) {
        if (err?.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard?.writeText(url);
      copiedShare = true;
      clearTimeout(copiedShareTimer);
      copiedShareTimer = setTimeout(() => (copiedShare = false), 1800);
    } catch {
      /* ignore */
    }
  }

  function spawnNoteFloater(sym) {
    if (!stageFlayerEl || !sym) return;
    const f = document.createElement("span");
    f.className = "float emote";
    f.textContent = sym;
    f.style.left = `${34 + Math.random() * 32}%`;
    f.style.top = `${48 + Math.random() * 14}%`;
    f.style.setProperty("--dx", `${Math.round((Math.random() - 0.5) * 36)}px`);
    f.style.setProperty("--dy", "-28px");
    f.style.setProperty("--life", "1300ms");
    f.style.setProperty(
      "--rot",
      `${Math.round((Math.random() - 0.5) * 16)}deg`,
    );
    stageFlayerEl.appendChild(f);
    const id = setTimeout(() => {
      floaterTimers.delete(id);
      f.remove();
    }, 1350);
    floaterTimers.add(id);
  }

  function inviteVisitor(vCfg, vId, vOwner = "") {
    if (!vCfg) return;
    clearTimeout(visitorTimer);
    visitor = {
      id: vId,
      name: vCfg.name || "mystery friend",
      owner: vOwner,
      svg: petTransparentSvg(vCfg, `vis-${Date.now()}`),
    };
    const hats = (vCfg.accessories || []).filter((a) => a && a !== "none");
    const lookNote = hats.length
      ? `${vCfg.shape?.base || "round"} friend wearing ${hats.join(" + ")}`
      : `${vCfg.shape?.base || "round"} friend in ${vCfg.theme || "pastel"} colours`;
    mascot?.react?.(1);
    mascot?.pulse?.();
    greetVisitor(`${visitor.name} (${lookNote})`);
    visitorTimer = setTimeout(() => {
      visitor = null;
    }, 10000);
  }

  function summonRandomFriend() {
    const pool = GANG_CRITTERS.filter((g) => g.id !== data.id);
    const pick = pool[(Math.random() * pool.length) | 0] || GANG_CRITTERS[0];
    if (pick) inviteVisitor(pick.config, pick.id, pick.owner);
  }

  function hitKalimba(i) {
    activeKey = i;
    clearTimeout(activeKeyTimer);
    activeKeyTimer = setTimeout(() => {
      if (activeKey === i) activeKey = -1;
    }, 180);
    mascot?.pulse?.();
    let handle;
    handle = playKalimbaKey(i, cfg, (replySym) => {
      if (handle?.cancel) kalimbaCancels.delete(handle.cancel);
      mascot?.react?.(0.7);
      spawnNoteFloater(replySym || "♪");
    });
    if (handle?.cancel) kalimbaCancels.add(handle.cancel);
    spawnNoteFloater("♩");
  }

  function triggerSolo() {
    songStopper?.stop();
    isSinging = true;
    songStopper = singPetSong(cfg, (_step, sym, done) => {
      if (sym) {
        mascot?.pulse?.();
        spawnNoteFloater(sym);
      }
      if (done) isSinging = false;
    });
  }

  function sendTalk() {
    const t = utterance.trim();
    if (!t) return;
    utterance = "";
    // Check if user pasted another /pet/<id> URL for a live URL Playdate!
    const m = t.match(/\/pet\/([A-Za-z0-9_-]{8,})/);
    if (m) {
      const vCfg = decodePetConfig(m[1]);
      if (vCfg) {
        inviteVisitor(vCfg, m[1]);
        return;
      }
    }
    tellSoul(t);
  }

  async function feedFiles(files) {
    const imgs = [...(files || [])].filter((f) => f.type?.startsWith("image/"));
    for (const f of imgs) {
      const taste = await imageColour(f).catch(() => ({
        name: "colourful",
        hex: null,
      }));
      mascot?.react?.(1);
      mascot?.pulse?.();
      feedSoul(taste.name, taste.hex);
    }
  }

  async function handleDrop(e) {
    e.preventDefault();
    await feedFiles(e.dataTransfer?.files);
  }

  async function handleFileInput(e) {
    const input = e.currentTarget;
    await feedFiles(input?.files);
    if (input) input.value = "";
  }

  function giveSnack(snack) {
    mascot?.react?.(1);
    mascot?.pulse?.();
    feedSnack(snack);
  }

  onMount(async () => {
    const prev = get(iconState);
    studioBackup = {
      source: prev.source ? { ...prev.source } : null,
      contractSvg: prev.contractSvg ?? null,
      renderSvg: prev.renderSvg ?? null,
      character: prev.character || "ghost",
      shape: prev.shape ? structuredClone(prev.shape) : null,
      accessories: [...(prev.accessories || [])],
      accessoryScale: prev.accessoryScale,
      accessoryX: prev.accessoryX,
      accessoryY: prev.accessoryY,
      accessoryRotate: prev.accessoryRotate,
      theme: prev.theme,
      customGradient: prev.customGradient,
      behavior: prev.behavior ? { ...prev.behavior } : {},
    };
    patchState({
      shape: isGhost ? null : cfg.shape,
      character: "ghost",
      contractSvg: contractSvg || null,
      renderSvg: null,
      source: null,
      accessories: cfg.accessories,
      ...cfg.placement,
      theme: cfg.customGradient ? "__custom__" : cfg.theme,
      customGradient: cfg.customGradient,
      behavior: cfg.behavior || {},
    });
    if (cfg.customGradient) {
      const stops = cfg.customGradient
        .split(",")
        .map((c) => c.split("@")[0].trim())
        .filter(Boolean);
      registerMascotTheme(
        "__custom__",
        paletteFromStops(stops[0], stops[stops.length - 1] || stops[0]),
      );
      setEngineTheme("__custom__");
    } else {
      setEngineTheme(cfg.theme);
    }

    await tick();
    if (!isGhost) {
      try {
        const bb = defsEl?.querySelector("#mascot-background")?.getBBox();
        if (bb?.width)
          stageAnchors = autoAnchors({
            minX: bb.x,
            minY: bb.y,
            maxX: bb.x + bb.width,
            maxY: bb.y + bb.height,
          });
      } catch {
        stageAnchors = null;
      }
    }

    saveGardenPet(data.id, cfg.name);
    wake({ scopeId: data.id, petName: cfg.name });
  });

  onDestroy(() => {
    songStopper?.stop();
    clearTimeout(visitorTimer);
    clearTimeout(copiedShareTimer);
    clearTimeout(activeKeyTimer);
    for (const cancel of kalimbaCancels) cancel();
    kalimbaCancels.clear();
    for (const id of floaterTimers) clearTimeout(id);
    floaterTimers.clear();
    sleep();
    delete CHARACTERS[CUSTOM_KEY];
    if (studioBackup) {
      patchState(studioBackup);
      if (studioBackup.customGradient) {
        const stops = studioBackup.customGradient
          .split(",")
          .map((c) => c.split("@")[0].trim())
          .filter(Boolean);
        registerMascotTheme(
          "__custom__",
          paletteFromStops(stops[0], stops[stops.length - 1] || stops[0]),
        );
        setEngineTheme("__custom__");
      } else {
        setEngineTheme(studioBackup.theme);
      }
      studioBackup = null;
    }
  });
</script>

<svelte:head>
  <title>{petTitle}</title>
  <meta name="robots" content="noindex, nofollow" />
  <meta name="application-name" content={cfg.name || "little guy"} />
  <meta
    name="description"
    content="A tiny pocket glitch pet — poke, stretch, feed snacks, and install on your home screen."
  />
  <link rel="manifest" href={`/pet/${data.id}/manifest.webmanifest`} />
  <link
    rel="icon"
    href={`/pet/${data.id}/icon-192.png`}
    sizes="192x192"
    type="image/png"
  />
  <link rel="apple-touch-icon" href={`/pet/${data.id}/icon-180.png`} />
  <meta name="apple-mobile-web-app-title" content={cfg.name || "little guy"} />
  <meta name="theme-color" content={petThemeHex} />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="iconmakeit" />
  <meta property="og:title" content={petTitle} />
  <meta
    property="og:description"
    content="Poke, stretch, sing, or drop a snack on this pocket glitch pet."
  />
  <meta property="og:url" content={canonicalPetUrl} />
  <meta property="og:image" content={ogImageUrl} />
  <meta property="og:image:alt" content={ogImageAlt} />
  <meta property="og:image:type" content="image/png" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content={petTitle} />
  <meta
    name="twitter:description"
    content="Poke, stretch, sing, or drop a snack on this pocket glitch pet."
  />
  <meta name="twitter:image" content={ogImageUrl} />
  <meta name="twitter:image:alt" content={ogImageAlt} />
</svelte:head>

{#if contractInner}
  <svg
    bind:this={defsEl}
    width="0"
    height="0"
    style="position:absolute"
    aria-hidden="true">{@html contractInner}</svg
  >
{/if}

<a class="skip-link" href="#main-content">Skip to main content</a>

<main
  id="main-content"
  class="pet-page"
  tabindex="-1"
  on:dragover|preventDefault
  on:drop={handleDrop}
>
  <header class="pet-top">
    <h1 class="pet-name">{cfg.name || "little guy"}</h1>
    <div class="pet-status-pills">
      {#if $alive && $moodStore}
        <button
          type="button"
          class="btn btn-ghost btn-sm mood-chip"
          class:active={showBrain}
          on:click={() => {
            showBrain = !showBrain;
            if (showBrain) {
              showSnacks = false;
              showSing = false;
            }
          }}
          aria-pressed={showBrain}
          title="Peek inside their head"
        >
          <span aria-hidden="true">🧠</span>
          {$moodStore.name}
        </button>
      {/if}
      <button
        type="button"
        class="btn btn-ghost btn-sm sound-chip"
        on:click={toggleSound}
        aria-pressed={$soundEnabled}
        aria-label={$soundEnabled ? "Mute sounds" : "Enable sounds"}
        title={$soundEnabled ? "Sound on" : "Sound muted"}
      >
        {$soundEnabled ? "🔊" : "🔇"}
      </button>
    </div>
  </header>

  <div class="stage">
    <div class="stage-glow" aria-hidden="true"></div>
    <div class="bounce-wrap">
      <div
        class="mascot-box"
        class:has-visitor={!!visitor}
        class:has-bubble={!!$speechStore || $speechThinking}
      >
        <Mascot
          bind:this={mascot}
          character={stageCharacter}
          accessory={cfg.accessories}
          anchors={stageAnchors}
          accessoryScale={cfg.placement.accessoryScale}
          accessoryX={cfg.placement.accessoryX}
          accessoryY={cfg.placement.accessoryY}
          accessoryRotate={cfg.placement.accessoryRotate}
          behavior={cfg.behavior}
          ariaLabel={cfg.name || "your pet"}
          on:activate={(e) => {
            playBoop(e.detail?.side, $moodStore?.name);
            pokeSoul();
          }}
        />
      </div>
    </div>
    {#if visitor}
      <div class="visitor-wrap" role="status" aria-live="polite">
        <div class="visitor-badge">🐾 {visitor.name}</div>
        <div class="visitor-svg" aria-hidden="true">{@html visitor.svg}</div>
      </div>
    {/if}
    <div class="flayer" bind:this={stageFlayerEl} aria-hidden="true"></div>
    <SoulBubble />
  </div>

  {#if $alive}
    <div class="toy-controls">
      <div class="talk">
        <input
          bind:value={utterance}
          maxlength="240"
          on:keydown={(e) => e.key === "Enter" && sendTalk()}
          placeholder={`psst, ${cfg.name || "little guy"}…`}
          aria-label="Say something to your pet"
          autocomplete="off"
        />
        <button type="button" class="btn btn-magic say-btn" on:click={sendTalk}>
          say
        </button>
      </div>

      <div class="toy-actions">
        <button
          type="button"
          class="btn btn-sm"
          class:pill-active={showSnacks}
          on:click={() => {
            showSnacks = !showSnacks;
            if (showSnacks) {
              showBrain = false;
              showSing = false;
            }
          }}
          aria-pressed={showSnacks}
        >
          Feed snack
        </button>
        <button
          type="button"
          class="btn btn-sm"
          class:pill-active={showSing}
          on:click={() => {
            showSing = !showSing;
            if (showSing) {
              showSnacks = false;
              showBrain = false;
            }
          }}
          aria-pressed={showSing}
        >
          🎵 Sing
        </button>
        <button type="button" class="btn btn-sm" on:click={zapChaos}>
          Zap chaos
        </button>
        <button
          type="button"
          class="btn btn-sm"
          on:click={sharePetPage}
          title="Share this pet link"
        >
          {copiedShare ? "Copied!" : "Share"}
        </button>
      </div>

      {#if showSing}
        <div class="sing-tray" role="group" aria-label="Toy kalimba">
          <div class="sing-head">
            <span>🎹 {petInstrument.name}</span>
            <button
              type="button"
              class="btn btn-sm btn-magic"
              on:click={triggerSolo}
              disabled={isSinging}
            >
              {isSinging ? "singing…" : "Sing solo"}
            </button>
          </div>
          <div class="kalimba-keys">
            {#each KALIMBA_LABELS as lbl, i (lbl)}
              <button
                type="button"
                class="kalimba-key"
                class:pressed={activeKey === i}
                on:click={() => hitKalimba(i)}
              >
                {lbl}
              </button>
            {/each}
          </div>
        </div>
      {/if}

      {#if showSnacks}
        <div class="snack-tray" role="group" aria-label="Snack tray">
          {#each allSnacks as snack (snack.id)}
            <button
              type="button"
              class="snack-chip"
              on:click={() => giveSnack(snack)}
            >
              <span
                class="snack-dot"
                style="background:{snack.hex}"
                aria-hidden="true"
              ></span>
              <span>{snack.special ? `★ ${snack.name}` : snack.name}</span>
            </button>
          {/each}
          <label class="snack-chip snack-photo">
            <input
              type="file"
              accept="image/*"
              class="sr-only"
              on:change={handleFileInput}
            />
            <span>pocket photo</span>
          </label>
          <button
            type="button"
            class="snack-chip snack-friend"
            on:click={summonRandomFriend}
          >
            <span>🐾 summon friend</span>
          </button>
        </div>
      {/if}

      {#if showBrain}
        <BrainDrawer />
      {/if}
    </div>

    <p class="hint">Poke, drag to stretch, feed a snack, or drop any image</p>
  {/if}

  <footer class="credit">
    <a href="/garden">Chao Garden <span aria-hidden="true">🌿</span></a>
    <a href="/">
      hatch your own <span aria-hidden="true">🐣</span>
    </a>
  </footer>
</main>

<style>
  .pet-page {
    min-height: 100dvh;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: var(--sp-4);
    padding: var(--sp-5) var(--sp-4);
    box-sizing: border-box;
    background:
      radial-gradient(
        900px 500px at 20% 0%,
        var(--color-pink-soft),
        transparent 60%
      ),
      radial-gradient(
        700px 400px at 100% 100%,
        var(--color-purple-soft),
        transparent 60%
      ),
      var(--ds-bg);
  }

  .pet-top {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--sp-2);
    width: min(390px, 100%);
  }

  .pet-name {
    margin: 0;
    max-width: 100%;
    overflow-wrap: anywhere;
    font-size: 1.5rem;
    font-weight: var(--fw-heavy);
    color: var(--color-ink);
    letter-spacing: -0.015em;
    text-align: center;
  }

  .pet-status-pills {
    display: flex;
    align-items: center;
    gap: var(--sp-2);
    flex-wrap: wrap;
    justify-content: center;
  }

  .mood-chip {
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
    text-transform: lowercase;
  }

  .mood-chip.active {
    border-color: var(--color-ink);
    color: var(--color-ink);
    background: var(--color-purple-mist);
  }

  .sound-chip {
    min-width: 44px;
    min-height: 44px;
    padding: 0 var(--sp-2);
  }

  .stage {
    position: relative;
    display: grid;
    place-items: center;
    width: min(400px, 88vw);
    aspect-ratio: 1 / 1;
    border-radius: var(--radius-2xl);
    background: var(--color-white);
    border: var(--border-stage) solid var(--color-ink);
    box-shadow: var(--shadow-stage);
  }

  .stage-glow {
    position: absolute;
    inset: 14px;
    border-radius: calc(var(--radius-2xl) - 8px);
    background-image: radial-gradient(
      rgba(124, 92, 219, 0.14) 1.25px,
      transparent 1.25px
    );
    background-size: 16px 16px;
    pointer-events: none;
  }

  .bounce-wrap {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 12px;
    box-sizing: border-box;
    width: 100%;
    height: 100%;
    transform-origin: center bottom;
    will-change: transform;
    pointer-events: none;
  }

  .bounce-wrap :global(.mascot-container) {
    pointer-events: auto;
  }

  .mascot-box {
    position: relative;
    width: 62%;
    height: 62%;
    transform-origin: center bottom;
    transform: translate(var(--tx, 0), var(--ty, 0)) scale(var(--sc, 1));
    transition: transform 220ms var(--ease-bounce);
  }

  .mascot-box.has-visitor {
    --tx: -14%;
  }

  .mascot-box.has-bubble {
    --ty: 10%;
    --sc: 0.9;
  }

  .flayer {
    position: absolute;
    inset: 0;
    overflow: visible;
    pointer-events: none;
    z-index: 4;
  }

  .flayer :global(.float) {
    position: absolute;
    transform: translate(-50%, -50%);
    font-weight: 700;
    pointer-events: none;
    will-change: transform, opacity;
    text-shadow:
      0 1px 0 var(--ds-bg),
      0 0 4px var(--ds-bg);
    animation: floatlife var(--life, 2000ms) ease-out forwards;
  }

  .flayer :global(.float.emote) {
    font-size: 19px;
    color: var(--color-purple-mid);
    white-space: nowrap;
  }

  .flayer :global(.float.glitch) {
    font-size: 15px;
    color: var(--color-pink-dark);
    letter-spacing: 2px;
    white-space: nowrap;
  }

  @keyframes floatlife {
    0% {
      opacity: 0;
      transform: translate(-50%, -50%) scale(0.7);
    }
    18% {
      opacity: 1;
      transform: translate(-50%, -50%)
        translate(calc(var(--dx, 0px) * 0.25), calc(var(--dy, -22px) * 0.25))
        scale(1) rotate(var(--rot, 0deg));
    }
    100% {
      opacity: 0;
      transform: translate(-50%, -50%)
        translate(var(--dx, 0px), var(--dy, -22px)) rotate(var(--rot, 0deg))
        scale(0.92);
    }
  }

  .toy-controls {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--sp-3);
    width: min(400px, 100%);
  }

  .talk {
    display: flex;
    gap: var(--sp-2);
    justify-content: center;
    width: 100%;
  }

  .talk input {
    flex: 1 1 auto;
    min-width: 0;
    min-height: 44px;
    padding: 0 var(--sp-4);
    border: var(--border-chip) solid var(--color-ink);
    border-radius: var(--radius-full);
    font-size: 1rem;
    font-weight: var(--fw-body);
    background: var(--color-white);
    color: var(--color-ink);
  }

  .talk input:focus {
    outline: none;
    box-shadow: 0 0 0 3px rgba(124, 92, 219, 0.28);
  }

  .say-btn {
    padding: 0 var(--sp-4);
  }

  .toy-actions {
    display: flex;
    gap: var(--sp-2);
    flex-wrap: wrap;
    justify-content: center;
  }

  .toy-actions :global(.btn) {
    min-height: 44px;
  }

  .pill-active {
    background: var(--color-butter);
  }

  .snack-tray {
    width: 100%;
    box-sizing: border-box;
    padding: var(--sp-3);
    background: var(--color-cream);
    border: var(--border-chip) solid var(--color-ink);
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
    background: var(--color-white);
    color: var(--color-ink);
    font-family: inherit;
    font-size: 0.78rem;
    font-weight: var(--fw-label);
    cursor: pointer;
    box-shadow: 0 2px 0 0 var(--color-ink);
    transition:
      transform var(--t-fast),
      box-shadow var(--t-fast);
  }

  .snack-chip:hover {
    transform: translateY(-1px);
    box-shadow: 0 3px 0 0 var(--color-ink);
  }

  .snack-chip:active {
    transform: translateY(1px);
    box-shadow: 0 1px 0 0 var(--color-ink);
  }

  .snack-dot {
    width: 11px;
    height: 11px;
    border-radius: 50%;
    border: 1.5px solid var(--color-ink);
    flex-shrink: 0;
  }

  .snack-photo {
    background: var(--color-lavender-pale);
  }

  .snack-friend {
    background: var(--color-butter);
  }

  .sing-tray {
    width: 100%;
    box-sizing: border-box;
    padding: var(--sp-3);
    background: var(--color-cream);
    border: var(--border-chip) solid var(--color-ink);
    border-radius: var(--radius-lg);
    box-shadow: 0 3px 0 0 var(--color-ink);
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
  }

  .sing-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--sp-2);
    font-size: 0.78rem;
    font-weight: var(--fw-label);
    color: var(--color-ink-muted);
  }

  .kalimba-keys {
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: 6px;
  }

  .kalimba-key {
    min-height: 48px;
    border-radius: var(--radius-md);
    border: 2px solid var(--color-ink);
    background: var(--color-white);
    color: var(--color-ink);
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
    font-size: 0.84rem;
    font-weight: var(--fw-heavy);
    box-shadow: 0 3px 0 0 var(--color-ink);
    cursor: pointer;
    transition:
      transform var(--t-fast),
      background var(--t-fast),
      box-shadow var(--t-fast);
  }

  .kalimba-key:hover,
  .kalimba-key.pressed {
    background: var(--color-butter);
    transform: translateY(-2px);
  }

  .kalimba-key:active {
    transform: translateY(2px);
    box-shadow: 0 1px 0 0 var(--color-ink);
  }

  .visitor-wrap {
    position: absolute;
    right: 8px;
    bottom: 10px;
    width: 25%;
    max-width: 96px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    pointer-events: none;
    z-index: 6;
    animation: visitor-hop 0.4s var(--ease-bounce) both;
  }

  .visitor-badge {
    width: max-content;
    max-width: 112px;
    overflow: hidden;
    text-overflow: ellipsis;
    background: var(--color-butter);
    border: 2px solid var(--color-ink);
    border-radius: var(--radius-full);
    padding: 2px 7px;
    font-size: 0.62rem;
    font-weight: var(--fw-heavy);
    color: var(--color-ink);
    white-space: nowrap;
  }

  .visitor-svg {
    width: 100%;
    aspect-ratio: 1 / 1;
    filter: drop-shadow(0 3px 0 rgba(43, 36, 64, 0.25));
  }

  @keyframes visitor-hop {
    from {
      opacity: 0;
      transform: translateX(24px) scale(0.8);
    }
    to {
      opacity: 1;
      transform: translateX(0) scale(1);
    }
  }

  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
  }

  .hint {
    margin: 0;
    font-size: var(--text-hint);
    font-weight: var(--fw-body);
    color: var(--color-ink-ghost);
    text-align: center;
  }

  .credit {
    margin-top: var(--sp-2);
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-2);
    justify-content: center;
  }

  .credit a {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    min-height: 44px;
    padding: 0 var(--sp-3);
    border-radius: var(--radius-full);
    font-size: 0.8rem;
    font-weight: var(--fw-label);
    color: var(--color-ink-faint);
    text-decoration: none;
  }

  .credit a:hover {
    color: var(--color-purple);
  }

  @media (max-width: 520px) {
    .stage {
      width: min(300px, 84vw);
    }
    .bounce-wrap {
      padding: 10px;
    }
    .mascot-box {
      width: 60%;
      height: 60%;
    }
    .mascot-box.has-bubble {
      --ty: 11%;
      --sc: 0.88;
    }
    .toy-actions {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      width: 100%;
    }
  }
</style>
