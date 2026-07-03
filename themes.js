// themes.js — data-driven theme registry for Pompano Deal.
//
// Each theme is pure DATA: color overrides + a few cosmetic bits. Gameplay is
// never affected. Adding a new holiday theme = add one entry to THEMES below.
//
// The ACTIVE theme is chosen (in order):
//   1. process.env.THEME  (e.g. "july4") — manual override, wins if set
//   2. date-schedule match (if SCHEDULE is enabled) — auto seasonal
//   3. "default"
//
// To turn a theme on for a week: set THEME=july4 in Render env vars.
// To turn it off: remove it or set THEME=default. Redeploys in ~2 min.

export const THEMES = {
  default: {
    id: "default",
    name: "Pompano Beach",
    // vars override the CSS :root variables of the same name on the client.
    vars: {}, // empty = use the base stylesheet as-is
    bg: null, // null = base background
    // cosmetic strings the client swaps in
    tagline: "Play live with friends anywhere · first to 3 sets wins",
    titleTop: "", // decorative row above the POMPANO title (empty = none)
    winEmoji: "🏆",
    edition: "", // e.g. "🇺🇸 4th of July Edition"
    stripes: false, // show a decorative banner strip in-game
    titleColors: null, // null = base keycap colors
    mascot: null, // null = base beach mascot ("unclesam" = patriotic)
  },

  july4: {
    id: "july4",
    name: "4th of July",
    vars: {
      "--teal": "#2b4b9b",
      "--ink": "#0a1130",
      "--coral": "#d21f3c",
      "--panel": "#122052",
      "--pborder": "#2f4a9e",
      "--face": "#fffdf7",
      "--outline": "#0a1130",
    },
    bg: "linear-gradient(180deg,#1a2a66 0%,#0e1740 60%,#0a1130 100%)",
    tagline: "🇺🇸 4th of July Edition · first to 3 sets wins the Independence! 🦅",
    titleTop: "🎆 🇺🇸 🎆",
    winEmoji: "🎆🏆🎆",
    edition: "🇺🇸 4th of July",
    stripes: true,
    // per-letter keycap colors for POMPANO (cycled) and DEAL
    titleColors: { pompano: ["#d21f3c", "#fffdf7", "#2b4b9b"], deal: ["#2b4b9b", "#d21f3c", "#2b4b9b", "#d21f3c"] },
    mascot: "unclesam",
  },

  // ---- Ready-to-use future themes (inactive until you set THEME or schedule) ----
  halloween: {
    id: "halloween",
    name: "Halloween",
    vars: {
      "--teal": "#ff7518", "--ink": "#160a20", "--coral": "#7b2ff7",
      "--panel": "#241536", "--pborder": "#4a2a6e", "--gold": "#ff9d1c", "--goldd": "#c05a00",
      "--face": "#f7f0ff", "--outline": "#0e0618",
    },
    bg: "linear-gradient(180deg,#2a1440 0%,#160a20 100%)",
    tagline: "🎃 Spooky Edition · first to 3 sets wins the haunt! 👻",
    titleTop: "🎃 👻 🦇",
    winEmoji: "🎃🏆👻",
    edition: "🎃 Halloween",
    stripes: false,
    titleColors: { pompano: ["#ff7518", "#7b2ff7", "#f7f0ff"], deal: ["#ff7518", "#7b2ff7", "#ff7518", "#7b2ff7"] },
  },

  winter: {
    id: "winter",
    name: "Winter Holidays",
    vars: {
      "--teal": "#1f7a4d", "--ink": "#0a1a24", "--coral": "#c0392b",
      "--panel": "#0f2a33", "--pborder": "#1f5a4a", "--gold": "#ffd84d",
      "--face": "#fbffff", "--outline": "#12242c",
    },
    bg: "linear-gradient(180deg,#12333b 0%,#0a1a24 100%)",
    tagline: "❄️ Holiday Edition · first to 3 sets wins the season! 🎄",
    titleTop: "🎄 ❄️ ⛄",
    winEmoji: "🎄🏆❄️",
    edition: "❄️ Holidays",
    stripes: false,
    titleColors: { pompano: ["#c0392b", "#fbffff", "#1f7a4d"], deal: ["#1f7a4d", "#c0392b", "#1f7a4d", "#c0392b"] },
  },
};

// Optional date-schedule. DISABLED by default (SCHEDULE_ENABLED=false).
// When enabled, any date range that matches today auto-selects that theme
// (unless process.env.THEME overrides). Ranges are inclusive, [MM-DD, MM-DD].
export const SCHEDULE = [
  { theme: "july4",     from: "07-01", to: "07-07" },
  { theme: "halloween", from: "10-24", to: "10-31" },
  { theme: "winter",    from: "12-18", to: "12-31" },
];

function todayMMDD(d = new Date()) {
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${mm}-${dd}`;
}

function scheduledTheme(d = new Date()) {
  const t = todayMMDD(d);
  for (const s of SCHEDULE) {
    // handle normal ranges (from <= to); wrap-around not needed for these holidays
    if (t >= s.from && t <= s.to && THEMES[s.theme]) return s.theme;
  }
  return null;
}

// Resolve the active theme id given env + schedule.
export function activeThemeId() {
  const envTheme = (process.env.THEME || "").trim().toLowerCase();
  if (envTheme && THEMES[envTheme]) return envTheme;
  if (envTheme && envTheme !== "default") {
    // env set to something unknown — warn but don't crash
    console.warn(`[themes] Unknown THEME "${envTheme}", falling back.`);
  }
  const scheduleOn = (process.env.SCHEDULE_ENABLED || "").toLowerCase() === "true";
  if (scheduleOn && !envTheme) {
    const s = scheduledTheme();
    if (s) return s;
  }
  return "default";
}

export function activeTheme() {
  return THEMES[activeThemeId()] || THEMES.default;
}
