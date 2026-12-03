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
  import {
    BASE_SHAPES,
    SHAPE_ORDER,
    buildShapeContract,
    generateShapePath,
  } from "$lib/shapeEngine.js";
  import { isSupporter } from "$lib/supporterService.js";
  import { play } from "$lib/soundService.js";

  const dispatch = createEventDispatcher();

  // --- generative shape (base feel + per-shape morph sliders) ----------------
  // Chips come from the engine's SHAPE_ORDER, plus "Ghost" — the gold-class
  // TalkType ghost outline (a ready character, not a generated shape). Picking it
  // renders art/ghost.svg instead of a morphable silhouette.
  const GHOST_BASE = "ghost";
  // Mini silhouette previews — the same engine that draws the stage draws the
  // chips, so what you see is what you pick.
  function shapeIcon(base) {
    const b = BASE_SHAPES[base] ?? BASE_SHAPES.round;
    const d = generateShapePath({
      kind: b.kind ?? "super",
      roundness: b.roundness,
      squish: b.squish,
      wonk: b.wonk,
      points: b.points ?? 5,
    });
    return `<svg viewBox="72 72 880 880"><path d="${d}" fill="currentColor"/></svg>`;
  }
  // The ghost is engine art, not a generated path — tiny hand-drawn stand-in.
  const GHOST_ICON = `<svg viewBox="0 0 100 100"><path fill="currentColor" d="M50 10
    C 27 10 16 28 16 48 L 16 82 Q 16 88 22 86 L 30 78 L 38 87 Q 41 90 44 87
    L 50 80 L 56 87 Q 59 90 62 87 L 70 78 L 78 86 Q 84 88 84 82 L 84 48
    C 84 28 73 10 50 10 Z"/></svg>`;
  const SHAPE_BASES = [
    ...SHAPE_ORDER.map((value) => ({
      value,
      label: value[0].toUpperCase() + value.slice(1),
      icon: shapeIcon(value),
    })),
    { value: GHOST_BASE, label: "Ghost", icon: GHOST_ICON },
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
    roundness:
      $iconState.shape?.roundness ?? BASE_SHAPES_DEF("round").roundness,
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
  $: usingGhost =
    !$iconState.shape &&
    $iconState.character === GHOST_BASE &&
    !$iconState.contractSvg;
  $: selectedBase = usingShape ? shapeBase : usingGhost ? GHOST_BASE : null;
  // Which sliders this shape exposes, with per-shape label overrides.
  $: activeSliders = (
    BASE_SHAPES_DEF(shapeBase).sliders ?? ["roundness", "squish", "wonk"]
  ).map((id) => ({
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
    setShape({
      shape,
      contractSvg: buildShapeContract({ kind, ...params, eyes }),
    });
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
  // Each chip shows the accessory art itself over a faint head disc for context.
  const FACE_BOXES = {
    monocle: "340 330 460 460",
    moustache: "270 500 484 320",
    "fang-smile": "310 530 404 280",
    pipe: "410 470 520 380",
    "head-mirror": "260 220 520 420",
  };
  function accessoryIcon(name, svg) {
    const vb = FACE_BOXES[name] || "132 -160 760 940";
    return `<svg viewBox="${vb}">
      <circle cx="512" cy="470" r="290" fill="currentColor" opacity="0.11"/>
      ${svg}
    </svg>`;
  }
  const accessoryOptions = getAccessoryNames()
    .filter((name) => name !== "none")
    .map((name) => ({
      value: name,
      label: getAccessory(name).label ?? name,
      icon: accessoryIcon(name, getAccessory(name).svg),
    }));
  // Gradient chips show the actual gradient, not its name.
  const themes = Object.keys(iconThemes).map((name) => {
    const t = iconThemes[name];
    return {
      value: name,
      label: name,
      swatch: `linear-gradient(135deg, ${t.start}, ${t.mid2}, ${t.end})`,
    };
  });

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
  $: canHatch = !!(
    $iconState.shape ||
    (!$iconState.contractSvg && $iconState.character === GHOST_BASE)
  );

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
            on:locked={() =>
              dispatch("requireContributor", { feature: "trace" })}
          />
          {#if usingTraced}
            <button
              type="button"
              class="btn btn-ghost btn-sm clear-btn"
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
            on:change={(e) => pickBase(e.detail)}
          />
          {#if usingShape}
            <div class="morph">
              {#each activeSliders as s (s.id)}
                <label class="morph-row">
                  <span>{s.label}</span>
                  <input
                    type="range"
                    class="ds-range"
                    min={s.min}
                    max={s.max}
                    step={s.step}
                    value={params[s.id]}
                    aria-valuetext={`${Math.round(((params[s.id] - s.min) / (s.max - s.min)) * 100)}%`}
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
                    class="ds-range"
                    min="0"
                    max="1"
                    step="0.02"
                    value={eyes[e.id]}
                    aria-valuetext={`${Math.round(eyes[e.id] * 100)}%`}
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
        label="Accessories"
        options={accessoryOptions}
        value={$iconState.accessories}
        multi={true}
        on:change={(e) => onAccessories(e.detail)}
      />

      <!-- Accessory placement — auto-placed, nudge to taste -->
      {#if $iconState.accessories.length}
        <div class="place">
          <div class="place-head">
            <span class="size-label">Placement</span>
            <button
              type="button"
              class="btn btn-ghost btn-sm"
              aria-label="Reset accessory placement"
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
            <input
              type="range"
              class="ds-range"
              min="0.6"
              max="1.6"
              step="0.02"
              value={$iconState.accessoryScale}
              aria-valuetext={`${Math.round($iconState.accessoryScale * 100)}%`}
              on:input={(e) =>
                setAccessoryScale(parseFloat(e.currentTarget.value))}
            />
          </label>
          <label class="morph-row">
            <span>X</span>
            <input
              type="range"
              class="ds-range"
              min="-260"
              max="260"
              step="4"
              value={$iconState.accessoryX}
              aria-valuetext={`${$iconState.accessoryX}`}
              on:input={(e) =>
                setAccessoryPlacement({
                  accessoryX: parseFloat(e.currentTarget.value),
                })}
            />
          </label>
          <label class="morph-row">
            <span>Y</span>
            <input
              type="range"
              class="ds-range"
              min="-260"
              max="260"
              step="4"
              value={$iconState.accessoryY}
              aria-valuetext={`${$iconState.accessoryY}`}
              on:input={(e) =>
                setAccessoryPlacement({
                  accessoryY: parseFloat(e.currentTarget.value),
                })}
            />
          </label>
          <label class="morph-row">
            <span>Rotate</span>
            <input
              type="range"
              class="ds-range"
              min="-45"
              max="45"
              step="1"
              value={$iconState.accessoryRotate}
              aria-valuetext={`${$iconState.accessoryRotate}°`}
              on:input={(e) =>
                setAccessoryPlacement({
                  accessoryRotate: parseFloat(e.currentTarget.value),
                })}
            />
          </label>
        </div>
      {/if}

      <!-- Gradient -->
      <Picker
        label="Gradient"
        options={themes}
        value={usingCustomGradient ? null : $iconState.theme}
        columns={2}
        on:change={(e) => {
          play("click");
          setTheme(e.detail);
        }}
      />

      <!-- Custom colours (Contributor perk) -->
      <div class="custom-gradient" class:on={usingCustomGradient}>
        <span class="custom-label">
          Custom colours
          {#if !$isSupporter}<span class="lock-tag"
              ><span aria-hidden="true">💜</span> Contributor</span
            >{/if}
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
          class="btn btn-primary export-btn"
          on:click={onDownload}
          disabled={!exportSvg}
          title={exportSvg
            ? "Download the full icon set (PNG + SVG, all sizes)"
            : "Pick a starting point first"}
        >
          Download icon set
        </button>
        <button
          type="button"
          class="btn export-btn"
          on:click={onCopy}
          disabled={!exportSvg}
          title={exportSvg
            ? "Copy the SVG contract to your clipboard"
            : "Pick a starting point first"}
        >
          Copy SVG
        </button>
        <button
          type="button"
          class="btn btn-magic export-btn"
          on:click={() => dispatch("hatch")}
          disabled={!canHatch}
          title={canHatch
            ? "Get a link that IS your pet — install them as their own little app"
            : "Pets hatch from shapes or Ghost (pick one in step 1)"}
        >
          <span aria-hidden="true">🐣</span> Hatch as pet app
        </button>
      </div>
      {#if !exportSvg}
        <p class="export-hint">Finish step 1 to unlock export.</p>
      {:else if !canHatch}
        <p class="export-hint">Pick a shape or Ghost in step 1 to hatch as a pet.</p>
      {/if}
    </section>
  </div>
</aside>

<style>
  /* ── Panel shell: warm Soft Neo Toybrut paper card ── */
  .panel {
    height: 100%;
    max-height: 100%;
    overflow-y: auto;
    background: var(--color-white);
    border: var(--border-panel) solid var(--color-ink);
    border-radius: var(--radius-2xl);
    box-shadow: var(--shadow-panel);
    -webkit-overflow-scrolling: touch;
    scroll-behavior: smooth;
    scrollbar-width: thin;
    scrollbar-color: rgba(124, 92, 219, 0.28) transparent;
  }
  .panel::-webkit-scrollbar {
    width: 4px;
  }
  .panel::-webkit-scrollbar-track {
    background: transparent;
  }
  .panel::-webkit-scrollbar-thumb {
    background: rgba(124, 92, 219, 0.28);
    border-radius: var(--radius-full);
  }

  .panel-inner {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3); /* 12px — tighter rhythm between sections */
    padding: var(--sp-4) var(--sp-3); /* 16px vertical, 12px horizontal — breathes */
  }

  /* ── Step headings ── */
  .step-heading {
    display: flex;
    align-items: center;
    gap: var(--sp-2); /* 8px */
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
    box-shadow: 0 2px 0 0 var(--color-ink);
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
    gap: var(--sp-3); /* 12px */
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
  /* range styling lives in app.css (.ds-range) — shared with alive-mode */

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
    color: var(--color-purple-deep, #5b3fb0);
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
    height: 44px;
    border: 2px solid var(--color-ink, #2b2440);
    border-radius: var(--radius-md, 12px);
    padding: 2px;
    background: var(--color-white, #fffef7);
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
      rgba(124, 92, 219, 0.2),
      var(--color-pink-soft),
      rgba(124, 92, 219, 0.2),
      transparent
    );
  }

  /* ── On-ramps grouped card ── */
  .onramps {
    display: flex;
    flex-direction: column;
    gap: 0;
    border-radius: var(--radius-lg); /* 16px */
    border: var(--border-chip) solid rgba(43, 36, 64, 0.2);
    background: var(--color-cream);
    overflow: hidden;
  }
  .onramp-slot {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2); /* 8px — clean internal rhythm */
    padding: var(--sp-3); /* 12px */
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
    gap: var(--sp-2); /* 8px */
    padding: 0 var(--sp-3);
    background: var(--color-purple-mist);
    border-top: 1px solid rgba(124, 92, 219, 0.14);
    border-bottom: 1px solid rgba(124, 92, 219, 0.14);
  }
  .or-line {
    flex: 1;
    height: 1px;
    background: rgba(124, 92, 219, 0.22);
  }
  .or-text {
    font-size: 0.65rem;
    font-weight: var(--fw-label);
    text-transform: uppercase;
    letter-spacing: 0.12em;
    color: var(--color-ink-ghost);
    padding: var(--sp-2) 0; /* 8px top/bottom — more breathing room */
  }

  /* Clear button — shared .btn system; just anchor it left */
  .onramp-slot :global(.clear-btn) {
    align-self: flex-start;
  }

  /* ── Export section — buttons use the shared .btn system (app.css) ── */
  .export-row {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2); /* 8px */
  }
  .export-row :global(.export-btn) {
    width: 100%;
    min-height: 48px;
  }

  .export-hint {
    font-size: var(--text-hint);
    color: var(--color-ink-ghost);
    text-align: center;
    font-weight: var(--fw-body);
  }
</style>
