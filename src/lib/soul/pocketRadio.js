// ===================================================================
// pocketRadio.js — lightweight Raya-inspired pocket radio + offline
// generative Garden Music Box loop.
// ===================================================================

import { get, writable } from "svelte/store";
import { browser } from "$app/environment";
import { createChoirLoop } from "./musicBox.js";
import { GANG_CRITTERS } from "./gardenRoster.js";
import { soundEnabled } from "$lib/soundService.js";

export const RADIO_CHANNELS = [
  {
    id: "musicbox",
    shortLabel: "Music Box",
    name: "Garden Music Box",
    tagline: "0kb pentatonic chime",
    stream: null,
  },
  {
    id: "kpab",
    shortLabel: "KPAB.fm",
    name: "KPAB.fm",
    tagline: "Brunswick pirate radio",
    stream: "https://kpab.fm/radio.mp3",
    nowPlayingUrl: "https://kpab.fm/api/nowplaying/1",
  },
  {
    id: "groovesalad",
    shortLabel: "Groove Salad",
    name: "Groove Salad",
    tagline: "SomaFM downtempo",
    stream: "https://ice2.somafm.com/groovesalad-128-mp3",
  },
  {
    id: "secretagent",
    shortLabel: "Secret Agent",
    name: "Secret Agent",
    tagline: "Spy lounge & noir",
    stream: "https://ice2.somafm.com/secretagent-128-mp3",
  },
];

export const radioState = writable({
  playing: false,
  channelId: "musicbox",
  nowPlaying: "0kb pentatonic chime",
});

let audioEl = null;
let musicLoop = null;
let metaTimer = null;
let playRequestId = 0;
let muteSubscribed = false;

function ensureMuteSync() {
  if (!browser || muteSubscribed) return;
  muteSubscribed = true;
  soundEnabled.subscribe((on) => {
    if (audioEl) audioEl.muted = !on;
  });
}

function channelById(id) {
  return RADIO_CHANNELS.find((c) => c.id === id) || RADIO_CHANNELS[0];
}

function stopEngines() {
  if (musicLoop) {
    musicLoop.stop();
    musicLoop = null;
  }
  if (audioEl) {
    try {
      audioEl.pause();
      audioEl.removeAttribute("src");
    } catch {
      /* ignore */
    }
  }
  if (metaTimer) {
    clearInterval(metaTimer);
    metaTimer = null;
  }
}

async function fetchNowPlaying(ch, reqId) {
  if (reqId !== playRequestId) return;
  if (!ch.nowPlayingUrl) {
    radioState.update((s) => ({ ...s, nowPlaying: ch.tagline }));
    return;
  }
  try {
    const res = await fetch(ch.nowPlayingUrl, {
      signal: AbortSignal.timeout(4000),
    });
    if (reqId !== playRequestId) return;
    if (!res.ok) return;
    const data = await res.json();
    if (reqId !== playRequestId) return;
    const song =
      data?.now_playing?.song?.text ||
      (data?.now_playing?.song?.title
        ? `${data.now_playing.song.artist || ""} ${data.now_playing.song.title}`.trim()
        : null);
    if (song) {
      radioState.update((s) =>
        s.channelId === ch.id ? { ...s, nowPlaying: song } : s,
      );
    }
  } catch {
    if (reqId !== playRequestId) return;
    radioState.update((s) =>
      s.channelId === ch.id ? { ...s, nowPlaying: ch.tagline } : s,
    );
  }
}

export function startRadio(channelId, onBeat) {
  if (!browser) return;
  const reqId = ++playRequestId;
  const ch = channelById(channelId);
  stopEngines();
  ensureMuteSync();

  if (!ch.stream) {
    musicLoop = createChoirLoop(GANG_CRITTERS, (petId, sym) =>
      onBeat?.(petId, sym),
    );
    radioState.set({
      playing: true,
      channelId: ch.id,
      nowPlaying: ch.tagline,
    });
    return;
  }

  if (!audioEl) {
    audioEl = new Audio();
  }
  audioEl.volume = 0.55;
  audioEl.muted = !get(soundEnabled);
  audioEl.src = ch.stream;
  audioEl
    .play()
    .then(() => {
      if (reqId !== playRequestId) return;
      radioState.update((s) => ({ ...s, playing: true }));
    })
    .catch(() => {
      if (reqId !== playRequestId) return;
      // Fall back quietly to Music Box if live stream blocked / offline
      stopEngines();
      musicLoop = createChoirLoop(GANG_CRITTERS, (petId, sym) =>
        onBeat?.(petId, sym),
      );
      radioState.set({
        playing: true,
        channelId: "musicbox",
        nowPlaying: "offline chime fallback",
      });
    });

  radioState.set({
    playing: true,
    channelId: ch.id,
    nowPlaying: ch.tagline,
  });
  fetchNowPlaying(ch, reqId);
  if (ch.nowPlayingUrl) {
    metaTimer = setInterval(() => fetchNowPlaying(ch, reqId), 30000);
  }
}

export function stopRadio() {
  ++playRequestId;
  stopEngines();
  radioState.update((s) => ({ ...s, playing: false }));
}

export function toggleRadio(onBeat) {
  let cur;
  radioState.subscribe((v) => (cur = v))();
  if (cur?.playing) stopRadio();
  else startRadio(cur?.channelId || "musicbox", onBeat);
}

export function cycleChannel(onBeat) {
  let cur;
  radioState.subscribe((v) => (cur = v))();
  const idx = RADIO_CHANNELS.findIndex((c) => c.id === cur?.channelId);
  const next = RADIO_CHANNELS[(idx + 1) % RADIO_CHANNELS.length];
  if (cur?.playing) {
    startRadio(next.id, onBeat);
  } else {
    radioState.update((s) => ({
      ...s,
      channelId: next.id,
      nowPlaying: next.tagline,
    }));
  }
}
