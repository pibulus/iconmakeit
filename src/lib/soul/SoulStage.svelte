<script>
  // ===================================================================
  // SoulStage — the alive-mode CONTROLS. Sits BELOW the mascot stage.
  // ===================================================================
  //
  // Owns the "bring it to life" toggle, the talk row, and the brain panel
  // (vitals / learned / OpenRouter key). The speech bubble lives in
  // SoulBubble.svelte inside the stage. The page slots its own extra
  // buttons (Surprise me) into the same control row so everything shares
  // one line and one design language.

  import { onDestroy } from "svelte";
  import {
    alive,
    moodStore,
    keyConnected,
    toggleLife,
    sleep,
    tellSoul,
    soulSettings,
    forgetEverything,
  } from "./soul.js";
  import { memory } from "./memory.js";
  import { senseVector } from "./senses.js";
  import { senseReadout } from "./worldSense.js";
  import { getStatSheet } from "./statSheet.js";
  import { dailyFascination } from "./fascination.js";
  import { recentMoments } from "./diary.js";

  // The fx engine (bounce + floaters) is owned by soul.js — created on wake(),
  // destroyed on sleep() — so its life isn't tied to this component's mount
  // churn. This component is just the alive-mode UI surface.

  let showBrain = false;
  let apiKey = "";
  let model = "";
  let utterance = "";

  function sendTalk() {
    const t = utterance.trim();
    if (!t) return;
    utterance = "";
    tellSoul(t);
  }

  // hydrate the settings fields when the panel first opens
  $: if (showBrain && !apiKey && !model) {
    apiKey = soulSettings.getKey();
    model = soulSettings.getModel();
  }

  // —— learned readout (only meaningful while alive) ——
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

  onDestroy(() => {
    sleep();
  });
</script>

