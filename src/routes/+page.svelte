<script>
  // ===================================================================
  // iconmakeit — the visual icon factory.
  // ===================================================================
  //
  // LEFT  = a big mascot STAGE (the live <Mascot>, reflecting whatever's in
  //         iconState: character / accessory / theme — or a freshly TRACED PNG).
  // RIGHT = the scrollable ControlPanel (drop-zone → character → hat → gradient
  //         → behavior → export). The panel OWNS all state mutation via iconState;
  //         this page just renders the stage and fulfils the export intents.
  //
  // Traced-art plumbing: when a PNG is traced, /api/trace returns a family-contract
  // SVG string (ids mascot-background / -body-path / -eye-left-path /
  // -eye-right-path). The <Mascot> renders art via <use href={getCharacterUrl(name)}>,
  // so we register the contract as a blob URL under a synthetic character name and
  // point the stage at it. Revoked on swap / unmount.

  import { onDestroy } from "svelte";
  import { browser } from "$app/environment";

  import ControlPanel from "$lib/components/panel/ControlPanel.svelte";
  import AnimatedTitle from "$lib/components/AnimatedTitle.svelte";
  import Footer from "$lib/components/Footer.svelte";
  import ContributorModal from "$lib/components/ContributorModal.svelte";
  import AboutModal from "$lib/components/AboutModal.svelte";
  import {
    Mascot,
    setTheme as setEngineTheme,
    CHARACTERS,
  } from "$lib/components/mascot";
  import { iconState, shuffleState } from "$lib/iconState";
  import { isSupporter } from "$lib/supporterService.js";
  import { play } from "$lib/soundService.js";

  function handleShuffle() {
    shuffleState();
    setEngineTheme($iconState.theme); // keep the live mascot recolour in sync
    play("select");
    mascot?.pulse();
  }
  import {
    copyContractSvg,
    downloadIconSet,
    contractToRender,
  } from "$lib/export.js";
  import { iconThemes } from "$lib/mascotThemes";

  // Footer modals
  let showContributor = false;
  let showAbout = false;

  // Map a named theme to gradient stops for baking templates/recoloured icons.
  function themeStops(name) {
    const t = iconThemes[name];
    if (!t) return ["#c98bff", "#7fd6ff"];
    return [t.start, `${t.mid2}@0.5`, t.end];
  }

  // Synthetic roster slot custom art (traced / generated shape) renders under.
  // Register it as an EMPTY url at module scope (SSR + first client paint), so
  // getCharacterUrl(CUSTOM_KEY) returns "" → <use href="#mascot-*"> resolves
  // same-document from the FIRST frame. Without this it briefly falls back to the
  // first roster character (ghost) and flashes before hydration swaps it in.
  const CUSTOM_KEY = "__traced__";
  CHARACTERS[CUSTOM_KEY] = "";

  let mascot;
  // --- stage state pulled from the store -------------------------------------
  $: contractSvg = $iconState.contractSvg;
  $: accessories = $iconState.accessories;
  $: accessoryScale = $iconState.accessoryScale;
  $: engineTheme = $iconState.theme;

  // Which character the stage renders. For custom art (traced / shape / template)
  // we inject the contract SVG's defs INLINE in the page and point the Mascot at
  // the synthetic key, which resolves to an empty URL → the <use href="#mascot-*">
  // refs resolve same-document. No blob URLs = no revoke race during live morphing.
  $: stageCharacter = contractSvg ? CUSTOM_KEY : $iconState.character;

  // The inline defs: extract just the inner nodes of the contract SVG so we can
  // drop them into a hidden <svg> in the page (the ids the Mascot <use>s).
  $: contractInner = contractSvg
    ? contractSvg.replace(/^[\s\S]*?<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "")
    : "";

  // Stage remount key: the character name, PLUS a signature of the custom contract
  // so a <use>-referenced shape change actually re-resolves (a same-document <use>
  // doesn't auto-update when its target node is replaced via {@html}). We remount
  // only the lightweight inline-defs <svg> (keyed below), NOT the Mascot — so the
  // Mascot keeps its mount (no leaked listeners / stage flash on every slider tick)
  // while its same-document <use href="#mascot-*"> re-resolves against fresh defs.
  $: stageKey = stageCharacter;

  // Keep the live mascot engine's theme in sync with the store.
  $: if (browser && engineTheme) setEngineTheme(engineTheme);

  onDestroy(() => {
    delete CHARACTERS[CUSTOM_KEY];
  });

  // --- export intents (the panel only signals; the page fulfils) -------------
  let toast = "";
  let toastTimer;
  function flash(msg) {
    toast = msg;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (toast = ""), 2600);
  }

  async function handleCopy(e) {
    const svg = e.detail?.svg;
    if (!svg) return flash("Nothing to copy yet — trace a PNG first.");
    const ok = await copyContractSvg(svg);
    play(ok ? "success" : "error");
    flash(
      ok
        ? "Copied the SVG to your clipboard! 📋"
        : "Copy didn't take — try again?",
    );
  }

  async function handleDownload(e) {
    // Downloading the full PNG icon set is a Contributor perk (it's the "ship it"
    // payoff + costs real server CPU to rasterize). Nudge to the modal if not.
    if (!$isSupporter) {
      flash("Downloading the icon set is a Contributor perk 💜");
      showContributor = true;
      return;
    }
    // Prefer a server render (traced PNG); else bake one from the contract + the
    // current gradient (covers shape templates and recoloured icons).
    let renderSvg = $iconState.renderSvg;
    if (!renderSvg && $iconState.contractSvg) {
      const stops = $iconState.customGradient
        ? $iconState.customGradient.split(",")
        : themeStops($iconState.theme);
      renderSvg = contractToRender($iconState.contractSvg, stops);
    }
    const name =
      $iconState.source?.name?.replace(/\.[^.]+$/, "") ||
      $iconState.template ||
      $iconState.character ||
      "mascot";
    if (!renderSvg) return flash("Pick a shape or drop a PNG first.");
    flash("Baking your icon set… 🍪");
    try {
      await downloadIconSet(renderSvg, name);
      play("success");
      flash("Icon set downloaded! 🎉");
    } catch (err) {
      play("error");
      flash(err?.message || "Export fell over — try again?");
    }
  }
