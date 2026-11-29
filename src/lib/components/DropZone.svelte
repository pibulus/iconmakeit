<script>
  // ===================================================================
  // DropZone — drop (or click) a PNG, get a traced mascot back.
  // ===================================================================
  //
  // Cute pastel drag-&-drop. On a file it:
  //   1. dispatches on:file { file } (so the page can stash the source)
  //   2. POSTs the PNG to /api/trace as FormData
  //   3. dispatches on:traced { contractSvg, renderSvg } on success
  // Shows a thumbnail + filename, a "tracing…" state, and errors inline.

  import { createEventDispatcher } from "svelte";

  const dispatch = createEventDispatcher();

  // Where the tracer lives (overridable for tests / different mounts).
  export let endpoint = "/api/trace";
  // Accepted upload types. PNG is the contract; keep it tight but friendly.
  export let accept = "image/png";
  // When true, dropping a PNG is gated (Contributor perk) — dispatch `locked`
  // instead of tracing, so the parent can nudge to the Contributor modal.
  export let locked = false;

  let fileInput;
  let dragging = false;
  let status = "idle"; // 'idle' | 'tracing' | 'done' | 'error'
  let errorMsg = "";
  let fileName = "";
  let thumbUrl = ""; // object URL for the preview thumbnail

  function openPicker() {
    if (status === "tracing") return;
    fileInput?.click();
  }

  function onKeydown(e) {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      openPicker();
    }
  }

  function onInputChange(e) {
    const file = e.currentTarget.files?.[0];
    if (file) handleFile(file);
    // reset so picking the same file again still fires change
    e.currentTarget.value = "";
  }

  function onDrop(e) {
    e.preventDefault();
    dragging = false;
    const file = e.dataTransfer?.files?.[0];
    if (file) handleFile(file);
  }

  function onDragOver(e) {
    e.preventDefault();
    dragging = true;
  }

  function onDragLeave(e) {
    e.preventDefault();
    dragging = false;
  }

  function isPng(file) {
    return file.type === "image/png" || /\.png$/i.test(file.name);
  }

  async function handleFile(file) {
    if (locked) {
      dispatch("locked");
      return;
    }
    if (!isPng(file)) {
      status = "error";
      errorMsg = "PNG files work here — drop a transparent drawing.";
      return;
    }

    // swap the thumbnail
    if (thumbUrl) URL.revokeObjectURL(thumbUrl);
    thumbUrl = URL.createObjectURL(file);
    fileName = file.name;
    errorMsg = "";

    // let the page record the raw source immediately
    dispatch("file", { file });

    await trace(file);
  }

  async function trace(file) {
    status = "tracing";
    errorMsg = "";
    try {
      const body = new FormData();
      body.append("file", file, file.name);

      const res = await fetch(endpoint, { method: "POST", body });
      if (!res.ok) {
        const text = await res.text().catch(() => "");
        throw new Error(text || `tracer said ${res.status}`);
      }

      const data = await res.json();
      const contractSvg = data.contractSvg ?? data.svg ?? "";
      const renderSvg = data.renderSvg ?? data.render ?? "";
      if (!contractSvg) throw new Error("tracer returned no contract SVG");

      status = "done";
      dispatch("traced", { contractSvg, renderSvg });
    } catch (err) {
      status = "error";
      const raw = err?.message || "";
      errorMsg =
        raw && !/^tracer (said|returned)/i.test(raw)
          ? raw
          : "Tracing couldn't read that PNG — try another drawing.";
    }
  }
</script>

<div
  class="dropzone"
  class:dragging
  class:busy={status === "tracing"}
  class:error={status === "error"}
  role="button"
  tabindex="0"
  aria-label="Upload a PNG to trace into a mascot"
  aria-busy={status === "tracing"}
  on:click={openPicker}
  on:keydown={onKeydown}
  on:drop={onDrop}
  on:dragover={onDragOver}
  on:dragleave={onDragLeave}
