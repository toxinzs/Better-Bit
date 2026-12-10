import { Platform } from "react-native";
import { settings } from "./settings";

// ---------- palettes ----------
// Every color in the app comes from `colors`, which is filled from one of
// these palettes when the module first loads. Styles are built once at
// startup (StyleSheet.create), so switching theme saves the choice and
// reloads - see applyTheme(). All values are 6-digit hex so components can
// append an alpha suffix (e.g. `${colors.primary}22`).

export type ThemeId = "night" | "day";

export type Palette = {
  mode: "dark" | "light";
  background: string;
  surface: string;
  surfaceRaised: string;
  border: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  primary: string;
  primaryDark: string;
  primaryDeep: string;
  primaryText: string;
  danger: string;
  dangerDark: string;
  gold: string;
  health: string;
  happiness: string;
  smarts: string;
  looks: string;
  love: string;
  teal: string;
  bubbleMe: string;
  bubbleThem: string;
  // gradient starting colors (they fade to `surface`)
  gradHeader: string;
  gradLife: string;
  gradCareer: string;
  gradMoney: string;
  gradStart: string;
  // translucent helpers that must flip between dark and light themes
  shade: string;
  overlay: string;
  // the look's own ingredients
  paper: string; // the cream "slip" everything pressable is made of
  ink: string; // text on a slip and the night ground
  slipShadow: string; // the hard offset shadow under the pressed / primary slip
  mint: string; // money in
  ember: string; // debt, danger
  rose: string; // love
  sky: string; // school and work
};

// Better Bit has one look with two lights: Night (the default, a film lit by the end of the
// day) and Day (the same slips, outline and type at dawn).
export const THEMES: Record<ThemeId, { label: string; blurb: string; palette: Palette }> = {
  night: {
    label: "Night",
    blurb: "Lamplit dusk. The default look",
    palette: {
      mode: "dark",
      background: "#0d0c18",
      surface: "#15132a",
      surfaceRaised: "#1d1a36",
      border: "#2c2848",
      textPrimary: "#f6ecd9",
      textSecondary: "#b7aebb",
      textMuted: "#7e7894",
      primary: "#ffb45a",
      primaryDark: "#3a2a17",
      primaryDeep: "#f2994a",
      primaryText: "#1a1020",
      danger: "#ff7a59",
      dangerDark: "#3b1d18",
      gold: "#ffc65c",
      health: "#ff8a7a",
      happiness: "#ffd166",
      smarts: "#7aa2ff",
      looks: "#c9a0ff",
      love: "#ff6b8b",
      teal: "#5fd39a",
      bubbleMe: "#ffb45a",
      bubbleThem: "#26233f",
      gradHeader: "#2e2050",
      gradLife: "#3c2152",
      gradCareer: "#232f5c",
      gradMoney: "#1f4a3d",
      gradStart: "#2e2050",
      shade: "rgba(0,0,0,0.26)",
      overlay: "rgba(6,5,14,0.78)",
      paper: "#f6ecd9",
      ink: "#0d0c18",
      slipShadow: "#ffb45a",
      mint: "#5fd39a",
      ember: "#ff7a59",
      rose: "#ff6b8b",
      sky: "#7aa2ff",
    },
  },
  day: {
    label: "Day",
    blurb: "The same look at dawn. Warm and bright",
    palette: {
      mode: "light",
      background: "#ece6f0",
      surface: "#f8f3ea",
      surfaceRaised: "#fffaf0",
      border: "#d6cdbf",
      textPrimary: "#1d1830",
      textSecondary: "#514a68",
      textMuted: "#857f98",
      primary: "#c26a17",
      primaryDark: "#f9e3c8",
      primaryDeep: "#a85610",
      primaryText: "#ffffff",
      danger: "#d6492a",
      dangerDark: "#fbe0d8",
      gold: "#b9801a",
      health: "#d8503f",
      happiness: "#b98a00",
      smarts: "#3a63cf",
      looks: "#8a52d6",
      love: "#d6406a",
      teal: "#1c9a68",
      bubbleMe: "#c26a17",
      bubbleThem: "#e8e1d4",
      gradHeader: "#f0d9c8",
      gradLife: "#efd3d2",
      gradCareer: "#d6dcf0",
      gradMoney: "#d4ecdd",
      gradStart: "#f0d9c8",
      shade: "rgba(30,20,60,0.07)",
      overlay: "rgba(29,24,48,0.5)",
      paper: "#fffaf0",
      ink: "#1d1830",
      slipShadow: "#c26a17",
      mint: "#1c9a68",
      ember: "#d6492a",
      rose: "#d6406a",
      sky: "#3a63cf",
    },
  },
};