</script>

<svelte:head>
  <title>iconmakeit — make a little guy, ship a whole icon set</title>
  <!-- Structured data: richer search results / app listing -->
  {@html `<script type="application/ld+json">${JSON.stringify({
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: "iconmakeit",
    url: "https://iconmakeit.app/",
    description:
      "Make a little guy, ship a whole icon set. Draw it, drop a PNG, or pick a shape — then dress it up and export every size you need.",
    applicationCategory: "DesignApplication",
    operatingSystem: "Any (web)",
    image: "https://iconmakeit.app/og-image.png",
    offers: [
      {
        "@type": "Offer",
        price: "0",
        priceCurrency: "AUD",
        description: "Free: all shapes, accessories, gradients, copy SVG.",
      },
      {
        "@type": "Offer",
        price: "9",
        priceCurrency: "AUD",
        description: "Contributor: download the full icon set, trace PNGs, custom colours.",
      },
    ],
    author: { "@type": "Person", name: "Pablo Alvarado" },
  })}<\/script>`}
</svelte:head>

<!-- Inline contract defs for custom art (shape/trace/template) — the Mascot's
     <use href="#mascot-*"> resolves against these same-document, no blob URLs. -->
{#if contractInner}
  {#key contractSvg}
    <svg width="0" height="0" style="position:absolute" aria-hidden="true">{@html contractInner}</svg>
  {/key}
{/if}

<div class="page">
  <!-- LEFT: the star of the show -->
  <main class="stage-wrap">
    <header class="masthead">
      <AnimatedTitle />
    </header>

    <div class="stage">
      <div class="stage-glow" aria-hidden="true"></div>
      {#key stageKey}
        <div class="mascot-box">
          <Mascot
            bind:this={mascot}
            character={stageCharacter}
            accessory={accessories}
            {accessoryScale}
            accessoryX={$iconState.accessoryX}
            accessoryY={$iconState.accessoryY}
            accessoryRotate={$iconState.accessoryRotate}
            behavior={$iconState.behavior}
            ariaLabel="Your mascot"
            on:activate={() => mascot?.pulse()}
          />
        </div>
      {/key}
    </div>

    <button type="button" class="shuffle-btn" on:click={handleShuffle}>
      🎲 Surprise me
    </button>

    <p class="hint">Tap the mascot to make him wiggle</p>

    <footer class="page-footer">
      <Footer
        on:showAbout={() => (showAbout = true)}
        on:showContributor={() => (showContributor = true)}
      />
    </footer>
  </main>

  <!-- RIGHT: the control panel -->
  <div class="panel-col">
    <ControlPanel
      on:copy={handleCopy}
      on:download={handleDownload}
      on:requireContributor={(e) => {
        const f = e.detail?.feature;
        flash(
          f === "trace"
            ? "Tracing your own drawing is a Contributor perk 💜"
            : f === "colors"
              ? "Custom colours are a Contributor perk 💜"
              : "That's a Contributor perk 💜",
        );
        showContributor = true;
      }}
    />
  </div>
</div>

<ContributorModal open={showContributor} on:close={() => (showContributor = false)} />
<AboutModal open={showAbout} on:close={() => (showAbout = false)} />

{#if toast}
  <div class="toast" role="status">{toast}</div>
{/if}

<style>
  /* ── Page shell ── */
  .page {
    display: flex;
    gap: var(--sp-5);          /* 24px */
    min-height: 100dvh;
    height: 100dvh;
    padding: var(--sp-5);      /* 24px */
    box-sizing: border-box;
    align-items: stretch;
    background:
      radial-gradient(
        1200px 600px at 18% 0%,
        var(--color-pink-soft),
        transparent 60%
      ),
      radial-gradient(
        900px 500px at 100% 100%,
        var(--color-purple-soft),
        transparent 60%
      ),
      var(--ds-bg);
  }

  /* ── LEFT column: stage hero ── */
  .stage-wrap {
    flex: 1 1 auto;
    min-width: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    /* Masthead at top, then stage + hint centred in remaining space */
    justify-content: center;
    gap: var(--sp-4);           /* 16px */
    padding: var(--sp-3) var(--sp-4);
  }

  /* ── Masthead ── */
  .masthead {
    text-align: center;
    /* Pull masthead up slightly to feel anchored above the stage */
    margin-bottom: var(--sp-1);
  }
  /* Title + tagline live in <AnimatedTitle /> (own scoped styles) */

  /* ── Stage: the mascot's theatre ── */
  .stage {
    position: relative;
    display: grid;
    place-items: center;
    width: min(400px, 58vw);
    aspect-ratio: 1 / 1;
    border-radius: var(--radius-2xl);
    background: var(--color-white-glass);
    backdrop-filter: blur(12px);
    -webkit-backdrop-filter: blur(12px);
    border: var(--border-stage) solid rgba(147, 51, 234, 0.18);
    box-shadow: var(--shadow-stage);
    /* Tactile lift: spring scale on hover for lush depth */
    transition:
      width var(--t-slow),
      box-shadow 220ms var(--ease-bounce),
      transform 200ms var(--ease-bounce);
  }
  .stage:hover {
    transform: scale(1.012);
    box-shadow:
      0 32px 80px -20px rgba(147, 51, 234, 0.38),
      0 12px 32px -8px  rgba(147, 51, 234, 0.2);
  }

  /* Atmospheric glow behind the mascot */
  .stage-glow {
    position: absolute;
    inset: 16%;
    border-radius: 50%;
    background: radial-gradient(
      circle,
      var(--color-pink-soft),
      transparent 68%
    );
    filter: blur(12px);
    pointer-events: none;
    /* Animate very slowly — felt, not seen */
    animation: glow-breathe 6s ease-in-out infinite alternate;
  }
  @keyframes glow-breathe {
    from { opacity: 0.65; transform: scale(0.96); }
    to   { opacity: 1.0;  transform: scale(1.04); }
  }

  .mascot-box {
    position: relative;
    width: 78%;
    height: 78%;
  }

  /* ── Tap hint ── */
  .hint {
    font-size: var(--text-hint);
    font-weight: var(--fw-body);
    color: var(--color-ink-ghost);
    letter-spacing: 0.02em;
    /* Gentle fade-in so it doesn't compete with the mascot */
    animation: fadein-up 0.6s var(--t-slow) both;
  }
  .page-footer {
    margin-top: var(--sp-3, 12px);
  }

  .shuffle-btn {
    margin-top: var(--sp-3, 12px);
    min-height: 44px;
    padding: 0 var(--sp-5, 24px);
    border-radius: var(--radius-full, 999px);
    border: var(--border-chip, 2px) solid var(--color-purple, #7c5cdb);
    background: var(--color-white-glass, rgba(255, 255, 255, 0.62));
    color: var(--color-purple-deep, #5b3fb0);
    font-size: 0.92rem;
    font-weight: 800;
    cursor: pointer;
    transition:
      transform 160ms var(--ease-bounce, cubic-bezier(0.34, 1.56, 0.64, 1)),
      background 140ms ease,
      box-shadow 160ms ease;
  }
  .shuffle-btn:hover {
    transform: translateY(-2px) scale(1.04);
    background: #fff;
    box-shadow: 0 6px 16px rgba(124, 92, 219, 0.18);
  }
  .shuffle-btn:active {
    transform: scale(0.96);
    transition: transform 70ms ease;
  }
  .shuffle-btn:focus-visible {
    outline: none;
    box-shadow: 0 0 0 3px var(--color-purple-soft, rgba(124, 92, 219, 0.35));
  }
  @media (prefers-reduced-motion: reduce) {
    .shuffle-btn:hover,
    .shuffle-btn:active {
      transform: none;
    }
  }
  @keyframes fadein-up {
    from { opacity: 0; transform: translateY(4px); }
    to   { opacity: 1; transform: translateY(0);   }
  }

  /* ── RIGHT column: panel ── */
  .panel-col {
    flex: 0 0 352px;   /* 352 = 22 × 16 — tighter for better stage/panel ratio */
    width: 352px;
    height: 100%;
    min-height: 0;
  }

  /* ── Toast notification ── */
  .toast {
    position: fixed;
    left: 50%;
    bottom: var(--sp-5);        /* 24px */
    transform: translateX(-50%);
    z-index: 50;
    padding: var(--sp-2) var(--sp-4);   /* 8px 16px */
    border-radius: var(--radius-full);
    background: var(--color-ink);
    color: var(--color-white);
    font-size: 0.88rem;
    font-weight: 700;
    letter-spacing: 0.01em;
    box-shadow: var(--shadow-toast);
    animation: toast-pop var(--t-spring) both;
    /* Keep the pill from stretching on wide viewports */
    white-space: nowrap;
  }
  @keyframes toast-pop {
    from {
      opacity: 0;
      transform: translate(-50%, 10px) scale(0.94);
    }
    to {
      opacity: 1;
      transform: translate(-50%, 0)    scale(1);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .toast      { animation: none; }
    .hint       { animation: none; }
    .stage-glow { animation: none; }
    .stage      { transition: box-shadow var(--t-slow); }
    .stage:hover { transform: none; }
  }

  /* ── MOBILE: stack under stage ── */
  @media (max-width: 820px) {
    .page {
      flex-direction: column;
      height: auto;
      min-height: 100dvh;
      padding: var(--sp-4);      /* 16px */
      gap: var(--sp-4);
    }
    .stage-wrap {
      padding: var(--sp-2) 0;
      gap: var(--sp-3);          /* 12px */
    }
    .stage {
      width: min(260px, 72vw);
    }
    .panel-col {
      flex: 1 1 auto;
      width: 100%;
      height: auto;
      min-height: 0;
    }
    /* Mobile panel drops border-left, gains top separator */
    .panel-col :global(.panel) {
      max-height: none;
      overflow: visible;
      border-left: none;
      border-top: var(--border-panel) solid var(--color-purple-soft);
      border-radius: var(--radius-2xl);
    }
  }
</style>
