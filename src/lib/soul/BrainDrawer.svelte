<script>
  // ===================================================================
  // BrainDrawer — Spirit Almanac: vitals, tastes, chatter, receipt stub.
  // Used by both Studio (SoulStage) and /pet/[id] so they stay in sync.
  // ===================================================================
  import { onDestroy } from "svelte";
  import { browser } from "$app/environment";
  import {
    alive,
    moodStore,
    keyConnected,
    soulSettings,
    forgetEverything,
    soulRevision,
    blushColour,
    petNameStore,
  } from "./soul.js";
  import { brainSource, recentSpeech } from "./voice.js";
  import { memory } from "./memory.js";
  import { senseVector } from "./senses.js";
  import { senseReadout, worldStore } from "./worldSense.js";
  import { getStatSheet } from "./statSheet.js";
  import { dailyFascination } from "./fascination.js";
  import { recentMoments } from "./diary.js";
  import { hexForFavColour } from "./snacks.js";

  const VITAL_COLOURS = {
    hunger: "#bc5215",
    stim: "#ad8301",
    energy: "#66800b",
    warmth: "#ce5d97",
    glitch: "#24837b",
    love: "#7c5cdb",
  };

  let apiKey = soulSettings.getKey();
  let model = soulSettings.getModel();

  let secretTapCount = 0;
  let secretTapTimer = null;
  let showApothecary =
    browser && new URLSearchParams(location.search).has("apothecary");

  function onStatusTap() {
    secretTapCount++;
    clearTimeout(secretTapTimer);
    if (secretTapCount >= 3) {
      secretTapCount = 0;
      showApothecary = !showApothecary;
    } else {
      secretTapTimer = setTimeout(() => {
        secretTapCount = 0;
      }, 900);
    }
  }

  onDestroy(() => {
    clearTimeout(secretTapTimer);
  });

  $: sourceLabel =
    $brainSource === "server"
      ? "● spirit awake"
      : $brainSource === "byok"
        ? "● candlelit"
        : $brainSource === "nano"
          ? "● pocket ember"
          : $keyConnected
            ? "● awake"
            : "○ daydreaming";

  $: learned = $alive ? readLearned($moodStore, $soulRevision) : null;
  $: sheet = $alive && $soulRevision >= 0 ? getStatSheet() : null;
  $: fasc = $alive && $soulRevision >= 0 ? dailyFascination() : null;
  $: moments = $alive && $soulRevision >= 0 ? recentMoments(3) : [];
  $: senses = $alive && $soulRevision >= 0 && $worldStore ? senseReadout() : [];
  $: favHex = sheet?.tastes ? hexForFavColour(sheet.tastes.favColour) : "#7c5cdb";
  $: receiptName = ($petNameStore || "LITTLE GUY").toUpperCase();
  $: receiptNum = String(sheet?.tastes?.luckyNumber ?? 7).padStart(4, "0");

  function readLearned(mood) {
    if (!mood) return null;
    const s = senseVector();
    const top = memory.topTendKeys(2);
    const v = memory.valence(s);
    const feel =
      v > 0.25
        ? "at ease · fond of " + memory.feltKey(s, 1)
        : v < -0.25
          ? "wary · shy of " + memory.feltKey(s, -1)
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
    apiKey = "";
    model = soulSettings.getModel();
  }
</script>