export const THEME_IDS = Object.keys(THEMES) as ThemeId[];
const THEME_KEY = "@better-bit/theme";

// Web can read the saved choice synchronously, which is what lets every
// StyleSheet pick up the right colors at first paint. (Native would need an
// async read before the first render - not wired up yet.)
function readSavedTheme(): ThemeId {
  try {
    if (Platform.OS === "web" && typeof localStorage !== "undefined") {
      const saved = localStorage.getItem(THEME_KEY);
      if (saved === "night" || saved === "day") return saved;
      if (saved === "light") return "day"; // the old Daylight theme becomes Day
    }
  } catch {
    // storage blocked (private window, sandboxed frame) - fall back to default
  }
  return "night";
}

export const currentThemeId: ThemeId = readSavedTheme();

// Everything the new look needs on top of the palette is derived from it, so all five themes
// get the same depth: a lit top edge on cards, hairline borders, a glass dock, a glow.
export type Colors = Palette & {
  cardHi: string; // top of a card gradient (lit edge)
  hairline: string; // 1px edges on glass
  glass: string; // translucent fill over the backdrop
  glassStrong: string;
  dock: string; // the floating bottom bar
  glow: string; // soft coloured light behind the primary action
  track: string; // empty part of a meter
};

function derive(p: Palette): Colors {
  const dark = p.mode === "dark";
  return {
    ...p,
    cardHi: p.surfaceRaised,
    hairline: dark ? "rgba(246,236,217,0.12)" : "rgba(29,24,48,0.13)",
    glass: dark ? "rgba(246,236,217,0.045)" : "rgba(255,255,255,0.55)",
    glassStrong: dark ? "rgba(246,236,217,0.085)" : "rgba(255,255,255,0.82)",
    dock: p.background,
    glow: p.primary + "55",
    track: dark ? "rgba(246,236,217,0.12)" : "rgba(29,24,48,0.12)",
  };
}

export const colors: Colors = derive(THEMES[currentThemeId].palette);

// Save the new theme and reload so every style is rebuilt with it. Game
// progress is saved on every action, so nothing is lost by the reload.
export function applyTheme(id: ThemeId): void {
  try {
    if (Platform.OS === "web" && typeof localStorage !== "undefined") {
      localStorage.setItem(THEME_KEY, id);
    }
  } catch {
    // ignore - the reload below just keeps the current theme
  }
  if (Platform.OS === "web" && typeof window !== "undefined") {
    window.location.reload();
  }
}

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
};

export const radii = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 22,
  pill: 999,
};

// Outfit carries every number and label (light weights for the big figures); Young Serif is
// the narrator's voice only: event captions, a death line, a chapter title.
export const fonts = {
  thin: "Outfit_200ExtraLight",
  light: "Outfit_300Light",
  regular: "Outfit_400Regular",
  semiBold: "Outfit_500Medium",
  bold: "Outfit_600SemiBold",
  extraBold: "Outfit_700Bold",
  story: "YoungSerif_400Regular",
};

const FONT_BASE = {
  xs: 11,
  sm: 12,
  md: 13,
  base: 14,
  lg: 16,
  xl: 20,
  xxl: 26,
  display: 32,
};
// the saved text size scales every size token (the pixel values in a few headings stay as drawn)
export const fontSize = Object.fromEntries(Object.entries(FONT_BASE).map(([k, v]) => [k, Math.round(v * settings.textScale)])) as typeof FONT_BASE;

// modals float; everything else sits flat on the night
export const shadow = {
  shadowColor: "#000",
  shadowOffset: { width: 0, height: 12 },
  shadowOpacity: colors.mode === "light" ? 0.14 : 0.45,
  shadowRadius: 28,
  elevation: 8,
};

// kept for rows and small tiles that still lift a little
export const shadowSoft = {
  shadowColor: "#000",
  shadowOffset: { width: 0, height: 3 },
  shadowOpacity: colors.mode === "light" ? 0.06 : 0.2,
  shadowRadius: 8,
  elevation: 1,
};

// the amber hard shadow under the primary / pressed slip: the one place a hard edge is allowed
export const slipShadow = {
  shadowColor: colors.slipShadow,
  shadowOffset: { width: 3, height: 4 },
  shadowOpacity: 1,
  shadowRadius: 0,
  elevation: 0,
};

// blend two #rrggbb colours (t = 0 gives a, 1 gives b)
export function mixColors(a: string, b: string, t: number): string {
  const p = (h: string, i: number) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  const k = Math.max(0, Math.min(1, t));
  const ch = (i: number) => Math.round(p(a, i) + (p(b, i) - p(a, i)) * k).toString(16).padStart(2, "0");
  return `#${ch(0)}${ch(1)}${ch(2)}`;
}
