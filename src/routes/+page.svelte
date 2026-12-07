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

  import { onDestroy, tick } from "svelte";
  import { browser } from "$app/environment";

  import ControlPanel from "$lib/components/panel/ControlPanel.svelte";
  import AccessoryGizmo from "$lib/components/AccessoryGizmo.svelte";
  import AnimatedTitle from "$lib/components/AnimatedTitle.svelte";
  import Footer from "$lib/components/Footer.svelte";
  import ContributorModal from "$lib/components/ContributorModal.svelte";
  import AboutModal from "$lib/components/AboutModal.svelte";
  import HatchModal from "$lib/components/HatchModal.svelte";
  import { GREMLIN_NAMES } from "$lib/soul/snacks.js";
  import {
    Mascot,
    setTheme as setEngineTheme,
    CHARACTERS,
    autoAnchors,
  } from "$lib/components/mascot";
  import {
    iconState,
    rollGremlin,
    setAccessoryPlacement,
  } from "$lib/iconState";
  import { isSupporter } from "$lib/supporterService.js";
  import { play, playBoop, playMutate, playHatch } from "$lib/soundService.js";
  import SoulStage from "$lib/soul/SoulStage.svelte";
  import SoulBubble from "$lib/soul/SoulBubble.svelte";
  import {
    alive,
    moodStore,
    speechStore,
    speechThinking,
    pokeSoul,
    feedSoul,
  } from "$lib/soul/soul.js";
  import { imageColour } from "$lib/imageColour.js";

  function handleRollGremlin() {
    rollGremlin();
    setEngineTheme($iconState.theme);
    playMutate();
    mascot?.react?.(1.2);
    mascot?.pulse();
  }

  function handleGizmoChange(e) {
    if (e.detail) setAccessoryPlacement(e.detail);
  }

  function handleGizmoReset() {
    play("click");
    setAccessoryPlacement({
      accessoryScale: 1,
      accessoryX: 0,
      accessoryY: 0,
      accessoryRotate: 0,
    });
  }

  // --- alive mode: feed the guy by dropping an image on the stage -------------
  // Only active while $alive. The brain "tastes" the image's average colour and
  // gets less hungry. Mirrors glitchpet's feed path. When asleep, the stage's
  // normal behaviour (nothing) is untouched.
  async function handleStageDrop(e) {
    if (!$alive) return; // design mode: ignore drops here (the panel owns upload)
    e.preventDefault();
    const imgs = [...(e.dataTransfer?.files || [])].filter((f) =>
      f.type.startsWith("image/"),
    );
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
  function handleStageDragOver(e) {
    if ($alive) e.preventDefault(); // allow the drop only while alive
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

  // Hatch — encode the current design into a pet URL (the URL IS the pet).
  let showHatch = false;
  let hatchInitialName = "";
  function handleHatch() {
    const canHatch = !!(
      $iconState.shape ||
      (!$iconState.contractSvg && $iconState.character === "ghost")
    );
    if (!canHatch) return;
    hatchInitialName =
      GREMLIN_NAMES[(Math.random() * GREMLIN_NAMES.length) | 0];
    showHatch = true;
    playHatch();
  }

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

  // Dressing him up gets a reaction even in design mode — a startled blink
  // burst + a little squash when a new accessory lands. (The soul reacts with
  // words when alive; this is the body's reflex either way.)
  let prevAccCount = 0;
  $: if (browser && accessories) {
    if (accessories.length > prevAccCount) {
      mascot?.react?.(1);
      mascot?.pulse?.();
    }
    prevAccCount = accessories.length;
  }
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

  // --- accessory anchors: measure the REAL silhouette ------------------------
  // The injected contract defs are live DOM — getBBox() gives the exact bounds
  // of the current shape (any wonk/squish/trace), and autoAnchors() turns that
  // into crown/chin positions + a head-width scale. The Mascot fits each
  // accessory to these, so hats sit ON the head of any silhouette.
  let defsEl;
  let stageAnchors = null;
  $: if (browser && defsEl && contractSvg) measureAnchors(contractSvg);
  $: if (browser && !contractSvg) stageAnchors = null; // roster art → engine defaults
  // eslint-disable-next-line no-unused-vars -- `sig` exists purely so the `$:` above re-runs per contract change
  async function measureAnchors(sig) {
    await tick(); // let the {#key}'d defs svg re-render first
    try {
      const bg = defsEl?.querySelector("#mascot-background");
      const bb = bg?.getBBox();
      stageAnchors =
        bb && bb.width
          ? autoAnchors({
              minX: bb.x,
              minY: bb.y,
              maxX: bb.x + bb.width,
              maxY: bb.y + bb.height,
            })
          : null;
    } catch {
      stageAnchors = null;
    }
  }

  // Keep the live mascot engine's theme in sync with the store.
  $: if (browser && engineTheme) setEngineTheme(engineTheme);

  onDestroy(() => {
    delete CHARACTERS[CUSTOM_KEY];
  });

  // --- export intents (the panel only signals; the page fulfils) -------------
  let toast = "";
  let toastIsError = false;
  let toastTimer;
  function flash(msg, isError = false) {
    toast = msg;
    toastIsError = isError;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast = "";
      toastIsError = false;
    }, 3000);
  }

  async function handleCopy(e) {
    const svg = e.detail?.svg;
    if (!svg) return flash("Pick a shape or trace a PNG first.", true);
    const ok = await copyContractSvg(svg);
    play(ok ? "success" : "error");
    flash(
      ok
        ? "SVG copied to clipboard."
        : "Clipboard copy didn't take — try again.",
      !ok,
    );
  }

  async function handleDownload() {
    // Downloading the full PNG icon set is a Contributor perk (it's the "ship it"
    // payoff + costs real server CPU to rasterize). Nudge to the modal if not.
    if (!$isSupporter) {
      flash("Full icon-set export is a Contributor perk.");
      showContributor = true;
      return;
    }
    // Prefer a server render (traced PNG); else bake one from the contract + the
    // current gradient (covers shape templates and recoloured icons). The bake
    // includes the worn accessories + the live-measured anchors, so the icon
    // set downloads wearing the same hat the stage shows.
    let renderSvg = $iconState.renderSvg;
    if (!renderSvg && $iconState.contractSvg) {
      const stops = $iconState.customGradient
        ? $iconState.customGradient.split(",")
        : themeStops($iconState.theme);
      renderSvg = contractToRender($iconState.contractSvg, stops, {
        accessories: $iconState.accessories,
        anchors: stageAnchors,
        placement: {
          accessoryScale: $iconState.accessoryScale,
          accessoryX: $iconState.accessoryX,
          accessoryY: $iconState.accessoryY,
          accessoryRotate: $iconState.accessoryRotate,
        },
      });
    }
    const name =
      $iconState.source?.name?.replace(/\.[^.]+$/, "") ||
      $iconState.shape?.base ||
      $iconState.character ||
      "mascot";
    if (!renderSvg) return flash("Pick a shape or drop a PNG first.", true);
    flash("Baking icon set…");
    try {
      await downloadIconSet(renderSvg, name);
      play("success");
      flash("Icon set downloaded.");
    } catch {
      play("error");
      flash("Export stumbled — try again in a moment.", true);
    }
  }
