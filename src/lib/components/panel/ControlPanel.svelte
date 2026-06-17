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
    setCharacter,
    setTemplate,
    setAccessory,
    setTheme,
    setBehaviorOverrides,
    resetState,
  } from "$lib/iconState";

  import {
    getCharacterNames,
    getAccessoryNames,
    getAccessory,
    DEFAULT_BEHAVIOR,
  } from "$lib/components/mascot";
  import { iconThemes } from "$lib/mascotThemes";
  import { getTemplateList, loadTemplateSvg } from "$lib/shapes";

  const dispatch = createEventDispatcher();

  // --- picker options --------------------------------------------------------
  const characters = getCharacterNames();
  const templates = getTemplateList(); // [{ value, label, url }]

  // Pick a shape template → load its contract SVG into state (like a traced PNG).
  async function onTemplate(e) {
    const name = e.detail;
    const contractSvg = await loadTemplateSvg(name);
    if (contractSvg) setTemplate({ name, contractSvg });
  }
  // Hats: keep the friendly labels from accessories.js (e.g. "No hat").
  const hats = getAccessoryNames().map((name) => ({
    value: name,
    label: getAccessory(name).label ?? name,
  }));
  const themes = Object.keys(iconThemes); // purple / sunset / mint / bubblegum

  // --- behavior: merge defaults + the user's partial overrides for display ---
  $: behavior = { ...DEFAULT_BEHAVIOR, ...$iconState.behavior };

  // When a custom PNG is traced, the picker shows nothing "on" (it's bespoke).
  $: usingCustom = !!$iconState.contractSvg;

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
    <!-- 1. Upload -->
    <section class="block">
      <span class="section-label">Start from a drawing</span>
      <DropZone on:file={onFile} on:traced={onTraced} />
      {#if usingCustom}
        <button type="button" class="ghost-btn" on:click={() => resetState()}>
          ← back to the built-in characters
        </button>
      {/if}
    </section>

    <div class="rule"></div>

    <!-- 2. Character -->
    <section class="block" class:dimmed={usingCustom}>
      <Picker
        label="Character"
        options={characters}
        value={usingCustom ? null : $iconState.character}
        columns={3}
        on:change={(e) => setCharacter(e.detail)}
      />
    </section>

    <!-- 2b. Shape template -->
    <section class="block">
      <Picker
        label="Or start from a shape"
        options={templates}
        value={$iconState.template}
        columns={2}
        on:change={onTemplate}
      />
    </section>

    <div class="rule"></div>

    <!-- 3. Hat -->
    <section class="block">
      <Picker
        label="Hat"
        options={hats}
        value={$iconState.accessory}
        on:change={(e) => setAccessory(e.detail)}
      />
    </section>

    <!-- 4. Gradient -->
    <section class="block">
      <Picker
        label="Gradient"
        options={themes}
        value={$iconState.customGradient ? null : $iconState.theme}
        columns={2}
        on:change={(e) => setTheme(e.detail)}
      />
    </section>

    <div class="rule"></div>

    <!-- 5. Behavior -->
    <section class="block">
      <BehaviorSliders
        {behavior}
        on:change={(e) => setBehaviorOverrides(e.detail)}
      />
    </section>

    <div class="rule"></div>

    <!-- 6. Export -->
    <section class="block">
      <span class="section-label">Export</span>
      <div class="export-row">
        <button
          type="button"
          class="export-btn copy"
          on:click={onCopy}
          disabled={!exportSvg}
          title={exportSvg ? "Copy the SVG to your clipboard" : "Trace or pick something first"}
        >
          📋 Copy SVG
        </button>
        <button
          type="button"
          class="export-btn download"
          on:click={onDownload}
          disabled={!exportSvg}
          title={exportSvg ? "Download the full icon set" : "Trace or pick something first"}
        >
          ⬇️ Download icon set
        </button>
      </div>
      {#if !exportSvg}
        <p class="export-hint">Pick a face (or drop a PNG) to enable export.</p>
      {/if}
    </section>
  </div>
</aside>

<style>
  .panel {
    height: 100%;
    max-height: 100%;
    overflow-y: auto;
    background: rgba(255, 255, 255, 0.45);
    border-left: 3px solid rgba(147, 51, 234, 0.12);
    border-radius: 1.5rem;
    -webkit-overflow-scrolling: touch;
  }
  .panel-inner {
    display: flex;
    flex-direction: column;
    gap: 1.1rem;
    padding: 1.25rem;
  }

  .block {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
  }
  .block.dimmed {
    opacity: 0.45;
    pointer-events: none;
  }

  .section-label {
    font-size: 0.7rem;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: #9b8fae;
  }

  .rule {
    height: 2px;
    border-radius: 999px;
    background: linear-gradient(
      90deg,
      transparent,
      rgba(147, 51, 234, 0.18),
      transparent
    );
  }

  .ghost-btn {
    align-self: flex-start;
    font-size: 0.75rem;
    font-weight: 700;
    color: #9333ea;
    background: none;
    border: none;
    cursor: pointer;
    padding: 0.2rem 0.1rem;
    border-radius: 6px;
  }
  .ghost-btn:hover {
    text-decoration: underline;
  }

  .export-row {
    display: flex;
    flex-direction: column;
    gap: 0.55rem;
  }
  .export-btn {
    width: 100%;
    border-radius: 16px;
    padding: 0.7rem 1rem;
    font-size: 0.92rem;
    font-weight: 800;
    cursor: pointer;
    border: 2px solid transparent;
    transition:
      transform 0.1s ease,
      box-shadow 0.15s ease,
      background 0.15s ease;
  }
  .export-btn:active {
    transform: translateY(1px);
  }
  .export-btn:disabled {
    opacity: 0.45;
    cursor: not-allowed;
    box-shadow: none;
  }
  .export-btn.copy {
    background: #fce7f3;
    color: #9d174d;
    border-color: rgba(244, 114, 182, 0.5);
  }
  .export-btn.copy:not(:disabled):hover {
    transform: translateY(-1px);
    box-shadow: 0 4px 0 0 rgba(244, 114, 182, 0.3);
  }
  .export-btn.download {
    background: #9333ea;
    color: #fff;
    border-color: #9333ea;
  }
  .export-btn.download:not(:disabled):hover {
    transform: translateY(-1px);
    box-shadow: 0 4px 0 0 rgba(147, 51, 234, 0.35);
  }

  .export-hint {
    font-size: 0.72rem;
    color: #b0a4c0;
    text-align: center;
  }
</style>
