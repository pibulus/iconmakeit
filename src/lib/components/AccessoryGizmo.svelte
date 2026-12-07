<script>
  // ===================================================================
  // AccessoryGizmo — Direct drag, scale, and rotate handles right on
  // the gremlin canvas. Replaces the sidebar placement slider wall.
  // ===================================================================
  import { createEventDispatcher } from "svelte";
  import { getAccessory } from "$lib/components/mascot/accessories.js";

  export let accessories = [];
  export let scale = 1;
  export let x = 0;
  export let y = 0;
  export let rotate = 0;
  export let disabled = false;

  const dispatch = createEventDispatcher();

  let layerEl;
  let activeMode = ""; // "" | "move" | "scale" | "rotate"
  let readout = "";

  let dragStart = null;

  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  $: hasPlacementOffset =
    Math.abs(x) > 1 ||
    Math.abs(y) > 1 ||
    Math.abs(scale - 1) > 0.015 ||
    Math.abs(rotate) > 0.5;

  // Frame the gizmo tightly around whichever accessory slots are currently worn
  // (hat-only frames the crown, eye/mouth frames the face, combo frames both).
  $: frameBox = computeFrameBox(accessories);

  function computeFrameBox(list) {
    const anchors = new Set(
      (list || [])
        .filter((n) => n && n !== "none")
        .map((n) => getAccessory(n)?.anchor || "headTop"),
    );
    const hasHat = anchors.has("headTop");
    const hasFace = anchors.has("faceCenter");
    const hasChin = anchors.has("chin");

    if (hasHat && !hasFace && !hasChin) {
      return { left: 16, top: -6, width: 68, height: 34 };
    }
    if (!hasHat && hasFace && !hasChin) {
      return { left: 22, top: 32, width: 58, height: 32 };
    }
    if (!hasHat && !hasFace && hasChin) {
      return { left: 22, top: 50, width: 62, height: 28 };
    }
    if (!hasHat && hasFace && hasChin) {
      return { left: 20, top: 32, width: 64, height: 46 };
    }
    // Hat + face/chin combo
    return { left: 15, top: -4, width: 72, height: 78 };
  }

  function svgCenterPx() {
    const rect = layerEl?.getBoundingClientRect();
    if (!rect || !rect.width) return { cx: 0, cy: 0, pxPerUnit: 0.25 };
    // Mascot SVG viewBox is 0 0 1024 1024 and fills layerEl
    return {
      cx: rect.left + rect.width * 0.5 + (x / 1024) * rect.width,
      cy: rect.top + rect.height * 0.5 + (y / 1024) * rect.height,
      pxPerUnit: rect.width / 1024,
    };
  }

  function emit(patch) {
    dispatch("change", patch);
  }

  function startMove(e) {
    if (disabled || e.button !== 0) return;
    e.stopPropagation();
    const { pxPerUnit } = svgCenterPx();
    activeMode = "move";
    readout = "";
    dragStart = {
      pointerId: e.pointerId,
      clientX: e.clientX,
      clientY: e.clientY,
      moved: false,
      startX: x,
      startY: y,
      pxPerUnit: pxPerUnit || 0.25,
    };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  }

  function startScale(e) {
    if (disabled || e.button !== 0) return;
    e.stopPropagation();
    const { cx, cy } = svgCenterPx();
    const dist = Math.hypot(e.clientX - cx, e.clientY - cy) || 1;
    activeMode = "scale";
    readout = `${Math.round(scale * 100)}%`;
    dragStart = {
      pointerId: e.pointerId,
      cx,
      cy,
      startDist: dist,
      startScale: scale,
    };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  }

  function startRotate(e) {
    if (disabled || e.button !== 0) return;
    e.stopPropagation();
    const { cx, cy } = svgCenterPx();
    const ang = Math.atan2(e.clientY - cy, e.clientX - cx);
    activeMode = "rotate";
    readout = `${Math.round(rotate)}°`;
    dragStart = {
      pointerId: e.pointerId,
      cx,
      cy,
      startAngle: ang,
      startRotate: rotate,
    };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  }

  function onPointerMove(e) {
    if (!activeMode || !dragStart) return;
    e.stopPropagation();

    if (activeMode === "move") {
      const dxPx = e.clientX - dragStart.clientX;
      const dyPx = e.clientY - dragStart.clientY;
      if (!dragStart.moved && Math.hypot(dxPx, dyPx) < 4) return;
      dragStart.moved = true;
      const nx = Math.round(
        clamp(dragStart.startX + dxPx / dragStart.pxPerUnit, -260, 260),
      );
      const ny = Math.round(
        clamp(dragStart.startY + dyPx / dragStart.pxPerUnit, -260, 260),
      );
      readout = `${nx >= 0 ? "+" : ""}${nx}, ${ny >= 0 ? "+" : ""}${ny}`;
      emit({ accessoryX: nx, accessoryY: ny });
      return;
    }

    if (activeMode === "scale") {
      const dist = Math.hypot(e.clientX - dragStart.cx, e.clientY - dragStart.cy);
      const nextScale =
        Math.round(
          clamp(dragStart.startScale * (dist / dragStart.startDist), 0.6, 1.6) *
            100,
        ) / 100;
      readout = `${Math.round(nextScale * 100)}%`;
      emit({ accessoryScale: nextScale });
      return;
    }

    if (activeMode === "rotate") {
      const ang = Math.atan2(e.clientY - dragStart.cy, e.clientX - dragStart.cx);
      let deltaDeg = ((ang - dragStart.startAngle) * 180) / Math.PI;
      if (deltaDeg > 180) deltaDeg -= 360;
      if (deltaDeg < -180) deltaDeg += 360;
      const nextRot = Math.round(clamp(dragStart.startRotate + deltaDeg, -45, 45));
      readout = `${nextRot}°`;
      emit({ accessoryRotate: nextRot });
    }
  }

  function endPointer(e) {
    if (!activeMode) return;
    e.stopPropagation();
    const wasTap = activeMode === "move" && dragStart && !dragStart.moved;
    try {
      e.currentTarget.releasePointerCapture?.(e.pointerId);
    } catch {
      /* ignore */
    }
    activeMode = "";
    dragStart = null;
    readout = "";
    if (wasTap) {
      dispatch("tap");
    } else {
      dispatch("commit");
    }
  }

  function handleKeydown(e) {
    if (disabled) return;
    const step = e.shiftKey ? 24 : 8;
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      emit({ accessoryX: clamp(x - step, -260, 260) });
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      emit({ accessoryX: clamp(x + step, -260, 260) });
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      emit({ accessoryY: clamp(y - step, -260, 260) });
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      emit({ accessoryY: clamp(y + step, -260, 260) });
    } else if (e.key === "[") {
      e.preventDefault();
      emit({ accessoryRotate: clamp(rotate - 3, -45, 45) });
    } else if (e.key === "]") {
      e.preventDefault();
      emit({ accessoryRotate: clamp(rotate + 3, -45, 45) });
    } else if (e.key === "-" || e.key === "_") {
      e.preventDefault();
      emit({
        accessoryScale: Math.round(clamp(scale - 0.06, 0.6, 1.6) * 100) / 100,
      });
    } else if (e.key === "=" || e.key === "+") {
      e.preventDefault();
      emit({
        accessoryScale: Math.round(clamp(scale + 0.06, 0.6, 1.6) * 100) / 100,
      });
    } else if (e.key === "0") {
      e.preventDefault();
      dispatch("reset");
    }
  }
