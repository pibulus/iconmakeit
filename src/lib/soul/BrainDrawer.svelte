<script>
  // ===================================================================
  // BrainDrawer — shared vitals / soul card / recent speech / senses.
  // Used by both Studio (SoulStage) and /pet/[id] so they stay in sync.
  // ===================================================================
  import {
    alive,
    moodStore,
    keyConnected,
    soulSettings,
    forgetEverything,
  } from "./soul.js";
  import { brainSource, recentSpeech } from "./voice.js";
  import { memory } from "./memory.js";
  import { senseVector } from "./senses.js";
  import { senseReadout } from "./worldSense.js";
  import { getStatSheet } from "./statSheet.js";
  import { dailyFascination } from "./fascination.js";
  import { recentMoments } from "./diary.js";

  let apiKey = soulSettings.getKey();
  let model = soulSettings.getModel();

  $: sourceLabel =
    $brainSource === "server"
      ? "● live brain (free cloud)"
      : $brainSource === "byok"
        ? "● live brain (openrouter key)"
        : $brainSource === "nano"
          ? "● pocket brain (built-in offline)"
          : $keyConnected
            ? "● connected"
            : "○ kaomoji mode (offline)";

  $: learned = $alive ? readLearned($moodStore) : null;
  function readLearned(mood) {
    if (!mood) return null;
    const s = senseVector();
    const top = memory.topTendKeys(2);
    const v = memory.valence(s);
    const feel =
      v > 0.25
        ? "at ease · likes " + memory.feltKey(s, 1)
        : v < -0.25
          ? "wary · fears " + memory.feltKey(s, -1)
          : "neutral";
    return {
      when: top.length ? top.join(" + ") : "learning…",
      feel,
      exp: Math.round((mood.exp || 0) * 100),
    };
  }

  function saveKey() {
    soulSettings.setKey(apiKey);
  }

  function saveModel() {
    soulSettings.setModel(model);
    model = soulSettings.getModel();
  }

  function wipe() {
    forgetEverything();
  }
</script>