<!-- one control row: life toggle + the page's slotted buttons + mood/brain -->
<div class="soul-bar">
  <button
    type="button"
    class="btn btn-magic"
    on:click={toggleLife}
    aria-pressed={$alive}
  >
    {#if $alive}
      <span aria-hidden="true">😴</span> Put to sleep
    {:else}
      <span aria-hidden="true">✨</span> Bring it to life
    {/if}
  </button>

  <slot />

  {#if $alive && $moodStore}
    <button
      type="button"
      class="btn btn-ghost btn-sm mood-chip"
      class:active={showBrain}
      on:click={() => (showBrain = !showBrain)}
      aria-pressed={showBrain}
      aria-label="Mood and brain settings"
      title="Peek inside his head"
    >
      <span aria-hidden="true">🧠</span> {$moodStore.name}
    </button>
  {/if}
</div>

<!-- talk to him — only while alive -->
{#if $alive}
  <div class="talk">
    <input
      bind:value={utterance}
      on:keydown={(e) => e.key === "Enter" && sendTalk()}
      placeholder="say something to him…"
      aria-label="Say something to him"
      autocomplete="off"
    />
    <button type="button" class="btn btn-magic say-btn" on:click={sendTalk}>
      say
    </button>
  </div>
{/if}

<!-- brain panel: vitals + what it learned + OpenRouter key -->
{#if $alive && showBrain}
  <div class="brain-panel">
    <div class="key-state">
      {$keyConnected
        ? "● connected — he can talk"
        : "○ offline (kaomoji only) — add a key below"}
    </div>

    {#if $moodStore}
      <div class="vitals">
        {#each [["hunger", $moodStore.hunger], ["stim", Math.min(1, $moodStore.stim)], ["energy", $moodStore.energy], ["warmth", $moodStore.warmth], ["glitch", $moodStore.glitch], ["love", $moodStore.love]] as [label, v]}
          <div class="vrow">
            <span class="vlbl">{label}</span>
            <span class="vmeter"><i style="width:{Math.round(Math.max(0, Math.min(1, v)) * 100)}%"></i></span>
          </div>
        {/each}
      </div>
    {/if}

    {#if learned}
      <div class="learned">
        <div class="lrow">expects you <b>{learned.exp}%</b></div>
        <div class="lrow">thinks you visit when: <b>{learned.when}</b></div>
        <div class="lrow">feels here &amp; now: <b>{learned.feel}</b></div>
      </div>
    {/if}

    <!-- the soul card — who he IS: rolled at birth, drifts slowly. The daily
         fascination re-rolls every morning (bootup dice energy). -->
    {#if showBrain}
      {@const sheet = getStatSheet()}
      {@const fasc = dailyFascination()}
      {@const moments = recentMoments(3)}
      <div class="soul-card">
        <div class="senses-head">who he is</div>
        <div class="lrow">life obsession: <b>{sheet.interest}</b></div>
        <div class="lrow">today's fascination 🎲: <b>{fasc.item}</b></div>
        {#if sheet.tastes}
          <div class="lrow">favourite colour: <b>{sheet.tastes.favColour}</b></div>
          <div class="lrow">favourite food: <b>{sheet.tastes.favFood}</b></div>
          <div class="lrow">scared of: <b>{sheet.tastes.smallFear}</b></div>
          <div class="lrow">lucky number: <b>{sheet.tastes.luckyNumber}</b></div>
        {/if}
        {#if moments.length}
          <div class="senses-head" style="margin-top: var(--sp-2)">moments he keeps</div>
          {#each moments as m}
            <div class="lrow">{m.when}: <b>{m.text}</b></div>
          {/each}
        {/if}
      </div>
    {/if}

    <!-- what he can sense — full transparency, nothing hidden. All coarse,
         keyless, permissionless; weather is city-level from your clock's
         timezone, never GPS. -->
    <div class="senses">
      <div class="senses-head">what he can sense</div>
      {#each senseReadout() as row (row.label)}
        <div class="lrow">{row.label}: <b>{row.value}</b></div>
      {/each}
    </div>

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
      <input id="soul-model" bind:value={model} on:change={saveModel} placeholder="anthropic/claude-sonnet-4.5" />
    </div>

    <button type="button" class="btn btn-ghost btn-sm wipe" on:click={wipe}>
      forget everything
    </button>
  </div>
{/if}

<style>
  .soul-bar {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: var(--sp-3);
    flex-wrap: wrap;
  }

  .mood-chip {
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
    text-transform: lowercase;
    letter-spacing: 0.02em;
  }
  .mood-chip.active {
    border-color: var(--color-ink);
    color: var(--color-ink);
    background: var(--color-purple-mist);
  }

  .talk {
    display: flex;
    gap: var(--sp-2);
    justify-content: center;
    margin-top: var(--sp-3);
  }
  .talk input {
    flex: 0 1 280px;
    min-height: 44px;
    padding: 0 var(--sp-4);
    border: var(--border-chip) solid var(--color-ink);
    border-radius: var(--radius-full);
    font-size: var(--text-body);
    font-weight: var(--fw-body);
    background: var(--color-white-solid);
    color: var(--color-ink);
  }
  .talk input::placeholder {
    color: var(--color-ink-faint);
  }
  .talk input:focus {
    outline: none;
    box-shadow: 0 0 0 3px rgba(124, 92, 219, 0.28);
  }
  .say-btn {
    padding: 0 var(--sp-4);
  }

  .brain-panel {
    margin: var(--sp-3) auto 0;
    max-width: 340px;
    padding: var(--sp-3) var(--sp-4);
    background: var(--color-white-solid);
    border: var(--border-chip) solid var(--color-ink);
    border-radius: var(--radius-lg);
    box-shadow: 0 3px 0 0 var(--color-ink);
    font-size: 0.82rem;
    color: var(--color-ink);
    text-align: left;
  }

  .key-state {
    font-family: ui-monospace, monospace;
    font-size: 0.78rem;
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

  .learned {
    border-top: 2px dashed var(--color-purple-soft);
    padding-top: var(--sp-2);
    margin-bottom: var(--sp-3);
    display: grid;
    gap: 0.2rem;
  }

  .senses,
  .soul-card {
    border-top: 2px dashed var(--color-purple-soft);
    padding-top: var(--sp-2);
    margin-bottom: var(--sp-3);
    display: grid;
    gap: 0.2rem;
  }
  .senses-head {
    font-size: 0.68rem;
    font-weight: var(--fw-label);
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--color-ink-faint);
  }
  .lrow {
    font-size: 0.76rem;
    color: var(--color-ink-muted);
  }
  .lrow b {
    color: var(--color-ink);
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
