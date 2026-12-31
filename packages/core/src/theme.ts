import { parseDocument } from "yaml";
import { z } from "zod";
import {
  createDiagnostic,
  DEFAULT_LOCATION,
  type Diagnostic,
  type SourceLocation,
} from "./diagnostics.ts";

export const HEX_COLOR_PATTERN = /^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/;

export const HexColorSchema = z
  .string()
  .regex(HEX_COLOR_PATTERN, "Expected #RRGGBB or #RRGGBBAA hex color");
export type HexColor = z.infer<typeof HexColorSchema>;

export const AspectRatioSchema = z.enum(["16:9", "4:3"]);
export type AspectRatio = z.infer<typeof AspectRatioSchema>;

export const SlideSizeSchema = z.strictObject({
  widthIn: z.number().finite().positive(),
  heightIn: z.number().finite().positive(),
});
export type SlideSize = z.infer<typeof SlideSizeSchema>;

export const DEFAULT_SLIDE_SIZES: Readonly<Record<AspectRatio, SlideSize>> = {
  "16:9": { widthIn: 13.333, heightIn: 7.5 },
  "4:3": { widthIn: 10, heightIn: 7.5 },
};

export function slideSizeForAspectRatio(aspectRatio: AspectRatio): SlideSize {
  return DEFAULT_SLIDE_SIZES[aspectRatio];
}

export const ThemeColorsSchema = z.strictObject({
  background: HexColorSchema,
  surface: HexColorSchema,
  surfaceAlt: HexColorSchema,
  ink: HexColorSchema,
  inkMuted: HexColorSchema,
  primary: HexColorSchema,
  secondary: HexColorSchema,
  accent: HexColorSchema,
  border: HexColorSchema,
  codeBackground: HexColorSchema,
  codeBorder: HexColorSchema,
  codeInk: HexColorSchema,
  tableHeaderBg: HexColorSchema,
  tableHeaderInk: HexColorSchema,
  tableStripeBg: HexColorSchema,
  error: HexColorSchema,
  warning: HexColorSchema,
});
export type ThemeColors = z.infer<typeof ThemeColorsSchema>;

export const ThemeTypographySchema = z.strictObject({
  persianFont: z.string().min(1),
  latinFont: z.string().min(1),
  codeFont: z.string().min(1),
  codeFontAdvanceRatio: z.exactOptional(z.number().finite().positive().max(2)),
  titleSizePt: z.number().finite().positive(),
  subtitleSizePt: z.number().finite().positive(),
  headingSizePt: z.number().finite().positive(),
  bodySizePt: z.number().finite().positive(),
  codeSizePt: z.number().finite().positive(),
  tableSizePt: z.number().finite().positive(),
  captionSizePt: z.number().finite().positive(),
  lineHeight: z.number().finite().min(0.8).max(3),
  codeLineHeight: z.number().finite().min(0.8).max(3),
});
export type ThemeTypography = z.infer<typeof ThemeTypographySchema>;

export const CodePaletteSchema = z.strictObject({
  background: HexColorSchema,
  foreground: HexColorSchema,
  comment: HexColorSchema,
  keyword: HexColorSchema,
  string: HexColorSchema,
  number: HexColorSchema,
  type: HexColorSchema,
  function: HexColorSchema,
  operator: HexColorSchema,
  punctuation: HexColorSchema,
});
export type CodePalette = z.infer<typeof CodePaletteSchema>;

export const ThemeSpacingSchema = z.strictObject({
  marginTopIn: z.number().finite().nonnegative(),
  marginRightIn: z.number().finite().nonnegative(),
  marginBottomIn: z.number().finite().nonnegative(),
  marginLeftIn: z.number().finite().nonnegative(),
  gapIn: z.number().finite().nonnegative(),
  boxPaddingIn: z.number().finite().nonnegative(),
  bulletIndentIn: z.number().finite().nonnegative(),
  cornerRadiusIn: z.number().finite().nonnegative(),
});
export type ThemeSpacing = z.infer<typeof ThemeSpacingSchema>;

export const ThemeSchema = z
  .strictObject({
    id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Theme id must be kebab-case"),
    name: z.string().min(1),
    mode: z.enum(["light", "dark"]),
    slideSize: SlideSizeSchema,
    colors: ThemeColorsSchema,
    typography: ThemeTypographySchema,
    codePalette: CodePaletteSchema,
    spacing: ThemeSpacingSchema,
    rtlMirror: z.boolean(),
  })
  .superRefine((theme, ctx) => {
    const horizontalMargin = theme.spacing.marginLeftIn + theme.spacing.marginRightIn;
    if (horizontalMargin >= theme.slideSize.widthIn) {
      ctx.addIssue({
        code: "custom",
        path: ["spacing"],
        message: "Horizontal margins must be smaller than slide width",
      });
    }
    const verticalMargin = theme.spacing.marginTopIn + theme.spacing.marginBottomIn;
    if (verticalMargin >= theme.slideSize.heightIn) {
      ctx.addIssue({
        code: "custom",
        path: ["spacing"],
        message: "Vertical margins must be smaller than slide height",
      });
    }
  });
