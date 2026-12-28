import type { CodeElement, CodeLine, CodeToken, DeckIR } from "@negar/core";
import type { BundledLanguage } from "shiki";

const DEFAULT_DARK_THEME = "github-dark";
const DEFAULT_LIGHT_THEME = "github-light";
const MIN_CODE_CONTRAST_RATIO = 4.5;

function parseRgbHex(hex: string): [number, number, number] | null {
  const cleaned = hex.trim().replace(/^#/, "");
  const full =
    cleaned.length === 3
      ? `${cleaned[0]}${cleaned[0]}${cleaned[1]}${cleaned[1]}${cleaned[2]}${cleaned[2]}`
      : cleaned.length === 6 || cleaned.length === 8
        ? cleaned.slice(0, 6)
        : null;
  if (!full || !/^[0-9a-fA-F]{6}$/.test(full)) return null;
  return [
    Number.parseInt(full.slice(0, 2), 16),
    Number.parseInt(full.slice(2, 4), 16),
    Number.parseInt(full.slice(4, 6), 16),
  ];
}

/** Compute WCAG 2.1 relative luminance (0 = black, 1 = white) for an sRGB hex color. */
export function relativeLuminance(hex: string): number {
  const rgb = parseRgbHex(hex);
  if (!rgb) return 0;
  const toLinear = (channel: number): number => {
    const s = channel / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * toLinear(rgb[0]) + 0.7152 * toLinear(rgb[1]) + 0.0722 * toLinear(rgb[2]);
}

/** Compute WCAG 2.1 contrast ratio (`1..21`) between two sRGB hex colors. */
export function contrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Pick the Shiki syntax theme from the actual luminance of `codeBackground`,
 * NOT `deck.theme.mode` (for example, `negar-light` uses a dark `#1E1B4B` code panel).
 */
export function selectShikiThemeForBackground(
  codeBackgroundHex: string,
): typeof DEFAULT_DARK_THEME | typeof DEFAULT_LIGHT_THEME {
  return relativeLuminance(codeBackgroundHex) < 0.5 ? DEFAULT_DARK_THEME : DEFAULT_LIGHT_THEME;
}

function ensureReadableTokenColor(
  tokenColor: string | undefined,
  codeBg: string,
  fallbackFg: string,
  fallbackComment: string,
): string | undefined {
  if (!tokenColor) return fallbackFg;
  if (contrastRatio(tokenColor, codeBg) >= MIN_CODE_CONTRAST_RATIO) {
    return tokenColor;
  }
  if (contrastRatio(fallbackComment, codeBg) >= MIN_CODE_CONTRAST_RATIO) {
    // Low-contrast muted/comment tokens (e.g. github-dark gray on #1E1B4B) upgrade cleanly.
    const tokLum = relativeLuminance(tokenColor);
    const bgLum = relativeLuminance(codeBg);
    const isMuted = Math.abs(tokLum - bgLum) > 0.08 && Math.abs(tokLum - bgLum) < 0.35;
    if (isMuted) return fallbackComment;
  }
  return fallbackFg;
}

const SUPPORTED_LANG_ALIASES = new Map<string, string>([
  ["js", "javascript"],
  ["mjs", "javascript"],
  ["cjs", "javascript"],
  ["ts", "typescript"],
  ["mts", "typescript"],
  ["cts", "typescript"],
  ["py", "python"],
  ["sh", "bash"],
  ["shell", "bash"],
  ["zsh", "bash"],
  ["yml", "yaml"],
  ["cs", "csharp"],
  ["rb", "ruby"],
  ["rs", "rust"],
  ["h", "c"],
  ["cc", "cpp"],
  ["cxx", "cpp"],
  ["hpp", "cpp"],
]);

export interface HighlightDeckOptions {
  readonly themeName?: string;
}

function normalizeLang(raw: string): string {
  const lower = raw.trim().toLowerCase();
  if (!lower) return "text";
  return SUPPORTED_LANG_ALIASES.get(lower) ?? lower;
}

let cachedHighlighterPromise: Promise<
  Awaited<ReturnType<typeof import("shiki").createHighlighter>>
> | null = null;

async function getSharedHighlighter(
  themeName: string,
  langs: Iterable<string>,
): Promise<Awaited<ReturnType<typeof import("shiki").createHighlighter>>> {
  if (!cachedHighlighterPromise) {
    cachedHighlighterPromise = (async () => {
      const { bundledLanguages, createHighlighter } = await import("shiki");
      const validInitLangs = [...langs].filter((lang) => lang in bundledLanguages);
      return createHighlighter({
        themes: [themeName],
        langs: validInitLangs,
      });
    })();
  }
  const highlighter = await cachedHighlighterPromise;
  const loadedThemes = new Set(highlighter.getLoadedThemes());
  if (!loadedThemes.has(themeName)) {
    await highlighter.loadTheme(themeName as Parameters<typeof highlighter.loadTheme>[0]);
  }
  const loadedLangs = new Set(highlighter.getLoadedLanguages());
  for (const lang of langs) {
    if (!loadedLangs.has(lang)) {
      try {
        await highlighter.loadLanguage(lang as BundledLanguage);
      } catch {
        // Leave unsupported fence languages unhighlighted instead of crashing preview/export.
      }
    }
  }
  return highlighter;
}

/**
 * Tokenize every `CodeElement` in a `DeckIR` with Shiki so PPTX and HTML share
 * exact TextMate syntax colors. Preserves `CodeLine.comment` metadata intact
 * for Method 3 Persian inline-comment grouping. Reuses a cached highlighter so
 * repeated live-preview edits remain fast.
 */
export async function highlightDeckCode(
  deck: DeckIR,
  options: HighlightDeckOptions = {},
): Promise<DeckIR> {
  const codeTheme =
    options.themeName ?? selectShikiThemeForBackground(deck.theme.colors.codeBackground);

  const langs = new Set<string>();
  for (const slide of deck.slides) {
    for (const box of slide.boxes) {
      if (box.element.kind === "code") {
        const lang = normalizeLang(box.element.language);
        if (lang !== "text") {
          langs.add(lang);
        }
      }
    }
  }

  if (langs.size === 0) {
    return deck;
  }

  const highlighter = await getSharedHighlighter(codeTheme, langs);
  const loadedLangs = new Set(highlighter.getLoadedLanguages());

  const highlightElement = (el: CodeElement): CodeElement => {
    const lang = normalizeLang(el.language);
    if (lang === "text" || !loadedLangs.has(lang)) {
      return el;
    }

    const tokenResult = highlighter.codeToTokens(el.code, {
      lang: lang as BundledLanguage,
      theme: codeTheme,
    });

    const lines: CodeLine[] = el.lines.map((origLine, idx) => {
      const shikiTokens = tokenResult.tokens[idx] ?? [];
      if (shikiTokens.length === 0) {
        return origLine;
      }

      const tokens: CodeToken[] = [];
      for (const tok of shikiTokens) {
        const readableColor = ensureReadableTokenColor(
          tok.color,
          deck.theme.colors.codeBackground,
          deck.theme.codePalette.foreground,
          deck.theme.codePalette.comment,
        );
        const style: CodeToken = {
          text: tok.content,
          ...(readableColor ? { color: readableColor } : {}),
        };
        if (typeof tok.fontStyle === "number") {
          if ((tok.fontStyle & 1) !== 0) style.italic = true;
          if ((tok.fontStyle & 2) !== 0) style.bold = true;
        }
        tokens.push(style);
      }

      return {
        ...origLine,
        tokens,
      };
    });

    return {
      ...el,
      lines,
    };
  };

  return {
    ...deck,
    slides: deck.slides.map((slide) => ({
      ...slide,
      boxes: slide.boxes.map((box) =>
        box.element.kind === "code" ? { ...box, element: highlightElement(box.element) } : box,
      ),
    })),
  };
}
