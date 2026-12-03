<script>
  // HatchModal — your little guy's egg. Name it, watch the URL + QR live-update,
  // and open on phone + "Add to Home Screen" to install it as its own tiny app.
  import { createEventDispatcher, onDestroy } from "svelte";
  import { browser } from "$app/environment";
  import Modal from "./Modal.svelte";
  import { encodePetConfig } from "$lib/petCodec.js";
  import { makeQrDataUrl } from "$lib/qrSigil.js";
  import { GREMLIN_NAMES } from "$lib/soul/snacks.js";
  import { saveGardenPet } from "$lib/soul/gardenRoster.js";
  import { play } from "$lib/soundService.js";

  export let open = false;
  export let state = null;
  export let initialName = "";

  const dispatch = createEventDispatcher();
  let copied = false;
  let copyFailed = false;
  let copiedTimer = null;
  let petName = "";
  let wasOpen = false;

  onDestroy(() => {
    clearTimeout(copiedTimer);
  });

  // Seed name once each time the modal opens
  $: if (open && !wasOpen) {
    wasOpen = true;
    petName =
      initialName || GREMLIN_NAMES[(Math.random() * GREMLIN_NAMES.length) | 0];
  } else if (!open && wasOpen) {
    wasOpen = false;
  }

  $: origin = browser ? location.origin : "https://iconmakeit.app";
  $: petId = open && state ? encodePetConfig(state, petName.trim()) : "";
  $: url = petId ? `${origin}/pet/${petId}` : "";
  $: qr = url ? makeQrDataUrl(url) : "";
  $: isIos =
    browser && /iPhone|iPad|iPod/i.test(navigator.userAgent || "");
  $: canShare = browser && typeof navigator.share === "function";

  function rollName() {
    play("click");
    const pool = GREMLIN_NAMES.filter((n) => n !== petName);
    petName = pool[(Math.random() * pool.length) | 0] || "Gubbins";
  }

  async function copy() {
    if (!url) return;
    if (petId) saveGardenPet(petId, petName.trim());
    copyFailed = false;
    try {
      await navigator.clipboard.writeText(url);
      play("click");
      copied = true;
      clearTimeout(copiedTimer);
      copiedTimer = setTimeout(() => (copied = false), 1800);
    } catch {
      copyFailed = true;
      clearTimeout(copiedTimer);
      copiedTimer = setTimeout(() => (copyFailed = false), 2500);
    }
  }

  async function sharePet() {
    if (!url) return;
    if (petId) saveGardenPet(petId, petName.trim());
    if (canShare) {
      try {
        await navigator.share({
          title: `${petName.trim() || "Little Guy"} — glitch pet`,
          text: `meet ${petName.trim() || "my glitch pet"} on your home screen`,
          url,
        });
        play("click");
        return;
      } catch (err) {
        if (err?.name === "AbortError") return;
      }
    }
    await copy();
  }

  function close() {
    dispatch("close");
  }
</script>

<Modal
  {open}
  labelledby="hatch-title"
  maxWidth="26rem"
  scrollable={true}
  on:close={close}
>
  <div class="hatch-body">
    <h2 id="hatch-title">
      <span aria-hidden="true">🐣</span>
      {petName.trim() ? `${petName.trim()} hatched!` : "your pet hatched!"}
    </h2>
    <p class="sub">
      {isIos
        ? "this link is the whole pet — open it and tap Share → Add to Home Screen."
        : "this link is the whole pet — open on mobile or scan to keep them on your dock."}
    </p>

    <div class="name-row">
      <label class="sr-only" for="hatch-pet-name">Name your pet</label>
      <input
        id="hatch-pet-name"
        type="text"
        maxlength="24"
        bind:value={petName}
        placeholder="name your critter…"
        autocomplete="off"
      />
      <button type="button" class="btn btn-sm" on:click={rollName}>
        roll name
      </button>
    </div>

    {#if qr}
      <img
        class="qr"
        src={qr}
        alt="QR code linking to your pet"
        width="200"
        height="200"
      />
    {/if}

    <div class="linkrow">
      <input
        readonly
        value={url}
        aria-label="Pet link"
        on:focus={(e) => e.currentTarget.select()}
      />
      <button type="button" class="btn btn-magic btn-sm" on:click={copy}>
        {copied ? "copied!" : copyFailed ? "select below" : "copy"}
      </button>
    </div>

    <div class="actions">
      <a
        class="btn btn-primary"
        href={url}
        target="_blank"
        rel="noopener"
        on:click={() => petId && saveGardenPet(petId, petName.trim())}
      >
        visit {petName.trim() || "pet"}
      </a>
      <button type="button" class="btn btn-ghost" on:click={sharePet}>
        {copied ? "copied!" : canShare ? "share pet" : "copy link"}
      </button>
      <button type="button" class="btn btn-ghost" on:click={close}>done</button>
    </div>
  </div>
</Modal>

<style>
  .hatch-body {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--sp-3);
    text-align: center;
    padding-top: var(--sp-1);
  }

  h2 {
    margin: 0;
    padding: 0 var(--sp-5);
    font-size: 1.25rem;
    font-weight: var(--fw-heavy);
    color: var(--color-ink);
  }

  .sub {
    margin: 0;
    font-size: var(--text-body);
    color: var(--color-ink-muted);
    line-height: 1.45;
  }

  .name-row {
    display: flex;
    gap: var(--sp-2);
    width: 100%;
    align-items: center;
  }

  .name-row input {
    flex: 1;
    min-width: 0;
    min-height: 44px;
    padding: 0 var(--sp-3);
    border: var(--border-chip) solid var(--color-ink);
    border-radius: var(--radius-full);
    font-size: 1rem;
    font-weight: var(--fw-label);
    color: var(--color-ink);
    background: var(--color-white);
  }

  .name-row input:focus {
    outline: none;
    box-shadow: 0 0 0 3px rgba(124, 92, 219, 0.28);
  }

  .qr {
    border: var(--border-chip) solid var(--color-ink);
    border-radius: var(--radius-lg);
    background: var(--color-white);
  }

  .linkrow {
    display: flex;
    gap: var(--sp-2);
    width: 100%;
    align-items: center;
  }

  .linkrow input {
    flex: 1;
    min-width: 0;
    min-height: 44px;
    padding: 0 var(--sp-3);
    border: var(--border-chip) solid var(--color-ink-ghost);
    border-radius: var(--radius-full);
    font-size: 1rem;
    color: var(--color-ink-muted);
    background: var(--color-lavender-pale);
  }

  .actions {
    display: flex;
    gap: var(--sp-2);
    flex-wrap: wrap;
    justify-content: center;
  }

  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
  }
</style>
