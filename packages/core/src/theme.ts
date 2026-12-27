import { z } from "zod";
import { createDiagnostic, DEFAULT_LOCATION, type Diagnostic } from "./diagnostics.ts";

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
