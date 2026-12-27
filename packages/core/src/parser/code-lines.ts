import type { CodeComment, CodeLine, CodeToken } from "../ir.ts";

const PERSIAN_CHAR_RE = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;

const HASH_COMMENT_LANGS = new Set([
  "py",
  "python",
  "sh",
  "bash",
  "zsh",
  "shell",
  "yaml",
  "yml",
  "rb",
  "ruby",
  "r",
  "toml",
  "makefile",
  "dockerfile",
]);

const DASH_COMMENT_LANGS = new Set(["sql", "lua", "haskell", "hs", "vhdl", "ada"]);

function commentMarkerForLanguage(language: string): string {
  const normalized = language.trim().toLowerCase();
  if (HASH_COMMENT_LANGS.has(normalized)) {
    return "#";
  }
  if (DASH_COMMENT_LANGS.has(normalized)) {
    return "--";
  }
  return "//";
}

function findInlineCommentStart(line: string, marker: string): number {
  let quote: '"' | "'" | "`" | null = null;
  let escaped = false;

  for (let i = 0; i <= line.length - marker.length; i += 1) {
    const ch = line[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (quote) {
      if (ch === "\\") {
        escaped = true;
      } else if (ch === quote) {
        quote = null;
      }
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      quote = ch;
      continue;
    }
    if (line.startsWith(marker, i)) {
      // Avoid splitting URLs like https://example.com inside code.
      if (marker === "//" && i > 0 && line[i - 1] === ":") {
        continue;
      }
      return i;
    }
  }
  return -1;
}

export function buildCodeLines(code: string, language: string): CodeLine[] {
  const marker = commentMarkerForLanguage(language);
  const rawLines = code.split("\n");

  return rawLines.map((raw, idx) => {
    const commentStart = findInlineCommentStart(raw, marker);
    if (commentStart === -1) {
      const tokens: CodeToken[] = raw.length > 0 ? [{ text: raw }] : [];
      return { lineNumber: idx + 1, tokens, raw };
    }

    const codePart = raw.slice(0, commentStart);
    const commentRest = raw.slice(commentStart + marker.length);
    const leadingSpaceMatch = /^(\s*)/.exec(commentRest);
    const leadingSpaces = leadingSpaceMatch?.[1] ?? "";
    const prefix = marker + leadingSpaces;
    const commentText = commentRest.slice(leadingSpaces.length);
    const hasPersian = PERSIAN_CHAR_RE.test(commentText);
    const isLineComment = codePart.trim().length === 0;

    const tokens: CodeToken[] = [];
    if (codePart.length > 0) {
      tokens.push({ text: codePart });
    }
    tokens.push({
      text: raw.slice(commentStart),
      commentKind: isLineComment ? "line" : "inline",
    });

    const comment: CodeComment = {
      prefix,
      text: commentText,
      hasPersian,
      startCharIndex: commentStart + prefix.length,
    };

    return {
      lineNumber: idx + 1,
      tokens,
      raw,
      comment,
    };
  });
}
