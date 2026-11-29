<script>
  import { page } from "$app/stores";

  $: status = $page.status || 500;
  $: is404 = status === 404;

  function reloadPage() {
    if (typeof window !== "undefined") {
      window.location.reload();
    }
  }
</script>

<svelte:head>
  <title>{is404 ? "404 — iconmakeit" : `${status} — iconmakeit`}</title>
  <meta name="robots" content="noindex" />
</svelte:head>

<a class="skip-link" href="#main-content">Skip to main content</a>

<main id="main-content" class="error-page" tabindex="-1">
  <section class="error-card" aria-labelledby="error-heading">
    <div class="canvas-mark" aria-hidden="true">
      <svg viewBox="0 0 120 120" width="96" height="96" fill="none">
        <rect
          x="10"
          y="10"
          width="100"
          height="100"
          rx="28"
          fill="#fffef7"
          stroke="#2b2440"
          stroke-width="5"
          stroke-dasharray={is404 ? "10 8" : "none"}
        />
        {#if is404}
          <circle cx="44" cy="54" r="6" fill="#2b2440" />
          <circle cx="76" cy="54" r="6" fill="#2b2440" />
          <circle cx="46" cy="52" r="2" fill="#fffef7" />
          <circle cx="78" cy="52" r="2" fill="#fffef7" />
          <path
            d="M49 74 Q60 69 71 74"
            stroke="#5b3fb0"
            stroke-width="4.5"
            stroke-linecap="round"
          />
        {:else}
          <circle cx="44" cy="52" r="6" fill="#2b2440" />
          <circle cx="76" cy="52" r="6" fill="#2b2440" />
          <circle cx="46" cy="50" r="2" fill="#fffef7" />
          <circle cx="78" cy="50" r="2" fill="#fffef7" />
          <path
            d="M42 75 Q51 67 60 75 T78 75"
            stroke="#a63c3a"
            stroke-width="4.5"
            stroke-linecap="round"
          />
        {/if}
      </svg>
    </div>

    <p class="status-pill" class:status-warn={!is404}>
      {is404 ? "404 · Blank frame" : `${status} · Studio spill`}
    </p>

    <h1 id="error-heading" class="error-title">
      {#if is404}
        Nothing drawn here.
      {:else}
        Paint spilled — fresh canvas ready.
      {/if}
    </h1>

    <p class="error-body">
      {#if is404}
        This corner of the canvas is blank. The mascot bench is right back at the studio.
      {:else}
        The studio slipped for a beat. Reload for a clean sheet or head back to the workbench.
      {/if}
    </p>

    <div class="error-actions">
      {#if is404}
        <a href="/" class="btn btn-primary">Back to iconmakeit</a>
      {:else}
        <button type="button" class="btn btn-primary" on:click={reloadPage}>
          Reload canvas
        </button>
        <a href="/" class="btn">Back to iconmakeit</a>
      {/if}
    </div>
  </section>
</main>

<style>
  .error-page {
    min-height: 100dvh;
    display: grid;
    place-items: center;
    padding: var(--sp-5, 24px) var(--sp-4, 16px);
    box-sizing: border-box;
    background:
      radial-gradient(
        900px 520px at 18% 0%,
        var(--color-pink-soft),
        transparent 60%
      ),
      radial-gradient(
        800px 480px at 100% 100%,
        var(--color-purple-soft),
        transparent 60%
      ),
      var(--ds-bg, #f6f2fc);
  }

  .error-page:focus {
    outline: none;
  }

  .error-card {
    width: min(100%, 27rem);
    padding: var(--sp-6, 32px) var(--sp-5, 24px);
    border-radius: var(--radius-2xl, 24px);
    border: 3px solid var(--color-ink, #2b2440);
    background: var(--color-white, #fffef7);
    box-shadow: 6px 6px 0 0 var(--color-ink, #2b2440);
    text-align: center;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--sp-3, 12px);
  }

  .canvas-mark {
    margin-bottom: var(--sp-1, 4px);
  }

  .status-pill {
    margin: 0;
    padding: 0.3rem 0.75rem;
    border-radius: var(--radius-full, 9999px);
    border: 2px solid var(--color-purple-deep, #5b3fb0);
    background: var(--color-lavender-pale, #f1edfa);
    color: var(--color-purple-deep, #5b3fb0);
    font-size: 0.76rem;
    font-weight: 800;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }

  .status-pill.status-warn {
    border-color: var(--color-error, #a63c3a);
    background: #fdf2f0;
    color: var(--color-error, #a63c3a);
  }

  .error-title {
    margin: var(--sp-1, 4px) 0 0;
    font-size: clamp(1.55rem, 4.8vw, 2.05rem);
    font-weight: 900;
    line-height: 1.15;
    letter-spacing: -0.02em;
    color: var(--color-ink, #2b2440);
    text-wrap: balance;
  }

  .error-body {
    margin: 0;
    max-width: 34ch;
    font-size: 0.95rem;
    font-weight: 600;
    line-height: 1.55;
    color: var(--color-ink-muted, #554c68);
  }

  .error-actions {
    margin-top: var(--sp-3, 12px);
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: var(--sp-3, 12px);
    width: 100%;
  }

  .error-actions :global(.btn) {
    text-decoration: none;
    min-height: 44px;
  }
</style>
