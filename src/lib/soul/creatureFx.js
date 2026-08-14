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
  colour, // optional colour engine — its .frame(now) is driven by this RAF (60fps)
}) {
  const mood = () => getMood() || { name: "content", energy: 0.4, glitch: 0 };
  const bounceEl = () => getBounceEl?.() || null;
  const flayerEl = () => getFlayerEl?.() || null;
  const petEl = () => getPetEl?.() || null;

  // —— spring bounce state (glitchpet's py/vy) ——
  let py = 0; // vertical offset (px, 0 = rest, negative = up)
  let vy = 0; // velocity
  let raf = null;
  let running = true;

  // each poke adds upward velocity; rapid pokes STACK → he climbs higher.
  function poke(strength = 1) {
    vy = Math.min(vy, -9 * strength); // jump up (stacks on existing upward vy)
    // a tiny squash kick on the way is read from |vy| in the tick
  }

  // 30fps is plenty for an ambient shimmer + a settling spring, and halves
  // the per-frame style work (quarters it on 120Hz ProMotion). colour.frame()
  // is dt-based so the hue-flow speed is unchanged; the spring runs two
  // substeps per tick so its 60fps-tuned constants keep the same feel.
  const FRAME_MS = 1000 / 30;
  let lastFrame = 0;
  let wasSettled = false;

  function tick(now) {
    if (!running) return;
    raf = requestAnimationFrame(tick);
    const t = typeof now === "number" ? now : performance.now();
    if (t - lastFrame < FRAME_MS - 1) return;
    lastFrame = t;

    // drive the colour engine's eased blend + hue-flow (the only recurring
    // customGradient write; null-safe; dies with this loop on sleep)
    colour?.frame(t);

    // gravity + floor bounce (springy, loses energy each bounce) — two
    // substeps per rendered tick
    for (let i = 0; i < 2; i++) {
      vy += 0.9;
      py += vy;
      if (py > 0) {
        py = 0;
        vy *= -0.55; // bounce back up at 55% — a couple of settling hops
        if (Math.abs(vy) < 0.6) vy = 0;
      }
    }

    // At rest, don't rewrite the same transform every tick — one final write
    // when the spring settles, then nothing until the next poke.
    const settled = py === 0 && vy === 0;
    if (settled && wasSettled) return;
    wasSettled = settled;

    // squash/stretch from velocity: moving fast = taller + thinner
    const stretch = Math.max(-0.12, Math.min(0.16, -vy * 0.018));
    const sy = 1 + stretch;
    const sx = 1 / sy;
    const el = bounceEl();
    if (el) {
      // NOTE: CSS transform's scale() needs a COMMA between x and y. (glitchpet
      // wrote this to an SVG transform ATTRIBUTE where space-separated is valid;
      // here it's a CSS style property, so the comma is mandatory or the whole
      // declaration is silently rejected.)
      el.style.transform = `translateY(${py.toFixed(2)}px) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`;
    }
  }
  raf = requestAnimationFrame(tick); // start unconditionally; reads el live

  // —— floaters: a word / kaomoji / glitch fragment in a ring around the body ——
  function float(text, kind = "emote") {
    const flayer = flayerEl(),
      pet = petEl();
    if (!text || !flayer || !pet) return;
    const f = document.createElement("span");
    f.className = "float " + kind;
    f.textContent = text;

    const pr = pet.getBoundingClientRect();
    const fr = flayer.getBoundingClientRect();
    const cx = pr.left - fr.left + pr.width * 0.5;
    const cy = pr.top - fr.top + pr.height * 0.5;

    const speech = kind.startsWith("speech");
    // full ring around the body; downward reach squashed so floaters don't
    // sit on the talk input below.
    const ang = Math.random() * Math.PI * 2,
      down = Math.sin(ang) > 0;
    const rad = (speech ? 64 : 42) + Math.random() * (speech ? 80 : 100);
    const ox = cx + Math.cos(ang) * rad;
    const oy = cy + Math.sin(ang) * rad * (down ? 0.5 : 0.92);

    const m = mood();
    let dx = Math.cos(ang) * (12 + (m.energy || 0) * 30);
    let dy = Math.sin(ang) * 15 - 18; // gentle overall rise
    const life = speech
      ? 4200
      : kind === "glitch"
        ? 1000
        : 1700 + Math.random() * 1000;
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

  // —— thinking: drifting dots while the brain is fetching a line ——
  let thinkTimer = null;
  function startThinking() {
    stopThinking();
    const dots = ["·", "‥", "…"];
    let i = 0;
    const beat = () => {
      float(dots[i++ % dots.length], "emote");
      thinkTimer = setTimeout(beat, 480);
    };
    beat();
  }
  function stopThinking() {
    clearTimeout(thinkTimer);
    thinkTimer = null;
  }

  function destroy() {
    running = false;
    if (raf) cancelAnimationFrame(raf);
    stopAmbient();
    stopThinking();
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
