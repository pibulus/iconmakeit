<script>
  import {
    Mascot,
    getAccessoryNames,
    getCharacterNames,
    getAccessory,
    getCharacterUrl,
  } from "$lib/components/mascot";
  import { setTheme } from "$lib/components/mascot";

  let mascot;
  let character = "ghost";
  let accessory = "none";
  let theme = "purple";

  const characters = getCharacterNames();
  const hats = getAccessoryNames();
  const themes = ["purple", "sunset", "mint", "bubblegum"];

  function pickTheme(t) {
    theme = t;
    setTheme(t);
  }

  function label(s) {
    return s.replace(/-/g, " ");
  }
</script>

<svelte:head>
  <title>iconmakeit — dress up a little mascot</title>
</svelte:head>

<main class="mx-auto flex min-h-dvh max-w-lg flex-col items-center gap-6 px-6 py-10">
  <header class="text-center">
    <h1 class="text-5xl font-black tracking-tight text-primary sm:text-6xl">
      iconmakeit
    </h1>
    <p class="mt-2 text-gray-600">
      Pick a face. Give it a hat. Paint it. Make a little guy.
    </p>
  </header>

  <!-- The star of the show -->
  <div class="mascot-stage">
    <Mascot
      bind:this={mascot}
      {character}
      {accessory}
      {theme}
      ariaLabel="Your mascot"
      on:activate={() => mascot?.pulse()}
    />
  </div>

  <!-- Controls -->
  <section class="w-full space-y-4">
    <div class="control">
      <span class="control-label" id="lbl-character">Character</span>
      <div class="chips" role="group" aria-labelledby="lbl-character">
        {#each characters as c}
          <button
            class="chip"
            class:on={character === c}
            aria-pressed={character === c}
            on:click={() => (character = c)}
          >
            {label(c)}
          </button>
        {/each}
      </div>
    </div>

    <div class="control">
      <span class="control-label" id="lbl-hat">Hat</span>
      <div class="chips" role="group" aria-labelledby="lbl-hat">
        {#each hats as h}
          <button
            class="chip"
            class:on={accessory === h}
            aria-pressed={accessory === h}
            on:click={() => (accessory = h)}
          >
            {label(h)}
          </button>
        {/each}
      </div>
    </div>

    <div class="control">
      <span class="control-label" id="lbl-color">Color</span>
      <div class="chips" role="group" aria-labelledby="lbl-color">
        {#each themes as t}
          <button
            class="chip"
            class:on={theme === t}
            aria-pressed={theme === t}
            on:click={() => pickTheme(t)}
          >
            {label(t)}
          </button>
        {/each}
      </div>
    </div>
  </section>
</main>

<style>
  .mascot-stage {
    width: 220px;
    height: 220px;
  }

  .control {
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
  }
  .control-label {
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
  .chip {
    border-radius: 999px;
    border: 2px solid rgba(0, 0, 0, 0.12);
    background: rgba(255, 255, 255, 0.6);
    padding: 0.35rem 0.85rem;
    font-size: 0.85rem;
    font-weight: 700;
    text-transform: capitalize;
    transition:
      background 0.15s ease,
      border-color 0.15s ease,
      transform 0.1s ease;
  }
  .chip:hover {
    transform: translateY(-1px);
  }
  .chip.on {
    background: #9333ea;
    border-color: #9333ea;
    color: #fff;
  }
</style>
