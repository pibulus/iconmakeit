<script>
  // ===================================================================
  // ControlPanel — the scrollable right-hand tuning panel.
  // ===================================================================
  //
  // Composes the whole editor side: DropZone → Character / Hat / Gradient
  // pickers → BehaviorSliders → Export. Reads & writes the single iconState
  // store, so the stage on the left re-renders as the user fiddles.
  //
  //   <ControlPanel on:copy on:download />
  //
  // It owns all state mutations itself (via iconState helpers). It only bubbles
  // two intent events the page is best placed to fulfil:
  //   on:copy     — user hit "Copy SVG"        (detail: { svg })
  //   on:download — user hit "Download icon set"
  // The page wires these to the actual clipboard / file-saving / API calls.

  import { createEventDispatcher } from "svelte";
  import DropZone from "$lib/components/DropZone.svelte";
  import Picker from "./Picker.svelte";
  import BehaviorSliders from "./BehaviorSliders.svelte";

  import {
    iconState,
    setSource,
    setTraced,
    setShape,
    setCharacter,
    setAccessories,
    setAccessoryScale,
    setAccessoryPlacement,
    setTheme,
    setCustomGradient,
    setBehaviorOverrides,
    resetState,
  } from "$lib/iconState";

  import {
    getAccessoryNames,
    getAccessory,
    DEFAULT_BEHAVIOR,
    registerMascotTheme,
    setTheme as setEngineTheme,
  } from "$lib/components/mascot";
  import { iconThemes, paletteFromStops } from "$lib/mascotThemes";
  import { BASE_SHAPES, SHAPE_ORDER, buildShapeContract } from "$lib/shapeEngine.js";
  import { isSupporter } from "$lib/supporterService.js";
  import { play } from "$lib/soundService.js";

  const dispatch = createEventDispatcher();

  // --- generative shape (base feel + per-shape morph sliders) ----------------
  // Chips come from the engine's SHAPE_ORDER, plus "Ghost" — the gold-class
  // TalkType ghost outline (a ready character, not a generated shape). Picking it
  // renders art/ghost.svg instead of a morphable silhouette.
  const GHOST_BASE = "ghost";
  const SHAPE_BASES = [
    ...SHAPE_ORDER.map((value) => ({
      value,
      label: value[0].toUpperCase() + value.slice(1),
    })),
    { value: GHOST_BASE, label: "Ghost" },
  ];
  // Slider display config. Each shape's BASE_SHAPES.sliders picks which appear,
  // and BASE_SHAPES.labels can rename one (e.g. roundness → "Spikiness" for star).
  const SLIDER_DEFS = {
    roundness: { min: 0, max: 1, step: 0.02, label: "Roundness" },
    squish: { min: 0, max: 1, step: 0.02, label: "Squish" },
    wonk: { min: 0, max: 1, step: 0.02, label: "Wonk" },
    points: { min: 3, max: 8, step: 1, label: "Points" },
  };

  // Live shape params — seeded from the active shape or the "round" base.
  let shapeBase = $iconState.shape?.base ?? "round";
  let params = {
    roundness: $iconState.shape?.roundness ?? BASE_SHAPES_DEF("round").roundness,
    squish: $iconState.shape?.squish ?? BASE_SHAPES_DEF("round").squish,
    wonk: $iconState.shape?.wonk ?? BASE_SHAPES_DEF("round").wonk,
    points: $iconState.shape?.points ?? 5,
  };

  function BASE_SHAPES_DEF(b) {
    return BASE_SHAPES[b] ?? BASE_SHAPES.round;
  }

  // --- eye controls (transform the canonical eyes; 0.5 = default everywhere) ---
  const EYE_SLIDERS = [
    { id: "size", label: "Eye size" },
    { id: "width", label: "Eye width" },
    { id: "slant", label: "Slant" },
    { id: "spacing", label: "Spacing" },
  ];
  let eyes = {
    size: $iconState.shape?.eyes?.size ?? 0.5,
    width: $iconState.shape?.eyes?.width ?? 0.5,
    slant: $iconState.shape?.eyes?.slant ?? 0.5,
    spacing: $iconState.shape?.eyes?.spacing ?? 0.5,
  };
  function onEye(id, value) {
    eyes = { ...eyes, [id]: parseFloat(value) };
    pushShape();
  }

  $: usingShape = !!$iconState.shape;
  // The ghost character also counts as a "base" selection (highlighted chip, no
  // morph sliders) even though it isn't a generated shape.
  $: usingGhost = !$iconState.shape && $iconState.character === GHOST_BASE && !$iconState.contractSvg;
  $: selectedBase = usingShape ? shapeBase : usingGhost ? GHOST_BASE : null;
  // Which sliders this shape exposes, with per-shape label overrides.
  $: activeSliders = (BASE_SHAPES_DEF(shapeBase).sliders ?? [
    "roundness",
    "squish",
    "wonk",
  ]).map((id) => ({
    id,
    ...SLIDER_DEFS[id],
    label: BASE_SHAPES_DEF(shapeBase).labels?.[id] ?? SLIDER_DEFS[id].label,
  }));

  // Sync local vars if the store's shape changes externally (e.g. "Clear" reset).
  $: if ($iconState.shape && $iconState.shape.base !== shapeBase) {
    shapeBase = $iconState.shape.base ?? "round";
    params = {
      roundness: $iconState.shape.roundness,
      squish: $iconState.shape.squish,
      wonk: $iconState.shape.wonk,
      points: $iconState.shape.points ?? 5,
    };
    if ($iconState.shape.eyes) eyes = { ...eyes, ...$iconState.shape.eyes };
  }

  function pushShape() {
    const kind = BASE_SHAPES_DEF(shapeBase).kind ?? "super";
    const shape = { base: shapeBase, kind, ...params, eyes };
    setShape({ shape, contractSvg: buildShapeContract({ kind, ...params, eyes }) });
  }

  function pickBase(base) {
    play("click");
    shapeBase = base;
    // Ghost = the canonical TalkType outline (a character, not a generated shape).
    // setCharacter clears the contractSvg so the mascot renders art/ghost.svg.
    if (base === GHOST_BASE) {
      setCharacter(GHOST_BASE);
      return;
    }
    const b = BASE_SHAPES_DEF(base);
    params = {
      roundness: b.roundness,
      squish: b.squish,
      wonk: b.wonk,
      points: b.points ?? 5,
    };
    pushShape();
  }

  function onMorph(id, value) {
    params = { ...params, [id]: parseFloat(value) };
    pushShape();
  }

  // Accessory toggle → pop on/off depending on whether the set grew or shrank.
  function onAccessories(next) {
    const grew = (next?.length ?? 0) > ($iconState.accessories?.length ?? 0);
    play(grew ? "on" : "off");
    setAccessories(next);
  }

  // --- custom gradient (Contributor perk) ------------------------------------
  const CUSTOM_THEME = "__custom__";
  let customStart = "#7c5cdb";
  let customEnd = "#c969a8";
  $: usingCustomGradient = $iconState.theme === CUSTOM_THEME;

  function applyCustomGradient() {
    // Build a full palette from the two stops, register it as a live theme, make
    // it current, and stash the stops so export bakes the same gradient.
    registerMascotTheme(CUSTOM_THEME, paletteFromStops(customStart, customEnd));
    setEngineTheme(CUSTOM_THEME);
    setTheme(CUSTOM_THEME);
    setCustomGradient(`${customStart},${customEnd}`);
  }

  function onCustomColor() {
    if (!$isSupporter) {
      dispatch("requireContributor", { feature: "colors" });
      return;
    }
    applyCustomGradient();
  }

  // --- picker options --------------------------------------------------------
  // Accessories: stackable, so drop the "none" entry (empty selection = bare).
  const accessoryOptions = getAccessoryNames()
    .filter((name) => name !== "none")
    .map((name) => ({ value: name, label: getAccessory(name).label ?? name }));
  const themes = Object.keys(iconThemes); // purple / sunset / mint / bubblegum

  // --- behavior: merge defaults + the user's partial overrides for display ---
  $: behavior = { ...DEFAULT_BEHAVIOR, ...$iconState.behavior };

  // When a custom PNG is traced, the picker shows nothing "on" (it's bespoke).
  // A traced PNG is loaded (the only thing the "Clear" affordance reverts).
  $: usingTraced = !!$iconState.source;

  // --- DropZone wiring -------------------------------------------------------
  async function onFile(e) {
    const file = e.detail?.file;
    if (!file) return;
    // Stash a data-url source so we can show a thumbnail / remember the upload.
    const dataUrl = await fileToDataUrl(file).catch(() => null);
    setSource({ name: file.name, dataUrl });
  }

  function onTraced(e) {
    const { contractSvg, renderSvg } = e.detail ?? {};
    setTraced({ contractSvg, renderSvg });
  }

  function fileToDataUrl(file) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.onerror = reject;
      r.readAsDataURL(file);
    });
  }

  // --- export ----------------------------------------------------------------
  // Prefer the standalone render SVG (gradient baked in); fall back to contract.
  $: exportSvg = $iconState.renderSvg || $iconState.contractSvg || "";

  function onCopy() {
    dispatch("copy", { svg: exportSvg });
  }

  function onDownload() {
    dispatch("download", {
      svg: exportSvg,
      state: $iconState,
    });
  }
