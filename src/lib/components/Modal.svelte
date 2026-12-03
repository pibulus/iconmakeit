<script>
  // Shared dialog shell for the small centered modals (About, Contributor):
  // backdrop, focus trap, Escape-to-close, close button, pop-in card.
  // Content comes in through the slot; each modal keeps its own body styles.
  import { createEventDispatcher, tick } from "svelte";

  export let open = false;
  export let labelledby;
  export let maxWidth = "24rem";
  export let scrollable = false;

  const dispatch = createEventDispatcher();

  // Focus management: move focus into the dialog on open, restore it on close,
  // and close on Escape from anywhere (the backdrop alone never holds focus).
  let dialogEl;
  let lastFocused = null;
  $: if (open) onOpen();
  async function onOpen() {
    lastFocused = typeof document !== "undefined" ? document.activeElement : null;
    await tick();
    dialogEl?.focus();
  }
  function requestClose() {
    if (lastFocused && typeof lastFocused.focus === "function") lastFocused.focus();
    dispatch("close");
  }
  function getFocusable() {
    if (!dialogEl) return [];
    return [
      ...dialogEl.querySelectorAll(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ),
    ].filter((el) => el.offsetParent !== null);
  }
  function onKeydown(e) {
    if (!open) return;
    if (e.key === "Escape") {
      e.preventDefault();
      requestClose();
      return;
    }
    if (e.key === "Tab") {
      const items = getFocusable();
      if (!items.length) {
        e.preventDefault();
        dialogEl?.focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey) {
        if (document.activeElement === first || document.activeElement === dialogEl) {
          e.preventDefault();
          last.focus();
        }
      } else if (document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  }
</script>

<svelte:window on:keydown={onKeydown} />

{#if open}
  <div
    class="backdrop"
    role="button"
    tabindex="-1"
    aria-label="Close"
    on:click={requestClose}
    on:keydown={onKeydown}
  ></div>

  <div
    class="im-modal"
    class:scrollable
    style="width: min(92vw, {maxWidth})"
    role="dialog"
    aria-modal="true"
    aria-labelledby={labelledby}
    tabindex="-1"
    bind:this={dialogEl}
  >
    <button type="button" class="close" on:click={requestClose} aria-label="Close">×</button>
    <slot />
  </div>
{/if}

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    z-index: 1000;
    background: rgba(30, 23, 20, 0.52);
    border: none;
  }
  .im-modal {
    position: fixed;
    z-index: 1001;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    background: linear-gradient(150deg, var(--color-white, #fffef7), var(--color-lavender-pale, #f1edfa));
    border: 3px solid var(--color-ink, #2b2440);
    border-radius: var(--radius-2xl, 24px);
    box-shadow: 8px 8px 0 rgba(43, 36, 64, 0.18);
    padding: var(--sp-5, 24px);
    text-align: center;
    opacity: 1;
    animation: pop 0.22s cubic-bezier(0.34, 1.56, 0.64, 1) both;
  }
  .im-modal.scrollable {
    max-height: 88dvh;
    overflow-y: auto;
  }
  /* Dialog is focused programmatically for SR/keyboard users — no visible ring
     on the container itself (its children draw their own focus states). */
  .im-modal:focus,
  .im-modal:focus-visible {
    outline: none;
  }
  .close {
    position: absolute;
    top: 10px;
    right: 10px;
    width: 44px;
    height: 44px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border: none;
    border-radius: 999px;
    background: rgba(43, 36, 64, 0.07);
    color: var(--color-ink-muted, #6a6080);
    font-size: 1.4rem;
    line-height: 1;
    cursor: pointer;
  }
  .close:hover {
    background: var(--color-purple-soft, rgba(124, 92, 219, 0.12));
  }
  @keyframes pop {
    from {
      opacity: 0;
      transform: translate(-50%, -46%) scale(0.96);
    }
    to {
      opacity: 1;
      transform: translate(-50%, -50%) scale(1);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .im-modal {
      animation: none;
    }
  }
</style>
