export { type DoctorOptions, type DoctorResult, runDoctor } from "./doctor.ts";
export {
  collectLocalImageAssets,
  collectLogoAsset,
  createOsIncludeResolver,
  isPathInsideRoot,
  resolveDeckTheme,
} from "./fs-sandbox.ts";
export {
  fixArabicCharsOutsideProtected,
  type LintFixResult,
  lintZwnjOutsideProtected,
} from "./lint-fix.ts";
export {
  exportPdfFromHtml,
  findExternalResourceUrls,
  findSystemBrowser,
  type PdfExporter,
  type PdfExportOptions,
  type PdfExportResult,
} from "./pdf.ts";
export {
  type BuildOptions,
  type BuildResult,
  type BuiltOutput,
  buildDeck,
  buildOptionsFromCliFlags,
  type CliBuildFlags,
  formatDiagnostic,
  type LintResult,
  lintDeck,
  type OutputFormat,
  parseFormatsFlag,
  type ScaffoldResult,
  scaffoldNewDeck,
} from "./pipeline.ts";
export {
  createSandboxedDeckFileReader,
  type LoadedPluginsResult,
  loadPluginsFromPaths,
} from "./plugins.ts";
export {
  buildPowerPointVerifyScript,
  DEFAULT_VERIFY_TIMEOUT_MS,
  DEFAULT_VERIFY_WIDTH_PX,
  encodePowerShellCommand,
  type PowerPointComReport,
  parseVerifyScriptOutput,
  VERIFY_JSON_PREFIX,
  type VerifyCheckStatus,
  type VerifyComRunner,
  type VerifyComRunOutput,
  type VerifyComRunRequest,
  type VerifyPptxOptions,
  type VerifyPptxResult,
  type VerifySlideExport,
  verifyPptx,
} from "./verify.ts";
