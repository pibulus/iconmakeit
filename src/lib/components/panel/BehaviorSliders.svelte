<script>
  // BehaviorSliders — tune the mascot's personality through MOTION multipliers.
  //
  // The underlying behavior object (see mascot/behaviors.js DEFAULT_BEHAVIOR) is a
  // set of multipliers over the shared base timings. 1.0 = family default. Some
  // are semantically inverted (e.g. blinkGap higher = blinks LESS often), so we
  // present plain-language labels and flip the slider where "right = more" reads
  // better. Range is 0.5..1.6 per the spec.
  //
  //   <BehaviorSliders {behavior} on:change={(e) => behavior = e.detail} />
  //
  // Emits on:change with a full behavior object (all multipliers + mood).
  import { createEventDispatcher } from "svelte";
  import { DEFAULT_BEHAVIOR } from "$lib/components/mascot";

  export let behavior = { ...DEFAULT_BEHAVIOR };

  const dispatch = createEventDispatcher();

  const MIN = 0.5;
  const MAX = 1.6;
  const STEP = 0.05;

  // Slider descriptors. `invert: true` means the displayed slider runs opposite
  // to the stored multiplier (so dragging right always = "more of the fun thing").
  // No hint subtitles — the labels speak for themselves; right = more.
  const SLIDERS = [
    { key: "blinkGap", label: "Blink frequency", invert: true },
    { key: "blinkSpeed", label: "Blink snappiness", invert: true },
    { key: "doubleBlinkChance", label: "Double-blinks", invert: false },
    { key: "wobbleSpeed", label: "Wobble", invert: true },
    { key: "eyeTracking", label: "Eye-follow", invert: false },
    { key: "gradientMotion", label: "Colour shimmer", invert: true },
  ];

  // Map stored multiplier <-> displayed slider value. When inverted, we reflect
  // around the midpoint of the range so the visual track feels intuitive.
  function toDisplay(key, invert) {
    const v = clamp(behavior[key] ?? 1);
    return invert ? round(MIN + MAX - v) : v;
  }

  function fromDisplay(key, invert, displayed) {
    const v = clamp(parseFloat(displayed));
    return invert ? round(MIN + MAX - v) : round(v);
  }

  function clamp(v) {
    return Math.min(MAX, Math.max(MIN, v));
  }
  function round(v) {
    return Math.round(v * 100) / 100;
  }

  function setSlider(key, invert, displayed) {
    const next = fromDisplay(key, invert, displayed);
    behavior = { ...behavior, [key]: next };
    dispatch("change", behavior);
  }

  function resetAll() {
    behavior = { ...DEFAULT_BEHAVIOR };
    dispatch("change", behavior);
  }
</script>

<div class="sliders">
  <div class="head">
    <span class="section-label">Behavior</span>
    <button
      type="button"
      class="btn btn-ghost btn-sm"
      aria-label="Reset behavior sliders"
      on:click={resetAll}>reset</button
    >
  </div>

  <!-- Sliders -->
  <div class="rows">
    {#each SLIDERS as s (s.key)}
      <label class="row">
        <span class="row-label">{s.label}</span>
        <input
          type="range"
          class="ds-range"
          min={MIN}
          max={MAX}
          step={STEP}
          value={toDisplay(s.key, s.invert)}
          aria-valuetext={`${Math.round(((toDisplay(s.key, s.invert) - MIN) / (MAX - MIN)) * 100)}%`}
          on:input={(e) => setSlider(s.key, s.invert, e.currentTarget.value)}
          aria-label={s.label}
        />
      </label>
    {/each}
  </div>
</div>

<style>
  .sliders {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);           /* 12px */
  }
  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  .section-label {
    font-size: var(--text-label);
    font-weight: var(--fw-label);
    text-transform: uppercase;
    letter-spacing: 0.09em;
    color: var(--color-ink-faint);
  }

  /* Slider rows */
  .rows {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);           /* 12px */
  }
  .row {
    display: grid;
    grid-template-columns: minmax(80px, 96px) 1fr;
    align-items: center;
    gap: var(--sp-3);
  }
  .row-label {
    font-size: var(--text-body);
    font-weight: 700;
    color: var(--color-ink);
    line-height: 1.3;
  }

  /* range styling lives in app.css (.ds-range) — one slider language app-wide */
</style>
