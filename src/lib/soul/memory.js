// ===================================================================
// memory.js — the Hebbian association layer + localStorage persistence.
// ===================================================================
//
// "cells that fire together wire together":
//   • context present when you show up  → wires to EXPECTATION of you
//   • context present during neglect     → curdles into an AVERSION (a quirk)
//
// Persists across sessions so the little guy actually accumulates a history.
// The "learns when you visit across the week" payoff needs this persisted
// memory to build up over real sessions — it works immediately, compounds slowly.
// Ported from glitchpet, framework-agnostic.

import { SOUL } from "./soulConfig.js";
import { onScopeChange, scopedKey } from "./storageScope.js";

const STORE_KEY = "iconmakeit.soul.memory.v1";

export const memory = {
  W: {}, // context → "you visit me"   (0..1)
  VAL: {}, // context → like(+) / fear(-) (-1..1)
  _lastDecay: Date.now(),

  init() {
    for (const k of SOUL.senseKeys) {
      this.W[k] = 0;
      this.VAL[k] = 0;
    }
    this.load();
    this._lastDecay = Date.now();
  },

  // how strongly the current context predicts "you're about to show up"
  expectation(s) {
    let n = 0,
      d = 0;
    for (const k of SOUL.senseKeys) {
      n += s[k] * this.W[k];
      d += s[k];
    }
    return d ? Math.max(0, Math.min(1, n / d)) : 0;
  },

  // net like(+)/fear(-) of the current context
  valence(s) {
    let n = 0,
      d = 0;
    for (const k of SOUL.senseKeys) {
      n += s[k] * this.VAL[k];
      d += s[k];
    }
    return d ? n / d : 0;
  },

  // the single feature most responsible for the current like/fear
  feltKey(s, sign) {
    let best = "",
      bv = 0;
    for (const k of SOUL.senseKeys) {
      const x = this.VAL[k] * s[k];
      if (sign > 0 && x > bv) {
        bv = x;
        best = k;
      }
      if (sign < 0 && x < bv) {
        bv = x;
        best = k;
      }
    }
    return best || "this";
  },

  // human showed up → reinforce current context
  learnTend(s) {
    const { learnTendRate: a, learnLikeRate: b } = SOUL.tune;
    for (const k of SOUL.senseKeys) {
      this.W[k] += a * s[k] * (1 - this.W[k]);
      this.VAL[k] += b * s[k] * (1 - this.VAL[k]);
    }
  },

  // chronic neglect → sour the context that's present while you're gone
  learnNeglect(s, neg, dt) {
    if (neg < 0.5) return;
    const r = SOUL.tune.neglectFearRate;
    for (const k of SOUL.senseKeys) {
      this.VAL[k] = Math.max(
        -1,
        this.VAL[k] - r * dt * s[k] * neg * (1 + this.VAL[k]),
      );
    }
  },

  // slow forgetting so stale expectations fade
  decay() {
    const now = Date.now(),
      m = (now - this._lastDecay) / 60000;
    if (m < 1) return;
    this._lastDecay = now;
    const d = Math.pow(SOUL.tune.forgetPerMin, m);
    for (const k of SOUL.senseKeys) this.W[k] *= d;
  },

  // top contexts the guy associates with you showing up (for the readout)
  topTendKeys(limit = 2, floor = 0.12) {
    return SOUL.senseKeys
      .slice()
      .sort((a, b) => this.W[b] - this.W[a])
      .filter((k) => this.W[k] > floor)
      .slice(0, limit);
  },

  // —— persistence (graceful if storage is unavailable) ——
  load() {
    try {
      const raw = localStorage.getItem(scopedKey(STORE_KEY));
      if (!raw) return;
      const o = JSON.parse(raw);
      Object.assign(this.W, o.W || {});
      Object.assign(this.VAL, o.VAL || {});
    } catch {
      /* private mode / sandbox: stay in-memory */
    }
  },
  save() {
    try {
      localStorage.setItem(
        scopedKey(STORE_KEY),
        JSON.stringify({ W: this.W, VAL: this.VAL }),
      );
    } catch {
      /* ignore */
    }
  },
  wipe() {
    try {
      localStorage.removeItem(scopedKey(STORE_KEY));
    } catch {
      /* ignore */
    }
    for (const k of SOUL.senseKeys) {
      this.W[k] = 0;
      this.VAL[k] = 0;
    }
  },
};

onScopeChange(() => {
  for (const k of SOUL.senseKeys) {
    memory.W[k] = 0;
    memory.VAL[k] = 0;
  }
});
