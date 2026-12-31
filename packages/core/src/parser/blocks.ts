import { createDiagnostic, type Diagnostic, type SourceLocation } from "../diagnostics.ts";
import {
  type FenceState,
  isFenceClose,
  isSlideSeparator,
  lineLocation,
  matchFenceOpen,
  type SourceLine,
} from "./source-lines.ts";

export interface RawSlide {
  readonly index: number;
  readonly lines: SourceLine[];
  readonly location: SourceLocation;
}

export type SlideSegment =
  | {
      readonly kind: "markdown";
      readonly lines: SourceLine[];
    }
  | {
      readonly kind: "columns";
      readonly ratios: number[];
      readonly columns: SourceLine[][];
      readonly location: SourceLocation;
    }
  | {
      readonly kind: "comparison";
      readonly ratios: number[];
      readonly columns: SourceLine[][];
      readonly location: SourceLocation;
    }
  | {
      readonly kind: "timeline";
      readonly lines: SourceLine[];
      readonly location: SourceLocation;
    }
  | {
      readonly kind: "quiz";
      readonly lines: SourceLine[];
      readonly location: SourceLocation;
    }
  | {
      readonly kind: "chart";
      readonly lines: SourceLine[];
      readonly location: SourceLocation;
    }
  | {
      readonly kind: "memory";
      readonly lines: SourceLine[];
      readonly location: SourceLocation;
    }
  | {
      readonly kind: "qr";
      readonly lines: SourceLine[];
      readonly location: SourceLocation;
    }
  | {
      readonly kind: "algorithm";
      readonly arg: string;
      readonly lines: SourceLine[];
      readonly location: SourceLocation;
    }
  | {
      readonly kind: "diagram";
      readonly lines: SourceLine[];
      readonly location: SourceLocation;
    }
  | {
      readonly kind: "only";
      readonly mode: "slide" | "handout";
      readonly lines: SourceLine[];
      readonly location: SourceLocation;
    }
  | {
      readonly kind: "notes";
      readonly lines: SourceLine[];
      readonly location: SourceLocation;
    }
  | {
      readonly kind: "custom";
      readonly name: string;
      readonly arg: string;
      readonly lines: SourceLine[];
      readonly location: SourceLocation;
    };

const FUTURE_DIRECTIVES = new Set<string>();
const DIRECTIVE_CLOSE_RE = /^ {0,3}(:{3,})[ \t]*$/;
const COLUMN_SPLIT_RE = /^ {0,3}\+{3,}[ \t]*$/;

/**
 * Linear-time parser for opening directive lines (`::: name [arg]`),
 * avoiding regex backtracking on untrusted input.
 */
function parseDirectiveOpen(
  line: string,
): { readonly marker: string; readonly name: string; readonly arg: string } | null {
  let i = 0;
  while (i < 3 && line[i] === " ") {
    i += 1;
  }
  const colonStart = i;
  while (line[i] === ":") {
    i += 1;
  }
  const colonCount = i - colonStart;
  if (colonCount < 3) {
    return null;
  }
  while (line[i] === " " || line[i] === "\t") {
    i += 1;
  }
  const nameStart = i;
  const first = line[i];
  if (first === undefined || !/[A-Za-z]/.test(first)) {
    return null;
  }
  i += 1;
  while (i < line.length && /[A-Za-z0-9_-]/.test(line[i] ?? "")) {
    i += 1;
  }
  const name = line.slice(nameStart, i);
  const rest = line.slice(i);
  if (rest.length > 0 && rest[0] !== " " && rest[0] !== "\t") {
    return null;
  }
  return {
    marker: line.slice(colonStart, colonStart + colonCount),
    name: name.toLowerCase(),
    arg: rest.trim(),
  };
}

/**
 * Split deck body lines on `---` slide separators BEFORE Markdown parsing,
 * preventing Setext heading hijacking and ignoring separators inside code fences.
 */
