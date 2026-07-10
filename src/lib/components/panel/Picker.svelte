<script>
  // Reusable labelled picker — pastel chips, "on" state highlighted.
  // Used for shapes / accessories / gradients. Emits on:change with the value.
  //
  //   <Picker label="Character" {options} {value} on:change={(e) => character = e.detail} />
  //
  // `options` can be a string[] OR an array of { value, label, icon?, swatch? }:
  //   icon   — raw SVG markup rendered inside the chip (silhouettes, hats).
  //            Any option with an icon renders as a TILE (art above label).
  //   swatch — CSS background (e.g. a linear-gradient) rendered as a dot.
  // Plain options render as text pills. Tiles keep a light fill when selected
  // so the artwork stays readable.
  import { createEventDispatcher } from "svelte";

  export let label = "";
  export let options = []; // string[] | { value, label, icon?, swatch? }[]
  export let value = null; // single mode: the selected value; multi mode: array
  export let columns = 0; // 0 = centered wrap; >0 = fixed grid columns
  export let multi = false; // true = toggle multiple chips on/off (value is array)

  const dispatch = createEventDispatcher();

  // Stable id for aria wiring (label <-> group).
  const uid = `picker-${Math.random().toString(36).slice(2, 8)}`;

  // Normalize to { value, label } and prettify dash/underscore names.
  $: items = options.map((o) =>
    typeof o === "object" && o !== null
      ? { ...o, label: o.label ?? prettify(o.value) }
      : { value: o, label: prettify(o) },
  );

  $: hasTiles = items.some((i) => i.icon);
  $: selected = multi ? new Set(Array.isArray(value) ? value : []) : null;

  function prettify(s) {
    return String(s).replace(/[-_]/g, " ");
  }

  function isOn(v) {
    return multi ? selected.has(v) : value === v;
  }

  function pick(v) {
    if (multi) {
      const next = new Set(selected);
      next.has(v) ? next.delete(v) : next.add(v);
      dispatch("change", [...next]);
    } else {
      if (v === value) return;
      value = v;
      dispatch("change", v);
    }
  }
</script>

<div class="picker">
  {#if label}
    <span class="picker-label" id={uid}>{label}</span>
  {/if}
  <div
    class="chips"
    class:grid={columns > 0}
    class:tiles={hasTiles}
    style={columns > 0 ? `--cols:${columns}` : ""}
    role="group"
    aria-labelledby={label ? uid : undefined}
  >
    {#each items as item (item.value)}
      <button
        type="button"
        class="chip"
        class:tile={item.icon}
        class:on={isOn(item.value)}
        aria-pressed={isOn(item.value)}
        on:click={() => pick(item.value)}
      >
        {#if item.icon}
          <span class="chip-art" aria-hidden="true">{@html item.icon}</span>
        {/if}
        {#if item.swatch}
          <span class="chip-dot" style="background:{item.swatch}" aria-hidden="true"></span>
        {/if}
        <span class="chip-label">{item.label}</span>
      </button>
    {/each}
  </div>
</div>

<style>
  .picker {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);           /* 8px */
  }
  .picker-label {
    font-size: var(--text-label);
    font-weight: var(--fw-label);
    text-transform: uppercase;
    letter-spacing: 0.09em;
    color: var(--color-ink-faint);
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;    /* partial rows self-balance — no orphan gap */
    gap: var(--sp-2);           /* 8px — clean grid-aligned gaps */
  }
  .chips.grid {
    display: grid;
    grid-template-columns: repeat(var(--cols, 3), minmax(0, 1fr));
    gap: var(--sp-2);
  }

  /* The chip: neo-toybrut pill — chunky border, soft fill, raised selected */
  .chip {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: var(--sp-2);
    border-radius: var(--radius-full);
    border: var(--border-chip) solid rgba(147, 51, 234, 0.2);
    background: rgba(255, 255, 255, 0.72);
    min-height: 40px;
    padding: 0.4rem var(--sp-3);
    font-size: var(--text-body);
    font-weight: 700;
    text-transform: capitalize;
    color: var(--color-ink);
    cursor: pointer;
    /* Tactile: spring scale + lift — compositor-only */
    transition:
      background 140ms ease,
      border-color 140ms ease,
      color 140ms ease,
      box-shadow 160ms var(--ease-bounce),
      transform 160ms var(--ease-bounce);
  }
  .chips.grid .chip {
    text-align: center;
    border-radius: var(--radius-lg);  /* 16px: softer rectangle for grid layout */
  }

  /* Hover: magnify lift with spring — pressable feel */
  .chip:hover {
    transform: translateY(-3px) scale(1.04);
    border-color: rgba(147, 51, 234, 0.5);
    background: rgba(255, 255, 255, 0.98);
    box-shadow: 0 6px 16px rgba(147, 51, 234, 0.15);
  }
  /* Press: micro-bounce snap — click feels real */
  .chip:active {
    transform: scale(0.95) translateY(1px);
    box-shadow: none;
    transition:
      transform 80ms var(--ease-spring),
      box-shadow 80ms ease;
  }
  .chip:focus-visible {
    box-shadow: 0 0 0 3px rgba(147, 51, 234, 0.35);
  }

  /* Selected: full neo-toybrut raised state */
  .chip.on {
    background: var(--color-purple);
    border-color: var(--color-purple-deep);
    color: var(--color-white);
    box-shadow: var(--shadow-chip-on);
    transform: translateY(0);
  }
  .chip.on:hover {
    transform: translateY(-3px) scale(1.04);
    box-shadow:
      0 7px 0 0 rgba(147, 51, 234, 0.32),
      0 8px 20px rgba(147, 51, 234, 0.22);
  }
  .chip.on:active {
    transform: scale(0.95) translateY(1px);
    box-shadow: 0 1px 0 0 rgba(147, 51, 234, 0.3);
  }

  /* ── Tiles: artwork above a small label (shapes / accessories) ── */
  .chip.tile {
    flex-direction: column;
    gap: var(--sp-1);
    min-height: 0;
    padding: var(--sp-2) var(--sp-2) var(--sp-1);
    border-radius: var(--radius-lg);
    flex: 0 0 auto;
  }
  .chips.grid .chip.tile {
    width: 100%;
  }
  .chip-art {
    display: block;
    width: 44px;
    height: 44px;
    color: var(--color-ink);      /* silhouettes use currentColor */
    pointer-events: none;
  }
  .chip-art :global(svg) {
    display: block;
    width: 100%;
    height: 100%;
    overflow: visible;
  }
  .chip.tile .chip-label {
    font-size: 0.68rem;
    font-weight: var(--fw-label);
    letter-spacing: 0.02em;
    line-height: 1.1;
  }
  /* Selected tile: keep the art readable — light fill, strong border */
  .chip.tile.on {
    background: var(--color-purple-mist);
    border-color: var(--color-purple);
    color: var(--color-purple-deep);
    box-shadow: var(--shadow-chip-on);
  }
  .chip.tile.on .chip-art {
    color: var(--color-purple-deep);
  }

  /* ── Gradient swatch dot ── */
  .chip-dot {
    width: 22px;
    height: 22px;
    border-radius: 50%;
    border: 2px solid rgba(43, 36, 64, 0.35);
    flex-shrink: 0;
    pointer-events: none;
  }

  @media (prefers-reduced-motion: reduce) {
    .chip {
      transition: background 140ms ease, border-color 140ms ease, color 140ms ease, box-shadow 140ms ease;
    }
    .chip:hover  { transform: none; }
    .chip:active { transform: none; }
  }
</style>
