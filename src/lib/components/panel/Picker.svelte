<script>
  // Reusable labelled chip-row picker — pastel rounded chips, "on" state highlighted.
  // Used for character / hat / gradient. Emits on:change with the picked value.
  //
  //   <Picker label="Character" {options} {value} on:change={(e) => character = e.detail} />
  //
  // `options` can be a string[] OR an array of { value, label } so callers can
  // show pretty labels while keeping machine values.
  import { createEventDispatcher } from "svelte";

  export let label = "";
  export let options = []; // string[] | { value, label }[]
  export let value = null; // currently-selected value
  export let columns = 0; // 0 = wrap freely; >0 = fixed grid columns

  const dispatch = createEventDispatcher();

  // Stable id for aria wiring (label <-> group).
  const uid = `picker-${Math.random().toString(36).slice(2, 8)}`;

  // Normalize to { value, label } and prettify dash/underscore names.
  $: items = options.map((o) =>
    typeof o === "object" && o !== null
      ? { value: o.value, label: o.label ?? prettify(o.value) }
      : { value: o, label: prettify(o) },
  );

  function prettify(s) {
    return String(s).replace(/[-_]/g, " ");
  }

  function pick(v) {
    if (v === value) return;
    value = v;
    dispatch("change", v);
  }
</script>

<div class="picker">
  {#if label}
    <span class="picker-label" id={uid}>{label}</span>
  {/if}
  <div
    class="chips"
    class:grid={columns > 0}
    style={columns > 0 ? `--cols:${columns}` : ""}
    role="group"
    aria-labelledby={label ? uid : undefined}
  >
    {#each items as item (item.value)}
      <button
        type="button"
        class="chip"
        class:on={value === item.value}
        aria-pressed={value === item.value}
        on:click={() => pick(item.value)}
      >
        {item.label}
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
    gap: var(--sp-2);           /* 8px — clean grid-aligned gaps */
  }
  .chips.grid {
    display: grid;
    grid-template-columns: repeat(var(--cols, 3), minmax(0, 1fr));
    gap: var(--sp-2);
  }

  /* The chip: neo-toybrut pill — chunky border, soft fill, raised selected */
  .chip {
    border-radius: var(--radius-full);
    border: var(--border-chip) solid rgba(147, 51, 234, 0.2);
    background: rgba(255, 255, 255, 0.72);
    min-height: 44px;
    padding: 0.5rem var(--sp-3);  /* 0.5rem 12px */
    font-size: var(--text-body);
    font-weight: 700;
    text-transform: capitalize;
    color: var(--color-ink);
    cursor: pointer;
    /* All transforms/opacity — never layout — for paint-efficient transitions */
    transition:
      background var(--t-base),
      border-color var(--t-base),
      color var(--t-base),
      box-shadow var(--t-base),
      transform var(--t-fast);
  }
  .chips.grid .chip {
    text-align: center;
    border-radius: var(--radius-lg);  /* 16px: softer rectangle for grid layout */
  }

  /* Hover: lift + purple border */
  .chip:hover {
    transform: translateY(-2px);
    border-color: rgba(147, 51, 234, 0.5);
    background: rgba(255, 255, 255, 0.95);
    box-shadow: 0 4px 12px rgba(147, 51, 234, 0.12);
  }
  /* Press: snap back down */
  .chip:active {
    transform: translateY(1px);
    box-shadow: none;
  }
  .chip:focus-visible {
    box-shadow: 0 0 0 3px rgba(147, 51, 234, 0.35);
  }

  /* Selected: full neo-toybrut raised state */
  .chip.on {
    background: var(--color-purple);
    border-color: var(--color-purple-deep);
    color: var(--color-white);
    /* The "raised button" shadow is the signature neo-toybrut move */
    box-shadow: var(--shadow-chip-on);
    transform: translateY(0);  /* reset so hover lift still works */
  }
  .chip.on:hover {
    transform: translateY(-2px);
    box-shadow:
      0 6px 0 0 rgba(147, 51, 234, 0.32),
      0 6px 18px rgba(147, 51, 234, 0.2);
  }
</style>
