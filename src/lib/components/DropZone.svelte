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
    if (!isPng(file)) {
      status = "error";
      errorMsg = "PNG only, please — give me a transparent-ish little drawing.";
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
      errorMsg = err?.message || "Tracing fell over. Try another PNG?";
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
    on:change={onInputChange}
    tabindex="-1"
  />

  {#if status === "tracing"}
    <div class="state">
      <span class="spinner" aria-hidden="true"></span>
      <p class="big">tracing…</p>
      <p class="sub">{fileName}</p>
    </div>
  {:else if thumbUrl}
    <div class="state">
      <img class="thumb" src={thumbUrl} alt="Uploaded preview" />
      <p class="big truncate" title={fileName}>{fileName}</p>
      {#if status === "done"}
        <p class="sub ok">traced! tap to swap</p>
      {:else if status === "error"}
        <p class="sub bad">{errorMsg}</p>
        <p class="sub">tap to retry</p>
      {/if}
    </div>
  {:else}
    <div class="state">
      <span class="emoji" aria-hidden="true">🎨</span>
      <p class="big">Drop a PNG</p>
      <p class="sub">or tap to pick one</p>
      {#if status === "error"}
        <p class="sub bad">{errorMsg}</p>
      {/if}
    </div>
  {/if}
</div>

<style>
  .dropzone {
    position: relative;
    display: grid;
    place-items: center;
    width: 100%;
    min-height: 160px;
    padding: 1.25rem;
    border-radius: 1.25rem;
    border: 3px dashed rgba(147, 51, 234, 0.35);
    background: rgba(255, 255, 255, 0.55);
    cursor: pointer;
    text-align: center;
    transition:
      border-color 0.18s ease,
      background 0.18s ease,
      transform 0.12s ease;
  }
  .dropzone:hover {
    transform: translateY(-1px);
    border-color: rgba(147, 51, 234, 0.6);
    background: rgba(255, 255, 255, 0.75);
  }
  .dropzone:focus-visible {
    outline: none;
    border-color: #9333ea;
    box-shadow: 0 0 0 4px rgba(147, 51, 234, 0.22);
  }
  .dropzone.dragging {
    border-color: #9333ea;
    border-style: solid;
    background: rgba(244, 114, 182, 0.12);
    transform: scale(1.01);
  }
  .dropzone.busy {
    cursor: progress;
    border-style: solid;
    border-color: rgba(147, 51, 234, 0.5);
  }
  .dropzone.error {
    border-color: rgba(239, 68, 68, 0.55);
  }

  .state {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.35rem;
  }
  .emoji {
    font-size: 2rem;
    line-height: 1;
  }
  .big {
    font-size: 1rem;
    font-weight: 800;
    color: #6b21a8;
  }
  .sub {
    font-size: 0.78rem;
    font-weight: 600;
    color: #9b8fae;
  }
  .sub.ok {
    color: #16a34a;
  }
  .sub.bad {
    color: #dc2626;
  }
  .truncate {
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .thumb {
    width: 72px;
    height: 72px;
    object-fit: contain;
    border-radius: 0.85rem;
    border: 2px solid rgba(0, 0, 0, 0.08);
    background: repeating-conic-gradient(#f3f0f7 0% 25%, #fff 0% 50%) 0 / 16px
      16px;
  }

  .spinner {
    width: 32px;
    height: 32px;
    border-radius: 999px;
    border: 4px solid rgba(147, 51, 234, 0.25);
    border-top-color: #9333ea;
    animation: spin 0.7s linear infinite;
  }
  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }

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