export function splitSlides(
  lines: readonly SourceLine[],
  fallbackFile: string,
): { slides: RawSlide[]; diagnostics: Diagnostic[] } {
  const diagnostics: Diagnostic[] = [];
  const rawChunks: SourceLine[][] = [];
  let current: SourceLine[] = [];
  let fence: FenceState | null = null;
  let directiveDepth = 0;

  for (const sourceLine of lines) {
    if (fence) {
      if (isFenceClose(sourceLine.text, fence)) {
        fence = null;
      }
      current.push(sourceLine);
      continue;
    }

    const openFence = matchFenceOpen(sourceLine.text);
    if (openFence) {
      fence = { char: openFence.char, length: openFence.length, startLine: sourceLine };
      current.push(sourceLine);
      continue;
    }

    if (parseDirectiveOpen(sourceLine.text) !== null) {
      directiveDepth += 1;
      current.push(sourceLine);
      continue;
    }

    if (DIRECTIVE_CLOSE_RE.test(sourceLine.text) && directiveDepth > 0) {
      directiveDepth -= 1;
      current.push(sourceLine);
      continue;
    }

    if (isSlideSeparator(sourceLine.text) && directiveDepth === 0) {
      rawChunks.push(current);
      current = [];
      continue;
    }

    current.push(sourceLine);
  }

  if (fence) {
    diagnostics.push(
      createDiagnostic(
        "NEG-PARSE-003",
        "error",
        `Unclosed fenced code block opened with '${fence.char.repeat(fence.length)}'.`,
        lineLocation(fence.startLine, 1, fence.length + 1),
        `Add a closing '${fence.char.repeat(fence.length)}' line.`,
      ),
    );
  }

  rawChunks.push(current);

  const slides: RawSlide[] = [];
  for (const chunk of rawChunks) {
    let startIdx = 0;
    while (startIdx < chunk.length && (chunk[startIdx]?.text.trim().length ?? 0) === 0) {
      startIdx += 1;
    }
    let endIdx = chunk.length - 1;
    while (endIdx >= startIdx && (chunk[endIdx]?.text.trim().length ?? 0) === 0) {
      endIdx -= 1;
    }
    if (startIdx > endIdx) {
      continue;
    }
    const trimmedChunk = chunk.slice(startIdx, endIdx + 1);
    const first = trimmedChunk[0];
    const last = trimmedChunk[trimmedChunk.length - 1];
    const location: SourceLocation = first
      ? {
          line: first.line,
          column: 1,
          file: first.file,
          ...(last ? { endLine: last.line, endColumn: last.text.length + 1 } : {}),
        }
      : { line: 1, column: 1, file: fallbackFile };
    slides.push({
      index: slides.length,
      lines: trimmedChunk,
      location,
    });
  }

  return { slides, diagnostics };
}

function parseColumnRatios(
  raw: string,
  columnCount: number,
  location: SourceLocation,
): {
  ratios: number[];
  diagnostics: Diagnostic[];
} {
  const diagnostics: Diagnostic[] = [];
  const trimmed = raw.trim();

  if (trimmed.length === 0) {
    return {
      ratios: Array.from({ length: columnCount }, () => Math.round(100 / columnCount)),
      diagnostics,
    };
  }

  const parts = trimmed.split("/").map((p) => p.trim());
  const parsed: number[] = [];
  for (const part of parts) {
    if (!/^\d+(?:\.\d+)?$/.test(part)) {
      diagnostics.push(
        createDiagnostic(
          "NEG-PARSE-006",
          "error",
          `Invalid column ratio '${trimmed}'.`,
          location,
          "Use positive numbers separated by '/', such as `::: columns 60/40`.",
        ),
      );
      return {
        ratios: Array.from({ length: columnCount }, () => Math.round(100 / columnCount)),
        diagnostics,
      };
    }
    const num = Number(part);
    if (!Number.isFinite(num) || num <= 0) {
      diagnostics.push(
        createDiagnostic(
          "NEG-PARSE-006",
          "error",
          `Column ratio values must be positive in '${trimmed}'.`,
          location,
          "Replace zero or negative weights with positive numbers, e.g. `::: columns 50/50`.",
        ),
      );
      return {
        ratios: Array.from({ length: columnCount }, () => Math.round(100 / columnCount)),
        diagnostics,
      };
    }
    parsed.push(num);
  }

  if (parsed.length < 2) {
    diagnostics.push(
      createDiagnostic(
        "NEG-PARSE-006",
        "error",
        `Columns directive requires at least 2 ratios, got '${trimmed}'.`,
        location,
        "Specify at least two columns, e.g. `::: columns 60/40`.",
      ),
    );
    return {
      ratios: Array.from({ length: columnCount }, () => Math.round(100 / columnCount)),
      diagnostics,
    };
  }

  if (parsed.length !== columnCount) {
    diagnostics.push(
      createDiagnostic(
        "NEG-PARSE-006",
        "error",
        `Column ratio count (${parsed.length}) does not match content sections (${columnCount}).`,
        location,
        "Use `+++` between columns so the number of sections matches the ratios.",
      ),
    );
  }

  return { ratios: parsed, diagnostics };
}