{#if $alive && sheet}
  <div class="brain-panel">
    <button
      type="button"
      class="key-state"
      on:click={onStatusTap}
      title="Spirit Almanac"
    >
      {sourceLabel}
    </button>

    {#if $moodStore}
      <div class="vitals">
        {#each [["hunger", $moodStore.hunger], ["stim", Math.min(1, $moodStore.stim)], ["energy", $moodStore.energy], ["warmth", $moodStore.warmth], ["glitch", $moodStore.glitch], ["love", $moodStore.love]] as [label, v] (label)}
          <div class="vrow">
            <span class="vlbl">{label}</span>
            <span class="vmeter">
              <i
                style="width:{Math.round(Math.max(0, Math.min(1, v)) * 100)}%;background:{VITAL_COLOURS[label] || 'var(--color-purple)'}"
              ></i>
            </span>
          </div>
        {/each}
      </div>
    {/if}

    {#if learned}
      <div class="section">
        <div class="lrow">listening for footsteps: <b>{learned.exp}%</b></div>
        <div class="lrow">visits when: <b>{learned.when}</b></div>
        <div class="lrow">feels here &amp; now: <b>{learned.feel}</b></div>
      </div>
    {/if}

    <div class="section">
      <div class="senses-head">spirit almanac</div>
      <div class="lrow">life obsession: <b>{sheet.interest}</b></div>
      {#if fasc}
        <div class="lrow">today's fascination: <b>{fasc.item}</b></div>
      {/if}
      {#if sheet.tastes}
        <div class="lrow swatch-row">
          <span>
            favourite colour: <b>{sheet.tastes.favColour}</b>
          </span>
          <button
            type="button"
            class="swatch-btn"
            style="background:{favHex}"
            title="Blush with favourite colour"
            aria-label="Blush with favourite colour"
            on:click={() => blushColour(favHex)}
          ></button>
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

    {#if senses.length}
      <div class="section">
        <div class="senses-head">omens in the room</div>
        {#each senses as row (row.label)}
          <div class="lrow">{row.label}: <b>{row.value}</b></div>
        {/each}
      </div>
    {/if}

    <div class="receipt" aria-label="Pocket spirit receipt">
      <div>================================</div>
      <div>{receiptName} // NO. {receiptNum}</div>
      <div>LIVES ON: {String(sheet.interest || "").toUpperCase()}</div>
      {#if sheet.tastes}
        <div>FEARS: {String(sheet.tastes.smallFear || "").toUpperCase()}</div>
      {/if}
      <div>THANK YOU, COME AGAIN</div>
    </div>

    {#if showApothecary}
      <details class="byok-fold" open>
        <summary>custom spark token (optional)</summary>
        <div class="byok-fields">
          <div class="field">
            <label for="soul-key">custom spark key</label>
            <input
              id="soul-key"
              type="password"
              bind:value={apiKey}
              on:change={saveKey}
              placeholder="paste spark token…"
              autocomplete="off"
            />
          </div>
          <div class="field">
            <label for="soul-model">voice slug</label>
            <input
              id="soul-model"
              bind:value={model}
              on:change={saveModel}
              placeholder="voice slug"
            />
          </div>
        </div>
      </details>
    {/if}

    <button type="button" class="btn btn-ghost btn-sm wipe" on:click={wipe}>
      release to the ether
    </button>
  </div>
{/if}

<style>
  .brain-panel {
    margin: var(--sp-3) auto 0;
    width: min(400px, 100%);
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
    appearance: none;
    background: none;
    border: 0;
    padding: 4px 0;
    min-height: 44px;
    display: flex;
    align-items: center;
    cursor: pointer;
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
    font-size: 0.78rem;
    margin-bottom: var(--sp-2);
    color: var(--color-ink-muted);
    text-align: left;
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
    height: 8px;
    background: var(--color-lavender-pale);
    border: 1px solid rgba(43, 36, 64, 0.16);
    border-radius: var(--radius-full);
    overflow: hidden;
  }

  .vmeter i {
    display: block;
    height: 100%;
    border-radius: var(--radius-full);
    transition: width 0.6s ease;
  }

  .section {
    border-top: 2px dashed rgba(43, 36, 64, 0.18);
    padding-top: var(--sp-2);
    margin-bottom: var(--sp-3);
    display: grid;
    gap: 0.24rem;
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
    font-size: 0.78rem;
    color: var(--color-ink-muted);
    line-height: 1.38;
  }

  .lrow b {
    color: var(--color-ink);
  }

  .swatch-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--sp-2);
  }

  .swatch-btn {
    flex-shrink: 0;
    width: 44px;
    height: 44px;
    border-radius: var(--radius-full);
    border: 2px solid var(--color-ink);
    box-shadow: 0 2px 0 0 var(--color-ink);
    cursor: pointer;
    transition: transform var(--t-fast);
  }

  .swatch-btn:hover {
    transform: translateY(-1px) scale(1.06);
  }

  .swatch-btn:active {
    transform: translateY(1px) scale(0.96);
  }

  .speech-row {
    font-size: 0.78rem;
    color: var(--color-ink);
    background: var(--color-white);
    border-radius: var(--radius-sm);
    padding: 5px 8px;
    border: 1.5px solid rgba(43, 36, 64, 0.18);
    line-height: 1.35;
  }

  .receipt {
    border-top: 2px dashed rgba(43, 36, 64, 0.24);
    padding-top: var(--sp-2);
    margin-bottom: var(--sp-3);
    font-family: ui-monospace, "SF Mono", Menlo, monospace;
    font-size: 0.7rem;
    line-height: 1.45;
    color: var(--color-ink-muted);
    letter-spacing: 0.02em;
    word-break: break-word;
  }

  .byok-fold {
    border-top: 2px dashed rgba(43, 36, 64, 0.18);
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
    font-size: 0.74rem;
    color: var(--color-ink-muted);
  }

  .field input {
    min-height: 44px;
    padding: var(--sp-1) var(--sp-2);
    border: 2px solid var(--color-ink-ghost);
    border-radius: var(--radius-sm);
    font-size: 1rem;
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
    min-height: 44px;
  }
</style>
