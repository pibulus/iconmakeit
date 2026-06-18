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
    <button type="button" class="reset" on:click={resetAll}>reset</button>
  </div>

  <!-- Sliders -->
  <div class="rows">
    {#each SLIDERS as s (s.key)}
      <label class="row">
        <span class="row-label">{s.label}</span>
        <input
          type="range"
          min={MIN}
          max={MAX}
          step={STEP}
          value={toDisplay(s.key, s.invert)}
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

  /* Reset — readable, 44px touch target, spring hover */
  .reset {
    font-size: 0.72rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.07em;
    color: var(--color-ink-ghost);
    background: transparent;
    border: var(--border-chip) solid transparent;
    cursor: pointer;
    min-height: 36px;
    min-width: 44px;
    padding: 0 var(--sp-3);
    border-radius: var(--radius-full);
    display: inline-flex;
    align-items: center;
    transition:
      color 140ms ease,
      background 140ms ease,
      border-color 140ms ease,
      transform 160ms var(--ease-bounce);
  }
  .reset:hover {
    color: var(--color-purple);
    background: var(--color-purple-mist);
    border-color: rgba(147, 51, 234, 0.2);
    transform: scale(1.06);
  }
  .reset:active {
    transform: scale(0.94);
    transition: transform 70ms var(--ease-spring);
  }
  .reset:focus-visible {
    box-shadow: 0 0 0 3px rgba(147, 51, 234, 0.32);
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

  /* Range slider: pastel track + juicy thumb */
  input[type="range"] {
    -webkit-appearance: none;
    appearance: none;
    width: 100%;
    height: 8px;
    border-radius: var(--radius-full);
    background: var(--color-slider-track);
    border: var(--border-chip) solid rgba(147, 51, 234, 0.2);
    cursor: pointer;
    margin-top: var(--sp-1);
    transition: border-color var(--t-base);
  }
  input[type="range"]:hover {
    border-color: rgba(147, 51, 234, 0.38);
  }
  /* Webkit thumb */
  input[type="range"]::-webkit-slider-thumb {
    -webkit-appearance: none;
    appearance: none;
    width: 22px;
    height: 22px;
    border-radius: 50%;
    background: var(--color-purple);
    border: 3px solid var(--color-white);
    /* Juicy multi-layer thumb shadow */
    box-shadow:
      0 2px 0 0 rgba(109, 23, 180, 0.4),
      0 3px 8px rgba(147, 51, 234, 0.35);
    cursor: pointer;
    transition: transform var(--t-fast), box-shadow var(--t-base);
  }
  input[type="range"]::-webkit-slider-thumb:hover {
    transform: scale(1.15);
    box-shadow:
      0 3px 0 0 rgba(109, 23, 180, 0.42),
      0 5px 14px rgba(147, 51, 234, 0.4);
  }
  /* Firefox thumb */
  input[type="range"]::-moz-range-thumb {
    width: 22px;
    height: 22px;
    border-radius: 50%;
    background: var(--color-purple);
    border: 3px solid var(--color-white);
    box-shadow:
      0 2px 0 0 rgba(109, 23, 180, 0.4),
      0 3px 8px rgba(147, 51, 234, 0.35);
    cursor: pointer;
  }
  input[type="range"]:focus-visible {
    border-color: var(--color-purple);
    box-shadow: 0 0 0 3px rgba(147, 51, 234, 0.28);
  }
</style>
