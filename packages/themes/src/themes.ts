import { DEFAULT_SLIDE_SIZES, type ThemeTokens } from "@negar/core";

/**
 * Shared typography and spacing foundation matching `BRAND.md`.
 * Uses explicit `Courier New` (`hmtx` advance ratio `0.6001` across ASCII and 31/31 Persian
 * glyphs) until `JetBrains Mono` embedding is verified on a clean machine.
 */
const SHARED_TYPOGRAPHY: ThemeTokens["typography"] = {
  persianFont: "Vazirmatn",
  latinFont: "Sora",
  codeFont: "Courier New",
  codeFontAdvanceRatio: 0.6001,
  titleSizePt: 38,
  subtitleSizePt: 20,
  headingSizePt: 26,
  bodySizePt: 18,
  codeSizePt: 14,
  tableSizePt: 14,
  captionSizePt: 12,
  lineHeight: 1.4,
  codeLineHeight: 1.45,
};

const SHARED_SPACING: ThemeTokens["spacing"] = {
  marginTopIn: 0.6,
  marginRightIn: 0.7,
  marginBottomIn: 0.6,
  marginLeftIn: 0.7,
  gapIn: 0.25,
  boxPaddingIn: 0.25,
  bulletIndentIn: 0.35,
  cornerRadiusIn: 0.08,
};

/**
 * Built-in light theme (`negar-light`).
 * Per `BRAND.md`, Turquoise (`#14B8A6`) and Saffron (`#F5A524`) are reserved for
 * decorative accents, bars, and code highlights on dark panels — never small body text on Paper.
 */
export const lightTheme: ThemeTokens = {
  id: "negar-light",
  name: "Negar Light",
  mode: "light",
  slideSize: DEFAULT_SLIDE_SIZES["16:9"],
  colors: {
    background: "#FAF7F2",
    surface: "#FFFFFF",
    surfaceAlt: "#F1ECE4",
    ink: "#1E1B4B",
    inkMuted: "#5B587A",
    primary: "#6D4AFF",
    secondary: "#14B8A6",
    accent: "#F5A524",
    border: "#DDD6CC",
    codeBackground: "#1E1B4B",
    codeBorder: "#312E81",
    codeInk: "#F8FAFC",
    tableHeaderBg: "#1E1B4B",
    tableHeaderInk: "#FFFFFF",
    tableStripeBg: "#F4F0E9",
    error: "#DC2626",
    warning: "#B45309",
  },
  typography: SHARED_TYPOGRAPHY,
  codePalette: {
    background: "#1E1B4B",
    foreground: "#F8FAFC",
    comment: "#94A3B8",
    keyword: "#C084FC",
    string: "#5EEAD4",
    number: "#FCD34D",
    type: "#93C5FD",
    function: "#38BDF8",
    operator: "#F472B6",
    punctuation: "#CBD5E1",
  },
  spacing: SHARED_SPACING,
  rtlMirror: true,
};

/**
 * Built-in dark theme (`negar-dark`) built on `BRAND.md` Night (`#0F0E1A`) and Ink (`#1E1B4B`).
 */
export const darkTheme: ThemeTokens = {
  id: "negar-dark",
  name: "Negar Dark",
  mode: "dark",
  slideSize: DEFAULT_SLIDE_SIZES["16:9"],
  colors: {
    background: "#0F0E1A",
    surface: "#1E1B4B",
    surfaceAlt: "#262259",
    ink: "#FAF7F2",
    inkMuted: "#C4C1E0",
    primary: "#6D4AFF",
    secondary: "#14B8A6",
    accent: "#F5A524",
    border: "#363173",
    codeBackground: "#161333",
    codeBorder: "#363173",
    codeInk: "#F8FAFC",
    tableHeaderBg: "#312E81",
    tableHeaderInk: "#FAF7F2",
    tableStripeBg: "#181538",
    error: "#F87171",
    warning: "#FBBF24",
  },
  typography: SHARED_TYPOGRAPHY,
  codePalette: {
    background: "#161333",
    foreground: "#F8FAFC",
    comment: "#94A3B8",
    keyword: "#C4B5FD",
    string: "#5EEAD4",
    number: "#FCD34D",
    type: "#93C5FD",
    function: "#38BDF8",
    operator: "#F472B6",
    punctuation: "#CBD5E1",
  },
  spacing: SHARED_SPACING,
  rtlMirror: true,
};

export const DEFAULT_THEME_ID = "negar-light";

export const themes: Readonly<Record<string, ThemeTokens>> = {
  [lightTheme.id]: lightTheme,
  [darkTheme.id]: darkTheme,
};

/** Return all built-in themes in display order. */
export function listThemes(): ThemeTokens[] {
  return [lightTheme, darkTheme];
}

/** Look up a built-in theme by kebab-case ID (`negar-light` or `negar-dark`). */
export function getTheme(id: string): ThemeTokens | undefined {
  return Object.hasOwn(themes, id) ? themes[id] : undefined;
}