export type ThemeTokens = z.infer<typeof ThemeSchema>;

export type ValidationResult<T> =
  | { readonly ok: true; readonly data: T }
  | { readonly ok: false; readonly diagnostics: Diagnostic[] };

export function validateTheme(input: unknown): ValidationResult<ThemeTokens> {
  const result = ThemeSchema.safeParse(input);
  if (result.success) {
    return { ok: true, data: result.data };
  }
  const diagnostics = result.error.issues.map((issue) => {
    const path = issue.path.length > 0 ? issue.path.join(".") : "theme";
    return createDiagnostic(
      "NEG-THEME-001",
      "error",
      `Invalid theme token at '${path}': ${issue.message}`,
      DEFAULT_LOCATION,
      `Update '${path}' in the theme definition to match ThemeSchema.`,
    );
  });
  return { ok: false, diagnostics };
}

function relativeLuminanceHex(hex: string): number {
  const clean = hex.trim().replace(/^#/, "");
  const r = Number.parseInt(clean.slice(0, 2), 16) / 255;
  const g = Number.parseInt(clean.slice(2, 4), 16) / 255;
  const b = Number.parseInt(clean.slice(4, 6), 16) / 255;
  const toLinear = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

/** Compute WCAG 2.1 contrast ratio between two `#RRGGBB` / `#RRGGBBAA` colors (browser-safe). */
export function computeContrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminanceHex(hexA);
  const l2 = relativeLuminanceHex(hexB);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

export const THEME_CONTRAST_PAIRS: ReadonlyArray<{
  readonly label: string;
  readonly fg: (t: ThemeTokens) => string;
  readonly bg: (t: ThemeTokens) => string;
  readonly minRatio: number;
  readonly errorBelow?: number;
}> = [
  {
    label: "colors.ink on colors.background",
    fg: (t) => t.colors.ink,
    bg: (t) => t.colors.background,
    minRatio: 4.5,
    errorBelow: 3.0,
  },
  {
    label: "colors.inkMuted on colors.background",
    fg: (t) => t.colors.inkMuted,
    bg: (t) => t.colors.background,
    minRatio: 4.5,
  },
  {
    label: "colors.ink on colors.surface",
    fg: (t) => t.colors.ink,
    bg: (t) => t.colors.surface,
    minRatio: 4.5,
  },
  {
    label: "colors.codeInk on colors.codeBackground",
    fg: (t) => t.colors.codeInk,
    bg: (t) => t.colors.codeBackground,
    minRatio: 4.5,
    errorBelow: 3.0,
  },
  {
    label: "colors.tableHeaderInk on colors.tableHeaderBg",
    fg: (t) => t.colors.tableHeaderInk,
    bg: (t) => t.colors.tableHeaderBg,
    minRatio: 4.5,
  },
];

/** Audit key theme foreground/background pairs against WCAG AA contrast (`NEG-THEME-003`). */
export function checkThemeContrast(
  theme: ThemeTokens,
  location: SourceLocation = DEFAULT_LOCATION,
): Diagnostic[] {
  const diags: Diagnostic[] = [];
  for (const pair of THEME_CONTRAST_PAIRS) {
    const fg = pair.fg(theme);
    const bg = pair.bg(theme);
    const ratio = computeContrastRatio(fg, bg);
    if (ratio < pair.minRatio) {
      const severity =
        pair.errorBelow !== undefined && ratio < pair.errorBelow ? "error" : "warning";
      diags.push(
        createDiagnostic(
          "NEG-THEME-003",
          severity,
          `Theme '${theme.id}' fails WCAG AA contrast on ${pair.label}: ${ratio.toFixed(2)}:1 (${fg} on ${bg}, minimum ${pair.minRatio}:1).`,
          location,
          `Adjust ${pair.label} so contrast reaches at least ${pair.minRatio}:1.`,
        ),
      );
    }
  }
  return diags;
}

/** Detect whether a `theme` specifier refers to a local YAML/JSON theme file path. */
export function isThemeFilePath(specifier: string): boolean {
  const s = specifier.trim();
  if (s.startsWith("./") || s.startsWith("../") || s.includes("/") || s.includes("\\")) {
    return true;
  }
  const lower = s.toLowerCase();
  return lower.endsWith(".yaml") || lower.endsWith(".yml") || lower.endsWith(".json");
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

function hasForbiddenKey(obj: unknown, seen = new Set<unknown>()): boolean {
  if (!isPlainRecord(obj) || seen.has(obj)) return false;
  seen.add(obj);
  for (const key of Object.keys(obj)) {
    if (FORBIDDEN_KEYS.has(key)) return true;
    if (hasForbiddenKey(obj[key], seen)) return true;
  }
  return false;
}

function mergeSection<T extends Record<string, unknown>>(base: T, override: unknown): unknown {
  if (override === undefined) return base;
  if (!isPlainRecord(override)) return override;
  const out: Record<string, unknown> = { ...base };
  for (const [k, v] of Object.entries(override)) {
    if (!FORBIDDEN_KEYS.has(k)) {
      out[k] = v;
    }
  }
  return out;
}

export interface ParseCustomThemeResult {
  readonly theme: ThemeTokens | null;
  readonly diagnostics: Diagnostic[];
}

/**
 * Parse a data-only custom theme file (YAML or JSON) with optional `extends` of a built-in
 * theme, strict Zod schema validation (`NEG-THEME-001`), and WCAG AA contrast checking
 * (`NEG-THEME-003`). Never executes code. Browser-safe.
 */
export function parseCustomTheme(
  rawContent: string,
  format: "yaml" | "json",
  builtInThemes: Readonly<Record<string, ThemeTokens>>,
  location: SourceLocation = DEFAULT_LOCATION,
): ParseCustomThemeResult {
  const diagnostics: Diagnostic[] = [];
  let parsed: unknown;

  if (format === "json") {
    try {
      parsed = JSON.parse(rawContent);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      diagnostics.push(
        createDiagnostic(
          "NEG-THEME-001",
          "error",
          `Invalid JSON in custom theme file: ${msg}.`,
          location,
          "Fix the JSON syntax in your custom theme file.",
        ),
      );
      return { theme: null, diagnostics };
    }
  } else {
    const doc = parseDocument(rawContent, {
      schema: "core",
      uniqueKeys: true,
      prettyErrors: false,
    });
    if (doc.errors.length > 0) {
      diagnostics.push(
        createDiagnostic(
          "NEG-THEME-001",
          "error",
          `Invalid YAML in custom theme file: ${doc.errors[0]?.message ?? "syntax error"}.`,
          location,
          "Fix YAML syntax and indentation in your custom theme file (data-only core schema).",
        ),
      );
      return { theme: null, diagnostics };
    }
    parsed = doc.toJS();
  }

  if (!isPlainRecord(parsed) || hasForbiddenKey(parsed)) {
    diagnostics.push(
      createDiagnostic(
        "NEG-THEME-001",
        "error",
        "Custom theme must be a plain YAML/JSON object without prototype-pollution keys.",
        location,
        "Define theme tokens as a mapping (e.g. `extends: negar-light`, `id:`, `colors:`).",
      ),
    );
    return { theme: null, diagnostics };
  }

  const extendsName = parsed["extends"];
  const { extends: _dropExtends, ...rest } = parsed;
  let merged: unknown = rest;

  if (extendsName !== undefined) {
    if (typeof extendsName !== "string" || !Object.hasOwn(builtInThemes, extendsName)) {
      const names = Object.keys(builtInThemes).join(", ");
      diagnostics.push(
        createDiagnostic(
          "NEG-THEME-001",
          "error",
          `Custom theme 'extends' references unknown built-in theme '${String(extendsName)}'.`,
          location,
          `Use one of: ${names}.`,
        ),
      );
      return { theme: null, diagnostics };
    }
    const base = builtInThemes[extendsName];
    if (base) {
      merged = {
        ...base,
        ...rest,
        slideSize: mergeSection(base.slideSize, rest["slideSize"]),
        colors: mergeSection(base.colors, rest["colors"]),
        typography: mergeSection(base.typography, rest["typography"]),
        codePalette: mergeSection(base.codePalette, rest["codePalette"]),
        spacing: mergeSection(base.spacing, rest["spacing"]),
      };
    }
  }

  const validated = ThemeSchema.safeParse(merged);
  if (!validated.success) {
    for (const issue of validated.error.issues) {
      const path = issue.path.length > 0 ? issue.path.join(".") : "theme";
      diagnostics.push(
        createDiagnostic(
          "NEG-THEME-001",
          "error",
          `Invalid custom theme token at '${path}': ${issue.message}`,
          location,
          `Update '${path}' in your theme file to match ThemeSchema.`,
        ),
      );
    }
    return { theme: null, diagnostics };
  }

  diagnostics.push(...checkThemeContrast(validated.data, location));
  return { theme: validated.data, diagnostics };
}
