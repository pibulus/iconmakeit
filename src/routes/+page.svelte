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
  import {
    Mascot,
    setTheme as setEngineTheme,
    CHARACTERS,
  } from "$lib/components/mascot";
  import { iconState } from "$lib/iconState";
  import {
    copyContractSvg,
    downloadIconSet,
    contractToRender,
  } from "$lib/export.js";
  import { iconThemes } from "$lib/mascotThemes";

  // Map a named theme to gradient stops for baking templates/recoloured icons.
  function themeStops(name) {
    const t = iconThemes[name];
    if (!t) return ["#c98bff", "#7fd6ff"];
    return [t.start, `${t.mid2}@0.5`, t.end];
  }

  // Synthetic roster slot the traced contract gets registered under.
  const CUSTOM_KEY = "__traced__";

  let mascot;
  let customUrl = null; // current blob URL for the traced contract (or null)

  // --- stage state pulled from the store -------------------------------------
  $: contractSvg = $iconState.contractSvg;
  $: accessory = $iconState.accessory;
  $: engineTheme = $iconState.theme;

  // Which character the stage renders: the synthetic traced slot when we have a
  // contract, otherwise the roster pick.
  $: stageCharacter = contractSvg ? CUSTOM_KEY : $iconState.character;

  // Keep the live mascot engine's theme in sync with the store. The ControlPanel
  // mutates iconState.theme; the Mascot recolours off the engine's theme store.
  $: if (browser && engineTheme) setEngineTheme(engineTheme);

  // Register / refresh the traced contract as a blob URL the Mascot's <use> can
  // reference, and revoke the previous one. Runs whenever contractSvg changes.
  $: if (browser) registerCustom(contractSvg);

  function registerCustom(svg) {
    // Drop the previous blob URL.
    if (customUrl) {
      URL.revokeObjectURL(customUrl);
      customUrl = null;
      delete CHARACTERS[CUSTOM_KEY];
    }
    if (svg) {
      customUrl = URL.createObjectURL(
        new Blob([svg], { type: "image/svg+xml" }),
      );
      CHARACTERS[CUSTOM_KEY] = customUrl;
    }
  }

  onDestroy(() => {
    if (customUrl) URL.revokeObjectURL(customUrl);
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
    flash(
      ok
        ? "Copied the SVG to your clipboard! 📋"
        : "Copy didn't take — try again?",
    );
  }

  async function handleDownload(e) {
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
      flash("Icon set downloaded! 🎉");
    } catch (err) {
      flash(err?.message || "Export fell over — try again?");
    }
  }
</script>

<svelte:head>
  <title>iconmakeit — make a little guy, ship a whole icon set</title>
</svelte:head>

<div class="page">
  <!-- LEFT: the star of the show -->
  <main class="stage-wrap">
    <header class="masthead">
      <h1 class="title">iconmakeit</h1>
      <p class="tagline">Drop a drawing. Dress it up. Ship the icon set.</p>
    </header>

    <div class="stage">
      <div class="stage-glow" aria-hidden="true"></div>
      {#key stageCharacter}
        <div class="mascot-box">
          <Mascot
            bind:this={mascot}
            character={stageCharacter}
            {accessory}
            behavior={$iconState.behavior}
            ariaLabel="Your mascot"
            on:activate={() => mascot?.pulse()}
          />
        </div>
      {/key}
    </div>

    <p class="hint">Tap the little guy to make him wiggle.</p>
  </main>

  <!-- RIGHT: the control panel -->
  <div class="panel-col">
    <ControlPanel on:copy={handleCopy} on:download={handleDownload} />
  </div>
</div>

{#if toast}
  <div class="toast" role="status">{toast}</div>
{/if}

<style>
  .page {
    display: flex;
    gap: 1.5rem;
    min-height: 100dvh;
    height: 100dvh;
    padding: 1.5rem;
    box-sizing: border-box;
    background:
      radial-gradient(
        1200px 600px at 20% 0%,
        rgba(244, 114, 182, 0.12),
        transparent 60%
      ),
      radial-gradient(
        1000px 500px at 100% 100%,
        rgba(147, 51, 234, 0.12),
        transparent 60%
      ),
      #fdf7ff;
  }

  /* LEFT column — the stage */
  .stage-wrap {
    flex: 1 1 auto;
    min-width: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 1.25rem;
    padding: 1rem;
  }

  .masthead {
    text-align: center;
  }
  .title {
    font-size: clamp(2.5rem, 6vw, 4.5rem);
    font-weight: 900;
    letter-spacing: -0.02em;
    line-height: 1;
    background: linear-gradient(95deg, #9333ea, #db2777, #f472b6);
    -webkit-background-clip: text;
    background-clip: text;
    color: transparent;
  }
  .tagline {
    margin-top: 0.5rem;
    font-size: 0.95rem;
    font-weight: 600;
    color: #9b8fae;
  }

  .stage {
    position: relative;
    display: grid;
    place-items: center;
    width: min(420px, 60vw);
    aspect-ratio: 1 / 1;
    border-radius: 2rem;
    background: rgba(255, 255, 255, 0.55);
    border: 3px solid rgba(147, 51, 234, 0.12);
    box-shadow: 0 18px 40px -20px rgba(147, 51, 234, 0.4);
  }
  .stage-glow {
    position: absolute;
    inset: 12%;
    border-radius: 50%;
    background: radial-gradient(
      circle,
      rgba(244, 114, 182, 0.18),
      transparent 70%
    );
    filter: blur(8px);
    pointer-events: none;
  }
  .mascot-box {
    position: relative;
    width: 78%;
    height: 78%;
  }

  .hint {
    font-size: 0.8rem;
    font-weight: 600;
    color: #b0a4c0;
  }

  /* RIGHT column — the panel */
  .panel-col {
    flex: 0 0 360px;
    width: 360px;
    height: 100%;
    min-height: 0;
  }

  /* Toast */
  .toast {
    position: fixed;
    left: 50%;
    bottom: 1.75rem;
    transform: translateX(-50%);
    z-index: 50;
    padding: 0.7rem 1.2rem;
    border-radius: 999px;
    background: #2a2233;
    color: #fff;
    font-size: 0.9rem;
    font-weight: 700;
    box-shadow: 0 10px 30px -10px rgba(0, 0, 0, 0.5);
    animation: pop 0.2s cubic-bezier(0.34, 1.56, 0.64, 1);
  }
  @keyframes pop {
    from {
      opacity: 0;
      transform: translate(-50%, 8px) scale(0.96);
    }
    to {
      opacity: 1;
      transform: translate(-50%, 0) scale(1);
    }
  }

  /* MOBILE: stack the panel under the stage. */
  @media (max-width: 820px) {
    .page {
      flex-direction: column;
      height: auto;
      min-height: 100dvh;
    }
    .stage-wrap {
      padding: 0.5rem 0 1rem;
    }
    .stage {
      width: min(320px, 80vw);
    }
    .panel-col {
      flex: 1 1 auto;
      width: 100%;
      height: auto;
      min-height: 0;
    }
    /* Let the panel grow naturally instead of internally scrolling on mobile. */
    .panel-col :global(.panel) {
      max-height: none;
      overflow: visible;
    }
  }
</style>
