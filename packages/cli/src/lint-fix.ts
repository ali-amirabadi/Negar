import { mapOutsideMath, normalizePersianChars } from "@negar/bidi";
import { createDiagnostic, type Diagnostic } from "@negar/core";

export interface LintFixResult {
  readonly fixedText: string;
  readonly warnings: Diagnostic[];
  readonly changeCount: number;
}

function isFenceOpen(line: string): { char: "`" | "~"; len: number } | null {
  let i = 0;
  while (i < 3 && line[i] === " ") i += 1;
  const ch = line[i];
  if (ch !== "`" && ch !== "~") return null;
  let len = 0;
  while (line[i + len] === ch) len += 1;
  if (len < 3) return null;
  if (ch === "`" && line.slice(i + len).includes("`")) return null;
  return { char: ch, len };
}

function isFenceClose(line: string, fence: { char: "`" | "~"; len: number }): boolean {
  let i = 0;
  while (i < 3 && line[i] === " ") i += 1;
  if (line[i] !== fence.char) return false;
  let len = 0;
  while (line[i + len] === fence.char) len += 1;
  if (len < fence.len) return false;
  return line.slice(i + len).trim().length === 0;
}

/**
 * Scan a prose line linearly (`O(n)`) and apply `transform` only outside inline code
 * (`` `...` ``), inline/display math (`$...$` / `$$...$$`), markdown link targets (`](...)`),
 * and bare `http://`/`https://` URLs.
 */
function transformUnprotectedLine(
  line: string,
  transform: (segment: string, startCol: number) => string,
): string {
  const applyNonUrl = (chunk: string, baseOffset: number): string => {
    // Protect bare http(s) URLs with linear index scanning (avoids ReDoS).
    let out = "";
    let cursor = 0;
    while (cursor < chunk.length) {
      const httpIdx = chunk.indexOf("http://", cursor);
      const httpsIdx = chunk.indexOf("https://", cursor);
      let nextUrl = -1;
      if (httpIdx !== -1 && httpsIdx !== -1) {
        nextUrl = Math.min(httpIdx, httpsIdx);
      } else {
        nextUrl = httpIdx !== -1 ? httpIdx : httpsIdx;
      }
      if (nextUrl === -1) {
        out += mapOutsideMath(chunk.slice(cursor), (seg) => transform(seg, baseOffset + cursor));
        break;
      }
      out += mapOutsideMath(chunk.slice(cursor, nextUrl), (seg) =>
        transform(seg, baseOffset + cursor),
      );
      let end = nextUrl;
      while (end < chunk.length) {
        const c = chunk[end] ?? "";
        if (c === " " || c === "\t" || c === ")" || c === "]" || c === ">" || c === '"') {
          break;
        }
        end += 1;
      }
      out += chunk.slice(nextUrl, end);
      cursor = end;
    }
    return out;
  };

  let out = "";
  let buf = "";
  let bufStart = 0;
  let i = 0;

  while (i < line.length) {
    const ch = line[i];

    // Inline code span: preserve matching backtick run verbatim.
    if (ch === "`") {
      let tickLen = 0;
      while (line[i + tickLen] === "`") tickLen += 1;
      const delim = "`".repeat(tickLen);
      const closeIdx = line.indexOf(delim, i + tickLen);
      if (closeIdx !== -1) {
        if (buf.length > 0) {
          out += applyNonUrl(buf, bufStart);
          buf = "";
        }
        out += line.slice(i, closeIdx + tickLen);
        i = closeIdx + tickLen;
        bufStart = i;
        continue;
      }
    }

    // Markdown link/image destination `](...)`: preserve URL verbatim.
    if (ch === "]" && line[i + 1] === "(") {
      let depth = 1;
      let j = i + 2;
      while (j < line.length && depth > 0) {
        if (line[j] === "(") depth += 1;
        else if (line[j] === ")") depth -= 1;
        j += 1;
      }
      if (depth === 0) {
        if (buf.length > 0) {
          out += applyNonUrl(buf, bufStart);
          buf = "";
        }
        out += line.slice(i, j);
        i = j;
        bufStart = i;
        continue;
      }
    }

    if (buf.length === 0) {
      bufStart = i;
    }
    buf += ch ?? "";
    i += 1;
  }

  if (buf.length > 0) {
    out += applyNonUrl(buf, bufStart);
  }
  return out;
}

