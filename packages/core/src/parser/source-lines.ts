import type { SourceLocation } from "../diagnostics.ts";

export interface NodePosition {
  readonly start: { readonly line: number; readonly column: number };
  readonly end: { readonly line: number; readonly column: number };
}

export interface SourceLine {
  readonly text: string;
  readonly line: number;
  readonly file: string;
}

export interface FenceState {
  readonly char: "`" | "~";
  readonly length: number;
  readonly startLine: SourceLine;
}

export function normalizeNewlines(input: string): string {
  return input.replaceAll("\r\n", "\n").replaceAll("\r", "\n");
}

export function toSourceLines(input: string, file: string): SourceLine[] {
  const normalized = normalizeNewlines(input);
  const rawLines = normalized.split("\n");
  // Drop a single trailing empty element produced by a final newline.
  if (rawLines.length > 1 && rawLines[rawLines.length - 1] === "") {
    rawLines.pop();
  }
  return rawLines.map((text, idx) => ({
    text,
    line: idx + 1,
    file,
  }));
}

export function matchFenceOpen(
  line: string,
): { char: "`" | "~"; length: number; info: string } | null {
  const match = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
  if (!match) {
    return null;
  }
  const marker = match[1];
  const info = match[2] ?? "";
  if (!marker) {
    return null;
  }
  const char = marker[0] as "`" | "~";
  // Per CommonMark, backtick fence info strings cannot contain backticks.
  if (char === "`" && info.includes("`")) {
    return null;
  }
  return { char, length: marker.length, info: info.trim() };
}

export function isFenceClose(line: string, fence: FenceState): boolean {
  const match = /^ {0,3}(`{3,}|~{3,})[ \t]*$/.exec(line);
  if (!match) {
    return false;
  }
  const marker = match[1];
  if (!marker) {
    return false;
  }
  return marker[0] === fence.char && marker.length >= fence.length;
}

export function isSlideSeparator(line: string): boolean {
  return /^ {0,3}---[ \t]*$/.test(line);
}

export function lineLocation(line: SourceLine, column = 1, endColumn?: number): SourceLocation {
  const loc: SourceLocation = {
    line: line.line,
    column: Math.max(1, column),
    file: line.file,
  };
  if (endColumn !== undefined) {
    loc.endLine = line.line;
    loc.endColumn = Math.max(loc.column, endColumn);
  }
  return loc;
}

export function mapMdastLocation(
  chunk: readonly SourceLine[],
  position: NodePosition | undefined,
  fallbackFile: string,
): SourceLocation {
  if (!position) {
    const first = chunk[0];
    return first
      ? { line: first.line, column: 1, file: first.file }
      : { line: 1, column: 1, file: fallbackFile };
  }
  const startLine = chunk[position.start.line - 1];
  const endLine = chunk[position.end.line - 1];
  const loc: SourceLocation = {
    line: startLine ? startLine.line : position.start.line,
    column: Math.max(1, position.start.column),
    file: startLine ? startLine.file : fallbackFile,
  };
  if (endLine) {
    loc.endLine = endLine.line;
    loc.endColumn = Math.max(1, position.end.column);
  }
  return loc;
}
