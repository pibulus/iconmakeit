// ===================================================================
// worldSense.js — the little guy's window on the REAL world.
// ===================================================================
//
// Modular live "sense feeds", all FREE and ETHICAL: no keys, no accounts,
// no permission dialogs, no tracking. Everything derives from the browser's
// own ambient signals, plus one keyless city-level weather lookup:
//
//   clock    — weekday / hour / month / season (hemisphere-aware)
//   place    — the city named in the user's own IANA timezone (no geolocation)
//   weather  — open-meteo current conditions for that city (keyless, cached,
//              CORS-friendly; city-level coarse — never precise location)
//   battery  — navigator.getBattery() where the browser offers it
//   network  — online/offline + connection speed class
//   room     — dark/light mode, small-phone vs big-screen
//
// Consumers:
//   presence.js  — folds senseBits() into the "right here, right now" block
//   senses.js    — readWorld() feeds real signals into mood + Hebbian vector
//   SoulStage    — senseReadout() renders the transparency panel (the user
//                  sees exactly what the pet can sense — nothing hidden)
//
// Lifecycle: soul.js calls startWorldSense() on wake, stopWorldSense() on
// sleep. All getters are synchronous reads of the cached state; fetches and
// event subscriptions happen in the background.

import { writable } from "svelte/store";

const WEATHER_CACHE_KEY = "iconmakeit.soul.weather.v1";
const WEATHER_TTL_MS = 30 * 60 * 1000; // city weather ~30 min fresh
const GEO_CACHE_KEY = "iconmakeit.soul.geo.v1"; // tz-city → coords, keyed by tz
const OTD_CACHE_KEY = "iconmakeit.soul.onthisday.v1"; // one history fact per day

// ── live state (sync-readable + reactive store) ──────────────────────
const state = {
  city: null, // "Melbourne" (from the timezone string, not geolocation)
  weather: null, // { desc, temp, wind, isDay, code } or null
  battery: null, // { level: 0..1, charging: bool } or null
  online: typeof navigator !== "undefined" ? navigator.onLine : true,
  netClass: null, // "4g" | "3g" | "slow-2g" | null
  saveData: false,
  darkMode: false,
  smallScreen: false,
  onThisDay: null, // { year, text } — one real history fact for today
};

export const worldStore = writable({ ...state });

function publish() {
  worldStore.set({ ...state });
}

let running = false;
let consumers = 0;
let weatherTimer = null;
const listeners = []; // [target, event, fn] for clean teardown

// ── clock / season (pure, no state) ──────────────────────────────────
const SOUTHERN_TZ =
  /^(Australia|Pacific\/(Auckland|Fiji|Chatham)|Antarctica|Africa\/(Johannesburg|Harare|Maputo|Gaborone|Windhoek|Lusaka)|America\/(Argentina|Santiago|Montevideo|Sao_Paulo|Asuncion|La_Paz|Lima))/;

export function seasonWord(d = new Date()) {
  const tz = tzName();
  const south = SOUTHERN_TZ.test(tz || "");
  const m = d.getMonth(); // 0..11
  const northern = [
    "winter",
    "winter",
    "spring",
    "spring",
    "spring",
    "summer",
    "summer",
    "summer",
    "autumn",
    "autumn",
    "autumn",
    "winter",
  ][m];
  const southern = [
    "summer",
    "summer",
    "autumn",
    "autumn",
    "autumn",
    "winter",
    "winter",
    "winter",
    "spring",
    "spring",
    "spring",
    "summer",
  ][m];
  return south ? southern : northern;
}

function tzName() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "";
  } catch {
    return "";
  }
}

// "Australia/Melbourne" → "Melbourne"; "America/Argentina/Buenos_Aires" → "Buenos Aires"
function cityFromTz() {
  const tz = tzName();
  if (!tz || !tz.includes("/")) return null;
  const raw = tz.split("/").pop().replace(/_/g, " ");
  // skip non-places some platforms use
  if (/^(UTC|GMT|Etc)/i.test(raw)) return null;
  return raw;
}

// ── weather (open-meteo, keyless, cached) ─────────────────────────────
// WMO weather interpretation codes → simple words the pet can feel.
function weatherWords(code) {
  if (code === 0) return "clear skies";
  if (code <= 2) return "a few clouds";
  if (code === 3) return "grey and overcast";
  if (code === 45 || code === 48) return "foggy";
  if (code >= 51 && code <= 57) return "drizzling";
  if (code >= 61 && code <= 67) return "raining";
  if (code >= 71 && code <= 77) return "SNOWING";
  if (code >= 80 && code <= 82) return "rain showers";
  if (code >= 85 && code <= 86) return "snow showers";
  if (code >= 95) return "a THUNDERSTORM";
  return null;
}

