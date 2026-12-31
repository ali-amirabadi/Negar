export {
  contrastRatio,
  type HighlightDeckOptions,
  highlightDeckCode,
  relativeLuminance,
  selectShikiThemeForBackground,
} from "./highlight.ts";
export { latexToOmml, type MathOmmlOptions, type MathOmmlResult } from "./math-omml.ts";
export {
  type RenderPptxOptions,
  type RenderPptxResult,
  renderPptx,
  renderPptxWithDiagnostics,
} from "./render-pptx.ts";
export {
  buildSlideTimingXml,
  buildTransitionXml,
  type ResolvedAnimationTarget,
  type SlideTimingResult,
} from "./timing.ts";
export { type OoxmlValidationResult, validateOoxmlBuffer } from "./validate.ts";
export {
  computeCodePartWidthIn,
  containsPersian,
  DEFAULT_CODE_ADVANCE_RATIO,
  DEFAULT_CODE_FONT,
  DEFAULT_TAB_SIZE,
  EMU_PER_INCH,
  escapeXml,
  expandTabsInCode,
  fixedZipDate,
  inToEmu,
  PT_PER_INCH,
  ptToEmu,
  ptToHundredths,
} from "./xml.ts";
