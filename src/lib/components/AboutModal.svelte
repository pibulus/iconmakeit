<script>
  // iconmakeit About modal — what it is, who made it. Same dialog style as the
  // Contributor modal.
  import { createEventDispatcher, tick } from "svelte";
  export let open = false;
  const dispatch = createEventDispatcher();
  function close() {
    dispatch("close");
  }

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
    close();
  }
  function onKeydown(e) {
    if (open && e.key === "Escape") {
      e.preventDefault();
      requestClose();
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
    role="dialog"
    aria-modal="true"
    aria-labelledby="about-title"
    tabindex="-1"
    bind:this={dialogEl}
  >
    <button type="button" class="close" on:click={requestClose} aria-label="Close">×</button>

    <div class="mark" aria-hidden="true">🎨</div>
    <h2 id="about-title" class="title">iconmakeit</h2>
    <p class="body">
      Make a little guy, ship a whole icon set. Draw it, drop it, or start from a
      shape — then dress it up and export every size you need.
    </p>
    <p class="body">
      Part of the <strong>SoftStack</strong> family. No accounts, no tracking,
      no nonsense.
    </p>
    <p class="made">Made with 💜 in Melbourne</p>
  </div>
{/if}

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    z-index: 1000;
    background: rgba(43, 36, 64, 0.4);
    backdrop-filter: blur(4px);
    border: none;
  }
  .im-modal {
    position: fixed;
    z-index: 1001;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    width: min(92vw, 24rem);
    background: linear-gradient(150deg, #ffffff, var(--color-lavender-pale, #f1edfa));
    border: 3px solid var(--color-ink, #2b2440);
    border-radius: var(--radius-2xl, 24px);
    box-shadow: 8px 8px 0 rgba(43, 36, 64, 0.18);
    padding: var(--sp-5, 24px);
    text-align: center;
    opacity: 1;
    animation: pop 0.22s cubic-bezier(0.34, 1.56, 0.64, 1) both;
  }
  /* Dialog is focused programmatically for SR/keyboard users — no visible ring
     on the container itself (its children draw their own focus states). */
  .im-modal:focus,
  .im-modal:focus-visible {
    outline: none;
  }
  .close {
    position: absolute;
    top: 12px;
    right: 14px;
    width: 36px;
    height: 36px;
    border: none;
    border-radius: 999px;
    background: rgba(43, 36, 64, 0.06);
    color: var(--color-ink-muted, #6a6080);
    font-size: 1.4rem;
    line-height: 1;
    cursor: pointer;
  }
  .close:hover {
    background: var(--color-purple-soft, rgba(124, 92, 219, 0.12));
  }
  .mark {
    font-size: 2rem;
  }
  .title {
    margin: 0.3rem 0 0.6rem;
    font-size: 1.7rem;
    font-weight: 900;
    color: var(--color-ink, #2b2440);
  }
  .body {
    margin: 0 0 0.7rem;
    font-size: 0.9rem;
    line-height: 1.55;
    color: var(--color-ink-muted, #6a6080);
  }
  .body strong {
    color: var(--color-purple, #7c5cdb);
  }
  .made {
    margin: 0.8rem 0 0;
    font-size: 0.78rem;
    font-weight: 700;
    color: var(--color-ink-faint, #9a90ad);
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
