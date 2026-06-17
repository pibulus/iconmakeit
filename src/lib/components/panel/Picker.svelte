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
    gap: 0.45rem;
  }
  .picker-label {
    font-size: 0.7rem;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: #9b8fae;
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
  }
  .chips.grid {
    display: grid;
    grid-template-columns: repeat(var(--cols, 3), minmax(0, 1fr));
  }
  .chip {
    border-radius: 999px;
    border: 2px solid rgba(0, 0, 0, 0.12);
    background: rgba(255, 255, 255, 0.6);
    padding: 0.35rem 0.85rem;
    font-size: 0.85rem;
    font-weight: 700;
    text-transform: capitalize;
    color: #2a2233;
    cursor: pointer;
    transition:
      background 0.15s ease,
      border-color 0.15s ease,
      color 0.15s ease,
      transform 0.1s ease,
      box-shadow 0.15s ease;
  }
  .chips.grid .chip {
    text-align: center;
  }
  .chip:hover {
    transform: translateY(-1px);
    border-color: rgba(147, 51, 234, 0.4);
  }
  .chip:active {
    transform: translateY(0);
  }
  .chip:focus-visible {
    outline: 3px solid rgba(147, 51, 234, 0.4);
    outline-offset: 2px;
  }
  .chip.on {
    background: #9333ea;
    border-color: #9333ea;
    color: #fff;
    box-shadow: 0 4px 0 0 rgba(147, 51, 234, 0.25);
  }
</style>