>
  <input
    bind:this={fileInput}
    type="file"
    {accept}
    class="sr-only"
    aria-label="Upload a PNG to trace into a mascot"
    on:change={onInputChange}
    tabindex="-1"
  />

  {#if status === "tracing"}
    <div class="state" role="status" aria-live="polite">
      <span class="spinner" aria-hidden="true"></span>
      <p class="big">Vectorizing artwork</p>
      <p class="sub">{fileName}</p>
    </div>
  {:else if thumbUrl}
    <div class="state">
      <img class="thumb" src={thumbUrl} alt="Uploaded preview" />
      <p class="big truncate" title={fileName}>{fileName}</p>
      {#if status === "done"}
        <p class="sub ok" role="status" aria-live="polite">Looking sharp — tap to swap</p>
      {:else if status === "error"}
        <p class="sub bad" role="alert">{errorMsg}</p>
        <p class="sub">Tap to try another file</p>
      {/if}
    </div>
  {:else}
    <div class="state">
      <span class="emoji" aria-hidden="true">🎨</span>
      <p class="big">Drop a PNG here</p>
      <p class="sub">Transparent background works best</p>
      {#if status === "error"}
        <p class="sub bad" role="alert">{errorMsg}</p>
      {/if}
    </div>
  {/if}
</div>

<style>
  /* ── DropZone shell ── */
  .dropzone {
    position: relative;
    display: grid;
    place-items: center;
    width: 100%;
    min-height: 136px;          /* 17 × 8px — tighter, less dead space */
    padding: var(--sp-3);       /* 12px */
    border-radius: var(--radius-xl);   /* 20px */
    border: var(--border-stage) dashed rgba(147, 51, 234, 0.38);
    background: rgba(255, 255, 255, 0.58);
    cursor: pointer;
    text-align: center;
    transition:
      border-color 140ms ease,
      background 140ms ease,
      box-shadow 180ms var(--ease-bounce),
      transform 180ms var(--ease-bounce);
  }
  .dropzone:hover {
    transform: translateY(-3px) scale(1.015);
    border-color: rgba(147, 51, 234, 0.65);
    background: rgba(255, 255, 255, 0.88);
    box-shadow: 0 10px 28px rgba(147, 51, 234, 0.12);
  }
  .dropzone:focus-visible {
    outline: none;
    border-color: var(--color-purple);
    border-style: solid;
    box-shadow: 0 0 0 4px rgba(147, 51, 234, 0.22);
  }
  .dropzone.dragging {
    border-color: var(--color-purple);
    border-style: solid;
    background: var(--color-pink-mist);
    /* Whimsy: a little bounce when something's dragged over */
    transform: scale(1.025);
    box-shadow: 0 12px 32px rgba(147, 51, 234, 0.2);
    animation: drop-pulse 1.4s ease-in-out infinite alternate;
  }
  @keyframes drop-pulse {
    from { border-color: var(--color-purple); }
    to   { border-color: var(--color-pink-bright); }
  }
  .dropzone.busy {
    cursor: progress;
    border-style: solid;
    border-color: rgba(147, 51, 234, 0.55);
    background: var(--color-purple-mist);
  }
  .dropzone.error {
    border-color: rgba(166, 60, 58, 0.52);
    background: rgba(253, 242, 240, 0.85);
  }

  /* ── Content states ── */
  .state {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--sp-1);           /* 4px — tighter content stack */
  }
  .emoji {
    font-size: 2rem;
    line-height: 1;
    margin-bottom: var(--sp-1);
  }
  .big {
    font-size: 0.97rem;
    font-weight: var(--fw-label);
    color: var(--color-purple-deep);
    line-height: 1.3;
  }
  .sub {
    font-size: var(--text-hint);
    font-weight: var(--fw-body);
    color: var(--color-ink-faint);
    line-height: 1.4;
  }
  .sub.ok {
    color: var(--color-success);
    font-weight: 700;
  }
  .sub.bad {
    color: var(--color-error);
    font-weight: 700;
  }
  .truncate {
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  /* ── Thumbnail preview ── */
  .thumb {
    width: 72px;
    height: 72px;
    object-fit: contain;
    border-radius: var(--radius-md);   /* 12px */
    border: var(--border-chip) solid rgba(147, 51, 234, 0.15);
    /* Subtle checker for transparency preview */
    background: repeating-conic-gradient(var(--color-lavender-pale) 0% 25%, var(--color-white) 0% 50%) 0 / 16px 16px;
    /* Small shadow so the thumbnail lifts off the zone */
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.06);
    margin-bottom: var(--sp-1);
  }

  /* ── Spinner ── */
  .spinner {
    width: 32px;
    height: 32px;
    border-radius: var(--radius-full);
    border: 4px solid rgba(147, 51, 234, 0.2);
    border-top-color: var(--color-purple);
    animation: spin 0.65s linear infinite;
    margin-bottom: var(--sp-1);
  }
  @keyframes spin {
    to { transform: rotate(360deg); }
  }

  @media (prefers-reduced-motion: reduce) {
    .spinner {
      animation: none;
      border-color: var(--color-purple);
      opacity: 0.55;
    }
    .dropzone {
      transition: border-color 140ms ease, background 140ms ease;
      animation: none;
    }
    .dropzone:hover, .dropzone.dragging {
      transform: none;
    }
  }

  /* ── Screen-reader only ── */
  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    border: 0;
  }
</style>
