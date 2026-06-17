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
    gap: 0.85rem;
  }
  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  .section-label {
    font-size: 0.7rem;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: #9b8fae;
  }
  .reset {
    font-size: 0.68rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: #b3a6c4;
    background: none;
    border: none;
    cursor: pointer;
    padding: 0.1rem 0.3rem;
    border-radius: 6px;
  }
  .reset:hover {
    color: #9333ea;
    background: rgba(147, 51, 234, 0.08);
  }

  .presets {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 0.4rem;
  }
  .preset {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.15rem;
    border-radius: 16px;
    border: 2px solid rgba(0, 0, 0, 0.1);
    background: rgba(255, 255, 255, 0.6);
    padding: 0.5rem 0.4rem;
    font-size: 0.72rem;
    font-weight: 700;
    color: #2a2233;
    cursor: pointer;
    transition:
      transform 0.1s ease,
      border-color 0.15s ease,
      box-shadow 0.15s ease;
  }
  .preset:hover {
    transform: translateY(-1px);
    border-color: rgba(147, 51, 234, 0.4);
    box-shadow: 0 4px 0 0 rgba(147, 51, 234, 0.15);
  }
  .preset:active {
    transform: translateY(0);
  }
  .preset-emoji {
    font-size: 1.15rem;
    line-height: 1;
  }

  .rows {
    display: flex;
    flex-direction: column;
    gap: 0.7rem;
  }
  .row {
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
  }
  .row-top {
    display: flex;
    flex-direction: column;
    gap: 0.05rem;
  }
  .row-label {
    font-size: 0.82rem;
    font-weight: 700;
    color: #2a2233;
  }
  .row-hint {
    font-size: 0.68rem;
    color: #b0a4c0;
  }

  input[type="range"] {
    -webkit-appearance: none;
    appearance: none;
    width: 100%;
    height: 8px;
    border-radius: 999px;
    background: linear-gradient(90deg, #e9d8fd 0%, #fbcfe8 100%);
    border: 2px solid rgba(147, 51, 234, 0.18);
    cursor: pointer;
  }
  input[type="range"]::-webkit-slider-thumb {
    -webkit-appearance: none;
    appearance: none;
    width: 20px;
    height: 20px;
    border-radius: 50%;
    background: #9333ea;
    border: 3px solid #fff;
    box-shadow: 0 2px 5px rgba(147, 51, 234, 0.4);
    cursor: pointer;
  }
  input[type="range"]::-moz-range-thumb {
    width: 20px;
    height: 20px;
    border-radius: 50%;
    background: #9333ea;
    border: 3px solid #fff;
    box-shadow: 0 2px 5px rgba(147, 51, 234, 0.4);
    cursor: pointer;
  }
  input[type="range"]:focus-visible {
    outline: 3px solid rgba(147, 51, 234, 0.4);
    outline-offset: 3px;
  }

  .mood {
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
  }
  .mood-input {
    border-radius: 12px;
    border: 2px solid rgba(0, 0, 0, 0.12);
    background: rgba(255, 255, 255, 0.7);
    padding: 0.45rem 0.7rem;
    font-size: 0.85rem;
    font-weight: 600;
    color: #2a2233;
  }
  .mood-input:focus {
    outline: none;
    border-color: rgba(147, 51, 234, 0.5);
  }
</style>
