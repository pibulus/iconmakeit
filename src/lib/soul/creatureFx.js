// ===================================================================
// creatureFx.js — the JUICE. Bounce spring + floating words/kaomoji.
// ===================================================================
//
// This is the one part of glitchpet's `creature.js` worth keeping: the
// click-bounce spring (rapid pokes climb higher and higher, gravity settles
// it) and the ring of floating words/emotes/glitch fragments around the body.
// iconmakeit's <Mascot> already owns blink/eye-track/wobble/colour — so this
// adds ONLY the bounce + floaters, on a wrapper around the mascot, never
// fighting the CSS animations underneath.
//
// Usage: const fx = createCreatureFx({ getBounceEl, getFlayerEl, getPetEl, getMood });
//   fx.poke(strength)   — add upward velocity (stacks → climb)
//   fx.float(text,kind) — spawn one floater ('emote' | 'speech' | 'glitch')
//   fx.burst(n)         — pop n mood emotes
//   fx.startAmbient()   — begin ambient kawaii chatter (returns stop fn)
//   fx.startThinking()  — float drifting dots while the brain is working
//   fx.stopThinking()
//   fx.destroy()        — stop the RAF loop + timers
//
// NOTE: the element refs are passed as GETTERS, not values. Svelte resolves a
// parent's `bind:this` after the child's onMount runs, so capturing the elements
// by value at construction would freeze them as undefined. Getters read live.

import { SOUL } from "./soulConfig.js";

const pick = (a) => a[(Math.random() * a.length) | 0];
const reduce =
  typeof matchMedia !== "undefined" &&
  matchMedia("(prefers-reduced-motion:reduce)").matches;

