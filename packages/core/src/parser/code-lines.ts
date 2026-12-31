import type { CodeComment, CodeLine, CodeToken } from "../ir.ts";

const PERSIAN_CHAR_RE = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;

interface LanguageCommentSyntax {
  readonly lineMarker?: string;
  readonly lineMarkerRequiresBoundary?: boolean;
  readonly blockStart?: string;
  readonly blockEnd?: string;
  readonly quotes: readonly string[];
  readonly backslashEscape: boolean;
  readonly doubledSingleQuoteEscape?: boolean;
  readonly multilineQuotes?: readonly string[];
}

const C_LIKE_SYNTAX: LanguageCommentSyntax = {
  lineMarker: "//",
  blockStart: "/*",
  blockEnd: "*/",
  quotes: ['"', "'"],
  backslashEscape: true,
};

const JS_LIKE_SYNTAX: LanguageCommentSyntax = {
  lineMarker: "//",
  blockStart: "/*",
  blockEnd: "*/",
  quotes: ['"', "'"],
  backslashEscape: true,
  multilineQuotes: ["`"],
};

const CSS_SYNTAX: LanguageCommentSyntax = {
  blockStart: "/*",
  blockEnd: "*/",
  quotes: ['"', "'"],
  backslashEscape: true,
};

const PYTHON_SYNTAX: LanguageCommentSyntax = {
  lineMarker: "#",
  quotes: ['"', "'"],
  backslashEscape: true,
  multilineQuotes: ['"""', "'''"],
};

const SHELL_SYNTAX: LanguageCommentSyntax = {
  lineMarker: "#",
  lineMarkerRequiresBoundary: true,
  quotes: ['"', "'"],
  backslashEscape: true,
};

const HASH_SYNTAX: LanguageCommentSyntax = {
  lineMarker: "#",
  lineMarkerRequiresBoundary: true,
  quotes: ['"', "'"],
  backslashEscape: true,
};

const SQL_SYNTAX: LanguageCommentSyntax = {
  lineMarker: "--",
  blockStart: "/*",
  blockEnd: "*/",
  quotes: ["'"],
  backslashEscape: false,
  doubledSingleQuoteEscape: true,
};

const HASKELL_SYNTAX: LanguageCommentSyntax = {
  lineMarker: "--",
  blockStart: "{-",
  blockEnd: "-}",
  quotes: ['"', "'"],
  backslashEscape: true,
};

const LUA_SYNTAX: LanguageCommentSyntax = {
  lineMarker: "--",
  quotes: ['"', "'"],
  backslashEscape: true,
};

const LANGUAGE_SYNTAX_MAP = new Map<string, LanguageCommentSyntax>([
  ["c", C_LIKE_SYNTAX],
  ["h", C_LIKE_SYNTAX],
  ["cpp", C_LIKE_SYNTAX],
  ["cc", C_LIKE_SYNTAX],
  ["cxx", C_LIKE_SYNTAX],
  ["hpp", C_LIKE_SYNTAX],
  ["java", C_LIKE_SYNTAX],
  ["cs", C_LIKE_SYNTAX],
  ["csharp", C_LIKE_SYNTAX],
  ["kotlin", C_LIKE_SYNTAX],
  ["kt", C_LIKE_SYNTAX],
  ["swift", C_LIKE_SYNTAX],
  ["scala", C_LIKE_SYNTAX],
  ["dart", C_LIKE_SYNTAX],
  ["rust", C_LIKE_SYNTAX],
  ["rs", C_LIKE_SYNTAX],
  ["zig", C_LIKE_SYNTAX],
  ["php", C_LIKE_SYNTAX],
  ["js", JS_LIKE_SYNTAX],
  ["jsx", JS_LIKE_SYNTAX],
  ["mjs", JS_LIKE_SYNTAX],
  ["cjs", JS_LIKE_SYNTAX],
  ["ts", JS_LIKE_SYNTAX],
  ["tsx", JS_LIKE_SYNTAX],
  ["mts", JS_LIKE_SYNTAX],
  ["cts", JS_LIKE_SYNTAX],
  ["go", JS_LIKE_SYNTAX],
  ["asm", C_LIKE_SYNTAX],
  ["css", CSS_SYNTAX],
  ["scss", JS_LIKE_SYNTAX],
  ["py", PYTHON_SYNTAX],
  ["python", PYTHON_SYNTAX],
  ["sh", SHELL_SYNTAX],
  ["bash", SHELL_SYNTAX],
  ["zsh", SHELL_SYNTAX],
  ["shell", SHELL_SYNTAX],
  ["yaml", HASH_SYNTAX],
  ["yml", HASH_SYNTAX],
  ["toml", HASH_SYNTAX],
  ["rb", HASH_SYNTAX],
  ["ruby", HASH_SYNTAX],
  ["r", HASH_SYNTAX],
  ["makefile", HASH_SYNTAX],
  ["dockerfile", HASH_SYNTAX],
  ["sql", SQL_SYNTAX],
  ["haskell", HASKELL_SYNTAX],
  ["hs", HASKELL_SYNTAX],
  ["lua", LUA_SYNTAX],
]);

function isWordBoundaryBefore(line: string, index: number): boolean {
  if (index === 0) {
    return true;
  }
  const prev = line[index - 1];
  return prev === " " || prev === "\t";
}