async function geocodeCity(city) {
  const tz = tzName();
  // cache coords per-timezone (timezones move less than weather)
  try {
    const cached = JSON.parse(localStorage.getItem(GEO_CACHE_KEY) || "null");
    if (cached && cached.tz === tz) return cached;
  } catch {
    /* ignore */
  }
  const res = await fetch(
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1`,
  );
  if (!res.ok) return null;
  const data = await res.json();
  const hit = data?.results?.[0];
  if (!hit) return null;
  const geo = { tz, lat: hit.latitude, lon: hit.longitude, name: hit.name };
  try {
    localStorage.setItem(GEO_CACHE_KEY, JSON.stringify(geo));
  } catch {
    /* ignore */
  }
  return geo;
}

async function fetchWeather() {
  if (!state.online) return;
  // fresh-enough cache? (shared across wakes and reloads)
  try {
    const cached = JSON.parse(
      localStorage.getItem(WEATHER_CACHE_KEY) || "null",
    );
    if (cached && Date.now() - cached.at < WEATHER_TTL_MS) {
      state.weather = cached.weather;
      state.city = cached.city || state.city;
      publish();
      return;
    }
  } catch {
    /* ignore */
  }
  const city = cityFromTz();
  if (!city) return;
  try {
    const geo = await geocodeCity(city);
    if (!geo) return;
    const res = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${geo.lat}&longitude=${geo.lon}&current_weather=true`,
    );
    if (!res.ok) return;
    const data = await res.json();
    const cw = data?.current_weather;
    if (!cw) return;
    state.city = geo.name || city;
    state.weather = {
      desc: weatherWords(cw.weathercode),
      temp: Math.round(cw.temperature),
      wind: Math.round(cw.windspeed),
      isDay: cw.is_day === 1,
      code: cw.weathercode,
    };
    publish();
    try {
      localStorage.setItem(
        WEATHER_CACHE_KEY,
        JSON.stringify({
          at: Date.now(),
          weather: state.weather,
          city: state.city,
        }),
      );
    } catch {
      /* ignore */
    }
  } catch {
    /* offline / blocked — the pet simply doesn't know the weather today */
  }
}

// ── on this day (Wikipedia REST feed — keyless, CORS, one fact/day) ───
async function fetchOnThisDay() {
  if (!state.online) return;
  const d = new Date();
  const dayKey = `${d.getMonth() + 1}-${d.getDate()}`;
  try {
    const cached = JSON.parse(localStorage.getItem(OTD_CACHE_KEY) || "null");
    if (cached && cached.day === dayKey) {
      state.onThisDay = cached.fact;
      publish();
      return;
    }
  } catch {
    /* ignore */
  }
  try {
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    const res = await fetch(
      `https://en.wikipedia.org/api/rest_v1/feed/onthisday/events/${mm}/${dd}`,
    );
    if (!res.ok) return;
    const data = await res.json();
    // prefer short, readable events — the pet blurts, it doesn't lecture
    const short = (data?.events || []).filter(
      (e) => e?.text && e.text.length < 160,
    );
    const hit = short[(Math.random() * short.length) | 0];
    if (!hit) return;
    state.onThisDay = { year: hit.year, text: hit.text };
    publish();
    try {
      localStorage.setItem(
        OTD_CACHE_KEY,
        JSON.stringify({ day: dayKey, fact: state.onThisDay }),
      );
    } catch {
      /* ignore */
    }
  } catch {
    /* no history today — fine */
  }
}

// ── battery / network / room ──────────────────────────────────────────
async function watchBattery() {
  if (!navigator.getBattery) return; // Safari/Firefox: no battery sense
  try {
    const b = await navigator.getBattery();
    const update = () => {
      state.battery = { level: b.level, charging: b.charging };
      publish();
    };
    update();
    for (const ev of ["levelchange", "chargingchange"]) {
      b.addEventListener(ev, update);
      listeners.push([b, ev, update]);
    }
  } catch {
    /* no battery sense — fine */
  }
}

