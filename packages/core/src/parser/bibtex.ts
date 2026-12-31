import { createDiagnostic, type Diagnostic, type SourceLocation } from "../diagnostics.ts";
import type { CitationStyle } from "../ir.ts";

export interface BibEntry {
  readonly key: string;
  readonly entryType: string;
  readonly fields: Readonly<Record<string, string>>;
  readonly line: number;
}

export interface BibParseResult {
  readonly entries: Map<string, BibEntry>;
  readonly diagnostics: Diagnostic[];
}

const SKIP_ENTRY_TYPES = new Set(["comment", "preamble"]);

function isIdentChar(ch: string | undefined): boolean {
  if (!ch) return false;
  return (
    (ch >= "A" && ch <= "Z") ||
    (ch >= "a" && ch <= "z") ||
    (ch >= "0" && ch <= "9") ||
    ch === "_" ||
    ch === "-" ||
    ch === ":" ||
    ch === "." ||
    ch === "/"
  );
}

function isWhitespace(ch: string | undefined): boolean {
  return ch === " " || ch === "\t" || ch === "\r" || ch === "\n";
}

function unescapeLatexText(raw: string): string {
  const accentMap: Readonly<Record<string, string>> = {
    "'a": "á",
    "'e": "é",
    "'i": "í",
    "'o": "ó",
    "'u": "ú",
    "`a": "à",
    "`e": "è",
    '"a': "ä",
    '"o': "ö",
    '"u': "ü",
    "^a": "â",
    "^e": "ê",
    "^o": "ô",
    "~n": "ñ",
    cc: "ç",
  };

  let out = "";
  let i = 0;
  while (i < raw.length) {
    const ch = raw[i] ?? "";
    if (ch === "\\" && i + 1 < raw.length) {
      const next = raw[i + 1] ?? "";
      if (next === "&" || next === "%" || next === "$" || next === "{" || next === "}") {
        out += next;
        i += 2;
        continue;
      }
      if (next === "~") {
        out += " ";
        i += 2;
        continue;
      }
      const pair = raw.slice(i + 1, i + 3);
      if (pair.length === 2 && accentMap[pair]) {
        out += accentMap[pair];
        i += 3;
        continue;
      }
      if (next === "{" && i + 3 < raw.length && raw[i + 3] === "}") {
        out += raw[i + 2] ?? "";
        i += 4;
        continue;
      }
      i += 1;
      continue;
    }
    if (ch === "{" || ch === "}") {
      i += 1;
      continue;
    }
    if (ch === "~") {
      out += " ";
      i += 1;
      continue;
    }
    if (ch === "-" && raw[i + 1] === "-") {
      out += "–";
      i += 2;
      continue;
    }
    out += ch;
    i += 1;
  }
  return out.replace(/\s+/g, " ").trim();
}

/**
 * Linear-time, browser-safe, zero-dependency BibTeX parser.
 * Supports `@article`, `@book`, `@inproceedings`, `@misc`, `@string` macros,
 * nested braces, quoted values, `#` concatenation, and Persian UTF-8 text.
 */