function makeLineComment(
  raw: string,
  commentStart: number,
  marker: string,
): { comment: CodeComment; isLineComment: boolean } {
  const codePart = raw.slice(0, commentStart);
  const commentRest = raw.slice(commentStart + marker.length);
  const leadingSpaceMatch = /^(\s*)/.exec(commentRest);
  const leadingSpaces = leadingSpaceMatch?.[1] ?? "";
  const prefix = marker + leadingSpaces;
  const text = commentRest.slice(leadingSpaces.length);
  return {
    comment: {
      prefix,
      text,
      hasPersian: PERSIAN_CHAR_RE.test(text),
      startCharIndex: commentStart + prefix.length,
    },
    isLineComment: codePart.trim().length === 0,
  };
}

/**
 * Convert a code block into language-aware `CodeLine[]`.
 * Tracks multi-line block comments and multi-line strings across lines.
 * Unknown or empty fence languages are never comment-split.
 */
export function buildCodeLines(code: string, language: string): CodeLine[] {
  const rawLines = code.split("\n");
  const syntax = LANGUAGE_SYNTAX_MAP.get(language.trim().toLowerCase());

  if (!syntax) {
    return rawLines.map((raw, idx) => ({
      lineNumber: idx + 1,
      raw,
      tokens: raw.length > 0 ? [{ text: raw }] : [],
    }));
  }

  let inBlockComment = false;
  let activeMultilineQuote: string | null = null;

  return rawLines.map((raw, idx) => {
    const tokens: CodeToken[] = [];
    let comment: CodeComment | undefined;
    let activeSingleLineQuote: string | null = null;
    let segmentStart = 0;
    let i = 0;

    const pushSegment = (end: number, commentKind?: "inline" | "line" | "block"): void => {
      if (end <= segmentStart) {
        return;
      }
      const text = raw.slice(segmentStart, end);
      tokens.push(commentKind ? { text, commentKind } : { text });
    };

    while (i < raw.length) {
      if (inBlockComment && syntax.blockEnd) {
        if (raw.startsWith(syntax.blockEnd, i)) {
          const endIdx = i + syntax.blockEnd.length;
          pushSegment(endIdx, "block");
          segmentStart = endIdx;
          i = endIdx;
          inBlockComment = false;
          continue;
        }
        i += 1;
        continue;
      }

      if (activeMultilineQuote) {
        if (syntax.backslashEscape && raw[i] === "\\") {
          i += 2;
          continue;
        }
        if (raw.startsWith(activeMultilineQuote, i)) {
          i += activeMultilineQuote.length;
          activeMultilineQuote = null;
          continue;
        }
        i += 1;
        continue;
      }

      if (activeSingleLineQuote) {
        if (syntax.backslashEscape && raw[i] === "\\") {
          i += 2;
          continue;
        }
        if (
          syntax.doubledSingleQuoteEscape &&
          activeSingleLineQuote === "'" &&
          raw.startsWith("''", i)
        ) {
          i += 2;
          continue;
        }
        if (raw[i] === activeSingleLineQuote) {
          activeSingleLineQuote = null;
        }
        i += 1;
        continue;
      }

      // Check multi-line quotes before single-line quotes (e.g. `"""` before `"`).
      let matchedMultiline = false;
      if (syntax.multilineQuotes) {
        for (const mq of syntax.multilineQuotes) {
          if (raw.startsWith(mq, i)) {
            activeMultilineQuote = mq;
            i += mq.length;
            matchedMultiline = true;
            break;
          }
        }
      }
      if (matchedMultiline) {
        continue;
      }

      const ch = raw[i];
      if (ch !== undefined && syntax.quotes.includes(ch)) {
        activeSingleLineQuote = ch;
        i += 1;
        continue;
      }

      if (syntax.blockStart && syntax.blockEnd && raw.startsWith(syntax.blockStart, i)) {
        pushSegment(i);
        segmentStart = i;
        inBlockComment = true;
        i += syntax.blockStart.length;
        continue;
      }

      if (syntax.lineMarker && raw.startsWith(syntax.lineMarker, i)) {
        // Avoid splitting URLs such as `https://example.com` in `//` languages.
        if (syntax.lineMarker === "//" && i > 0 && raw[i - 1] === ":") {
          i += syntax.lineMarker.length;
          continue;
        }
        // In shell/hash languages, `#` starts a comment only at word boundary (ignores `${#x}`, `$#`, `foo#bar`).
        if (syntax.lineMarkerRequiresBoundary && !isWordBoundaryBefore(raw, i)) {
          i += 1;
          continue;
        }
        pushSegment(i);
        const built = makeLineComment(raw, i, syntax.lineMarker);
        comment = built.comment;
        tokens.push({
          text: raw.slice(i),
          commentKind: built.isLineComment ? "line" : "inline",
        });
        segmentStart = raw.length;
        i = raw.length;
        break;
      }

      i += 1;
    }

    if (segmentStart < raw.length) {
      pushSegment(raw.length, inBlockComment ? "block" : undefined);
    }

    return {
      lineNumber: idx + 1,
      raw,
      tokens,
      ...(comment !== undefined ? { comment } : {}),
    };
  });
}