/**
 * Custom block parser for `:::` directives and `+++` column separators
 * (incompatible with remark-directive). Preserves original line numbers.
 */
export function parseDirectiveBlocks(
  lines: readonly SourceLine[],
  customDirectives?: ReadonlySet<string>,
): {
  segments: SlideSegment[];
  diagnostics: Diagnostic[];
} {
  const diagnostics: Diagnostic[] = [];
  const segments: SlideSegment[] = [];
  let markdownBuffer: SourceLine[] = [];

  const flushMarkdown = (): void => {
    if (markdownBuffer.some((entry) => entry.text.trim().length > 0)) {
      segments.push({ kind: "markdown", lines: markdownBuffer });
    }
    markdownBuffer = [];
  };

  let i = 0;
  let outerFence: FenceState | null = null;

  while (i < lines.length) {
    const current = lines[i];
    if (!current) {
      i += 1;
      continue;
    }

    if (outerFence) {
      if (isFenceClose(current.text, outerFence)) {
        outerFence = null;
      }
      markdownBuffer.push(current);
      i += 1;
      continue;
    }

    const fenceOpen = matchFenceOpen(current.text);
    if (fenceOpen) {
      outerFence = { char: fenceOpen.char, length: fenceOpen.length, startLine: current };
      markdownBuffer.push(current);
      i += 1;
      continue;
    }

    if (COLUMN_SPLIT_RE.test(current.text)) {
      diagnostics.push(
        createDiagnostic(
          "NEG-PARSE-004",
          "error",
          "Stray '+++' column separator outside a '::: columns' block.",
          lineLocation(current, 1, current.text.length + 1),
          "Wrap column sections inside `::: columns 60/40` ... `+++` ... `:::`.",
        ),
      );
      i += 1;
      continue;
    }

    const closeOnly = DIRECTIVE_CLOSE_RE.exec(current.text);
    if (closeOnly) {
      diagnostics.push(
        createDiagnostic(
          "NEG-PARSE-004",
          "error",
          "Unexpected closing ':::' without a matching opening directive.",
          lineLocation(current, 1, current.text.length + 1),
          "Remove the extra ':::' line or add an opening directive such as `::: notes`.",
        ),
      );
      i += 1;
      continue;
    }

    const openMatch = parseDirectiveOpen(current.text);
    if (!openMatch) {
      markdownBuffer.push(current);
      i += 1;
      continue;
    }

    flushMarkdown();
    const colonMarker = openMatch.marker;
    const name = openMatch.name;
    const arg = openMatch.arg;
    const startLoc = lineLocation(current, 1, current.text.length + 1);

    // Collect body until matching closing `:::` (ignoring code fences and nested directives).
    const body: SourceLine[] = [];
    let nestedDepth = 0;
    let innerFence: FenceState | null = null;
    let closedIndex = -1;

    for (let j = i + 1; j < lines.length; j += 1) {
      const candidate = lines[j];
      if (!candidate) {
        continue;
      }
      if (innerFence) {
        if (isFenceClose(candidate.text, innerFence)) {
          innerFence = null;
        }
        body.push(candidate);
        continue;
      }
      const nestedFence = matchFenceOpen(candidate.text);
      if (nestedFence) {
        innerFence = { char: nestedFence.char, length: nestedFence.length, startLine: candidate };
        body.push(candidate);
        continue;
      }
      if (parseDirectiveOpen(candidate.text) !== null) {
        nestedDepth += 1;
        body.push(candidate);
        continue;
      }
      const closeMatch = DIRECTIVE_CLOSE_RE.exec(candidate.text);
      if (closeMatch && (closeMatch[1]?.length ?? 0) >= colonMarker.length) {
        if (nestedDepth > 0) {
          nestedDepth -= 1;
          body.push(candidate);
          continue;
        }
        closedIndex = j;
        break;
      }
      body.push(candidate);
    }

    if (closedIndex === -1) {
      diagnostics.push(
        createDiagnostic(
          "NEG-PARSE-004",
          "error",
          `Unclosed '::: ${name}' directive block.`,
          startLoc,
          `Add a closing '${colonMarker}' line to terminate the '${name}' block.`,
        ),
      );
      i = lines.length;
      break;
    }

    if (name === "notes") {
      segments.push({ kind: "notes", lines: body, location: startLoc });
    } else if (name === "timeline") {
      segments.push({ kind: "timeline", lines: body, location: startLoc });
    } else if (name === "quiz") {
      segments.push({ kind: "quiz", lines: body, location: startLoc });
    } else if (name === "chart") {
      segments.push({ kind: "chart", lines: body, location: startLoc });
    } else if (name === "memory") {
      segments.push({ kind: "memory", lines: body, location: startLoc });
    } else if (name === "algorithm") {
      segments.push({ kind: "algorithm", arg, lines: body, location: startLoc });
    } else if (name === "qr") {
      segments.push({ kind: "qr", lines: body, location: startLoc });
    } else if (name === "diagram" || name === "mermaid") {
      segments.push({ kind: "diagram", lines: body, location: startLoc });
    } else if (name === "only") {
      const normalizedArg = arg.trim().toLowerCase();
      if (normalizedArg !== "slide" && normalizedArg !== "handout") {
        diagnostics.push(
          createDiagnostic(
            "NEG-PARSE-006",
            "error",
            `Invalid '::: only' target '${arg.trim()}'. Expected 'slide' or 'handout'.`,
            startLoc,
            "Use `::: only slide` or `::: only handout`.",
          ),
        );
      } else {
        segments.push({ kind: "only", mode: normalizedArg, lines: body, location: startLoc });
      }
    } else if (name === "columns" || name === "comparison") {
      const columns: SourceLine[][] = [];
      let colBuffer: SourceLine[] = [];
      let colFence: FenceState | null = null;
      for (const colLine of body) {
        if (colFence) {
          if (isFenceClose(colLine.text, colFence)) {
            colFence = null;
          }
          colBuffer.push(colLine);
          continue;
        }
        const cf = matchFenceOpen(colLine.text);
        if (cf) {
          colFence = { char: cf.char, length: cf.length, startLine: colLine };
          colBuffer.push(colLine);
          continue;
        }
        if (COLUMN_SPLIT_RE.test(colLine.text)) {
          columns.push(colBuffer);
          colBuffer = [];
          continue;
        }
        colBuffer.push(colLine);
      }
      columns.push(colBuffer);

      const { ratios, diagnostics: ratioDiags } = parseColumnRatios(arg, columns.length, startLoc);
      diagnostics.push(...ratioDiags);
      if (columns.length < 2 && ratioDiags.length === 0) {
        diagnostics.push(
          createDiagnostic(
            "NEG-PARSE-006",
            "error",
            `A '::: ${name}' block must contain at least two columns separated by '+++'.`,
            startLoc,
            "Separate columns with a line containing `+++`.",
          ),
        );
      }
      segments.push({
        kind: name,
        ratios,
        columns,
        location: startLoc,
      });
    } else if (customDirectives?.has(name)) {
      segments.push({ kind: "custom", name, arg, lines: body, location: startLoc });
    } else if (FUTURE_DIRECTIVES.has(name)) {
      diagnostics.push(
        createDiagnostic(
          "NEG-PARSE-007",
          "warning",
          `Directive '::: ${name}' is scheduled for a later phase and is skipped in this version.`,
          startLoc,
          `Remove '::: ${name}' or replace it with supported Markdown content.`,
        ),
      );
    } else {
      diagnostics.push(
        createDiagnostic(
          "NEG-PARSE-007",
          "warning",
          `Unknown directive '::: ${name}'.`,
          startLoc,
          "Supported directives are `::: columns`, `::: comparison`, `::: timeline`, `::: quiz`, `::: chart`, `::: memory`, `::: algorithm mergesort|bfs`, `::: qr`, `::: mermaid` (`::: diagram`), `::: only slide/handout`, and `::: notes`.",
        ),
      );
    }

    i = closedIndex + 1;
  }

  flushMarkdown();
  return { segments, diagnostics };
}
