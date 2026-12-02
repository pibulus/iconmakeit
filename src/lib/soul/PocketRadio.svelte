<script>
  // ===================================================================
  // PocketRadio — Raya-inspired Soft Neo Toybrut pill radio bar.
  // ===================================================================
  import { onDestroy } from "svelte";
  import {
    RADIO_CHANNELS,
    radioState,
    toggleRadio,
    cycleChannel,
    stopRadio,
  } from "./pocketRadio.js";

  export let onBeat = null;

  $: activeChannel =
    RADIO_CHANNELS.find((c) => c.id === $radioState.channelId) ||
    RADIO_CHANNELS[0];

  onDestroy(() => {
    stopRadio();
  });
</script>

<div class="radio-pill" role="region" aria-label="Pocket radio">
  <button
    type="button"
    class="btn btn-sm r-play"
    class:r-on={$radioState.playing}
    on:click={() => toggleRadio(onBeat)}
    aria-pressed={$radioState.playing}
    aria-label={$radioState.playing
      ? "Pause pocket radio"
      : "Play pocket radio"}
  >
    <span aria-hidden="true">{$radioState.playing ? "⏸" : "📻"}</span>
    <span>{$radioState.playing ? "On air" : "Radio"}</span>
  </button>

  <button
    type="button"
    class="btn btn-ghost btn-sm r-chan"
    on:click={() => cycleChannel(onBeat)}
    title="Switch station"
  >
    <span class="r-name">{activeChannel.shortLabel}</span>
    <span class="r-track">· {$radioState.nowPlaying}</span>
  </button>
</div>

<style>
  .radio-pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
    justify-content: center;
    padding: 4px;
    border-radius: var(--radius-full);
    background: var(--color-cream);
    border: 2px solid var(--color-ink);
    box-shadow: 0 3px 0 0 var(--color-ink);
  }

  .r-play,
  .r-chan {
    min-height: 44px;
  }

  .r-play.r-on {
    background: var(--color-butter);
  }

  .r-chan {
    max-width: min(260px, 68vw);
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .r-name {
    font-weight: var(--fw-heavy);
    color: var(--color-ink);
  }

  .r-track {
    font-size: 0.72rem;
    color: var(--color-ink-muted);
    overflow: hidden;
    text-overflow: ellipsis;
  }
</style>
