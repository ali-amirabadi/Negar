export { type ApplyBidiOptions, applyBidiToDeck } from "./apply-deck.ts";
export { detectDirection, segmentBidiRuns } from "./segment.ts";
export {
  type CharNormalizationChange,
  convertDigitsForRuns,
  FORBIDDEN_PPTX_ISOLATES_RE,
  FSI,
  isolateForHtml,
  LRI,
  mapOutsideMath,
  type NormalizePersianResult,
  normalizePersianChars,
  PDI,
  RLI,
  STANDALONE_BIDI_CONTROL_RE,
  stripIsolates,
  toLatinDigits,
  toPersianDigits,
  wrapHtmlIsolates,
} from "./text-utils.ts";
export {
  expandTemplateVars,
  formatJalaliDate,
  gregorianToJalali,
  type JalaliDate,
  normalizeGuillemets,
  resolveDeckDate,
  type TemplateVars,
} from "./typography.ts";
