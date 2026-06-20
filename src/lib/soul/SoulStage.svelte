<script>
  // ===================================================================
  // SoulStage — the alive-mode overlay. Sits on top of the mascot stage.
  // ===================================================================
  //
  // Self-contained so +page.svelte stays nearly untouched: this owns the
  // "bring it to life" toggle, the speech bubble, a vitals/learned readout,
  // and the OpenRouter key field. The brain (soul.js) drives iconState, which
  // recolours/re-behaves the SAME <Mascot> the editor already renders. The
  // parent just forwards poke/feed events to us.

  import { onDestroy } from "svelte";
  import {
    alive,
    moodStore,
    speechStore,
    keyConnected,
    toggleLife,
    sleep,
    tellSoul,
    soulSettings,
    forgetEverything,
  } from "./soul.js";
  import { memory } from "./memory.js";
  import { senseVector } from "./senses.js";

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

  // —— speech bubble: show the latest line, auto-clear after a beat ——
  let bubble = null;
  let bubbleTimer;
  $: if ($speechStore) {
    bubble = $speechStore.text;
    clearTimeout(bubbleTimer);
    bubbleTimer = setTimeout(() => (bubble = null), 4200);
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
    clearTimeout(bubbleTimer);
    sleep();
  });
</script>

<!-- speech bubble — floats above the mascot when it speaks -->
{#if $alive && bubble}
  {#key $speechStore?.id}
    <div class="bubble" role="status">{bubble}</div>
  {/key}
{/if}

<!-- the toggle + (when alive) the mood tag -->
<div class="soul-bar">
  <button
    type="button"
    class="life-toggle"
    class:on={$alive}
    on:click={toggleLife}
    aria-pressed={$alive}
  >
    {$alive ? "😴 Put to sleep" : "✨ Bring it to life"}
  </button>

  {#if $alive && $moodStore}
    <span class="mood-tag">// {$moodStore.name}</span>
    <button
      type="button"
      class="brain-toggle"
      class:active={showBrain}
      on:click={() => (showBrain = !showBrain)}
      aria-label="brain settings"
    >
      🧠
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
      autocomplete="off"
    />
    <button type="button" class="say-btn" on:click={sendTalk}>say</button>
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

    <button type="button" class="wipe" on:click={wipe}>forget everything</button>
  </div>
{/if}

<style>
  /* speech bubble — pastel-punk, chunky border, hard shadow */
  .bubble {
    position: absolute;
    left: 50%;
    top: 4%;
    transform: translateX(-50%);
    max-width: 80%;
    padding: 0.5rem 0.9rem;
    background: #fffaef;
    color: #1a1410;
    border: 3px solid #1a1410;
    border-radius: 14px;
    box-shadow: 3px 3px 0 rgba(26, 20, 16, 0.85);
    font-size: 0.95rem;
    font-weight: 600;
    text-align: center;
    z-index: 6;
    animation: bubble-pop 0.22s cubic-bezier(0.34, 1.56, 0.64, 1);
    pointer-events: none;
  }
  .bubble::after {
    content: "";
    position: absolute;
    left: 50%;
    bottom: -10px;
    transform: translateX(-50%);
    border: 7px solid transparent;
    border-top-color: #1a1410;
  }
  @keyframes bubble-pop {
    from {
      opacity: 0;
      transform: translateX(-50%) scale(0.8);
    }
    to {
      opacity: 1;
      transform: translateX(-50%) scale(1);
    }
  }

  .soul-bar {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.6rem;
    margin-top: 0.4rem;
    flex-wrap: wrap;
  }

  .life-toggle {
    padding: 0.5rem 1rem;
    font-size: 0.95rem;
    font-weight: 700;
    color: #1a1410;
    background: #fffaef;
    border: 3px solid #1a1410;
    border-radius: 999px;
    box-shadow: 2px 2px 0 rgba(26, 20, 16, 0.85);
    cursor: pointer;
    transition:
      transform 0.12s ease,
      box-shadow 0.12s ease,
      background 0.2s ease;
  }
  .life-toggle:hover {
    transform: translate(-1px, -1px);
    box-shadow: 3px 3px 0 rgba(26, 20, 16, 0.85);
  }
  .life-toggle:active {
    transform: translate(1px, 1px);
    box-shadow: 1px 1px 0 rgba(26, 20, 16, 0.85);
  }
  .life-toggle.on {
    background: #ffe9a8;
  }

  .mood-tag {
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
    font-size: 0.85rem;
    color: #6b5e52;
    letter-spacing: 0.02em;
  }

  .talk {
    display: flex;
    gap: 0.4rem;
    justify-content: center;
    margin-top: 0.5rem;
  }
  .talk input {
    flex: 0 1 260px;
    padding: 0.45rem 0.7rem;
    border: 3px solid #1a1410;
    border-radius: 999px;
    font-size: 0.85rem;
    background: #fffaef;
    color: #1a1410;
  }
  .talk input:focus {
    outline: none;
    box-shadow: 2px 2px 0 rgba(26, 20, 16, 0.85);
  }
  .say-btn {
    padding: 0.45rem 0.9rem;
    font-weight: 700;
    color: #1a1410;
    background: #ffe9a8;
    border: 3px solid #1a1410;
    border-radius: 999px;
    box-shadow: 2px 2px 0 rgba(26, 20, 16, 0.85);
    cursor: pointer;
  }
  .say-btn:active {
    transform: translate(1px, 1px);
    box-shadow: 1px 1px 0 rgba(26, 20, 16, 0.85);
  }

  .brain-toggle {
    padding: 0.3rem 0.5rem;
    font-size: 1rem;
    line-height: 1;
    background: transparent;
    border: 2px solid transparent;
    border-radius: 10px;
    cursor: pointer;
    opacity: 0.6;
    transition: opacity 0.15s ease;
  }
  .brain-toggle:hover,
  .brain-toggle.active {
    opacity: 1;
    border-color: #1a1410;
  }

  .brain-panel {
    margin: 0.6rem auto 0;
    max-width: 320px;
    padding: 0.75rem 0.9rem;
    background: #fffaef;
    border: 3px solid #1a1410;
    border-radius: 14px;
    box-shadow: 3px 3px 0 rgba(26, 20, 16, 0.85);
    font-size: 0.82rem;
    color: #1a1410;
  }

  .key-state {
    font-family: ui-monospace, monospace;
    font-size: 0.78rem;
    margin-bottom: 0.5rem;
    color: #6b5e52;
  }

  .vitals {
    display: grid;
    gap: 0.25rem;
    margin-bottom: 0.6rem;
  }
  .vrow {
    display: grid;
    grid-template-columns: 4.2rem 1fr;
    align-items: center;
    gap: 0.5rem;
  }
  .vlbl {
    font-size: 0.75rem;
    color: #6b5e52;
  }
  .vmeter {
    height: 7px;
    background: rgba(26, 20, 16, 0.12);
    border-radius: 999px;
    overflow: hidden;
  }
  .vmeter i {
    display: block;
    height: 100%;
    background: var(--accent, #c98bff);
    border-radius: 999px;
    transition: width 0.6s ease;
  }

  .learned {
    border-top: 2px dashed rgba(26, 20, 16, 0.2);
    padding-top: 0.5rem;
    margin-bottom: 0.6rem;
    display: grid;
    gap: 0.2rem;
  }
  .lrow {
    font-size: 0.76rem;
    color: #4a4038;
  }
  .lrow b {
    color: #1a1410;
  }

  .field {
    display: grid;
    gap: 0.2rem;
    margin-bottom: 0.45rem;
  }
  .field label {
    font-size: 0.72rem;
    color: #6b5e52;
  }
  .field input {
    padding: 0.35rem 0.5rem;
    border: 2px solid #1a1410;
    border-radius: 8px;
    font-size: 0.8rem;
    background: #fff;
    color: #1a1410;
  }

  .wipe {
    margin-top: 0.2rem;
    padding: 0.35rem 0.6rem;
    font-size: 0.72rem;
    color: #6b5e52;
    background: transparent;
    border: 2px solid rgba(26, 20, 16, 0.3);
    border-radius: 8px;
    cursor: pointer;
  }
  .wipe:hover {
    color: #1a1410;
    border-color: #1a1410;
  }

  @media (prefers-reduced-motion: reduce) {
    .bubble {
      animation: none;
    }
  }
</style>
