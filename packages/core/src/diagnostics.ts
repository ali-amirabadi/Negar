import { z } from "zod";

export const DiagnosticSeveritySchema = z.enum(["error", "warning", "info"]);
export type DiagnosticSeverity = z.infer<typeof DiagnosticSeveritySchema>;

export const SourceLocationSchema = z.strictObject({
  line: z.number().int().min(1),
  column: z.number().int().min(1),
  endLine: z.exactOptional(z.number().int().min(1)),
  endColumn: z.exactOptional(z.number().int().min(1)),
  file: z.exactOptional(z.string().min(1)),
});
export type SourceLocation = z.infer<typeof SourceLocationSchema>;

export const DiagnosticSchema = z.strictObject({
  code: z.string().regex(/^NEG-[A-Z]+-\d{3}$/, "Diagnostic code must match NEG-<AREA>-<NNN>"),
  severity: DiagnosticSeveritySchema,
  message: z.string().min(1),
  location: SourceLocationSchema,
  suggestion: z.string().min(1),
});
export type Diagnostic = z.infer<typeof DiagnosticSchema>;

export function createDiagnostic(
  code: string,
  severity: DiagnosticSeverity,
  message: string,
  location: SourceLocation,
  suggestion: string,
): Diagnostic {
  return { code, severity, message, location, suggestion };
}

export const DEFAULT_LOCATION: SourceLocation = { line: 1, column: 1 };

export function hasErrors(diagnostics: readonly Diagnostic[]): boolean {
  return diagnostics.some((item) => item.severity === "error");
}