export function createCreatureFx({
  getBounceEl,
  getFlayerEl,
  getPetEl,
  getMood,
  colour, // optional colour engine — its .frame(now) is driven by this RAF
  onSnap, // optional callback(magnitude, { slingshot }) when user releases a taffy drag
  onBonk, // optional callback() when bouncing off ceiling
}) {
  const mood = () => getMood() || { name: "content", energy: 0.4, glitch: 0 };
  const bounceEl = () => getBounceEl?.() || null;
  const flayerEl = () => getFlayerEl?.() || null;
  const petEl = () => getPetEl?.() || null;

  // —— spring bounce + 2D taffy stretch state ——
  let py = 0; // vertical offset (px, 0 = rest, negative = up)
  let vy = 0; // vertical bounce velocity
  let tx = 0; // horizontal taffy offset (px)
  let ty = 0; // vertical taffy offset (px)
  let vtx = 0; // taffy velocity X
  let vty = 0; // taffy velocity Y
  let spinDeg = 0; // super-slingshot rotation
  let bonkFrames = 0;
  let dragging = false;
  let raf = null;
  let running = true;

  // each poke adds upward velocity (capped so 47 clicks/s bounces off ceiling instead of orbiting)
  function poke(strength = 1) {
    vy = Math.max(-24, Math.min(vy, -9 * strength));
    wasSettled = false;
  }

  // —— drag-to-stretch taffy physics ——
  let attachedEl = null;
  let activePointerId = null;
  let dragStartX = 0;
  let dragStartY = 0;
  let dragMoved = false;
  let swallowNextClick = false;
  let swallowResetTimer = null;

  function clearDragListeners() {
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("pointerup", onPointerUp);
    window.removeEventListener("pointercancel", onPointerUp);
  }

  function onPointerDown(e) {
    if (!running || e.button > 0) return;
    activePointerId = e.pointerId;
    dragStartX = e.clientX;
    dragStartY = e.clientY;
    dragMoved = false;
    try {
      attachedEl?.setPointerCapture?.(e.pointerId);
    } catch {
      /* ignore unsupported / synthetic events */
    }
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
  }

  function onPointerMove(e) {
    if (!running || e.pointerId !== activePointerId) return;
    const rawDx = e.clientX - dragStartX;
    const rawDy = e.clientY - dragStartY;
    const dist = Math.hypot(rawDx, rawDy);
    if (!dragMoved && dist > 10) {
      dragMoved = true;
      dragging = true;
      wasSettled = false;
      if (attachedEl) attachedEl.style.cursor = "grabbing";
    }
    if (dragMoved) {
      // rubber-band saturation — resists smoothly as you pull further
      tx = Math.tanh(rawDx / 90) * 36;
      ty = Math.tanh(rawDy / 90) * 36;
      vtx = 0;
      vty = 0;
    }
  }

  function onPointerUp(e) {
    if (e.pointerId !== activePointerId) return;
    activePointerId = null;
    clearDragListeners();
    try {
      if (attachedEl?.hasPointerCapture?.(e.pointerId)) {
        attachedEl.releasePointerCapture(e.pointerId);
      }
    } catch {
      /* ignore */
    }
    if (attachedEl) attachedEl.style.cursor = "";
    if (!dragMoved) return;
    dragging = false;
    wasSettled = false;
    swallowNextClick = true;
    clearTimeout(swallowResetTimer);
    swallowResetTimer = setTimeout(() => {
      swallowNextClick = false;
    }, 300);

    const mag = Math.min(1.5, Math.max(0.25, Math.hypot(tx, ty) / 24));
    const slingshot = mag >= 1.25;
    if (slingshot && !reduce) {
      spinDeg = tx >= 0 ? 360 : -360;
    }
    // underdamped release velocity opposite pull direction for snappy boing
    vtx = -tx * (slingshot ? 0.34 : 0.25);
    vty = -ty * (slingshot ? 0.34 : 0.25);
    if (reduce) {
      tx *= 0.25;
      ty *= 0.25;
      vtx = 0;
      vty = 0;
      spinDeg = 0;
    }
    onSnap?.(mag, { slingshot });
  }

  function onCaptureClick(e) {
    if (!swallowNextClick) return;
    swallowNextClick = false;
    clearTimeout(swallowResetTimer);
    e.stopPropagation();
    e.preventDefault();
  }

  function ensureDragAttached() {
    const el = petEl();
    if (!el || el === attachedEl) return;
    if (attachedEl) {
      attachedEl.removeEventListener("pointerdown", onPointerDown);
      attachedEl.removeEventListener("click", onCaptureClick, true);
    }
    attachedEl = el;
    el.style.touchAction = "none";
    el.addEventListener("pointerdown", onPointerDown);
    el.addEventListener("click", onCaptureClick, true);
  }

  // 30fps is plenty for an ambient shimmer + a settling spring
  const FRAME_MS = 1000 / 30;
  let lastFrame = 0;
  let wasSettled = false;

  function tick(now) {
    if (!running) return;
    raf = requestAnimationFrame(tick);
    const t = typeof now === "number" ? now : performance.now();
    if (t - lastFrame < FRAME_MS - 1) return;
    lastFrame = t;

    ensureDragAttached();
    colour?.frame(t);

    // gravity + ceiling bonk + floor bounce + taffy release spring (two substeps per 30fps tick)
    for (let i = 0; i < 2; i++) {
      vy += 0.9;
      py += vy;
      if (py <= -82) {
        py = -82;
        if (vy < -1.5) {
          vy = Math.abs(vy) * 0.45 + 2.5;
          bonkFrames = 5;
          float("✦ *bonk*", "emote");
          onBonk?.();
        } else {
          vy = Math.max(0, vy);
        }
      }
      if (py > 0) {
        py = 0;
        vy *= -0.55;
        if (Math.abs(vy) < 0.6) vy = 0;
      }

      if (!dragging) {
        vtx = (vtx - tx * 0.24) * 0.78;
        vty = (vty - ty * 0.24) * 0.78;
        tx += vtx;
        ty += vty;
        if (Math.abs(tx) < 0.08 && Math.abs(vtx) < 0.08) {
          tx = 0;
          vtx = 0;
        }
        if (Math.abs(ty) < 0.08 && Math.abs(vty) < 0.08) {
          ty = 0;
          vty = 0;
        }
      }

      if (spinDeg !== 0) {
        spinDeg *= 0.84;
        if (Math.abs(spinDeg) < 1) spinDeg = 0;
      }
    }

    const settled =
      py === 0 &&
      vy === 0 &&
      !dragging &&
      tx === 0 &&
      ty === 0 &&
      vtx === 0 &&
      vty === 0 &&
      spinDeg === 0 &&
      bonkFrames === 0;
    if (settled && wasSettled) return;
    wasSettled = settled;

    // squash/stretch from bounce velocity + taffy displacement + ceiling bonk pancake
    const bounceStretch = Math.max(-0.12, Math.min(0.16, -vy * 0.018));
    const pullMag = Math.min(0.24, Math.hypot(tx, ty) / 140);
    const taffyDelta = Math.abs(ty) >= Math.abs(tx) ? pullMag : -pullMag * 0.55;
    let sy = Math.max(0.76, Math.min(1.3, 1 + bounceStretch + taffyDelta));
    if (bonkFrames > 0) {
      bonkFrames--;
      sy = 0.66;
    }
    const sx = 1 / sy;
    const rot = Math.max(-14, Math.min(14, tx * 0.35)) + spinDeg;

    const el = bounceEl();
    if (el) {
      el.style.transform = `translate3d(${tx.toFixed(2)}px, ${(py + ty).toFixed(2)}px, 0) rotate(${rot.toFixed(2)}deg) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`;
    }
  }
  raf = requestAnimationFrame(tick);

  // —— floaters: a kaomoji / glitch fragment around the cheeks/sides (never crossing top speech bubble) ——
  const MAX_FLOATERS = 6;
  function float(text, kind = "emote") {
    if (kind === "speech") return; // speech belongs strictly to SoulBubble
    const flayer = flayerEl(),
      pet = petEl();
    if (!text || !flayer || !pet) return;
    while (flayer.children.length >= MAX_FLOATERS) {
      flayer.firstElementChild?.remove();
    }
    const f = document.createElement("span");
    f.className = "float " + kind;
    f.textContent = text;

    const pr = pet.getBoundingClientRect();
    const fr = flayer.getBoundingClientRect();
    const cx = pr.left - fr.left + pr.width * 0.5;
    const cy = pr.top - fr.top + pr.height * 0.5;

    // Exclude the top-center speech-bubble cone so emotes never collide with SoulBubble
    let ang = Math.random() * Math.PI * 2;
    for (let k = 0; k < 6; k++) {
      if (Math.sin(ang) < -0.55 && Math.abs(Math.cos(ang)) < 0.78) {
        ang = Math.random() * Math.PI * 2;
      } else {
        break;
      }
    }
    const down = Math.sin(ang) > 0;
    const rad = Math.max(54, (pr.width || 110) * 0.56) + Math.random() * 54;
    const ox = cx + Math.cos(ang) * rad;
    const oy = cy + Math.sin(ang) * rad * (down ? 0.5 : 0.85);

    const m = mood();
    let dx = Math.cos(ang) * (12 + (m.energy || 0) * 28);
    let dy = Math.sin(ang) * 14 - 12;
    const life = kind === "glitch" ? 1000 : 1650 + Math.random() * 900;
    if (reduce) {
      dx *= 0.25;
      dy *= 0.3;
    }

    f.style.left = ox + "px";
    f.style.top = oy + "px";
    f.style.setProperty("--dx", dx.toFixed(0) + "px");
    f.style.setProperty("--dy", dy.toFixed(0) + "px");
    f.style.setProperty("--life", life + "ms");
    f.style.setProperty(
      "--rot",
      ((Math.random() * 2 - 1) * 12).toFixed(1) + "deg",
    );
    flayer.appendChild(f);
    setTimeout(() => f.remove(), life + 60);
  }

  function emoteFor(name) {
    return pick(SOUL.emotes[name] || SOUL.emotes.content);
  }

  // pop n mood emotes in quick succession (on poke / feed)
  function burst(n = 2) {
    const name = mood().name;
    for (let i = 0; i < n; i++)
      setTimeout(() => float(emoteFor(name), "emote"), i * 120);
  }

  // —— ambient kawaii chatter — rate + flavour by mood ——
  let ambientTimer = null;
  function ambient() {
    const m = mood();
    float(emoteFor(m.name), "emote");
    if (Math.random() < 0.28)
      setTimeout(
        () => float(emoteFor(m.name), "emote"),
        180 + Math.random() * 220,
      );
    if ((m.glitch || 0) > 0.5 && Math.random() < 0.6)
      float(pick(SOUL.glitchFrag), "glitch");
    const gap =
      m.name === "sleepy"
        ? 4200 + Math.random() * 2500
        : 1400 + (1 - (m.energy || 0)) * 2600 + Math.random() * 700;
    ambientTimer = setTimeout(ambient, gap);
  }
  function startAmbient() {
    stopAmbient();
    ambient();
    return stopAmbient;
  }
  function stopAmbient() {
    clearTimeout(ambientTimer);
    ambientTimer = null;
  }

  // —— thinking floaters disabled — thinking now lives inside SoulBubble ——
  function startThinking() {}
  function stopThinking() {}

  function destroy() {
    running = false;
    if (raf) cancelAnimationFrame(raf);
    stopAmbient();
    stopThinking();
    clearDragListeners();
    clearTimeout(swallowResetTimer);
    if (attachedEl) {
      attachedEl.removeEventListener("pointerdown", onPointerDown);
      attachedEl.removeEventListener("click", onCaptureClick, true);
      attachedEl.style.cursor = "";
      attachedEl.style.touchAction = "";
      attachedEl = null;
    }
    const el = bounceEl();
    if (el) el.style.transform = "";
  }

  return {
    poke,
    float,
    burst,
    startAmbient,
    stopAmbient,
    startThinking,
    stopThinking,
    destroy,
  };
}