function watchNetwork() {
  const update = () => {
    state.online = navigator.onLine;
    const conn = navigator.connection;
    state.netClass = conn?.effectiveType || null;
    state.saveData = !!conn?.saveData;
    publish();
  };
  update();
  for (const ev of ["online", "offline"]) {
    window.addEventListener(ev, update);
    listeners.push([window, ev, update]);
  }
  if (navigator.connection?.addEventListener) {
    navigator.connection.addEventListener("change", update);
    listeners.push([navigator.connection, "change", update]);
  }
}

function watchRoom() {
  const dark = window.matchMedia?.("(prefers-color-scheme: dark)");
  const update = () => {
    state.darkMode = !!dark?.matches;
    state.smallScreen = window.innerWidth < 560;
    publish();
  };
  update();
  if (dark?.addEventListener) {
    dark.addEventListener("change", update);
    listeners.push([dark, "change", update]);
  }
  window.addEventListener("resize", update);
  listeners.push([window, "resize", update]);
}

// ── lifecycle ─────────────────────────────────────────────────────────
export function startWorldSense() {
  if (typeof window === "undefined") return;
  consumers++;
  if (running) {
    publish();
    return;
  }
  running = true;
  state.city = cityFromTz();
  watchNetwork();
  watchRoom();
  watchBattery();
  fetchWeather();
  fetchOnThisDay();
  publish();
  weatherTimer = setInterval(fetchWeather, WEATHER_TTL_MS);
}

export function stopWorldSense() {
  if (consumers > 0) consumers--;
  if (consumers > 0 || !running) return;
  running = false;
  clearInterval(weatherTimer);
  weatherTimer = null;
  for (const [target, ev, fn] of listeners.splice(0)) {
    try {
      target.removeEventListener(ev, fn);
    } catch {
      /* ignore */
    }
  }
}

// ── consumers ─────────────────────────────────────────────────────────

/** Raw world snapshot for mood/senses (all fields may be null). */
export function readWorld() {
  return { ...state };
}

/**
 * Prompt bits for the "right here, right now" presence block. Only says
 * things worth saying — an empty world contributes nothing.
 */
export function senseBits() {
  const bits = [];
  const w = state.weather;

  if (state.city) {
    bits.push(`you live with your human in ${state.city}`);
  }
  bits.push(`it is ${seasonWord()} there`);

  if (w?.desc) {
    let line = `outside it is ${w.desc}, about ${w.temp}°`;
    if (w.wind >= 30) line += ", and properly WINDY";
    bits.push(line);
  }

  if (state.battery) {
    const pct = Math.round(state.battery.level * 100);
    if (state.battery.charging)
      bits.push(
        `the device you live in is plugged in and charging (${pct}%) — cosy, like being fed`,
      );
    else if (pct <= 15)
      bits.push(
        `the battery you live on is nearly EMPTY (${pct}%!!) — a little scary`,
      );
    else if (pct <= 35)
      bits.push(`the battery you live on is getting low (${pct}%)`);
  }

  if (!state.online) {
    bits.push(
      "the internet is GONE right now — you are cut off from the world, just you two",
    );
  } else if (state.netClass === "slow-2g" || state.netClass === "2g") {
    bits.push("the internet is very slow and syrupy today");
  }

  if (state.darkMode)
    bits.push("the screen is in dark mode — the room feels dim and cosy");
  if (state.smallScreen)
    bits.push("you are living on a tiny phone screen right now");

  if (state.onThisDay) {
    bits.push(
      `a REAL fact: on this very day in ${state.onThisDay.year}, ${state.onThisDay.text} (history!! on YOUR day!!)`,
    );
  }

  return bits;
}

/**
 * The transparency readout for the brain panel — exactly what he can sense,
 * so the user always knows. Array of { label, value } rows.
 */
export function senseReadout() {
  const rows = [];
  if (state.city) {
    rows.push({ label: "sky", value: state.city });
  }
  if (state.weather) {
    rows.push({
      label: "air",
      value: `${state.weather.desc || "clear"}, ${state.weather.temp}°`,
    });
  } else if (!state.online) {
    rows.push({ label: "air", value: "quiet indoors" });
  }
  if (state.battery) {
    rows.push({
      label: "spark",
      value: `${Math.round(state.battery.level * 100)}%${state.battery.charging ? " charging" : ""}`,
    });
  }
  rows.push({
    label: "lantern",
    value: `${state.darkMode ? "dim night" : "daylight"} · ${state.smallScreen ? "pocket glass" : "wide desk"}`,
  });
  if (state.onThisDay?.year) {
    rows.push({
      label: "echo",
      value: `thinking about ${state.onThisDay.year}`,
    });
  }
  return rows;
}