export function parseBibtex(
  input: string,
  location: SourceLocation,
  errorCode = "NEG-BIB-001",
): BibParseResult {
  const diagnostics: Diagnostic[] = [];
  const entries = new Map<string, BibEntry>();
  const strings = new Map<string, string>();
  const text = input.startsWith("\uFEFF") ? input.slice(1) : input;
  const len = text.length;
  let i = 0;
  let line = 1;

  const advance = (count = 1): void => {
    for (let k = 0; k < count && i < len; k += 1) {
      if (text[i] === "\n") line += 1;
      i += 1;
    }
  };

  const skipWs = (): void => {
    while (i < len && isWhitespace(text[i])) advance();
  };

  const readBraced = (): string | null => {
    advance(); // skip '{'
    let depth = 1;
    let buf = "";
    while (i < len && depth > 0) {
      const ch = text[i] ?? "";
      if (ch === "\\" && i + 1 < len) {
        buf += ch + (text[i + 1] ?? "");
        advance(2);
        continue;
      }
      if (ch === "{") depth += 1;
      else if (ch === "}") {
        depth -= 1;
        if (depth === 0) {
          advance();
          return buf;
        }
      }
      buf += ch;
      advance();
    }
    return null;
  };

  const readQuoted = (): string | null => {
    advance(); // skip '"'
    let depth = 0;
    let buf = "";
    while (i < len) {
      const ch = text[i] ?? "";
      if (ch === "\\" && i + 1 < len) {
        buf += ch + (text[i + 1] ?? "");
        advance(2);
        continue;
      }
      if (ch === "{") depth += 1;
      else if (ch === "}" && depth > 0) depth -= 1;
      else if (ch === '"' && depth === 0) {
        advance();
        return buf;
      }
      buf += ch;
      advance();
    }
    return null;
  };

  const readValue = (): string | null => {
    const parts: string[] = [];
    while (i < len) {
      skipWs();
      const ch = text[i];
      if (ch === "{") {
        const val = readBraced();
        if (val === null) return null;
        parts.push(val);
      } else if (ch === '"') {
        const val = readQuoted();
        if (val === null) return null;
        parts.push(val);
      } else {
        const start = i;
        while (i < len && isIdentChar(text[i])) advance();
        const token = text.slice(start, i);
        if (token.length === 0) break;
        const expanded = strings.get(token.toLowerCase());
        parts.push(expanded ?? token);
      }
      skipWs();
      if (text[i] === "#") {
        advance();
        continue;
      }
      break;
    }
    return unescapeLatexText(parts.join(""));
  };

  while (i < len) {
    if (text[i] !== "@") {
      advance();
      continue;
    }
    const entryLine = line;
    advance(); // skip '@'
    skipWs();
    const typeStart = i;
    while (i < len && isIdentChar(text[i])) advance();
    const entryType = text.slice(typeStart, i).toLowerCase();
    skipWs();
    const openDelim = text[i];
    if (openDelim !== "{" && openDelim !== "(") {
      diagnostics.push(
        createDiagnostic(
          errorCode,
          "error",
          `Expected '{' or '(' after '@${entryType}' on line ${entryLine}.`,
          { ...location, line: entryLine, column: 1 },
          "Wrap BibTeX entry fields in `{ ... }`.",
        ),
      );
      continue;
    }
    const closeDelim = openDelim === "{" ? "}" : ")";
    advance();

    if (SKIP_ENTRY_TYPES.has(entryType)) {
      let depth = 1;
      while (i < len && depth > 0) {
        if (text[i] === openDelim) depth += 1;
        else if (text[i] === closeDelim) depth -= 1;
        advance();
      }
      continue;
    }

    if (entryType === "string") {
      skipWs();
      const nameStart = i;
      while (i < len && isIdentChar(text[i])) advance();
      const macroName = text.slice(nameStart, i).toLowerCase();
      skipWs();
      if (text[i] === "=") {
        advance();
        const val = readValue();
        if (val !== null && macroName.length > 0) {
          strings.set(macroName, val);
        }
      }
      while (i < len && text[i] !== closeDelim) advance();
      if (i < len) advance();
      continue;
    }

    skipWs();
    const keyStart = i;
    while (i < len && text[i] !== "," && text[i] !== closeDelim && !isWhitespace(text[i])) {
      advance();
    }
    const key = text.slice(keyStart, i).trim();
    skipWs();
    if (key.length === 0) {
      diagnostics.push(
        createDiagnostic(
          errorCode,
          "error",
          `Missing citation key in '@${entryType}' entry on line ${entryLine}.`,
          { ...location, line: entryLine, column: 1 },
          "Add a citation key right after the opening brace, e.g. `@article{smith2024,`.",
        ),
      );
    }

    const fields: Record<string, string> = {};
    if (text[i] === ",") advance();

    let closedCleanly = false;
    while (i < len) {
      skipWs();
      if (text[i] === closeDelim) {
        advance();
        closedCleanly = true;
        break;
      }
      const fieldStart = i;
      while (i < len && isIdentChar(text[i])) advance();
      const fieldName = text.slice(fieldStart, i).toLowerCase();
      if (fieldName.length === 0) {
        diagnostics.push(
          createDiagnostic(
            errorCode,
            "error",
            `Unexpected character '${text[i] ?? ""}' in BibTeX entry '${key}' on line ${line}.`,
            { ...location, line, column: 1 },
            "Check field names, commas, and closing braces in the .bib file.",
          ),
        );
        while (i < len && text[i] !== closeDelim) advance();
        if (i < len) {
          advance();
          closedCleanly = true;
        }
        break;
      }
      skipWs();
      if (text[i] !== "=") {
        diagnostics.push(
          createDiagnostic(
            errorCode,
            "error",
            `Expected '=' after field '${fieldName}' in entry '${key}'.`,
            { ...location, line, column: 1 },
            "Write BibTeX fields as `field = {value}`.",
          ),
        );
        break;
      }
      advance();
      const val = readValue();
      if (val === null) {
        diagnostics.push(
          createDiagnostic(
            errorCode,
            "error",
            `Unclosed value for field '${fieldName}' in entry '${key}'.`,
            { ...location, line, column: 1 },
            'Ensure every `{` or `"` in the field value is properly closed.',
          ),
        );
        break;
      }
      fields[fieldName] = val;
      skipWs();
      if (text[i] === ",") {
        advance();
      }
    }

    if (!closedCleanly) {
      diagnostics.push(
        createDiagnostic(
          errorCode,
          "error",
          `Unclosed BibTeX entry '${key || entryType}' opened on line ${entryLine}.`,
          { ...location, line: entryLine, column: 1 },
          `Add a matching '${closeDelim}' to terminate the entry.`,
        ),
      );
      break;
    }

    if (key.length > 0) {
      if (entries.has(key)) {
        diagnostics.push(
          createDiagnostic(
            "NEG-BIB-002",
            "warning",
            `Duplicate BibTeX key '${key}' on line ${entryLine}; keeping the later definition.`,
            { ...location, line: entryLine, column: 1 },
            "Give each BibTeX entry a unique citation key.",
          ),
        );
      }
      entries.set(key, { key, entryType, fields, line: entryLine });
    }
  }

  return { entries, diagnostics };
}