/**
 * Normalize Arabic Yeh/Kaf (`ي`/`ى`/`ك`) to Persian (`ی`/`ک`) strictly outside
 * YAML frontmatter, fenced code blocks, inline code, math (`$...$`/`$$...$$`), and URLs.
 */
export function fixArabicCharsOutsideProtected(source: string, file: string): LintFixResult {
  const newline = source.includes("\r\n") ? "\r\n" : "\n";
  const lines = source.split(/\r?\n/);
  const warnings: Diagnostic[] = [];
  let changeCount = 0;
  let inFrontmatter = false;
  let fence: { char: "`" | "~"; len: number } | null = null;
  const outputLines: string[] = [];

  for (let idx = 0; idx < lines.length; idx += 1) {
    const line = lines[idx] ?? "";
    const lineNumber = idx + 1;

    if (idx === 0 && line.trim() === "---") {
      inFrontmatter = true;
      outputLines.push(line);
      continue;
    }
    if (inFrontmatter) {
      if (line.trim() === "---" || line.trim() === "...") {
        inFrontmatter = false;
      }
      outputLines.push(line);
      continue;
    }

    if (fence) {
      if (isFenceClose(line, fence)) {
        fence = null;
      }
      outputLines.push(line);
      continue;
    }

    const open = isFenceOpen(line);
    if (open) {
      fence = open;
      outputLines.push(line);
      continue;
    }

    let segCursor = 0;
    const updatedLine = transformUnprotectedLine(line, (segment, startCol) => {
      const normalized = normalizePersianChars(segment);
      const colBase = Math.max(startCol, segCursor);
      if (normalized.changes.length > 0) {
        for (const change of normalized.changes) {
          changeCount += 1;
          warnings.push(
            createDiagnostic(
              "NEG-LINT-001",
              "warning",
              `Arabic character '${change.from}' found in Persian prose (expected '${change.to}').`,
              { file, line: lineNumber, column: colBase + change.index + 1 },
              "Run `negar lint --fix` to normalize Arabic Yeh/Kaf outside code, math, and URLs.",
            ),
          );
        }
      }
      segCursor = colBase + segment.length;
      return normalized.text;
    });

    outputLines.push(updatedLine);
  }

  return {
    fixedText: outputLines.join(newline),
    warnings,
    changeCount,
  };
}

const PERSIAN_LETTER_RE =
  /^[\u0621-\u063A\u0641-\u064A\u0649\u067E\u0686\u0698\u06A9\u06AF\u06C0\u06CC]$/;
const MI_STOPWORDS = new Set([
  "و",
  "یا",
  "به",
  "در",
  "از",
  "تا",
  "را",
  "که",
  "است",
  "با",
  "بر",
  "هم",
  "این",
  "آن",
  "نیز",
  "هر",
  "چند",
  "هیچ",
  "اگر",
]);
const SUFFIX_PREFIX_STOPWORDS = new Set([
  "در",
  "از",
  "به",
  "با",
  "بی",
  "تا",
  "که",
  "یا",
  "و",
  "بر",
  "هر",
]);
const PLURAL_SUFFIXES = new Set([
  "ها",
  "های",
  "هایی",
  "هایم",
  "هایت",
  "هایش",
  "هایمان",
  "هایتان",
  "هایشان",
]);
const COMPARATIVE_SUFFIXES = new Set(["تر", "ترین"]);
const NON_JOINING_LETTERS = new Set(["ا", "آ", "أ", "إ", "د", "ذ", "ر", "ز", "ژ", "و", "ؤ"]);