</script>

<svelte:head>
  <title>iconmakeit — make a little guy, ship a whole icon set</title>
  <link rel="canonical" href="https://iconmakeit.app/" />
  <link rel="icon" href="/icon-192.png" sizes="192x192" type="image/png" />
  <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
  <link rel="manifest" href="/manifest.webmanifest" />
  <meta name="application-name" content="iconmakeit" />
  <meta name="apple-mobile-web-app-title" content="iconmakeit" />
  <meta name="theme-color" content="#f6f2fc" />
  <meta
    name="keywords"
    content="icon maker, app icon generator, favicon generator, PWA icons, mascot maker, SVG icon, icon set, PNG to SVG"
  />
  <meta
    name="description"
    content="Make a little guy, ship a whole icon set. Draw it, drop a PNG, or pick a shape — then dress it up and export every size you need. SVG plus a full PWA icon set in seconds. Free to play."
  />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="iconmakeit" />
  <meta
    property="og:title"
    content="iconmakeit — make a little guy, ship a whole icon set"
  />
  <meta
    property="og:description"
    content="Draw it, drop a PNG, or pick a shape — dress it up and export a whole icon set. SVG + every PWA size in seconds. Free to play."
  />
  <meta property="og:url" content="https://iconmakeit.app/" />
  <meta property="og:image" content="https://iconmakeit.app/og-image.png" />
  <meta property="og:image:type" content="image/png" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta
    property="og:image:alt"
    content="iconmakeit — the iconmakeit mascot beside the wordmark and tagline"
  />
  <meta property="og:locale" content="en_AU" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta
    name="twitter:title"
    content="iconmakeit — make a little guy, ship a whole icon set"
  />
  <meta
    name="twitter:description"
    content="Draw it, drop a PNG, or pick a shape — dress it up and export a whole icon set. SVG + every PWA size in seconds. Free to play."
  />
  <meta name="twitter:image" content="https://iconmakeit.app/og-image.png" />
  <meta
    name="twitter:image:alt"
    content="iconmakeit — the iconmakeit mascot beside the wordmark and tagline"
  />
  <!-- Structured data: richer search results / app listing.
       Safe {@html}: the payload is JSON.stringify of app-authored literals —
       no user input reaches it. -->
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
        description:
          "Contributor: download the full icon set, trace PNGs, custom colours.",
      },
    ],
    author: { "@type": "Person", name: "Pablo Alvarado" },
    // eslint-disable-next-line no-useless-escape -- the \/ keeps the Svelte parser from seeing a real closing script tag
  })}<\/script>`}
</svelte:head>

<!-- Inline contract defs for custom art (shape/trace/template) — the Mascot's
     <use href="#mascot-*"> resolves against these same-document, no blob URLs.
     Safe {@html}: contractSvg comes from our own shape engine or the trace
     pipeline (potrace output assembled server-side), never raw user markup. -->
{#if contractInner}
  {#key contractSvg}
    <svg
      bind:this={defsEl}
      width="0"
      height="0"
      style="position:absolute"
      aria-hidden="true">{@html contractInner}</svg
    >
  {/key}
{/if}

<a class="skip-link" href="#main-content">Skip to main content</a>

<div class="page">
  <!-- LEFT: the star of the show -->
  <main id="main-content" class="stage-wrap" tabindex="-1">
    <header class="masthead">
      <AnimatedTitle />
    </header>

    <div
      class="stage"
      class:alive={$alive}
      on:dragover={handleStageDragOver}
      on:drop={handleStageDrop}
      role="presentation"
    >
      <div class="stage-glow" aria-hidden="true"></div>

      <!-- Stable bounce wrapper (NOT inside {#key}) so the spring transform
           survives shape changes. The mascot box keys/remounts inside it.
           The alive-mode fx engine finds these by class — no prop threading. -->
      <div class="bounce-wrap">
        {#key stageKey}
          <div
            class="mascot-box"
            class:has-bubble={!!$speechStore || $speechThinking}
          >
            <Mascot
              bind:this={mascot}
              character={stageCharacter}
              accessory={accessories}
              anchors={stageAnchors}
              {accessoryScale}
              accessoryX={$iconState.accessoryX}
              accessoryY={$iconState.accessoryY}
              accessoryRotate={$iconState.accessoryRotate}
              behavior={$iconState.behavior}
              ariaLabel="Your gremlin"
              on:activate={(e) => {
                playBoop(e.detail?.side, $moodStore?.name);
                pokeSoul();
              }}
            />
            <AccessoryGizmo
              {accessories}
              scale={accessoryScale}
              x={$iconState.accessoryX}
              y={$iconState.accessoryY}
              rotate={$iconState.accessoryRotate}
              disabled={$alive}
              on:change={handleGizmoChange}
              on:commit={() => play("tick")}
              on:reset={handleGizmoReset}
              on:tap={() => {
                playBoop(Math.random() < 0.5 ? "left" : "right", $moodStore?.name);
                mascot?.pulse?.();
                pokeSoul();
              }}
            />
          </div>
        {/key}
      </div>

      <!-- floater layer: words/kaomoji drift in a ring around the body -->
      <div class="flayer" aria-hidden="true"></div>

      <!-- speech bubble only — anchored over the mascot -->
      <SoulBubble />
    </div>

    <!-- control strip: life toggle + one unified gremlin roller -->
    <div class="stage-controls">
      <SoulStage>
        <button
          type="button"
          class="btn"
          on:click={handleRollGremlin}
          title="Roll a fresh pocket gremlin with curated props"
        >
          <span aria-hidden="true">🎲</span> Roll gremlin
        </button>
      </SoulStage>
    </div>

    <p class="hint">
      {#if $alive}
        Poke, drag to stretch, talk, or drop an image to feed
      {:else if accessories.length}
        Tap to wiggle · drag props on canvas to move, resize, or tilt
      {:else}
        Tap to wiggle · add props to drag right on canvas
      {/if}
    </p>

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
      on:hatch={handleHatch}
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

<ContributorModal
  open={showContributor}
  on:close={() => (showContributor = false)}
/>
<AboutModal open={showAbout} on:close={() => (showAbout = false)} />
<HatchModal
  open={showHatch}
  state={$iconState}
  initialName={hatchInitialName}
  on:close={() => (showHatch = false)}
/>

{#if toast}
  <div
    class="toast"
    class:toast-error={toastIsError}
    role={toastIsError ? "alert" : "status"}
    aria-live={toastIsError ? "assertive" : "polite"}
  >
    {toast}
  </div>
{/if}

<style>
  /* ── Page shell ── */
  .page {
    display: flex;
    gap: var(--sp-5); /* 24px */
    min-height: 100dvh;
    padding: var(--sp-5); /* 24px */
    box-sizing: border-box;
    align-items: flex-start;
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
    min-height: calc(100dvh - 2 * var(--sp-5));
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--sp-4); /* 16px */
    padding: var(--sp-3) var(--sp-4);
    box-sizing: border-box;
  }
  .stage-wrap > :global(:first-child) {
    margin-top: auto;
  }
  .stage-wrap > :global(:last-child) {
    margin-bottom: auto;
  }
  .stage-wrap:focus {
    outline: none;
  }

  /* ── Masthead ── */
  .masthead {
    text-align: center;
    /* Pull masthead up slightly to feel anchored above the stage */
    margin-bottom: var(--sp-1);
  }
  /* Title + tagline live in <AnimatedTitle /> (own scoped styles) */

  /* ── Stage: warm Soft Neo Toybrut paper theatre ── */
  .stage {
    position: relative;
    display: grid;
    place-items: center;
    width: min(400px, 58vw);
    aspect-ratio: 1 / 1;
    border-radius: var(--radius-2xl);
    background: var(--color-white);
    border: var(--border-stage) solid var(--color-ink);
    box-shadow: var(--shadow-stage);
    /* Tactile lift: subtle offset snap on hover */
    transition:
      width var(--t-slow),
      box-shadow 180ms var(--ease-bounce),
      transform 180ms var(--ease-bounce);
  }
  .stage:hover {
    transform: translateY(-2px);
    box-shadow: 0 8px 0 0 var(--color-ink);
  }

  /* Subtle drafting paper dot grid behind the mascot (zero GPU blur) */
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

  /* Bounce wrapper — the alive-mode spring writes transform here. Sized to the
     mascot (NOT blanketing the stage) so it never intercepts clicks on the
     toggle/hint around it. The .stage is grid place-items:center, so this sits
     centred without absolute positioning. */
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
    pointer-events: none; /* clicks pass through the wrapper… */
  }
  .bounce-wrap :global(.mascot-container) {
    pointer-events: auto; /* …but the mascot button itself stays clickable */
  }

  .mascot-box {
    position: relative;
    width: 62%;
    height: 62%;
    transform-origin: center bottom;
    transition: transform 220ms var(--ease-bounce);
  }
  .mascot-box.has-bubble {
    transform: translateY(10%) scale(0.9);
  }

  /* ── Floater layer — words/kaomoji/glitch drift in a ring around the body.
     Covers the whole stage; spans are positioned absolutely by the fx engine. */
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
      0 0 4px var(--ds-bg, #f6f2fc),
      0 0 4px var(--ds-bg, #f6f2fc);
    animation: floatlife var(--life, 2000ms) ease-out forwards;
  }
  .flayer :global(.float.emote) {
    font-size: 19px;
    color: var(--accent, #c98bff);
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
      transform: translate(-50%, -50%) scale(0.7) rotate(0);
    }
    18% {
      opacity: 1;
      transform: translate(-50%, -50%)
        translate(calc(var(--dx) * 0.25), calc(var(--dy) * 0.25)) scale(1)
        rotate(var(--rot));
    }
    72% {
      opacity: 1;
    }
    100% {
      opacity: 0;
      transform: translate(-50%, -50%) translate(var(--dx), var(--dy)) scale(1)
        rotate(var(--rot));
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .flayer :global(.float) {
      animation: fadeonly var(--life, 2000ms) ease-out forwards;
    }
    @keyframes fadeonly {
      0% {
        opacity: 0;
      }
      18% {
        opacity: 1;
      }
      72% {
        opacity: 1;
      }
      100% {
        opacity: 0;
      }
    }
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

  /* ── Control strip below the stage (unified 400px column) ── */
  .stage-controls {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0;
    width: min(400px, 100%);
  }

  @keyframes fadein-up {
    from {
      opacity: 0;
      transform: translateY(4px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  /* ── RIGHT column: panel ── */
  .panel-col {
    flex: 0 0 352px; /* 352 = 22 × 16 — tighter for better stage/panel ratio */
    width: 352px;
    position: sticky;
    top: var(--sp-5);
    height: calc(100dvh - 2 * var(--sp-5));
    min-height: 0;
  }

  /* ── Toast notification ── */
  .toast {
    position: fixed;
    left: 50%;
    bottom: var(--sp-5); /* 24px */
    transform: translateX(-50%);
    z-index: 50;
    padding: var(--sp-2) var(--sp-4); /* 8px 16px */
    border-radius: var(--radius-full);
    background: var(--color-ink);
    color: var(--color-white);
    font-size: 0.88rem;
    font-weight: 700;
    letter-spacing: 0.01em;
    box-shadow: var(--shadow-toast);
    animation: toast-pop var(--t-spring) both;
    /* Keep the pill from stretching on wide viewports */
    max-width: calc(100vw - 2rem);
    text-align: center;
  }
  .toast.toast-error {
    background: var(--color-error);
    color: var(--color-white);
  }
  @keyframes toast-pop {
    from {
      opacity: 0;
      transform: translate(-50%, 10px) scale(0.94);
    }
    to {
      opacity: 1;
      transform: translate(-50%, 0) scale(1);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .toast {
      animation: none;
    }
    .hint {
      animation: none;
    }
    .stage-glow {
      animation: none;
    }
    .stage {
      transition: box-shadow var(--t-slow);
    }
    .stage:hover {
      transform: none;
    }
  }

  /* ── MOBILE: stack under stage ── */
  @media (max-width: 820px) {
    .page {
      flex-direction: column;
      height: auto;
      min-height: 100dvh;
      padding: var(--sp-4); /* 16px */
      gap: var(--sp-4);
    }
    .stage-wrap {
      min-height: 0;
      padding: var(--sp-2) 0;
      gap: var(--sp-3); /* 12px */
    }
    .stage {
      width: min(300px, 82vw);
    }
    .bounce-wrap {
      padding: 10px;
    }
    .mascot-box {
      width: 60%;
      height: 60%;
    }
    .mascot-box.has-bubble {
      transform: translateY(11%) scale(0.88);
    }
    .panel-col {
      position: static;
      flex: 1 1 auto;
      width: 100%;
      height: auto;
      min-height: 0;
    }
    /* Mobile panel keeps crisp 3px Toybrut border */
    .panel-col :global(.panel) {
      max-height: none;
      overflow: visible;
      border-radius: var(--radius-2xl);
    }
  }
</style>
