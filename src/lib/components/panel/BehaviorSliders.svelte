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
  import {
    DEFAULT_BEHAVIOR,
    BEHAVIOR_PROFILES,
  } from "$lib/components/mascot";

  export let behavior = { ...DEFAULT_BEHAVIOR };

  const dispatch = createEventDispatcher();

  const MIN = 0.5;
  const MAX = 1.6;
  const STEP = 0.05;

  // Slider descriptors. `invert: true` means the displayed slider runs opposite
  // to the stored multiplier (so dragging right always = "more of the fun thing").
  const SLIDERS = [
    {
      key: "blinkGap",
      label: "Blink frequency",
      hint: "right = blinks more often",
      invert: true,
    },
    {
      key: "blinkSpeed",
      label: "Blink snappiness",
      hint: "right = quicker, snappier lids",
      invert: true,
    },
    {
      key: "doubleBlinkChance",
      label: "Playful double-blinks",
      hint: "right = more cheeky double-blinks",
      invert: false,
    },
    {
      key: "wobbleSpeed",
      label: "Wobble liveliness",
      hint: "right = quicker, bouncier wobble",
      invert: true,
    },
    {
      key: "eyeTracking",
      label: "Eye-follow intensity",
      hint: "right = eyes track the cursor more",
      invert: false,
    },
    {
      key: "gradientMotion",
      label: "Colour shimmer",
      hint: "right = livelier colour shift",
      invert: true,
    },
  ];

  const PRESETS = [
    { key: "ghost", label: "Ghost", emoji: "👻" },
    { key: "gravestone", label: "Gravestone", emoji: "🪦" },
    { key: "toiletroll", label: "Toilet roll", emoji: "🧻" },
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

  function loadPreset(name) {
    const profile = BEHAVIOR_PROFILES[name];
    if (!profile) return;
    behavior = { ...DEFAULT_BEHAVIOR, ...profile };
    dispatch("change", behavior);
  }

  function setMood(value) {
    behavior = { ...behavior, mood: value };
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

  <!-- Presets -->
  <div class="presets" role="group" aria-label="Behavior presets">
    {#each PRESETS as p (p.key)}
      <button
        type="button"
        class="preset"
        on:click={() => loadPreset(p.key)}
        title={`Load the ${p.label} feel`}
      >
        <span class="preset-emoji" aria-hidden="true">{p.emoji}</span>
        {p.label}
      </button>
    {/each}
  </div>

  <!-- Sliders -->
  <div class="rows">
    {#each SLIDERS as s (s.key)}
      <label class="row">
        <span class="row-top">
          <span class="row-label">{s.label}</span>
          <span class="row-hint">{s.hint}</span>
        </span>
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

  <!-- Mood tag -->
  <label class="mood">
    <span class="row-label">Mood</span>
    <input
      type="text"
      class="mood-input"
      placeholder="default"
      value={behavior.mood ?? "default"}
      on:input={(e) => setMood(e.currentTarget.value)}
      aria-label="Mood tag"
    />
  </label>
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

  /* Preset cards: mini neo-toybrut tiles — tactile spring magnify */
  .presets {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--sp-2);           /* 8px */
  }
  .preset {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--sp-1);           /* 4px */
    border-radius: var(--radius-lg);   /* 16px */
    border: var(--border-chip) solid rgba(147, 51, 234, 0.18);
    background: rgba(255, 255, 255, 0.68);
    min-height: 52px;
    padding: var(--sp-2);
    font-size: 0.73rem;
    font-weight: 700;
    color: var(--color-ink);
    cursor: pointer;
    /* Spring tactile: lift + scale on hover */
    transition:
      transform 170ms var(--ease-bounce),
      border-color 140ms ease,
      background 140ms ease,
      box-shadow 170ms var(--ease-bounce);
  }
  .preset:hover {
    transform: translateY(-4px) scale(1.06);
    border-color: rgba(147, 51, 234, 0.5);
    background: rgba(255, 255, 255, 0.98);
    box-shadow:
      var(--shadow-preset-hover),
      0 8px 20px rgba(147, 51, 234, 0.12);
  }
  /* The emoji pops up with the card — whimsy via transform-origin */
  .preset:hover .preset-emoji {
    transform: scale(1.2) translateY(-2px);
  }
  .preset:active {
    transform: scale(0.94) translateY(1px);
    box-shadow: none;
    transition:
      transform 70ms var(--ease-spring),
      box-shadow 70ms ease;
  }
  .preset:focus-visible {
    box-shadow: 0 0 0 3px rgba(147, 51, 234, 0.32);
  }
  .preset-emoji {
    font-size: 1.3rem;
    line-height: 1;
    display: inline-block;
    transition: transform 170ms var(--ease-bounce);
  }

  @media (prefers-reduced-motion: reduce) {
    .preset, .preset-emoji { transition: background 140ms ease, border-color 140ms ease; }
    .preset:hover  { transform: none; }
    .preset:active { transform: none; }
    .preset:hover .preset-emoji { transform: none; }
  }

  /* Slider rows */
  .rows {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);           /* 12px */
  }
  .row {
    display: flex;
    flex-direction: column;
    gap: var(--sp-1);           /* 4px */
  }
  .row-top {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .row-label {
    font-size: var(--text-body);
    font-weight: 700;
    color: var(--color-ink);
    line-height: 1.3;
  }
  .row-hint {
    font-size: var(--text-hint);
    color: var(--color-ink-ghost);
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

  /* Mood text input */
  .mood {
    display: flex;
    flex-direction: column;
    gap: var(--sp-1);           /* 4px */
  }
  .mood-input {
    border-radius: var(--radius-lg);   /* 16px — consistent with rest */
    border: var(--border-chip) solid rgba(147, 51, 234, 0.2);
    background: rgba(255, 255, 255, 0.75);
    padding: var(--sp-2) var(--sp-3); /* 8px 12px */
    font-size: var(--text-body);
    font-weight: var(--fw-body);
    color: var(--color-ink);
    font-family: inherit;
    transition: border-color var(--t-base), box-shadow var(--t-base);
  }
  .mood-input::placeholder {
    color: var(--color-ink-ghost);
  }
  .mood-input:hover {
    border-color: rgba(147, 51, 234, 0.35);
  }
  .mood-input:focus {
    outline: none;
    border-color: var(--color-purple);
    box-shadow: 0 0 0 3px rgba(147, 51, 234, 0.18);
  }
</style>
