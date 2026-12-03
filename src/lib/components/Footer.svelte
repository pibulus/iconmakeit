<script>
  // iconmakeit footer — About / Contributor / Share. Mirrors the family footer
  // (talktype/ziplist/drshrink) trimmed to what iconmakeit needs. Dispatches
  // intents; the page opens the modals.
  import { createEventDispatcher, onDestroy } from "svelte";
  import { soundEnabled, toggleSound } from "$lib/soundService.js";

  const dispatch = createEventDispatcher();
  let shareStatus = "";
  let timer = null;

  onDestroy(() => timer && clearTimeout(timer));

  function setStatus(msg) {
    if (timer) clearTimeout(timer);
    shareStatus = msg;
    timer = setTimeout(() => ((shareStatus = ""), (timer = null)), 2500);
  }

  async function shareApp() {
    const url =
      typeof window !== "undefined" ? window.location.href : "https://iconmakeit.app";
    const data = {
      title: "iconmakeit",
      text: "Make a little guy, ship a whole icon set.",
      url,
    };
    try {
      if (navigator.share) {
        await navigator.share(data);
        setStatus("Shared iconmakeit");
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        setStatus("Link copied");
      } else {
        setStatus("Share unavailable");
      }
    } catch (err) {
      if (err?.name === "AbortError") return;
      setStatus("Try again");
    }
  }
</script>

<nav class="footer" aria-label="iconmakeit footer">
  <a class="footer-btn footer-link" href="/garden">
    <span aria-hidden="true">🌿</span> Garden
  </a>
  <button type="button" class="footer-btn" on:click={() => dispatch("showAbout")}>
    About
  </button>
  <button type="button" class="footer-btn" on:click={() => dispatch("showContributor")}>
    Contributor
  </button>
  <button type="button" class="footer-btn" on:click={shareApp} aria-label="Share iconmakeit">
    Share
  </button>
  <button
    type="button"
    class="footer-btn"
    on:click={toggleSound}
    aria-label={$soundEnabled ? "Mute sounds" : "Unmute sounds"}
    aria-pressed={$soundEnabled}
    title={$soundEnabled ? "Sound on" : "Sound off"}
  >
    {$soundEnabled ? "🔊" : "🔇"}
  </button>
  <span class="sr-only" role="status" aria-live="polite">{shareStatus}</span>
</nav>

<style>
  .footer {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: var(--sp-2, 8px);
    flex-wrap: wrap;
  }
  .footer-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
    min-width: 44px;
    min-height: 44px;
    padding: 0.4rem var(--sp-3, 12px);
    border-radius: var(--radius-full, 999px);
    border: none;
    background: transparent;
    color: var(--color-ink-faint, #9a90ad);
    font-size: var(--text-body, 0.85rem);
    font-weight: 700;
    text-decoration: none;
    cursor: pointer;
    transition:
      background 140ms ease,
      color 140ms ease,
      transform 160ms var(--ease-bounce, cubic-bezier(0.34, 1.56, 0.64, 1));
  }
  .footer-btn:hover {
    background: var(--color-purple-soft, rgba(124, 92, 219, 0.12));
    color: var(--color-purple, #7c5cdb);
    transform: translateY(-2px);
  }
  .footer-btn:active {
    transform: scale(0.95);
  }
  .footer-btn:focus-visible {
    outline: 3px solid var(--color-purple, #7c5cdb);
    outline-offset: 2px;
  }
  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    border: 0;
  }
  @media (prefers-reduced-motion: reduce) {
    .footer-btn:hover,
    .footer-btn:active {
      transform: none;
    }
  }
</style>
