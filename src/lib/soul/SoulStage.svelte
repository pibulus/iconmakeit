<script>
  // ===================================================================
  // SoulStage — the alive-mode CONTROLS. Sits BELOW the mascot stage.
  // ===================================================================
  import { onDestroy } from "svelte";
  import {
    alive,
    moodStore,
    toggleLife,
    sleep,
    tellSoul,
    zapChaos,
  } from "./soul.js";
  import { soundEnabled, toggleSound } from "$lib/soundService.js";
  import BrainDrawer from "./BrainDrawer.svelte";

  let showBrain = false;
  let utterance = "";

  function sendTalk() {
    const t = utterance.trim();
    if (!t) return;
    utterance = "";
    tellSoul(t);
  }

  onDestroy(() => {
    sleep();
  });
</script>

<!-- one control row: life toggle + slotted studio buttons + mood/sound -->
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
      <span aria-hidden="true">✨</span> Bring to life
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
      title="Peek inside their head"
    >
      <span aria-hidden="true">🧠</span>
      {$moodStore.name}
    </button>
    <button
      type="button"
      class="btn btn-ghost btn-sm"
      on:click={zapChaos}
      title="Trigger a goblin obsession spiral"
    >
      Zap chaos
    </button>
  {/if}

  <button
    type="button"
    class="btn btn-ghost btn-sm sound-chip"
    on:click={toggleSound}
    aria-pressed={$soundEnabled}
    aria-label={$soundEnabled ? "Mute sounds" : "Enable sounds"}
    title={$soundEnabled ? "Sound on" : "Sound muted"}
  >
    {$soundEnabled ? "🔊" : "🔇"}
  </button>
</div>

<!-- talk to them — only while alive -->
{#if $alive}
  <div class="talk">
    <input
      bind:value={utterance}
      on:keydown={(e) => e.key === "Enter" && sendTalk()}
      placeholder="say something…"
      aria-label="Say something to your creature"
      autocomplete="off"
    />
    <button type="button" class="btn btn-magic say-btn" on:click={sendTalk}>
      say
    </button>
  </div>
{/if}

{#if $alive && showBrain}
  <BrainDrawer />
{/if}

<style>
  .soul-bar {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: var(--sp-2);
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

  .sound-chip {
    min-width: 40px;
    padding: 0 var(--sp-2);
  }

  .talk {
    display: flex;
    gap: var(--sp-2);
    justify-content: center;
    width: min(360px, 100%);
    margin-top: var(--sp-3);
  }

  .talk input {
    flex: 1 1 220px;
    min-width: 0;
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
</style>
