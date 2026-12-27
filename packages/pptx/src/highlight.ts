import type { CodeElement, CodeLine, CodeToken, DeckIR } from "@negar/core";
import type { BundledLanguage } from "shiki";

const DEFAULT_DARK_THEME = "github-dark";
const DEFAULT_LIGHT_THEME = "github-light";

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
    options.themeName ?? (deck.theme.mode === "dark" ? DEFAULT_DARK_THEME : DEFAULT_LIGHT_THEME);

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
        const style: CodeToken = {
          text: tok.content,
          ...(tok.color ? { color: tok.color } : {}),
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
