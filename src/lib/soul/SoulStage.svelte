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
    feedSnack,
  } from "./soul.js";
  import { soundEnabled, toggleSound } from "$lib/soundService.js";
  import { SNACKS, getDailySpecialSnack } from "./snacks.js";
  import { readWorld } from "./worldSense.js";
  import BrainDrawer from "./BrainDrawer.svelte";

  let showBrain = false;
  let showSnacks = false;
  let utterance = "";

  $: specialSnack = getDailySpecialSnack(readWorld());
  $: allSnacks = [specialSnack, ...SNACKS];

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

<!-- control rows: life toggle + slotted studio buttons + mood/sound/snack/zap -->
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
      on:click={() => {
        showBrain = !showBrain;
        if (showBrain) showSnacks = false;
      }}
      aria-pressed={showBrain}
      aria-label="Mood and almanac"
      title="Peek inside their head"
    >
      <span aria-hidden="true">🧠</span>
      {$moodStore.name}
    </button>
    <button
      type="button"
      class="btn btn-ghost btn-sm"
      class:active={showSnacks}
      on:click={() => {
        showSnacks = !showSnacks;
        if (showSnacks) showBrain = false;
      }}
      aria-pressed={showSnacks}
    >
      <span aria-hidden="true">🥟</span> Feed snack
    </button>
    <button
      type="button"
      class="btn btn-ghost btn-sm"
      on:click={zapChaos}
      title="Trigger a goblin obsession spiral"
    >
      <span aria-hidden="true">⚡</span> Zap chaos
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
      maxlength="240"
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

{#if $alive && showSnacks}
  <div class="snack-tray" role="group" aria-label="Snack tray">
    {#each allSnacks as snack (snack.id)}
      <button
        type="button"
        class="snack-chip"
        on:click={() => feedSnack(snack)}
      >
        <span
          class="snack-dot"
          style="background:{snack.hex}"
          aria-hidden="true"
        ></span>
        <span>{snack.special ? `★ ${snack.name}` : snack.name}</span>
      </button>
    {/each}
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

  .btn-ghost.active {
    border-color: var(--color-ink);
    color: var(--color-ink);
    background: var(--color-purple-mist);
  }

  .sound-chip {
    min-width: 44px;
    min-height: 44px;
    padding: 0 var(--sp-2);
  }

  .talk {
    display: flex;
    gap: var(--sp-2);
    justify-content: center;
    width: min(400px, 100%);
    margin-top: var(--sp-3);
  }

  .talk input {
    flex: 1 1 220px;
    min-width: 0;
    min-height: 44px;
    padding: 0 var(--sp-4);
    border: var(--border-chip) solid var(--color-ink);
    border-radius: var(--radius-full);
    font-size: 1rem;
    font-weight: var(--fw-body);
    background: var(--color-white);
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
    min-height: 44px;
    padding: 0 var(--sp-4);
  }

  .snack-tray {
    width: min(400px, 100%);
    box-sizing: border-box;
    margin-top: var(--sp-3);
    padding: var(--sp-3);
    background: var(--color-cream);
    border: var(--border-chip) solid var(--color-ink);
    border-radius: var(--radius-lg);
    box-shadow: 0 3px 0 0 var(--color-ink);
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-2);
    justify-content: center;
  }

  .snack-chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-height: 44px;
    padding: 6px 12px;
    border-radius: var(--radius-full);
    border: 2px solid var(--color-ink);
    background: var(--color-white);
    color: var(--color-ink);
    font-family: inherit;
    font-size: 0.78rem;
    font-weight: var(--fw-label);
    cursor: pointer;
    box-shadow: 0 2px 0 0 var(--color-ink);
    transition:
      transform var(--t-fast),
      box-shadow var(--t-fast);
  }

  .snack-chip:hover {
    transform: translateY(-1px);
    box-shadow: 0 3px 0 0 var(--color-ink);
  }

  .snack-chip:active {
    transform: translateY(1px);
    box-shadow: 0 1px 0 0 var(--color-ink);
  }

  .snack-dot {
    width: 11px;
    height: 11px;
    border-radius: 50%;
    border: 1.5px solid var(--color-ink);
    flex-shrink: 0;
  }
</style>
