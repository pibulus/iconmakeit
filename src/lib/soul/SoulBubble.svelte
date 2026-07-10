<script>
  // ===================================================================
  // SoulBubble — the speech bubble, alone. Lives INSIDE the stage so it
  // can float over the mascot; all other alive-mode UI (toggle / talk /
  // brain) lives in SoulStage below the stage. Split so the stage stays
  // clean while the bubble keeps its anchor.
  // ===================================================================
  import { onDestroy } from "svelte";
  import { alive, speechStore } from "./soul.js";

  // Show the latest line, auto-clear after a beat. Keyed on the line id so
  // an unrelated store tick doesn't re-arm the timer.
  let bubble = null;
  let lastId = null;
  let bubbleTimer;
  $: if ($speechStore && $speechStore.id !== lastId) {
    lastId = $speechStore.id;
    bubble = $speechStore.text;
    clearTimeout(bubbleTimer);
    bubbleTimer = setTimeout(() => (bubble = null), 4200);
  }

  onDestroy(() => clearTimeout(bubbleTimer));
</script>

{#if $alive && bubble}
  {#key lastId}
    <div class="bubble" role="status">{bubble}</div>
  {/key}
{/if}

<style>
  /* Speech bubble — cream card, chunky ink border, hard shadow (the one
     deliberate warm accent in alive mode; matches .btn-magic). */
  .bubble {
    position: absolute;
    left: 50%;
    top: 2%;
    transform: translateX(-50%);
    max-width: 82%;
    padding: var(--sp-2) var(--sp-3);
    background: var(--color-cream);
    color: var(--color-ink);
    border: var(--border-chip) solid var(--color-ink);
    border-radius: var(--radius-lg);
    box-shadow: 0 3px 0 0 var(--color-ink);
    font-size: 0.92rem;
    font-weight: var(--fw-body);
    text-align: center;
    z-index: 6;
    animation: bubble-pop 0.22s var(--ease-bounce);
    pointer-events: none;
  }
  .bubble::after {
    content: "";
    position: absolute;
    left: 50%;
    bottom: -10px;
    transform: translateX(-50%);
    border: 7px solid transparent;
    border-top-color: var(--color-ink);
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
  @media (prefers-reduced-motion: reduce) {
    .bubble {
      animation: none;
    }
  }
</style>