</script>

{#if accessories.length && !disabled}
  <div
    bind:this={layerEl}
    class="gizmo-layer"
    class:is-active={!!activeMode}
    aria-hidden="false"
  >
    <!-- Mirrors Mascot's exact transform around center (50%, 50%) -->
    <div
      class="gizmo-space"
      style={`transform: translate(${(x / 1024) * 100}%, ${(y / 1024) * 100}%) rotate(${rotate}deg) scale(${scale});`}
    >
      <div
        class="gizmo-frame"
        style={`left:${frameBox.left}%;top:${frameBox.top}%;width:${frameBox.width}%;height:${frameBox.height}%;`}
      >
        <button
          type="button"
          class="gizmo-drag-area"
          aria-label="Drag accessories to move. Use arrow keys to nudge, brackets to rotate, plus or minus to resize, zero to reset."
          on:pointerdown={startMove}
          on:pointermove={onPointerMove}
          on:pointerup={endPointer}
          on:pointercancel={endPointer}
          on:keydown={handleKeydown}
        ></button>

        <!-- Top rotate lollipop -->
        <div class="rot-stem" aria-hidden="true"></div>
        <button
          type="button"
          class="gizmo-handle handle-rotate"
          title="Drag to rotate props"
          aria-label="Drag to rotate props"
          on:pointerdown={startRotate}
          on:pointermove={onPointerMove}
          on:pointerup={endPointer}
          on:pointercancel={endPointer}
        >
          ↻
        </button>

        <!-- Bottom-right scale corner -->
        <button
          type="button"
          class="gizmo-handle handle-scale"
          title="Drag to resize props"
          aria-label="Drag to resize props"
          on:pointerdown={startScale}
          on:pointermove={onPointerMove}
          on:pointerup={endPointer}
          on:pointercancel={endPointer}
        >
          ⤡
        </button>

        <!-- Quick snap-back button when adjusted -->
        {#if hasPlacementOffset}
          <button
            type="button"
            class="gizmo-handle handle-reset"
            title="Snap props back to default fit"
            aria-label="Reset prop fit"
            on:pointerdown|stopPropagation
            on:click|stopPropagation={() => dispatch("reset")}
          >
            ↺
          </button>
        {/if}

        {#if readout}
          <span class="gizmo-readout" aria-live="polite">{readout}</span>
        {/if}
      </div>
    </div>
  </div>
{/if}

<style>
  .gizmo-layer {
    position: absolute;
    inset: 0;
    pointer-events: none;
    z-index: 6;
    overflow: visible;
  }

  .gizmo-space {
    position: absolute;
    inset: 0;
    transform-origin: 50% 50%;
    pointer-events: none;
  }

  .gizmo-frame {
    position: absolute;
    pointer-events: none;
    border-radius: 16px;
    border: 2px dashed rgba(124, 92, 219, 0.34);
    background: transparent;
    transition:
      border-color 140ms ease,
      background-color 140ms ease;
  }

  .gizmo-drag-area {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    padding: 0;
    border: 0;
    border-radius: inherit;
    background: transparent;
    pointer-events: auto;
    cursor: grab;
    touch-action: none;
  }

  .gizmo-drag-area:focus-visible {
    outline: 3px solid var(--color-purple, #7c5cdb);
    outline-offset: 2px;
  }

  .gizmo-frame:hover,
  .gizmo-frame:focus-within,
  .gizmo-layer.is-active .gizmo-frame {
    border-color: var(--color-purple, #7c5cdb);
    background: rgba(124, 92, 219, 0.05);
  }

  .gizmo-layer.is-active .gizmo-drag-area {
    cursor: grabbing;
  }

  .rot-stem {
    position: absolute;
    left: 50%;
    top: -18px;
    width: 2px;
    height: 18px;
    transform: translateX(-50%);
    background: var(--color-purple, #7c5cdb);
    opacity: 0.45;
    pointer-events: none;
    transition: opacity 140ms ease;
  }

  .gizmo-frame:hover .rot-stem,
  .gizmo-frame:focus-within .rot-stem,
  .gizmo-layer.is-active .rot-stem {
    opacity: 1;
  }

  .gizmo-handle {
    position: absolute;
    pointer-events: auto;
    width: 28px;
    height: 28px;
    padding: 0;
    border-radius: 50%;
    border: 2px solid var(--color-ink, #1e1714);
    background: var(--color-white, #fffef7);
    color: var(--color-ink, #1e1714);
    font-size: 0.78rem;
    font-weight: 900;
    line-height: 1;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    box-shadow: 0 2px 0 0 var(--color-ink, #1e1714);
    touch-action: none;
    opacity: 0.62;
    transition:
      opacity 140ms ease,
      transform 140ms var(--ease-bounce, ease),
      background 140ms ease;
  }

  .gizmo-frame:hover .gizmo-handle,
  .gizmo-frame:focus-within .gizmo-handle,
  .gizmo-layer.is-active .gizmo-handle {
    opacity: 1;
  }

  .gizmo-handle:hover {
    background: var(--color-butter, #ffe9a8);
    transform: scale(1.12);
  }

  .handle-rotate {
    left: 50%;
    top: -38px;
    transform: translateX(-50%);
    cursor: grab;
  }

  .handle-rotate:hover {
    transform: translateX(-50%) scale(1.12);
  }

  .handle-scale {
    right: -13px;
    bottom: -13px;
    cursor: nwse-resize;
    background: var(--color-butter, #ffe9a8);
  }

  .handle-reset {
    left: -13px;
    top: -13px;
    cursor: pointer;
    background: var(--color-card, #fbf1e4);
  }

  .gizmo-readout {
    position: absolute;
    left: 50%;
    bottom: -30px;
    transform: translateX(-50%);
    padding: 2px 9px;
    border-radius: 999px;
    border: 2px solid var(--color-ink, #1e1714);
    background: var(--color-ink, #1e1714);
    color: var(--color-white, #fffef7);
    font-size: 0.68rem;
    font-weight: 800;
    white-space: nowrap;
    pointer-events: none;
  }

  @media (pointer: coarse) {
    .gizmo-handle {
      width: 34px;
      height: 34px;
      opacity: 0.92;
    }
    .handle-rotate {
      top: -42px;
    }
  }
</style>
