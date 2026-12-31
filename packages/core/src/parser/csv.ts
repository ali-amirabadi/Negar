import { createDiagnostic, type Diagnostic, type SourceLocation } from "../diagnostics.ts";

export interface ParsedCsv {
  readonly headers: string[];
  readonly rows: string[][];
}

export interface CsvParseResult {
  readonly data: ParsedCsv | null;
  readonly diagnostics: Diagnostic[];
}

const PERSIAN_DIGIT_BASE = 0x06f0;
const ARABIC_INDIC_BASE = 0x0660;

function isAsciiNumeric(value: string): boolean {
  let i = 0;
  const len = value.length;
  const isDigit = (c: string | undefined): boolean => c !== undefined && c >= "0" && c <= "9";
  if (i < len && (value[i] === "+" || value[i] === "-")) i += 1;
  let intDigits = 0;
  while (i < len && isDigit(value[i])) {
    intDigits += 1;
    i += 1;
  }
  let fracDigits = 0;
  if (i < len && value[i] === ".") {
    i += 1;
    while (i < len && isDigit(value[i])) {
      fracDigits += 1;
      i += 1;
    }
  }
  if (intDigits === 0 && fracDigits === 0) return false;
  if (i < len && (value[i] === "e" || value[i] === "E")) {
    i += 1;
    if (i < len && (value[i] === "+" || value[i] === "-")) i += 1;
    let expDigits = 0;
    while (i < len && isDigit(value[i])) {
      expDigits += 1;
      i += 1;
    }
    if (expDigits === 0) return false;
  }
  return i === len;
}

/**
 * Convert Persian/Arabic-Indic digits and Arabic decimal/thousands separators
 * inside a numeric string into ASCII numeric form. Returns `null` if invalid.
 */
export function parseNumericCell(raw: string): number | null {
  const trimmed = raw.trim();
  if (trimmed.length === 0) return null;
  let out = "";
  for (let i = 0; i < trimmed.length; i += 1) {
    const ch = trimmed[i]!;
    const code = ch.charCodeAt(0);
    if (code >= PERSIAN_DIGIT_BASE && code <= PERSIAN_DIGIT_BASE + 9) {
      out += String(code - PERSIAN_DIGIT_BASE);
    } else if (code >= ARABIC_INDIC_BASE && code <= ARABIC_INDIC_BASE + 9) {
      out += String(code - ARABIC_INDIC_BASE);
    } else if (ch === "٫") {
      out += ".";
    } else if (ch === "," || ch === "٬" || ch === " " || ch === "\u00a0") {
      // Strip thousands separators.
    } else if (ch === "−") {
      out += "-";
    } else {
      out += ch;
    }
  }
  if (!isAsciiNumeric(out)) {
    return null;
  }
  const num = Number(out);
  return Number.isFinite(num) ? num : null;
}

/**
 * Browser-safe zero-dependency RFC 4180 CSV parser.
 * Handles UTF-8 BOM, CRLF/LF/CR, quoted fields with embedded commas/newlines,
 * escaped double quotes (`""`), and Persian UTF-8 text.
 */
export function parseCsv(
  input: string,
  location: SourceLocation,
  errorCode = "NEG-CHART-001",
): CsvParseResult {
  const diagnostics: Diagnostic[] = [];
  const text = input.startsWith("\uFEFF") ? input.slice(1) : input;
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  let fieldStarted = false;
  let rowStartLine = location.line;
  let line = 1;
  let col = 1;

  const pushRow = (): void => {
    // Ignore trailing completely blank lines.
    if (row.length === 1 && row[0]?.trim().length === 0 && !fieldStarted) {
      row = [];
      return;
    }
    rows.push(row);
    row = [];
  };

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]!;
    if (inQuotes) {
      if (ch === '"') {
        const next = text[i + 1];
        if (next === '"') {
          field += '"';
          i += 1;
          col += 2;
          continue;
        }
        inQuotes = false;
        col += 1;
        continue;
      }
      field += ch;
      if (ch === "\r") {
        if (text[i + 1] === "\n") {
          field = `${field.slice(0, -1)}\n`;
          i += 1;
        }
        line += 1;
        col = 1;
      } else if (ch === "\n") {
        line += 1;
        col = 1;
      } else {
        col += 1;
      }
      continue;
    }

    if (ch === '"' && !fieldStarted) {
      inQuotes = true;
      fieldStarted = true;
      col += 1;
      continue;
    }
    if (ch === ",") {
      row.push(field);
      field = "";
      fieldStarted = false;
      col += 1;
      continue;
    }
    if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && text[i + 1] === "\n") {
        i += 1;
      }
      row.push(field);
      field = "";
      fieldStarted = false;
      pushRow();
      line += 1;
      col = 1;
      rowStartLine = line;
      continue;
    }
    field += ch;
    fieldStarted = true;
    col += 1;
  }

  if (inQuotes) {
    diagnostics.push(
      createDiagnostic(
        errorCode,
        "error",
        `Unclosed quoted field in CSV near row ${rowStartLine}.`,
        { ...location, line: location.line, column: col },
        "Close the double-quoted CSV field with a matching '\"'.",
      ),
    );
    return { data: null, diagnostics };
  }

  if (field.length > 0 || fieldStarted || row.length > 0) {
    row.push(field);
    pushRow();
  }

  const nonEmptyRows = rows.filter((r) => !(r.length === 1 && (r[0] ?? "").trim().length === 0));
  if (nonEmptyRows.length < 2) {
    diagnostics.push(
      createDiagnostic(
        errorCode,
        "error",
        "CSV must contain a header row and at least one data row.",
        location,
        "Provide a header line followed by one or more comma-separated data rows.",
      ),
    );
    return { data: null, diagnostics };
  }

  const headers = (nonEmptyRows[0] ?? []).map((h) => h.trim());
  const expectedCols = headers.length;
  if (expectedCols < 2 || headers.some((h) => h.length === 0)) {
    diagnostics.push(
      createDiagnostic(
        errorCode,
        "error",
        "CSV header must define at least two non-empty column names.",
        location,
        "Ensure the first line has non-empty comma-separated column names (e.g. label,value).",
      ),
    );
    return { data: null, diagnostics };
  }

  const dataRows = nonEmptyRows.slice(1);
  for (let idx = 0; idx < dataRows.length; idx += 1) {
    const r = dataRows[idx] ?? [];
    if (r.length !== expectedCols) {
      diagnostics.push(
        createDiagnostic(
          errorCode,
          "error",
          `CSV row ${idx + 2} has ${r.length} column(s), expected ${expectedCols}.`,
          location,
          "Quote values containing commas or add missing trailing commas so every row matches the header.",
        ),
      );
      return { data: null, diagnostics };
    }
  }

  return {
    data: {
      headers,
      rows: dataRows,
    },
    diagnostics,
  };
}
