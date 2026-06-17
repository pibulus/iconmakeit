<script>
  import "../app.css";
  import { onMount } from "svelte";
  import {
    GradientDefs,
    defineMascotThemes,
    ensureMascotThemeStyles,
  } from "$lib/components/mascot";
  import { iconThemes } from "$lib/mascotThemes.js";

  defineMascotThemes(iconThemes, { fallback: "purple" });
  onMount(() => ensureMascotThemeStyles());
</script>

<svg width="0" height="0" style="position: absolute" aria-hidden="true">
  <defs>
    <GradientDefs />
  </defs>
</svg>

<slot />
