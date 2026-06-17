<script>
  /**
   * AppSuffix — the ".app" label tag beside the product name.
   * Reads the current theme from the <html data-theme> attribute so it recolors
   * with the app's theme (Phase C). Self-contained: no store import.
   */
  export let color = "inherit";
  export let size = "35%";
  export let customClass = "";
  export let offsetX = "-0.2em";
  export let offsetY = "6px";
  export let position = "bottom-right";
</script>

<span
  class="app-suffix {customClass} {position}"
  style="--suffix-color: {color}; --suffix-size: {size}; --offset-x: {offsetX}; --offset-y: {offsetY};"
  aria-hidden="true"
>
  <span class="app-text" data-text=".app">.app</span>
</span>

<style>
  .app-suffix {
    display: inline-block;
    color: var(--suffix-color, inherit);
    font-size: var(--suffix-size, 30%);
    font-weight: 700;
    line-height: 1;
    letter-spacing: 0;
    font-kerning: normal;
    position: absolute;
    bottom: 0.15em;
    right: -0.35em;
    font-family: inherit;
    font-variation-settings: inherit;
    transform: translateY(var(--offset-y, 0));
    opacity: 0.95;
    z-index: 1;
    filter: drop-shadow(0 0 2px rgba(0, 0, 0, 0.12));
  }

  .app-text {
    background-clip: text !important;
    -webkit-background-clip: text !important;
    color: transparent !important;
    text-shadow: 0 1px 1px rgba(0, 0, 0, 0.03);
    transition:
      filter 0.22s cubic-bezier(0.34, 1.56, 0.64, 1),
      transform 0.22s cubic-bezier(0.34, 1.56, 0.64, 1);
    display: inline-block;
    position: relative;
    transform-origin: bottom center;
    padding: 0.1em 0;
    /* default: refined violet→orchid house gradient (matches the wordmark) */
    background-image: linear-gradient(
      to bottom right,
      var(--color-purple, #7c5cdb),
      var(--color-pink, #c969a8)
    );
  }

  /* Theme-specific gradients (data-theme on <html>) */
  :global(html[data-theme="warm"]) .app-text {
    background-image: linear-gradient(to bottom right, #ff8159, #ffb86b);
  }
  :global(html[data-theme="cool"]) .app-text {
    background-image: linear-gradient(to bottom right, #22d3ed, #4ade80);
  }
  :global(html[data-theme="vibrant"]) .app-text {
    background-image: linear-gradient(to bottom right, #9333ea, #f472b6);
  }
  :global(html[data-theme="minimal"]) .app-text {
    background-image: linear-gradient(to bottom right, #6b6b6b, #9b9b9b);
  }

  .app-suffix:hover .app-text {
    filter: brightness(1.08) saturate(1.12);
    /* Whimsy: spring-bouncy tilt + slight scale — feels alive */
    transform: rotate(-4deg) scale(1.1) translateY(-2px);
  }

  .bottom-right,
  .bottom-left {
    bottom: -0.92em;
  }
  .top-right,
  .top-left {
    top: -0.5em;
    bottom: auto;
  }
  .bottom-right,
  .top-right {
    right: var(--offset-x, -0.2em);
  }
  .bottom-left,
  .top-left {
    left: var(--offset-x, -0.2em);
    right: auto;
  }

  @media (max-width: 640px) {
    .app-suffix {
      font-size: calc(var(--suffix-size) * 0.95);
    }
    .bottom-right,
    .bottom-left {
      bottom: -0.8em;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .app-suffix:hover,
    .app-suffix:hover .app-text {
      transform: none;
    }
  }
</style>