function findMissingZwnjOffsets(segment: string): Array<{
  readonly spaceIndex: number;
  readonly left: string;
  readonly right: string;
  readonly replacement: "" | "\u200C";
}> {
  const words: Array<{ word: string; start: number; end: number }> = [];
  let i = 0;
  while (i < segment.length) {
    const ch = segment[i];
    if (ch && PERSIAN_LETTER_RE.test(ch)) {
      const start = i;
      while (i < segment.length && segment[i] && PERSIAN_LETTER_RE.test(segment[i] ?? "")) {
        i += 1;
      }
      words.push({ word: segment.slice(start, i), start, end: i });
      continue;
    }
    i += 1;
  }

  const hits: Array<{
    spaceIndex: number;
    left: string;
    right: string;
    replacement: "" | "\u200C";
  }> = [];
  for (let w = 0; w + 1 < words.length; w += 1) {
    const prev = words[w];
    const curr = words[w + 1];
    if (!prev || !curr) continue;
    // Flag only a single ASCII space between adjacent Persian words (existing ZWNJ is ignored).
    if (segment.slice(prev.end, curr.start) !== " ") continue;

    const isMi =
      (prev.word === "می" || prev.word === "نمی") &&
      curr.word.length >= 2 &&
      !MI_STOPWORDS.has(curr.word);
    const isPlural =
      PLURAL_SUFFIXES.has(curr.word) &&
      prev.word.length >= 2 &&
      !SUFFIX_PREFIX_STOPWORDS.has(prev.word);
    const isComparative =
      COMPARATIVE_SUFFIXES.has(curr.word) &&
      prev.word.length >= 2 &&
      !SUFFIX_PREFIX_STOPWORDS.has(prev.word);

    if (isMi || isPlural || isComparative) {
      const lastChar = prev.word[prev.word.length - 1] ?? "";
      const replacement: "" | "\u200C" = NON_JOINING_LETTERS.has(lastChar) ? "" : "\u200C";
      hits.push({ spaceIndex: prev.end, left: prev.word, right: curr.word, replacement });
    }
  }
  return hits;
}

/**
 * Emit optional Persian ZWNJ (half-space) lint warnings (`NEG-LINT-002`) strictly outside
 * YAML frontmatter, fenced code blocks, inline code, math, and URLs. Never performs silent edits.
 */
export function lintZwnjOutsideProtected(source: string, file: string): LintFixResult {
  const newline = source.includes("\r\n") ? "\r\n" : "\n";
  const lines = source.split(/\r?\n/);
  const warnings: Diagnostic[] = [];
  let changeCount = 0;
  let inFrontmatter = false;
  let fence: { char: "`" | "~"; len: number } | null = null;
  const outputLines: string[] = [];

  for (let idx = 0; idx < lines.length; idx += 1) {
    const line = lines[idx] ?? "";
    const lineNumber = idx + 1;

    if (idx === 0 && line.trim() === "---") {
      inFrontmatter = true;
      outputLines.push(line);
      continue;
    }
    if (inFrontmatter) {
      if (line.trim() === "---" || line.trim() === "...") {
        inFrontmatter = false;
      }
      outputLines.push(line);
      continue;
    }

    if (fence) {
      if (isFenceClose(line, fence)) {
        fence = null;
      }
      outputLines.push(line);
      continue;
    }

    const open = isFenceOpen(line);
    if (open) {
      fence = open;
      outputLines.push(line);
      continue;
    }

    let segCursor = 0;
    const updatedLine = transformUnprotectedLine(line, (segment, startCol) => {
      const colBase = Math.max(startCol, segCursor);
      const hits = findMissingZwnjOffsets(segment);
      segCursor = colBase + segment.length;
      if (hits.length === 0) return segment;

      const chars = [...segment];
      for (const hit of hits) {
        changeCount += 1;
        const isZwnj = hit.replacement === "\u200C";
        warnings.push(
          createDiagnostic(
            "NEG-LINT-002",
            "warning",
            isZwnj
              ? `Expected ZWNJ (half-space) between '${hit.left}' and '${hit.right}'.`
              : `Unexpected space between '${hit.left}' and '${hit.right}' (join without ZWNJ after '${hit.left.slice(-1)}').`,
            { file, line: lineNumber, column: colBase + hit.spaceIndex + 1 },
            isZwnj
              ? `Replace space with ZWNJ: '${hit.left} ${hit.right}' -> '${hit.left}\u200C${hit.right}'.`
              : `Remove space: '${hit.left} ${hit.right}' -> '${hit.left}${hit.right}'.`,
          ),
        );
        chars[hit.spaceIndex] = hit.replacement;
      }
      return chars.join("");
    });

    outputLines.push(updatedLine);
  }

  return {
    fixedText: outputLines.join(newline),
    warnings,
    changeCount,
  };
}