{#if $alive}
  {@const sheet = getStatSheet()}
  {@const fasc = dailyFascination()}
  {@const moments = recentMoments(3)}
  <div class="brain-panel">
    <div class="key-state">{sourceLabel}</div>

    {#if $moodStore}
      <div class="vitals">
        {#each [["hunger", $moodStore.hunger], ["stim", Math.min(1, $moodStore.stim)], ["energy", $moodStore.energy], ["warmth", $moodStore.warmth], ["glitch", $moodStore.glitch], ["love", $moodStore.love]] as [label, v] (label)}
          <div class="vrow">
            <span class="vlbl">{label}</span>
            <span class="vmeter">
              <i style="width:{Math.round(Math.max(0, Math.min(1, v)) * 100)}%"
              ></i>
            </span>
          </div>
        {/each}
      </div>
    {/if}

    {#if learned}
      <div class="section">
        <div class="lrow">expects you <b>{learned.exp}%</b></div>
        <div class="lrow">visits when: <b>{learned.when}</b></div>
        <div class="lrow">feels here &amp; now: <b>{learned.feel}</b></div>
      </div>
    {/if}

    <div class="section">
      <div class="senses-head">who they are</div>
      <div class="lrow">life obsession: <b>{sheet.interest}</b></div>
      <div class="lrow">today's fascination: <b>{fasc.item}</b></div>
      {#if sheet.tastes}
        <div class="lrow">
          favourite colour: <b>{sheet.tastes.favColour}</b>
        </div>
        <div class="lrow">favourite food: <b>{sheet.tastes.favFood}</b></div>
        <div class="lrow">scared of: <b>{sheet.tastes.smallFear}</b></div>
        <div class="lrow">lucky number: <b>{sheet.tastes.luckyNumber}</b></div>
      {/if}
    </div>

    {#if $recentSpeech.length}
      <div class="section">
        <div class="senses-head">recent chatter</div>
        {#each $recentSpeech.slice(0, 5) as item (item.at + item.text)}
          <div class="speech-row">“{item.text}”</div>
        {/each}
      </div>
    {/if}

    {#if moments.length}
      <div class="section">
        <div class="senses-head">moments kept</div>
        {#each moments as m (m.text)}
          <div class="lrow">{m.when}: <b>{m.text}</b></div>
        {/each}
      </div>
    {/if}

    <div class="section">
      <div class="senses-head">what they sense</div>
      {#each senseReadout() as row (row.label)}
        <div class="lrow">{row.label}: <b>{row.value}</b></div>
      {/each}
    </div>

    <details class="byok-fold">
      <summary>custom openrouter key (optional)</summary>
      <div class="byok-fields">
        <div class="field">
          <label for="soul-key">openrouter api key</label>
          <input
            id="soul-key"
            type="password"
            bind:value={apiKey}
            on:change={saveKey}
            placeholder="sk-or-..."
            autocomplete="off"
          />
        </div>
        <div class="field">
          <label for="soul-model">model</label>
          <input
            id="soul-model"
            bind:value={model}
            on:change={saveModel}
            placeholder="google/gemini-2.5-flash-lite"
          />
        </div>
      </div>
    </details>

    <button type="button" class="btn btn-ghost btn-sm wipe" on:click={wipe}>
      forget everything
    </button>
  </div>
{/if}

<style>
  .brain-panel {
    margin: var(--sp-3) auto 0;
    width: min(360px, 100%);
    box-sizing: border-box;
    padding: var(--sp-3) var(--sp-4);
    background: var(--color-cream);
    border: var(--border-chip) solid var(--color-ink);
    border-radius: var(--radius-lg);
    box-shadow: 0 3px 0 0 var(--color-ink);
    font-size: 0.82rem;
    color: var(--color-ink);
    text-align: left;
  }

  .key-state {
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
    font-size: 0.76rem;
    margin-bottom: var(--sp-2);
    color: var(--color-ink-muted);
  }

  .vitals {
    display: grid;
    gap: var(--sp-1);
    margin-bottom: var(--sp-3);
  }

  .vrow {
    display: grid;
    grid-template-columns: 4.2rem 1fr;
    align-items: center;
    gap: var(--sp-2);
  }

  .vlbl {
    font-size: 0.75rem;
    color: var(--color-ink-muted);
  }

  .vmeter {
    height: 7px;
    background: var(--color-purple-soft);
    border-radius: var(--radius-full);
    overflow: hidden;
  }

  .vmeter i {
    display: block;
    height: 100%;
    background: linear-gradient(90deg, var(--color-purple), var(--color-pink));
    border-radius: var(--radius-full);
    transition: width 0.6s ease;
  }

  .section {
    border-top: 2px dashed var(--color-purple-soft);
    padding-top: var(--sp-2);
    margin-bottom: var(--sp-3);
    display: grid;
    gap: 0.22rem;
  }

  .senses-head {
    font-size: 0.68rem;
    font-weight: var(--fw-label);
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--color-ink-faint);
    margin-bottom: 0.1rem;
  }

  .lrow {
    font-size: 0.76rem;
    color: var(--color-ink-muted);
    line-height: 1.35;
  }

  .lrow b {
    color: var(--color-ink);
  }

  .speech-row {
    font-size: 0.76rem;
    color: var(--color-ink);
    background: var(--color-white-solid);
    border-radius: var(--radius-sm);
    padding: 4px 8px;
    border: 1px solid var(--color-purple-soft);
    line-height: 1.35;
  }

  .byok-fold {
    border-top: 2px dashed var(--color-purple-soft);
    padding-top: var(--sp-2);
    margin-bottom: var(--sp-2);
  }

  .byok-fold summary {
    font-size: 0.74rem;
    font-weight: var(--fw-body);
    color: var(--color-ink-muted);
    cursor: pointer;
    user-select: none;
  }

  .byok-fields {
    margin-top: var(--sp-2);
  }

  .field {
    display: grid;
    gap: 0.2rem;
    margin-bottom: var(--sp-2);
  }

  .field label {
    font-size: 0.72rem;
    color: var(--color-ink-muted);
  }

  .field input {
    padding: var(--sp-1) var(--sp-2);
    border: 2px solid var(--color-ink-ghost);
    border-radius: var(--radius-sm);
    font-size: 0.8rem;
    background: var(--color-white);
    color: var(--color-ink);
  }

  .field input:focus-visible,
  .field input:focus {
    outline: none;
    border-color: var(--color-purple);
    box-shadow: 0 0 0 3px rgba(124, 92, 219, 0.28);
  }

  .wipe {
    margin-top: var(--sp-1);
  }
</style>
