<script>
  // ===================================================================
  // /pet/<id> — a hatched glitch pet, living at its own URL.
  // ===================================================================
  //
  // The whole pet is encoded in the URL (petCodec.js) — no accounts, no
  // database. This page rebuilds the body (shape contract), dresses it,
  // and wakes the SAME soul the studio uses. Installed via the manifest
  // it becomes a little home-screen creature. Always alive — there is no
  // design panel here, just the pet.

  import { onMount, onDestroy, tick } from "svelte";

  import {
    Mascot,
    setTheme as setEngineTheme,
    registerMascotTheme,
    CHARACTERS,
    autoAnchors,
  } from "$lib/components/mascot";
  import { paletteFromStops } from "$lib/mascotThemes";
  import { buildShapeContract } from "$lib/shapeEngine.js";
  import { patchState } from "$lib/iconState.js";
  import { play } from "$lib/soundService.js";
  import { imageColour } from "$lib/imageColour.js";
  import SoulBubble from "$lib/soul/SoulBubble.svelte";
  import {
    alive,
    wake,
    sleep,
    pokeSoul,
    feedSoul,
    tellSoul,
    moodStore,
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

  let mascot;
  let defsEl;
  let stageAnchors = null;
  let utterance = "";

  function sendTalk() {
    const t = utterance.trim();
    if (!t) return;
    utterance = "";
    tellSoul(t);
  }

  // feed by dropping an image — same joy as the studio stage; he flashes the
  // colour of what he ate.
  async function handleDrop(e) {
    e.preventDefault();
    const imgs = [...(e.dataTransfer?.files || [])].filter((f) =>
      f.type.startsWith("image/"),
    );
    for (const f of imgs) {
      const taste = await imageColour(f).catch(() => ({
        name: "colourful",
        hex: null,
      }));
      mascot?.pulse?.();
      feedSoul(taste.name, taste.hex);
    }
  }

  onMount(async () => {
    // seed the shared iconState with this pet's body — the soul reads it for
    // self-description, traits, and colour identity.
    patchState({
      shape: isGhost ? null : cfg.shape,
      character: isGhost ? "ghost" : "ghost",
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
      const [a, b] = cfg.customGradient.split(",");
      registerMascotTheme("__custom__", paletteFromStops(a, b));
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

    wake(); // he's a pet — he's ALWAYS alive here
  });

  onDestroy(() => {
    sleep();
    delete CHARACTERS[CUSTOM_KEY];
  });
</script>

<svelte:head>
  <title>{cfg.name || "little guy"} — glitch pet</title>
  <meta name="robots" content="noindex, nofollow" />
  <meta name="description" content="a tiny alive icon, made with iconmakeit" />
  <link rel="manifest" href={`/pet/${data.id}/manifest.webmanifest`} />
  <link rel="apple-touch-icon" href={`/pet/${data.id}/icon-180.png`} />
  <meta name="apple-mobile-web-app-capable" content="yes" />
  <meta name="apple-mobile-web-app-title" content={cfg.name || "little guy"} />
  <meta name="theme-color" content="#f6f2fc" />
</svelte:head>

<!-- inline contract defs — the Mascot's <use href="#mascot-*"> resolves here -->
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
  {#if cfg.name}
    <h1 class="pet-name">{cfg.name}</h1>
  {/if}

  <div class="stage">
    <div class="bounce-wrap">
      <div class="mascot-box">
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
            play(e.detail?.side === "left" ? "boopL" : "boopR");
            pokeSoul();
          }}
        />
      </div>
    </div>
    <div class="flayer" aria-hidden="true"></div>
    <SoulBubble />
  </div>

  {#if $alive}
    <div class="talk">
      <input
        bind:value={utterance}
        on:keydown={(e) => e.key === "Enter" && sendTalk()}
        placeholder="say something…"
        aria-label="Say something to your pet"
        autocomplete="off"
      />
      <button type="button" class="btn btn-magic" on:click={sendTalk}
        >say</button
      >
    </div>
    <p class="hint">
      poke · talk · drop an image to feed
      {#if $moodStore}<span class="mood">· feeling {$moodStore.name}</span>{/if}
    </p>
  {/if}

  <footer class="credit">
    <a href="/"
      >hatch your own at iconmakeit.app <span aria-hidden="true">🐣</span></a
    >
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
    padding: var(--sp-5);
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

  .pet-name {
    margin: 0;
    font-size: 1.4rem;
    font-weight: var(--fw-heavy);
    color: var(--color-ink);
    letter-spacing: -0.01em;
  }

  .stage {
    position: relative;
    display: grid;
    place-items: center;
    width: min(420px, 88vw);
    aspect-ratio: 1 / 1;
  }
  .bounce-wrap {
    position: relative;
    display: grid;
    place-items: center;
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
    width: 82%;
    height: 82%;
  }

  /* floater ring — same classes creatureFx targets on the studio stage */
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
      0 1px 0 var(--ds-bg, #f6f2fc),
      0 0 4px var(--ds-bg, #f6f2fc);
    animation: floatlife var(--life, 2000ms) ease-out forwards;
  }
  .flayer :global(.float.emote) {
    font-size: 19px;
    color: var(--color-purple-mid);
    white-space: nowrap;
  }
  .flayer :global(.float.glitch) {
    font-size: 15px;
    color: #d11e87;
    letter-spacing: 2px;
    white-space: nowrap;
  }
  @keyframes floatlife {
    0% {
      opacity: 0;
      transform: translate(-50%, -50%) scale(0.7);
    }
    12% {
      opacity: 1;
      transform: translate(-50%, -50%) scale(1);
    }
    100% {
      opacity: 0;
      transform: translate(
          calc(-50% + var(--dx, 0px)),
          calc(-50% + var(--dy, -22px))
        )
        rotate(var(--rot, 0deg)) scale(0.92);
    }
  }

  .talk {
    display: flex;
    gap: var(--sp-2);
    justify-content: center;
  }
  .talk input {
    flex: 0 1 260px;
    min-height: 44px;
    padding: 0 var(--sp-4);
    border: var(--border-chip) solid var(--color-ink);
    border-radius: var(--radius-full);
    font-size: var(--text-body);
    font-weight: var(--fw-body);
    background: var(--color-white-solid);
    color: var(--color-ink);
  }
  .talk input:focus {
    outline: none;
    box-shadow: 0 0 0 3px rgba(124, 92, 219, 0.28);
  }

  .hint {
    margin: 0;
    font-size: var(--text-hint);
    font-weight: var(--fw-body);
    color: var(--color-ink-ghost);
  }
  .mood {
    font-family: ui-monospace, monospace;
  }

  .credit {
    margin-top: var(--sp-3);
  }
  .credit a {
    font-size: var(--text-hint);
    font-weight: var(--fw-body);
    color: var(--color-ink-faint);
    text-decoration: none;
  }
  .credit a:hover {
    color: var(--color-purple);
  }
</style>