</script>

<aside class="panel">
  <div class="panel-inner">

    <!-- ── STEP 1: PICK YOUR STARTING POINT ── -->
    <section class="block">
      <div class="step-heading">
        <span class="step-num" aria-hidden="true">1</span>
        <span class="step-title">Pick a starting point</span>
      </div>

      <!-- Three on-ramps inside a single grouped card -->
      <div class="onramps">

        <!-- On-ramp A: upload a drawing -->
        <div class="onramp-slot" class:onramp-active={usingTraced}>
          <p class="onramp-label">Your drawing</p>
          <DropZone
            locked={!$isSupporter}
            on:file={onFile}
            on:traced={onTraced}
            on:locked={() => dispatch("requireContributor", { feature: "trace" })}
          />
          {#if usingTraced}
            <button
              type="button"
              class="back-btn"
              on:click={() => resetState()}
              aria-label="Clear the uploaded drawing"
            >
              Clear drawing
            </button>
          {/if}
        </div>

        <!-- Divider with OR -->
        <div class="onramp-divider" aria-hidden="true">
          <span class="or-line"></span>
          <span class="or-text">or</span>
          <span class="or-line"></span>
        </div>

        <!-- On-ramp B: generative shape — base feel + live morph sliders -->
        <div class="onramp-slot">
          <Picker
            label="Make a shape"
            options={SHAPE_BASES}
            value={selectedBase}
            columns={3}
            on:change={(e) => pickBase(e.detail)}
          />
          {#if usingShape}
            <div class="morph">
              {#each activeSliders as s (s.id)}
                <label class="morph-row">
                  <span>{s.label}</span>
                  <input
                    type="range"
                    min={s.min}
                    max={s.max}
                    step={s.step}
                    value={params[s.id]}
                    on:input={(e) => onMorph(s.id, e.currentTarget.value)}
                    on:change={() => play("tick")}
                  />
                </label>
              {/each}

              <p class="morph-subhead">Eyes</p>
              {#each EYE_SLIDERS as e (e.id)}
                <label class="morph-row">
                  <span>{e.label}</span>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.02"
                    value={eyes[e.id]}
                    on:input={(ev) => onEye(e.id, ev.currentTarget.value)}
                    on:change={() => play("tick")}
                  />
                </label>
              {/each}
            </div>
          {/if}
        </div>

      </div>
    </section>

    <div class="rule"></div>

    <!-- ── STEP 2: STYLE IT ── -->
    <section class="block">
      <div class="step-heading">
        <span class="step-num" aria-hidden="true">2</span>
        <span class="step-title">Style it</span>
      </div>

      <!-- Accessories (stackable) -->
      <Picker
        label="Accessories — mix & match"
        options={accessoryOptions}
        value={$iconState.accessories}
        multi={true}
        columns={2}
        on:change={(e) => onAccessories(e.detail)}
      />

      <!-- Accessory placement — auto-placed, nudge to taste -->
      {#if $iconState.accessories.length}
        <div class="place">
          <div class="place-head">
            <span class="size-label">Placement</span>
            <button
              type="button"
              class="place-reset"
              on:click={() =>
                setAccessoryPlacement({
                  accessoryScale: 1,
                  accessoryX: 0,
                  accessoryY: 0,
                  accessoryRotate: 0,
                })}
            >
              reset
            </button>
          </div>
          <label class="morph-row">
            <span>Size</span>
            <input type="range" min="0.6" max="1.6" step="0.02"
              value={$iconState.accessoryScale}
              on:input={(e) => setAccessoryScale(parseFloat(e.currentTarget.value))} />
          </label>
          <label class="morph-row">
            <span>X</span>
            <input type="range" min="-260" max="260" step="4"
              value={$iconState.accessoryX}
              on:input={(e) => setAccessoryPlacement({ accessoryX: parseFloat(e.currentTarget.value) })} />
          </label>
          <label class="morph-row">
            <span>Y</span>
            <input type="range" min="-260" max="260" step="4"
              value={$iconState.accessoryY}
              on:input={(e) => setAccessoryPlacement({ accessoryY: parseFloat(e.currentTarget.value) })} />
          </label>
          <label class="morph-row">
            <span>Rotate</span>
            <input type="range" min="-45" max="45" step="1"
              value={$iconState.accessoryRotate}
              on:input={(e) => setAccessoryPlacement({ accessoryRotate: parseFloat(e.currentTarget.value) })} />
          </label>
        </div>
      {/if}

      <!-- Gradient -->
      <Picker
        label="Gradient"
        options={themes}
        value={usingCustomGradient ? null : $iconState.theme}
        columns={2}
        on:change={(e) => { play("click"); setTheme(e.detail); }}
      />

      <!-- Custom colours (Contributor perk) -->
      <div class="custom-gradient" class:on={usingCustomGradient}>
        <span class="custom-label">
          Custom colours
          {#if !$isSupporter}<span class="lock-tag">💜 Contributor</span>{/if}
        </span>
        <div class="swatches">
          <label class="swatch">
            <input
              type="color"
              bind:value={customStart}
              on:change={onCustomColor}
              aria-label="Gradient start colour"
            />
            <span>Start</span>
          </label>
          <span class="arrow" aria-hidden="true">→</span>
          <label class="swatch">
            <input
              type="color"
              bind:value={customEnd}
              on:change={onCustomColor}
              aria-label="Gradient end colour"
            />
            <span>End</span>
          </label>
        </div>
      </div>
    </section>

    <div class="rule"></div>

    <!-- ── STEP 3: TUNE BEHAVIOR ── -->
    <section class="block">
      <div class="step-heading">
        <span class="step-num" aria-hidden="true">3</span>
        <span class="step-title">Tune the vibes</span>
      </div>
      <BehaviorSliders
        {behavior}
        on:change={(e) => setBehaviorOverrides(e.detail)}
      />
    </section>

    <div class="rule"></div>

    <!-- ── STEP 4: EXPORT ── -->
    <section class="block">
      <div class="step-heading">
        <span class="step-num" aria-hidden="true">4</span>
        <span class="step-title">Export</span>
      </div>
      <div class="export-row">
        <button
          type="button"
          class="export-btn download"
          on:click={onDownload}
          disabled={!exportSvg}
          title={exportSvg ? "Download the full icon set (PNG + SVG, all sizes)" : "Pick a starting point first"}
        >
          Download icon set
        </button>
        <button
          type="button"
          class="export-btn copy"
          on:click={onCopy}
          disabled={!exportSvg}
          title={exportSvg ? "Copy the SVG contract to your clipboard" : "Pick a starting point first"}
        >
          Copy SVG
        </button>
      </div>
      {#if !exportSvg}
        <p class="export-hint">Finish step 1 to unlock export.</p>
      {/if}
    </section>

  </div>
</aside>

<style>
  /* ── Panel shell: frosted glass card ── */
  .panel {
    height: 100%;
    max-height: 100%;
    overflow-y: auto;
    /* Frosted glass — vastly better than flat white */
    background: rgba(255, 255, 255, 0.52);
    backdrop-filter: blur(16px);
    -webkit-backdrop-filter: blur(16px);
    border-left: var(--border-panel) solid var(--color-purple-soft);
    border-radius: var(--radius-2xl);
    box-shadow: var(--shadow-panel);
    -webkit-overflow-scrolling: touch;
    scroll-behavior: smooth;
    /* Scrollbar: thin + purple tinted */
    scrollbar-width: thin;
    scrollbar-color: rgba(147, 51, 234, 0.22) transparent;
  }
  .panel::-webkit-scrollbar {
    width: 4px;
  }
  .panel::-webkit-scrollbar-track {
    background: transparent;
  }
  .panel::-webkit-scrollbar-thumb {
    background: rgba(147, 51, 234, 0.22);
    border-radius: var(--radius-full);
  }

  .panel-inner {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);           /* 12px — tighter rhythm between sections */
    padding: var(--sp-4) var(--sp-3);  /* 16px vertical, 12px horizontal — breathes */
  }

  /* ── Step headings ── */
  .step-heading {
    display: flex;
    align-items: center;
    gap: var(--sp-2);           /* 8px */
    margin-bottom: var(--sp-1); /* 4px */
  }
  .step-num {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 24px;
    border-radius: var(--radius-full);
    background: linear-gradient(135deg, var(--color-purple), var(--color-pink));
    color: var(--color-white);
    font-size: 0.72rem;
    font-weight: var(--fw-heavy);
    flex-shrink: 0;
    line-height: 1;
    /* Subtle raised shadow on the badge */
    box-shadow: 0 2px 6px rgba(147, 51, 234, 0.32);
  }
  .step-title {
    font-size: var(--text-label);
    font-weight: var(--fw-label);
    text-transform: uppercase;
    letter-spacing: 0.09em;
    color: var(--color-purple-deep);
  }

  .block {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);           /* 12px */
  }

  .size-label {
    font-size: var(--text-label);
    font-weight: var(--fw-label);
    text-transform: uppercase;
    letter-spacing: 0.09em;
    color: var(--color-ink-faint);
  }

  .morph,
  .place {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2, 8px);
    margin-top: var(--sp-2, 8px);
  }
  .morph-subhead {
    margin: var(--sp-2, 8px) 0 0;
    font-size: var(--text-label, 0.7rem);
    font-weight: var(--fw-label, 800);
    text-transform: uppercase;
    letter-spacing: 0.09em;
    color: var(--color-ink-faint, #9a90ad);
  }
  .place-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  .place-reset {
    font-size: 0.68rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--color-ink-ghost, #b3aac4);
    background: none;
    border: none;
    cursor: pointer;
    min-height: 32px;
    padding: 4px 10px;
    border-radius: var(--radius-full, 999px);
    transition:
      color 140ms ease,
      background 140ms ease,
      transform 160ms var(--ease-bounce, cubic-bezier(0.34, 1.56, 0.64, 1));
  }
  .place-reset:hover {
    color: var(--color-purple, #7c5cdb);
    background: var(--color-purple-mist, rgba(124, 92, 219, 0.06));
  }
  .place-reset:active {
    transform: scale(0.95);
    transition: transform 70ms ease;
  }
  .morph-row {
    display: grid;
    grid-template-columns: 96px 1fr;
    align-items: center;
    gap: var(--sp-2, 8px);
  }
  .morph-row span {
    font-size: 0.78rem;
    font-weight: 700;
    color: var(--color-ink-muted, #6a6080);
  }
  .morph-row input[type="range"] {
    width: 100%;
    accent-color: var(--color-purple);
    cursor: pointer;
  }

  .custom-gradient {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2, 8px);
    padding: var(--sp-3, 12px);
    border: 2px dashed var(--color-purple-soft, rgba(124, 92, 219, 0.25));
    border-radius: var(--radius-lg, 16px);
  }
  .custom-gradient.on {
    border-style: solid;
    border-color: var(--color-purple, #7c5cdb);
    background: var(--color-purple-mist, rgba(124, 92, 219, 0.06));
  }
  .custom-label {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--sp-2, 8px);
    font-size: var(--text-label, 0.7rem);
    font-weight: var(--fw-label, 800);
    text-transform: uppercase;
    letter-spacing: 0.09em;
    color: var(--color-ink-faint, #9a90ad);
  }
  .lock-tag {
    text-transform: none;
    letter-spacing: 0;
    font-size: 0.68rem;
    font-weight: 800;
    color: var(--color-purple, #7c5cdb);
  }
  .swatches {
    display: flex;
    align-items: center;
    gap: var(--sp-3, 12px);
  }
  .swatch {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    font-size: 0.7rem;
    font-weight: 700;
    color: var(--color-ink-muted, #6a6080);
    cursor: pointer;
  }
  .swatch input[type="color"] {
    width: 48px;
    height: 40px;
    border: 2px solid var(--color-ink, #2b2440);
    border-radius: var(--radius-md, 12px);
    padding: 2px;
    background: #fff;
    cursor: pointer;
  }
  .arrow {
    color: var(--color-ink-faint, #9a90ad);
    font-weight: 900;
  }

  /* Decorative section rule */
  .rule {
    height: 2px;
    border-radius: var(--radius-full);
    background: linear-gradient(
      90deg,
      transparent,
      rgba(147, 51, 234, 0.2),
      var(--color-pink-soft),
      rgba(147, 51, 234, 0.2),
      transparent
    );
  }

  /* ── On-ramps grouped card ── */
  .onramps {
    display: flex;
    flex-direction: column;
    gap: 0;
    border-radius: var(--radius-lg);  /* 16px */
    border: var(--border-chip) solid rgba(147, 51, 234, 0.18);
    background: rgba(255, 255, 255, 0.5);
    overflow: hidden;
  }
  .onramp-slot {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);           /* 8px — clean internal rhythm */
    padding: var(--sp-3);       /* 12px */
    transition: background var(--t-base);
  }
  .onramp-slot.onramp-active {
    background: var(--color-pink-mist);
  }
  .onramp-label {
    font-size: var(--text-label);
    font-weight: var(--fw-label);
    text-transform: uppercase;
    letter-spacing: 0.09em;
    color: var(--color-ink-faint);
    margin: 0;
  }

  /* OR divider */
  .onramp-divider {
    display: flex;
    align-items: center;
    gap: var(--sp-2);            /* 8px */
    padding: 0 var(--sp-3);
    background: var(--color-purple-mist);
    border-top:    1px solid rgba(147, 51, 234, 0.1);
    border-bottom: 1px solid rgba(147, 51, 234, 0.1);
  }
  .or-line {
    flex: 1;
    height: 1px;
    background: rgba(147, 51, 234, 0.2);
  }
  .or-text {
    font-size: 0.65rem;
    font-weight: var(--fw-label);
    text-transform: uppercase;
    letter-spacing: 0.12em;
    color: var(--color-ink-ghost);
    padding: var(--sp-2) 0;      /* 8px top/bottom — more breathing room */
  }

  /* Back/clear button — simplified, spring tactile */
  .back-btn {
    align-self: flex-start;
    min-height: 44px;
    display: inline-flex;
    align-items: center;
    font-size: 0.78rem;
    font-weight: 700;
    color: var(--color-purple);
    background: var(--color-purple-mist);
    border: var(--border-chip) solid rgba(147, 51, 234, 0.22);
    border-radius: var(--radius-full);
    cursor: pointer;
    padding: 0 var(--sp-3);
    gap: var(--sp-1);
    transition:
      background 140ms ease,
      border-color 140ms ease,
      transform 160ms var(--ease-bounce),
      box-shadow 160ms var(--ease-bounce);
  }
  .back-btn:hover {
    background: rgba(147, 51, 234, 0.12);
    border-color: rgba(147, 51, 234, 0.42);
    transform: translateY(-2px) scale(1.04);
    box-shadow: 0 4px 10px rgba(147, 51, 234, 0.14);
  }
  .back-btn:active {
    transform: scale(0.95);
    box-shadow: none;
    transition: transform 70ms var(--ease-spring);
  }
  .back-btn:focus-visible {
    outline: 3px solid var(--color-purple);
    outline-offset: 2px;
  }

  /* ── Export section ── */
  .export-row {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);           /* 8px */
  }
  .export-btn {
    width: 100%;
    border-radius: var(--radius-lg);  /* 16px */
    min-height: 48px;
    padding: var(--sp-2) var(--sp-4);
    font-size: 0.93rem;
    font-weight: var(--fw-label);
    letter-spacing: 0.02em;
    cursor: pointer;
    border: var(--border-chip) solid transparent;
    /* Spring tactile: lift+scale on hover, micro-bounce on press */
    transition:
      transform 170ms var(--ease-bounce),
      box-shadow 170ms var(--ease-bounce),
      background 140ms ease,
      border-color 140ms ease;
  }
  .export-btn:active {
    transition:
      transform 80ms var(--ease-spring),
      box-shadow 80ms ease;
  }
  .export-btn:focus-visible {
    outline: 3px solid var(--color-purple);
    outline-offset: 2px;
  }
  .export-btn:disabled {
    opacity: 0.38;
    cursor: not-allowed;
    box-shadow: none !important;
    transform: none !important;
    transition: none;
  }

  /* Primary CTA: Download — neo-toybrut raised, spring lift */
  .export-btn.download {
    background: var(--color-purple);
    color: var(--color-white);
    border-color: var(--color-purple-deep);
    box-shadow: var(--shadow-btn-dl);
  }
  .export-btn.download:not(:disabled):hover {
    transform: translateY(-3px) scale(1.02);
    box-shadow: var(--shadow-btn-dl-hover);
  }
  .export-btn.download:not(:disabled):active {
    transform: scale(0.97) translateY(2px);
    box-shadow: 0 1px 0 0 rgba(109, 23, 180, 0.4);
  }

  /* Secondary: Copy SVG — pink family, same tactile treatment */
  .export-btn.copy {
    background: rgba(252, 231, 243, 0.85);
    color: var(--color-pink-dark);
    border-color: rgba(244, 114, 182, 0.45);
  }
  .export-btn.copy:not(:disabled):hover {
    transform: translateY(-2px) scale(1.02);
    background: rgba(252, 231, 243, 1);
    box-shadow: var(--shadow-btn-copy-hover);
  }
  .export-btn.copy:not(:disabled):active {
    transform: scale(0.97) translateY(1px);
    box-shadow: none;
  }

  @media (prefers-reduced-motion: reduce) {
    .export-btn {
      transition: background 140ms ease, border-color 140ms ease, box-shadow 140ms ease;
    }
    .export-btn:hover, .export-btn:active { transform: none; }
  }

  .export-hint {
    font-size: var(--text-hint);
    color: var(--color-ink-ghost);
    text-align: center;
    font-weight: var(--fw-body);
  }
</style>
