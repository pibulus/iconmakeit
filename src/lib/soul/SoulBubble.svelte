<script>
  // ===================================================================
  // SoulBubble — strict single-bubble speech channel inside the stage.
  // ===================================================================
  // Shows at most ONE speech bubble at a time: either an inline typing
  // bounce while awaiting a typed reply ($speechThinking), or the latest
  // spoken line ($speechStore). Hover pauses auto-clear; tap/click pins.
  import { onDestroy } from "svelte";
  import { alive, speechStore, speechThinking } from "./soul.js";

  let bubble = null;
  let lastId = null;
  let pinned = false;
  let hovering = false;
  let durationMs = 5500;
  let bubbleTimer = null;

  function armTimer(ms) {
    clearTimeout(bubbleTimer);
    if (pinned || hovering) return;
    bubbleTimer = setTimeout(() => {
      if (!pinned && !hovering) bubble = null;
    }, ms);
  }

  // Clear immediately on sleep or explicit reset
  $: if (!$alive || $speechStore === null) {
    clearTimeout(bubbleTimer);
    bubble = null;
    pinned = false;
    lastId = null;
  }

  // New spoken line → replace text, reset pin, arm timer to reading length
  $: if ($alive && $speechStore && $speechStore.id !== lastId) {
    lastId = $speechStore.id;
    bubble = $speechStore.text;
    pinned = false;
    durationMs = $speechStore.durationMs || 5500;
    armTimer(durationMs);
  }

  function togglePin() {
    if (!bubble) return;
    pinned = !pinned;
    if (pinned) clearTimeout(bubbleTimer);
    else armTimer(2500);
  }

  function onMouseEnter() {
    hovering = true;
    clearTimeout(bubbleTimer);
  }

  function onMouseLeave() {
    hovering = false;
    if (bubble && !pinned) armTimer(2400);
  }

  onDestroy(() => clearTimeout(bubbleTimer));
</script>

{#if $alive && ($speechThinking || bubble)}
  {#if $speechThinking}
    <div class="bubble bubble-thinking" role="status" aria-label="Thinking">
      <span class="dots" aria-hidden="true">
        <i></i><i></i><i></i>
      </span>
    </div>
  {:else if bubble}
    {#key lastId}
      <button
        type="button"
        class="bubble"
        class:pinned
        aria-label={pinned
          ? `${bubble} (pinned — tap to unpin)`
          : `${bubble} (tap to keep message)`}
        title={pinned ? "Pinned — tap to release" : "Tap to keep reading"}
        on:click={togglePin}
        on:mouseenter={onMouseEnter}
        on:mouseleave={onMouseLeave}
      >
        <span class="bubble-text" role="status">{bubble}</span>
        {#if pinned}
          <span class="pin-badge" aria-hidden="true">pinned</span>
        {/if}
      </button>
    {/key}
  {/if}
{/if}

<style>
  .bubble {
    position: absolute;
    left: 50%;
    top: 10px;
    transform: translateX(-50%);
    max-width: min(86%, 320px);
    padding: 7px 14px;
    background: var(--color-cream);
    color: var(--color-ink);
    border: var(--border-chip) solid var(--color-ink);
    border-radius: var(--radius-lg);
    box-shadow: 0 3px 0 0 var(--color-ink);
    font-family: inherit;
    font-size: 0.88rem;
    font-weight: var(--fw-body);
    line-height: 1.3;
    text-align: center;
    z-index: 12;
    animation: bubble-pop 0.22s var(--ease-bounce);
    pointer-events: auto;
    cursor: pointer;
    display: inline-flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
  }

  .bubble:hover {
    transform: translateX(-50%) translateY(-1px);
  }

  .bubble.pinned {
    background: var(--color-butter);
  }

  .bubble::after {
    content: "";
    position: absolute;
    left: 50%;
    bottom: -11px;
    transform: translateX(-50%);
    border: 6px solid transparent;
    border-top-color: var(--color-ink);
    pointer-events: none;
  }

  .bubble::before {
    content: "";
    position: absolute;
    left: 50%;
    bottom: -7px;
    transform: translateX(-50%);
    border: 5px solid transparent;
    border-top-color: var(--color-cream);
    z-index: 1;
    pointer-events: none;
  }

  .bubble.pinned::before {
    border-top-color: var(--color-butter);
  }

  .pin-badge {
    font-size: 0.62rem;
    font-weight: var(--fw-label);
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--color-purple-deep);
  }

  .bubble-thinking {
    pointer-events: none;
    cursor: default;
    padding: 9px 16px;
  }

  .dots {
    display: inline-flex;
    gap: 5px;
    align-items: center;
  }

  .dots i {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--color-ink);
    animation: dot-hop 0.9s ease-in-out infinite;
  }

  .dots i:nth-child(2) {
    animation-delay: 0.15s;
  }

  .dots i:nth-child(3) {
    animation-delay: 0.3s;
  }

  @keyframes dot-hop {
    0%,
    80%,
    100% {
      transform: translateY(0);
      opacity: 0.35;
    }
    40% {
      transform: translateY(-4px);
      opacity: 1;
    }
  }

  @keyframes bubble-pop {
    from {
      opacity: 0;
      transform: translateX(-50%) scale(0.84);
    }
    to {
      opacity: 1;
      transform: translateX(-50%) scale(1);
    }
  }

  @media (max-width: 820px) {
    .bubble {
      top: 8px;
      max-width: 90%;
      padding: 6px 12px;
      font-size: 0.82rem;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .bubble,
    .dots i {
      animation: none;
    }
  }
</style>
