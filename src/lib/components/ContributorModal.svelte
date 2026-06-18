<script>
  // iconmakeit Contributor modal — $9/year, soft 1-year. Self-contained dialog in
  // iconmakeit's pastel neo-toybrut style. Mirrors the family supporter modals.
  import { createEventDispatcher, tick } from "svelte";
  import {
    isSupporter,
    setSupporter,
    redeemCode,
    PRICING,
    CONTRIBUTOR_PERKS,
    FREE_BLURB,
  } from "$lib/supporterService.js";

  export let open = false;
  const dispatch = createEventDispatcher();

  let code = "";
  let codeMsg = "";
  let codeOk = false;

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

  function tryCode() {
    codeOk = redeemCode(code.trim());
    codeMsg = codeOk ? "Unlocked — thank you! 💜" : "Hmm, that code didn't work.";
    if (codeOk) code = "";
  }

  function startCheckout() {
    // No real payment wired yet — checkout lands with the payment integration.
    codeOk = false;
    codeMsg = "Checkout's coming soon — contributor codes work in the meantime.";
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
    aria-labelledby="contrib-title"
    tabindex="-1"
    bind:this={dialogEl}
  >
    <button type="button" class="close" on:click={requestClose} aria-label="Close">×</button>

    <div class="mark" aria-hidden="true">💜</div>

    {#if $isSupporter}
      <h2 id="contrib-title" class="title">You're a Contributor</h2>
      <p class="thanks">Thank you! Every export, every drawing, every wild combo is yours. 💜</p>
      <button class="ghost" on:click={() => setSupporter(false)}>(dev) turn off</button>
    {:else}
      <p class="eyebrow">Contributor</p>
      <h2 id="contrib-title" class="title">Ship the whole set</h2>
      <p class="pitch">
        iconmakeit is free to play. Contributors chip in to keep it ad-free &amp;
        tracking-free — and unlock the power tools.
      </p>

      <div class="price">
        <span class="amount">{PRICING.displayPrice}</span>
        <span class="per">/year · no subscription</span>
      </div>

      <ul class="perks">
        {#each CONTRIBUTOR_PERKS as perk}
          <li>{perk}</li>
        {/each}
      </ul>

      <button class="cta" on:click={startCheckout}>
        Become a Contributor — {PRICING.displayPrice}/year
      </button>

      <div class="code">
        <label for="contrib-code">Have a contributor code?</label>
        <div class="code-row">
          <input
            id="contrib-code"
            type="text"
            bind:value={code}
            placeholder="words-go-here"
            autocomplete="one-time-code"
            autocapitalize="none"
            autocorrect="off"
            spellcheck="false"
            on:keydown={(e) => e.key === "Enter" && tryCode()}
          />
          <button class="redeem" on:click={tryCode} disabled={!code.trim()}>Redeem</button>
        </div>
        {#if codeMsg}<p class="code-msg" class:ok={codeOk}>{codeMsg}</p>{/if}
        <p class="hint">Codes are for gifts and your other devices.</p>
      </div>

      <button class="ghost" on:click={() => setSupporter(true)}>(dev) simulate</button>
    {/if}

    <p class="fine">{FREE_BLURB}</p>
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
    width: min(92vw, 26rem);
    max-height: 88dvh;
    overflow-y: auto;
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
  .eyebrow {
    margin: 0.4rem 0 0;
    font-size: 0.72rem;
    font-weight: 900;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    color: var(--color-purple, #7c5cdb);
  }
  .title {
    margin: 0.2rem 0 0.5rem;
    font-size: 1.7rem;
    font-weight: 900;
    color: var(--color-ink, #2b2440);
  }
  .pitch {
    margin: 0 0 1rem;
    font-size: 0.9rem;
    line-height: 1.55;
    color: var(--color-ink-muted, #6a6080);
  }
  .price {
    display: flex;
    align-items: baseline;
    justify-content: center;
    gap: 0.4rem;
    margin-bottom: 1rem;
  }
  .amount {
    font-size: 2rem;
    font-weight: 900;
    color: var(--color-ink, #2b2440);
  }
  .per {
    font-size: 0.82rem;
    font-weight: 800;
    color: var(--color-ink-faint, #9a90ad);
  }
  .perks {
    list-style: none;
    margin: 0 0 1.1rem;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    text-align: left;
  }
  .perks li {
    position: relative;
    padding-left: 1.6rem;
    font-size: 0.86rem;
    font-weight: 600;
    color: var(--color-ink, #2b2440);
    line-height: 1.4;
  }
  .perks li::before {
    content: "✓";
    position: absolute;
    left: 0;
    color: var(--color-purple, #7c5cdb);
    font-weight: 900;
  }
  .cta {
    width: 100%;
    min-height: 52px;
    border-radius: var(--radius-full, 999px);
    border: 3px solid var(--color-ink, #2b2440);
    background: linear-gradient(135deg, var(--color-purple, #7c5cdb), var(--color-pink, #c969a8));
    color: #fff;
    font-weight: 900;
    font-size: 0.95rem;
    cursor: pointer;
    box-shadow: 4px 4px 0 rgba(43, 36, 64, 0.2);
    transition:
      transform 160ms cubic-bezier(0.34, 1.56, 0.64, 1),
      box-shadow 160ms ease;
  }
  .cta:hover {
    transform: translate(-1px, -1px);
    box-shadow: 6px 6px 0 rgba(43, 36, 64, 0.22);
  }
  .cta:active {
    transform: translate(2px, 2px);
    box-shadow: 2px 2px 0 rgba(43, 36, 64, 0.2);
  }
  .code {
    margin-top: 1.1rem;
    text-align: left;
  }
  .code label {
    font-size: 0.82rem;
    font-weight: 800;
    color: var(--color-ink, #2b2440);
  }
  .code-row {
    display: flex;
    gap: 0.5rem;
    margin-top: 0.4rem;
  }
  .code-row input {
    flex: 1;
    min-height: 44px;
    border: 2px solid rgba(43, 36, 64, 0.16);
    border-radius: var(--radius-lg, 16px);
    padding: 0.5rem 0.7rem;
    font-size: 0.9rem;
    background: #fff;
  }
  .code-row input:focus {
    outline: none;
    border-color: var(--color-purple, #7c5cdb);
    box-shadow: 0 0 0 3px var(--color-purple-soft, rgba(124, 92, 219, 0.18));
  }
  .redeem {
    min-height: 44px;
    border: none;
    border-radius: var(--radius-lg, 16px);
    background: var(--color-purple-soft, rgba(124, 92, 219, 0.14));
    color: var(--color-purple, #7c5cdb);
    font-weight: 800;
    font-size: 0.85rem;
    padding: 0 0.9rem;
    cursor: pointer;
  }
  .redeem:disabled {
    opacity: 0.4;
    cursor: default;
  }
  .code-msg {
    margin-top: 0.4rem;
    font-size: 0.8rem;
    font-weight: 700;
    color: var(--color-ink-muted, #6a6080);
  }
  .code-msg.ok {
    color: var(--color-success, #2f8f5b);
  }
  .hint {
    margin-top: 0.3rem;
    font-size: 0.72rem;
    color: var(--color-ink-faint, #9a90ad);
  }
  .thanks {
    margin: 0.3rem 0 0;
    font-size: 0.92rem;
    line-height: 1.5;
    color: var(--color-ink-muted, #6a6080);
  }
  .ghost {
    display: block;
    margin: 0.8rem auto 0;
    border: none;
    background: none;
    font-size: 0.74rem;
    color: var(--color-ink-ghost, #b3aac4);
    text-decoration: underline;
    cursor: pointer;
  }
  .fine {
    margin-top: 1rem;
    font-size: 0.72rem;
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
    .cta:hover,
    .cta:active {
      transform: none;
    }
  }
</style>