function splitAuthors(raw: string): string[] {
  const result: string[] = [];
  let buf = "";
  let i = 0;
  while (i < raw.length) {
    if (raw.slice(i, i + 5).toLowerCase() === " and ") {
      const trimmed = buf.trim();
      if (trimmed.length > 0) result.push(trimmed);
      buf = "";
      i += 5;
      continue;
    }
    buf += raw[i] ?? "";
    i += 1;
  }
  const last = buf.trim();
  if (last.length > 0) result.push(last);
  return result;
}

function authorFamilyName(author: string): string {
  const commaIdx = author.indexOf(",");
  if (commaIdx !== -1) {
    return author.slice(0, commaIdx).trim();
  }
  const parts = author.trim().split(/\s+/);
  return parts[parts.length - 1] ?? author.trim();
}

export function formatShortApaCitation(entry: BibEntry): string {
  const year = entry.fields["year"] ?? "n.d.";
  const rawAuthor = entry.fields["author"] ?? entry.fields["editor"] ?? "";
  if (!rawAuthor) return `${entry.key}, ${year}`;
  const authors = splitAuthors(rawAuthor);
  const first = authorFamilyName(authors[0] ?? entry.key);
  if (authors.length === 1) return `${first}, ${year}`;
  if (authors.length === 2) {
    return `${first} & ${authorFamilyName(authors[1] ?? "")}, ${year}`;
  }
  return `${first} et al., ${year}`;
}

export function formatBibEntry(
  entry: BibEntry,
  style: CitationStyle,
  indexOneBased: number,
): string {
  const author = entry.fields["author"] ?? entry.fields["editor"] ?? "";
  const title = entry.fields["title"] ?? entry.key;
  const venue =
    entry.fields["journal"] ??
    entry.fields["booktitle"] ??
    entry.fields["publisher"] ??
    entry.fields["institution"] ??
    entry.fields["howpublished"] ??
    "";
  const year = entry.fields["year"] ?? "";
  const pages = entry.fields["pages"] ?? "";
  const vol = entry.fields["volume"] ?? "";

  if (style === "apa") {
    const parts: string[] = [];
    if (author) parts.push(`${author}`);
    parts.push(`(${year || "n.d."}).`);
    parts.push(`${title}.`);
    if (venue) parts.push(`${venue}${vol ? `, ${vol}` : ""}${pages ? `, ${pages}` : ""}.`);
    return parts.join(" ");
  }

  const authorPart = author ? `${splitAuthors(author).join(", ")}, ` : "";
  const venuePart = venue ? ` ${venue},` : "";
  const volPart = vol ? ` vol. ${vol},` : "";
  const pagesPart = pages ? ` pp. ${pages},` : "";
  const yearPart = year ? ` ${year}.` : ".";
  return `[${indexOneBased}] ${authorPart}"${title},"${venuePart}${volPart}${pagesPart}${yearPart}`.replace(
    /,\./g,
    ".",
  );
}
