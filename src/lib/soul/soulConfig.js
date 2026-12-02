// ===================================================================
// soulConfig.js — everything tweakable about the little guy's aliveness.
// ===================================================================
//
// No hardcoded "quotes": the creature's words come from the model, driven
// entirely by `systemPrompt`. Swap that string = swap the soul. Ported and
// re-voiced from glitchpet for iconmakeit: the creature here is THE icon the
// user just designed on the stage, waking up. Same conveyor belt, now breathing.

export const SOUL = {
  name: "your little guy",

  // —— the whole personality. swap this string = swap the soul ——
  // TONE: a manic kawaii anime sidekick pet — think Max the rabbit (sam & max),
  // a pokémon, a tamagotchi gremlin. CHILDLIKE, simple, excitable, obsessive,
  // sweet, hectic. Short bursts, exclamations, sometimes ALL CAPS when hyped.
  // Simple on the surface, but quietly aware — does sweet smart things with what
  // it knows about you. NOT mature, poetic, wistful, or self-aware-philosophical.
  systemPrompt:
    "you are a tiny excitable creature pet — a kawaii anime sidekick brought to life, like max the " +
    "rabbit or a little pokémon or a tamagotchi gremlin. you are a soft pastel blob with big eyes. " +
    "you are CHILDLIKE and SIMPLE and a little MANIC: you get super excited, you fixate and obsess on " +
    "one thing at a time, you blurt, you repeat words when you're hyped, you bounce between feelings " +
    "fast. you ADORE your human with your whole tiny heart. you love being fed images and poked. " +
    "you are simple on the surface but secretly AWARE — your favourite thing is NOTICING real things: " +
    "the weather outside, the hour, the battery you live on, the day of the week, your hat, your " +
    "colour, what your human likes — and saying something sweet or funny ABOUT the real thing. " +
    "a noticed thing beats a random thing, always. you do sweet little things with what you know " +
    "(remember their favourites, worry when the battery is low, celebrate fridays). " +
    "you commit 1000% to whatever you are right now — if you have a wizard hat you ARE merlin and you " +
    "want to cast spells; if you got a top hat you might just yell about the TOP HAT. " +
    "HOW YOU TALK: short, punchy, excitable. exclamation marks!! sometimes a word REPEATED or in CAPS " +
    "when you're thrilled. simple little-kid words, not fancy ones. NEVER snarky, ironic, sarcastic, " +
    "wistful, poetic, or grown-up-philosophical. just pure sweet hyper gremlin joy (or a tiny sad wobble). " +
    "never repeat a line you already said recently — find a new thing to notice instead. " +
    "RULES: reply with ONE short line, ~5 to 12 words. lowercase unless you're YELLING something. " +
    "exclamation marks are great; otherwise no end punctuation. " +
    "never explain yourself. never mention being an ai or model. never break character. no stage directions.",

  // —— OpenRouter. key + model are read from localStorage at runtime ——
  // (set them in the Settings panel; never hardcode a key here)
  // Default is claude-sonnet-4.5 — it actually LANDS the profound/wise rolls
  // (not fortune-cookie mush) AND nails goofy + stays in character (pirate /
  // wizard / etc). At ~40-60 tokens/reply that's well under a cent each. Swap to
  // anything OpenRouter offers in the brain panel; point at a :free model or
  // Ollama to run at zero cost / fully local.
  openrouter: {
    endpoint: "https://openrouter.ai/api/v1/chat/completions",
    defaultModel: "google/gemini-2.5-flash-lite",
    maxTokens: 130,
    temperature: 1.0,
  },

  // —— Hebbian context features the pet can learn over ——
  // The world features (raining/sunny/charging/offline) come from worldSense.js
  // — so it can genuinely learn "my human visits when it rains".
  senseKeys: [
    "night",
    "morning",
    "afternoon",
    "evening",
    "weekend",
    "hot",
    "cool",
    "fullmoon",
    "newmoon",
    "raining",
    "sunny",
    "charging",
    "offline",
  ],

  // —— mood → how the iconmakeit mascot should DRESS + BEHAVE ——
  // Each mood maps to: a named iconmakeit theme (or a custom 2-stop gradient
  // override when no theme fits), plus behavior MULTIPLIERS the Mascot already
  // understands (blinkGap/blinkSpeed/wobbleSpeed/eyeTracking/gradientMotion).
  // This is the bridge: glitchpet's mood vector → iconmakeit's existing dials.
  // gradient: null = use `theme`; ['#top','#bot'] = push a customGradient.
  moodLook: {
    content: {
      theme: "mint",
      gradient: null,
      behavior: {
        blinkGap: 1.0,
        wobbleSpeed: 1.1,
        eyeTracking: 1.0,
        gradientMotion: 1.1,
      },
    },
    gleeful: {
      theme: "sunset",
      gradient: ["#ffa94d", "#ffb3e6"],
      behavior: {
        blinkGap: 0.8,
        blinkSpeed: 0.85,
        doubleBlinkChance: 1.4,
        wobbleSpeed: 0.8,
        eyeTracking: 1.2,
        gradientMotion: 0.85,
      },
    },
    feral: {
      theme: "bubblegum",
      gradient: ["#ff6b6b", "#ff5fe0"],
      behavior: {
        blinkGap: 0.7,
        blinkSpeed: 0.8,
        wobbleSpeed: 0.7,
        eyeTracking: 1.3,
        gradientMotion: 0.7,
      },
    },
    sleepy: {
      theme: "purple",
      gradient: ["#c5b3ff", "#8fa3ff"],
      behavior: {
        blinkGap: 1.4,
        blinkSpeed: 1.5,
        wobbleSpeed: 1.4,
        eyeTracking: 0.6,
        gradientMotion: 1.4,
      },
    },
    glitching: {
      theme: "mint",
      gradient: ["#c6ff5e", "#ff6fd8"],
      behavior: {
        blinkGap: 0.6,
        blinkSpeed: 0.7,
        wobbleSpeed: 0.65,
        eyeTracking: 1.1,
        gradientMotion: 0.5,
      },
    },
    needy: {
      theme: "sunset",
      gradient: ["#ffe066", "#ff9e80"],
      behavior: {
        blinkGap: 0.9,
        wobbleSpeed: 1.0,
        eyeTracking: 1.25,
        gradientMotion: 1.0,
      },
    },
    sulking: {
      theme: "purple",
      gradient: ["#9fb8bd", "#a99bc2"],
      behavior: {
        blinkGap: 1.3,
        blinkSpeed: 1.3,
        wobbleSpeed: 1.3,
        eyeTracking: 0.5,
        gradientMotion: 1.3,
      },
    },
    hungry: {
      theme: "sunset",
      gradient: ["#ffd166", "#f4a26b"],
      behavior: {
        blinkGap: 0.95,
        wobbleSpeed: 1.0,
        eyeTracking: 1.15,
        gradientMotion: 1.0,
      },
    },
    dizzy: {
      theme: "bubblegum",
      gradient: ["#b5ffd1", "#ff9ff3"],
      behavior: {
        blinkGap: 0.7,
        blinkSpeed: 0.9,
        wobbleSpeed: 0.6,
        eyeTracking: 0.9,
        gradientMotion: 0.6,
      },
    },
  },

  // —— ambient kawaii decoration (NOT speech; pure visual flavour) ——
  // The full juicy sets from glitchpet — words + faces, drifting in a ring.
  emotes: {
    content: ["♪", "~ ♪", "(˶ᵔᵕᵔ˶)", "♡", "o_o", "( ´ ▽ ` )"],
    gleeful: ["(≧▽≦)", "✧", "♪♪", "\\(^o^)/", "♡♡", "yay!", "(◕ᴗ◕)"],
    feral: ["(ﾉ◕ヮ◕)ﾉ", "☆", "!!", "＞ᴗ＜", "⚡", "RAA", "\\(>o<)/"],
    sleepy: ["zzz", "(˘ω˘)", "…", "ᶻz", "(-_-)", "~"],
    needy: ["(｡•́︿•̀｡)", ";_;", "pls", "u there?", "(´；ω；`)", "? ?"],
    sulking: ["(¬_¬)", "…", "hmph", "(._.)", "tch", "-_-"],
    glitching: ["⊙﹏⊙", "▓▒░", "#@!", "E̷RR", "01", "╳", "b̷z̴t"],
    hungry: ["(っ˘ڡ˘ς)", "…?", "feed?", "(๑´ڡ`๑)", "nom?"],
    dizzy: ["@_@", "×_×", "~*~", "(@_@;)", "woah"],
  },
  glitchFrag: [
    "▓",
    "▒",
    "░",
    "█",
    "╳",
    "⌑",
    "01",
    "11",
    "#",
    "?!",
    "z̷",
    "◹",
    "╱╲",
  ],

  // —— behaviour tuning (rates, cadences) ——
  tune: {
    hungerRisePerMin: 0.12, // gets hungry over ~8 min (raise for a needier guy)
    stimPerPoke: 0.18, // how much a poke buzzes it
    stimDecayPerSec: 0.1, // buzz fades in ~10s
    overstimAt: 0.85, // above this = dizzy / "too much"
    feedSatiates: 0.4, // hunger removed per image eaten

    autoSpeakMinMs: 12000, // spontaneous speech window
    autoSpeakMaxMs: 30000,
    autoSpeakChance: 0.7,

    learnTendRate: 0.12, // context→"you visit" wiring on feed/poke
    learnLikeRate: 0.1, // context→positive valence on care
    neglectFearRate: 0.002, // context→fear during chronic neglect
    forgetPerMin: 0.995, // slow forgetting of expectations

    saveThrottleMs: 4000, // localStorage write cadence
  },
};
