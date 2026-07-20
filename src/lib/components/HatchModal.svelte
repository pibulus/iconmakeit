<script>
  // HatchModal — your little guy's egg. Shows the pet's URL + QR so you can
  // open it on your phone and "Add to Home Screen" — the pet installs as its
  // own tiny app (the manifest + icons regenerate from the URL itself).
  import { createEventDispatcher } from "svelte";

  export let open = false;
  export let url = "";
  export let name = "";

  const dispatch = createEventDispatcher();
  let copied = false;

  $: qr = url
    ? `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(url)}`
    : "";

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      copied = true;
      setTimeout(() => (copied = false), 1800);
    } catch {
      /* ignore */
    }
  }
  function close() {
    dispatch("close");
  }
</script>

<svelte:window on:keydown={(e) => open && e.key === "Escape" && close()} />

{#if open}
  <!-- click-to-close only fires on the scrim itself, so the card needs no
       stopPropagation click handler (keeps the dialog a11y-clean) -->
  <div
    class="scrim"
    on:click={(e) => e.target === e.currentTarget && close()}
    role="presentation"
  >
    <div class="card" role="dialog" aria-modal="true" aria-label="Your hatched pet" tabindex="-1">
      <h2>🐣 {name ? `${name} hatched!` : "your pet hatched!"}</h2>
      <p class="sub">
        this link IS the pet — no account, no upload. open it on your phone and
        “add to home screen” to install him as his own little app.
      </p>

      {#if qr}
        <img class="qr" src={qr} alt="QR code linking to your pet" width="220" height="220" />
      {/if}

      <div class="linkrow">
        <input readonly value={url} aria-label="Pet link" on:focus={(e) => e.currentTarget.select()} />
        <button type="button" class="btn btn-magic" on:click={copy}>
          {copied ? "copied!" : "copy"}
        </button>
      </div>

      <div class="actions">
        <a class="btn btn-primary" href={url} target="_blank" rel="noopener">visit him</a>
        <button type="button" class="btn btn-ghost" on:click={close}>done</button>
      </div>
    </div>
  </div>
{/if}

<style>
  .scrim {
    position: fixed;
    inset: 0;
    background: rgba(43, 36, 64, 0.4);
    backdrop-filter: blur(4px);
    display: grid;
    place-items: center;
    z-index: 40;
    padding: var(--sp-4);
  }
  .card {
    background: var(--color-white-solid);
    border: var(--border-panel) solid var(--color-ink);
    border-radius: var(--radius-2xl);
    box-shadow: 0 6px 0 0 var(--color-ink);
    padding: var(--sp-5);
    max-width: 420px;
    width: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--sp-3);
    text-align: center;
  }
  h2 {
    margin: 0;
    font-size: 1.2rem;
    font-weight: var(--fw-heavy);
    color: var(--color-ink);
  }
  .sub {
    margin: 0;
    font-size: var(--text-body);
    color: var(--color-ink-muted);
    line-height: 1.45;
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
  }
  .linkrow input {
    flex: 1;
    min-width: 0;
    min-height: 44px;
    padding: 0 var(--sp-3);
    border: var(--border-chip) solid var(--color-ink-ghost);
    border-radius: var(--radius-full);
    font-size: 0.78rem;
    color: var(--color-ink-muted);
    background: var(--color-lavender-pale);
  }
  .actions {
    display: flex;
    gap: var(--sp-2);
  }
</style>
