import { createDiagnostic, type Diagnostic } from "../diagnostics.ts";
import { type IncludeResolver, isSafeCanonicalPath, validateRelativePath } from "./security.ts";
import {
  type FenceState,
  isFenceClose,
  lineLocation,
  matchFenceOpen,
  type SourceLine,
  toSourceLines,
} from "./source-lines.ts";

export const DEFAULT_MAX_INCLUDE_DEPTH = 10;

/**
 * Linear-time parser for `@include [path]` lines, avoiding regex backtracking.
 * Returns `null` if the line is not an `@include` directive, or the trimmed argument string.
 */
function parseIncludeDirective(line: string): string | null {
  let i = 0;
  while (i < 3 && line[i] === " ") {
    i += 1;
  }
  const keyword = "@include";
  if (!line.startsWith(keyword, i)) {
    return null;
  }
  const rest = line.slice(i + keyword.length);
  if (rest.length === 0) {
    return "";
  }
  if (rest[0] !== " " && rest[0] !== "\t") {
    return null;
  }
  return rest.trim();
}

export interface ExpandIncludesOptions {
  readonly resolver?: IncludeResolver;
  readonly maxDepth?: number;
}

export interface ExpandIncludesResult {
  readonly lines: SourceLine[];
  readonly diagnostics: Diagnostic[];
}

function unquoteArgument(raw: string): string {
  const trimmed = raw.trim();
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'")))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

export function expandIncludes(
  lines: readonly SourceLine[],
  entryFile: string,
  options: ExpandIncludesOptions = {},
): ExpandIncludesResult {
  const diagnostics: Diagnostic[] = [];
  const maxDepth = options.maxDepth ?? DEFAULT_MAX_INCLUDE_DEPTH;
  const output: SourceLine[] = [];

  function processLines(
    currentLines: readonly SourceLine[],
    stack: readonly string[],
    depth: number,
  ): void {
    let fence: FenceState | null = null;

    for (const sourceLine of currentLines) {
      if (fence) {
        if (isFenceClose(sourceLine.text, fence)) {
          fence = null;
        }
        output.push(sourceLine);
        continue;
      }

      const open = matchFenceOpen(sourceLine.text);
      if (open) {
        fence = { char: open.char, length: open.length, startLine: sourceLine };
        output.push(sourceLine);
        continue;
      }

      const rawArg = parseIncludeDirective(sourceLine.text);
      if (rawArg === null) {
        output.push(sourceLine);
        continue;
      }

      if (rawArg.length === 0) {
        diagnostics.push(
          createDiagnostic(
            "NEG-INCLUDE-006",
            "error",
            "@include directive is missing a file path.",
            lineLocation(sourceLine, 1, sourceLine.text.length + 1),
            "Provide a relative Markdown file path, e.g. `@include ./slides/intro.md`.",
          ),
        );
        continue;
      }

      const specifier = unquoteArgument(rawArg);
      const checked = validateRelativePath(specifier, sourceLine.file);
      if (!checked.ok) {
        diagnostics.push(
          createDiagnostic(
            "NEG-INCLUDE-001",
            "error",
            `Blocked unsafe @include path '${specifier}': ${checked.reason}.`,
            lineLocation(sourceLine, 1, sourceLine.text.length + 1),
            "Use a relative path inside the deck root directory (no '..', absolute paths, drives, UNC paths, or URLs).",
          ),
        );
        continue;
      }

      if (!options.resolver) {
        diagnostics.push(
          createDiagnostic(
            "NEG-INCLUDE-005",
            "error",
            `Cannot resolve @include '${specifier}': no include resolver was configured.`,
            lineLocation(sourceLine, 1, sourceLine.text.length + 1),
            "Provide an IncludeResolver when calling parseDeck, or inline the included content.",
          ),
        );
        continue;
      }

      if (depth >= maxDepth) {
        diagnostics.push(
          createDiagnostic(
            "NEG-INCLUDE-004",
            "error",
            `Maximum @include nesting depth (${maxDepth}) exceeded at '${specifier}'.`,
            lineLocation(sourceLine, 1, sourceLine.text.length + 1),
            "Flatten nested @include chains so depth stays within the limit.",
          ),
        );
        continue;
      }

      const canonical = options.resolver.resolveCanonical(specifier, sourceLine.file);
      if (canonical === null || !isSafeCanonicalPath(canonical)) {
        diagnostics.push(
          createDiagnostic(
            "NEG-INCLUDE-002",
            "error",
            `Blocked @include '${specifier}': resolved path escapes the deck root (possible symlink escape).`,
            lineLocation(sourceLine, 1, sourceLine.text.length + 1),
            "Keep included files and symlink targets inside the deck root directory.",
          ),
        );
        continue;
      }

      if (stack.includes(canonical)) {
        diagnostics.push(
          createDiagnostic(
            "NEG-INCLUDE-003",
            "error",
            `Circular @include detected for '${canonical}'.`,
            lineLocation(sourceLine, 1, sourceLine.text.length + 1),
            `Remove the cyclic @include reference (${[...stack, canonical].join(" -> ")}).`,
          ),
        );
        continue;
      }

      const content = options.resolver.readText(canonical);
      if (content === null) {
        diagnostics.push(
          createDiagnostic(
            "NEG-INCLUDE-005",
            "error",
            `Included file '${canonical}' could not be found or read.`,
            lineLocation(sourceLine, 1, sourceLine.text.length + 1),
            "Verify the file path exists relative to the deck root and is readable as UTF-8.",
          ),
        );
        continue;
      }

      const includedLines = toSourceLines(content, canonical);
      processLines(includedLines, [...stack, canonical], depth + 1);
    }
  }

  processLines(lines, [entryFile], 0);
  return { lines: output, diagnostics };
}
