import { z } from "zod";
import {
  createDiagnostic,
  DEFAULT_LOCATION,
  DiagnosticSchema,
  type SourceLocation,
  SourceLocationSchema,
} from "./diagnostics.ts";
import {
  AspectRatioSchema,
  HexColorSchema,
  ThemeSchema,
  type ThemeTokens,
  type ValidationResult,
} from "./theme.ts";

export const DirectionSchema = z.enum(["rtl", "ltr", "auto"]);
export type Direction = z.infer<typeof DirectionSchema>;

export const ResolvedDirectionSchema = z.enum(["rtl", "ltr"]);
export type ResolvedDirection = z.infer<typeof ResolvedDirectionSchema>;

export const DigitsModeSchema = z.enum(["persian", "latin", "auto"]);
export type DigitsMode = z.infer<typeof DigitsModeSchema>;

export const BidiLangSchema = z.enum(["fa-IR", "en-US"]);
export type BidiLang = z.infer<typeof BidiLangSchema>;

export const BidiRunSchema = z.strictObject({
  text: z.string(),
  lang: BidiLangSchema,
  dir: ResolvedDirectionSchema,
});
export type BidiRun = z.infer<typeof BidiRunSchema>;

export const SlideTransitionTypeSchema = z.enum([
  "none",
  "fade",
  "push",
  "wipe",
  "split",
  "cut",
  "morph",
]);
export type SlideTransitionType = z.infer<typeof SlideTransitionTypeSchema>;

export const CardinalDirectionSchema = z.enum(["left", "right", "up", "down"]);
export type CardinalDirection = z.infer<typeof CardinalDirectionSchema>;

export const SlideTransitionSchema = z.strictObject({
  type: SlideTransitionTypeSchema,
  durationMs: z.number().int().nonnegative().max(10_000),
  direction: z.exactOptional(CardinalDirectionSchema),
});
export type SlideTransition = z.infer<typeof SlideTransitionSchema>;

export const AnimationEffectSchema = z.enum(["appear", "fade", "fly"]);
export type AnimationEffect = z.infer<typeof AnimationEffectSchema>;

export const AnimationTriggerSchema = z.enum(["click", "with", "after"]);
export type AnimationTrigger = z.infer<typeof AnimationTriggerSchema>;

/** Origin edge from which an animated element enters (e.g. fade-up moves upward, so `from: "bottom"`). */
export const AnimationOriginSchema = z.enum(["bottom", "top", "left", "right"]);
export type AnimationOrigin = z.infer<typeof AnimationOriginSchema>;

export const ElementAnimationSpecSchema = z.strictObject({
  effect: AnimationEffectSchema,
  trigger: AnimationTriggerSchema,
  delayMs: z.number().int().nonnegative().max(60_000),
  durationMs: z.number().int().nonnegative().max(10_000),
  from: z.exactOptional(AnimationOriginSchema),
});
export type ElementAnimationSpec = z.infer<typeof ElementAnimationSpecSchema>;

export const AnimationStepSchema = z.strictObject({
  id: z.string().min(1),
  targetId: z.string().min(1),
  effect: AnimationEffectSchema,
  trigger: AnimationTriggerSchema,
  delayMs: z.number().int().nonnegative().max(60_000),
  durationMs: z.number().int().nonnegative().max(10_000),
  from: z.exactOptional(AnimationOriginSchema),
  order: z.number().int().nonnegative(),
});
export type AnimationStep = z.infer<typeof AnimationStepSchema>;

export const InlineStyleSchema = z.strictObject({
  bold: z.exactOptional(z.boolean()),
  italic: z.exactOptional(z.boolean()),
  underline: z.exactOptional(z.boolean()),
  strikethrough: z.exactOptional(z.boolean()),
  code: z.exactOptional(z.boolean()),
  math: z.exactOptional(z.boolean()),
  color: z.exactOptional(HexColorSchema),
  href: z.exactOptional(z.string().min(1)),
});
export type InlineStyle = z.infer<typeof InlineStyleSchema>;

export const TextSpanSchema = z.strictObject({
  text: z.string(),
  style: z.exactOptional(InlineStyleSchema),
  lang: z.exactOptional(BidiLangSchema),
  dir: z.exactOptional(ResolvedDirectionSchema),
  runs: z.exactOptional(z.array(BidiRunSchema)),
});
export type TextSpan = z.infer<typeof TextSpanSchema>;

export const TextAlignSchema = z.enum(["start", "center", "end", "justify"]);
export type TextAlign = z.infer<typeof TextAlignSchema>;

export const ParagraphSchema = z.strictObject({
  id: z.string().min(1),
  spans: z.array(TextSpanSchema),
  dir: DirectionSchema,
  align: z.exactOptional(TextAlignSchema),
  level: z.exactOptional(z.number().int().min(0).max(8)),
  spaceAfterPt: z.exactOptional(z.number().finite().nonnegative()),
  lineHeight: z.exactOptional(z.number().finite().min(0.8).max(3)),
});
export type Paragraph = z.infer<typeof ParagraphSchema>;

export const TextAnchorSchema = z.enum(["t", "ctr", "b"]);
export type TextAnchor = z.infer<typeof TextAnchorSchema>;

export const HeadingElementSchema = z.strictObject({
  id: z.string().min(1),
  kind: z.literal("heading"),
  level: z.union([
    z.literal(1),
    z.literal(2),
    z.literal(3),
    z.literal(4),
    z.literal(5),
    z.literal(6),
  ]),
  paragraph: ParagraphSchema,
  fontSizePt: z.exactOptional(z.number().finite().positive()),
  color: z.exactOptional(HexColorSchema),
  anchor: z.exactOptional(TextAnchorSchema),
  animation: z.exactOptional(ElementAnimationSpecSchema),
  morphId: z.exactOptional(z.string().min(1)),
  location: SourceLocationSchema,
});
export type HeadingElement = z.infer<typeof HeadingElementSchema>;

export const TextElementSchema = z.strictObject({
  id: z.string().min(1),
  kind: z.literal("text"),
  paragraphs: z.array(ParagraphSchema),
  fontSizePt: z.exactOptional(z.number().finite().positive()),
  color: z.exactOptional(HexColorSchema),
  bold: z.exactOptional(z.boolean()),
  italic: z.exactOptional(z.boolean()),
  anchor: z.exactOptional(TextAnchorSchema),
  animation: z.exactOptional(ElementAnimationSpecSchema),
  morphId: z.exactOptional(z.string().min(1)),
  location: SourceLocationSchema,
});
export type TextElement = z.infer<typeof TextElementSchema>;

export interface ListItem {
  id: string;
  paragraph: Paragraph;
  children?: ListElement[];
  animation?: ElementAnimationSpec;
  location: SourceLocation;
}

export interface ListElement {
  id: string;
  kind: "list";
  ordered: boolean;
  start?: number;
  items: ListItem[];
  dir: Direction;
  animation?: ElementAnimationSpec;
  location: SourceLocation;
}

export const ListItemSchema = z.strictObject({
  id: z.string().min(1),
  paragraph: ParagraphSchema,
  get children() {
    return z.exactOptional(z.array(ListElementSchema));
  },
  animation: z.exactOptional(ElementAnimationSpecSchema),
  location: SourceLocationSchema,
});

export const ListElementSchema = z.strictObject({
  id: z.string().min(1),
  kind: z.literal("list"),
  ordered: z.boolean(),
  start: z.exactOptional(z.number().int().min(0)),
  get items() {
    return z.array(ListItemSchema);
  },
  dir: DirectionSchema,
  animation: z.exactOptional(ElementAnimationSpecSchema),
  location: SourceLocationSchema,
});

export const CodeTokenSchema = z.strictObject({
  text: z.string(),
  color: z.exactOptional(HexColorSchema),
  bold: z.exactOptional(z.boolean()),
  italic: z.exactOptional(z.boolean()),
  commentKind: z.exactOptional(z.enum(["inline", "line", "block"])),
});
export type CodeToken = z.infer<typeof CodeTokenSchema>;

export const CodeCommentSchema = z.strictObject({
  prefix: z.string(),
  text: z.string(),
  hasPersian: z.boolean(),
  startCharIndex: z.number().int().nonnegative(),
  runs: z.exactOptional(z.array(BidiRunSchema)),
});
export type CodeComment = z.infer<typeof CodeCommentSchema>;

export const CodeLineSchema = z.strictObject({
  lineNumber: z.number().int().min(1),
  tokens: z.array(CodeTokenSchema),
  raw: z.string(),
  comment: z.exactOptional(CodeCommentSchema),
});
export type CodeLine = z.infer<typeof CodeLineSchema>;

export const CodeCalloutSchema = z.strictObject({
  id: z.string().min(1),
  line: z.number().int().min(1),
  text: z.string().min(1),
  stepIndex: z.exactOptional(z.number().int().nonnegative()),
});
export type CodeCallout = z.infer<typeof CodeCalloutSchema>;

export const CodeElementSchema = z.strictObject({
  id: z.string().min(1),
  kind: z.literal("code"),
  language: z.string(),
  code: z.string(),
  lines: z.array(CodeLineSchema),
  dir: z.literal("ltr"),
  fontSizePt: z.exactOptional(z.number().finite().positive()),
  highlightLines: z.exactOptional(z.array(z.number().int().min(1))),
  steps: z.exactOptional(z.array(z.array(z.number().int().min(1)).min(1))),
  callouts: z.exactOptional(z.array(CodeCalloutSchema)),
  animation: z.exactOptional(ElementAnimationSpecSchema),
  morphId: z.exactOptional(z.string().min(1)),
  location: SourceLocationSchema,
});
export type CodeElement = z.infer<typeof CodeElementSchema>;

export const ImageElementSchema = z.strictObject({
  id: z.string().min(1),
  kind: z.literal("image"),
  src: z.string().min(1),
  resolvedAssetId: z.exactOptional(z.string().min(1)),
  alt: z.string(),
  widthPx: z.exactOptional(z.number().finite().positive()),
  heightPx: z.exactOptional(z.number().finite().positive()),
  fit: z.exactOptional(z.enum(["contain", "cover"])),
  caption: z.exactOptional(ParagraphSchema),
  animation: z.exactOptional(ElementAnimationSpecSchema),
  morphId: z.exactOptional(z.string().min(1)),
  location: SourceLocationSchema,
});
export type ImageElement = z.infer<typeof ImageElementSchema>;

export const TableCellSchema = z.strictObject({
  paragraphs: z.array(ParagraphSchema),
  align: z.exactOptional(z.enum(["start", "center", "end"])),
  isHeader: z.exactOptional(z.boolean()),
});
export type TableCell = z.infer<typeof TableCellSchema>;

export const TableElementSchema = z.strictObject({
  id: z.string().min(1),
  kind: z.literal("table"),
  headers: z.array(TableCellSchema),
  rows: z.array(z.array(TableCellSchema)),
  dir: DirectionSchema,
  animation: z.exactOptional(ElementAnimationSpecSchema),
  location: SourceLocationSchema,
});
export type TableElement = z.infer<typeof TableElementSchema>;

export const ShapeElementSchema = z.strictObject({
  id: z.string().min(1),
  kind: z.literal("shape"),
  shape: z.enum(["rect", "rounded-rect", "ellipse", "line", "divider"]),
  fill: z.exactOptional(HexColorSchema),
  fillOpacity: z.exactOptional(z.number().finite().min(0).max(1)),
  stroke: z.exactOptional(HexColorSchema),
  strokeWidthPt: z.exactOptional(z.number().finite().nonnegative()),
  animation: z.exactOptional(ElementAnimationSpecSchema),
  morphId: z.exactOptional(z.string().min(1)),
  location: SourceLocationSchema,
});
export type ShapeElement = z.infer<typeof ShapeElementSchema>;

export const MathElementSchema = z.strictObject({
  id: z.string().min(1),
  kind: z.literal("math"),
  latex: z.string(),
  animation: z.exactOptional(ElementAnimationSpecSchema),
  location: SourceLocationSchema,
});
export type MathElement = z.infer<typeof MathElementSchema>;

export const ChartTypeSchema = z.enum(["bar", "line", "pie"]);
export type ChartType = z.infer<typeof ChartTypeSchema>;

export const ChartSeriesSchema = z.strictObject({
  name: z.string().min(1),
  values: z.array(z.number().finite()).min(1),
  color: z.exactOptional(HexColorSchema),
});
export type ChartSeries = z.infer<typeof ChartSeriesSchema>;

export const ChartElementSchema = z.strictObject({
  id: z.string().min(1),
  kind: z.literal("chart"),
  chartType: ChartTypeSchema,
  title: z.exactOptional(z.string()),
  categories: z.array(z.string()).min(1),
  series: z.array(ChartSeriesSchema).min(1),
  dir: DirectionSchema,
  animation: z.exactOptional(ElementAnimationSpecSchema),
  location: SourceLocationSchema,
});
export type ChartElement = z.infer<typeof ChartElementSchema>;

export const MemoryStackEntrySchema = z.strictObject({
  name: z.string().min(1),
  value: z.string(),
  ptrTarget: z.exactOptional(z.string().min(1)),
});
export type MemoryStackEntry = z.infer<typeof MemoryStackEntrySchema>;

export const MemoryHeapObjectSchema = z.strictObject({
  id: z.string().min(1),
  label: z.exactOptional(z.string()),
  cells: z.array(z.string()).min(1),
  highlight: z.exactOptional(z.array(z.number().int().nonnegative())),
});
export type MemoryHeapObject = z.infer<typeof MemoryHeapObjectSchema>;

export const MemoryElementSchema = z.strictObject({
  id: z.string().min(1),
  kind: z.literal("memory"),
  title: z.exactOptional(z.string()),
  stack: z.array(MemoryStackEntrySchema),
  heap: z.array(MemoryHeapObjectSchema),
  dir: DirectionSchema,
  animation: z.exactOptional(ElementAnimationSpecSchema),
  location: SourceLocationSchema,
});
export type MemoryElement = z.infer<typeof MemoryElementSchema>;

export const MergeSortStepSchema = z.strictObject({
  label: z.string(),
  array: z.array(z.number().finite()).min(2),
  active: z.array(z.number().int().nonnegative()),
  merged: z.array(z.number().int().nonnegative()),
  rangeStart: z.number().int().nonnegative(),
  rangeEnd: z.number().int().nonnegative(),
});
export type MergeSortStep = z.infer<typeof MergeSortStepSchema>;

export const AlgoGraphNodeSchema = z.strictObject({
  id: z.string().min(1),
  x: z.number().finite(),
  y: z.number().finite(),
});
export type AlgoGraphNode = z.infer<typeof AlgoGraphNodeSchema>;

export const AlgoGraphEdgeSchema = z.strictObject({
  from: z.string().min(1),
  to: z.string().min(1),
});
export type AlgoGraphEdge = z.infer<typeof AlgoGraphEdgeSchema>;

export const BfsStepSchema = z.strictObject({
  label: z.string(),
  current: z.exactOptional(z.string()),
  visited: z.array(z.string()),
  queue: z.array(z.string()),
});
export type BfsStep = z.infer<typeof BfsStepSchema>;

export const AlgorithmElementSchema = z.strictObject({
  id: z.string().min(1),
  kind: z.literal("algorithm"),
  algorithmType: z.enum(["mergesort", "bfs"]),
  title: z.exactOptional(z.string()),
  mergeSortSteps: z.exactOptional(z.array(MergeSortStepSchema).min(1)),
  bfsNodes: z.exactOptional(z.array(AlgoGraphNodeSchema).min(2)),
  bfsEdges: z.exactOptional(z.array(AlgoGraphEdgeSchema)),
  bfsSteps: z.exactOptional(z.array(BfsStepSchema).min(1)),
  dir: DirectionSchema,
  animation: z.exactOptional(ElementAnimationSpecSchema),
  location: SourceLocationSchema,
});
export type AlgorithmElement = z.infer<typeof AlgorithmElementSchema>;

export const QrErrorCorrectionSchema = z.enum(["L", "M", "Q", "H"]);
export type QrErrorCorrection = z.infer<typeof QrErrorCorrectionSchema>;

export const QrElementSchema = z.strictObject({
  id: z.string().min(1),
  kind: z.literal("qr"),
  payload: z.string().min(1),
  label: z.exactOptional(z.string()),
  size: z.number().int().min(21).max(177),
  /** Row-major module bitstrings ('1' = dark, '0' = light), excluding quiet zone. */
  rows: z.array(z.string().regex(/^[01]+$/)).min(21),
  errorCorrection: QrErrorCorrectionSchema,
  dir: DirectionSchema,
  animation: z.exactOptional(ElementAnimationSpecSchema),
  location: SourceLocationSchema,
});
export type QrElement = z.infer<typeof QrElementSchema>;

export const DiagramSideSchema = z.enum(["top", "bottom", "left", "right"]);
export type DiagramSide = z.infer<typeof DiagramSideSchema>;

export const DiagramNodeShapeSchema = z.enum(["rect", "roundRect", "diamond", "ellipse"]);
export type DiagramNodeShape = z.infer<typeof DiagramNodeShapeSchema>;

export const DiagramGroupSchema = z.strictObject({
  id: z.string().min(1),
  label: z.string(),
  x: z.number().finite(),
  y: z.number().finite(),
  w: z.number().finite().nonnegative(),
  h: z.number().finite().nonnegative(),
});
export type DiagramGroup = z.infer<typeof DiagramGroupSchema>;

export const DiagramNodeSchema = z.strictObject({
  id: z.string().min(1),
  label: z.string(),
  shape: DiagramNodeShapeSchema,
  x: z.number().finite(),
  y: z.number().finite(),
  w: z.number().finite().nonnegative(),
  h: z.number().finite().nonnegative(),
});
export type DiagramNode = z.infer<typeof DiagramNodeSchema>;

export const DiagramEdgeSchema = z.strictObject({
  id: z.string().min(1),
  source: z.string().min(1),
  target: z.string().min(1),
  sourceSide: DiagramSideSchema,
  targetSide: DiagramSideSchema,
  label: z.exactOptional(z.string()),
  labelX: z.exactOptional(z.number().finite()),
  labelY: z.exactOptional(z.number().finite()),
  stroke: z.enum(["normal", "thick", "dotted"]),
  arrowStart: z.boolean(),
  arrowEnd: z.boolean(),
});
export type DiagramEdge = z.infer<typeof DiagramEdgeSchema>;

export const DiagramParticipantSchema = z.strictObject({
  id: z.string().min(1),
  label: z.string(),
  x: z.number().finite(),
  w: z.number().finite().positive(),
  topY: z.number().finite(),
  bottomY: z.exactOptional(z.number().finite()),
  h: z.number().finite().positive(),
  lifelineX: z.number().finite(),
  lifelineY1: z.number().finite(),
  lifelineY2: z.number().finite(),
});
export type DiagramParticipant = z.infer<typeof DiagramParticipantSchema>;

export const DiagramMessageSchema = z.strictObject({
  id: z.string().min(1),
  from: z.string().min(1),
  to: z.string().min(1),
  label: z.exactOptional(z.string()),
  startX: z.number().finite(),
  stopX: z.number().finite(),
  y: z.number().finite(),
  dotted: z.boolean(),
  bidirectional: z.boolean(),
  selfRight: z.exactOptional(z.number().finite()),
  selfBottom: z.exactOptional(z.number().finite()),
});
export type DiagramMessage = z.infer<typeof DiagramMessageSchema>;

export const DiagramNoteSchema = z.strictObject({
  id: z.string().min(1),
  lines: z.array(z.string()),
  x: z.number().finite(),
  y: z.number().finite(),
  w: z.number().finite().positive(),
  h: z.number().finite().positive(),
});
export type DiagramNote = z.infer<typeof DiagramNoteSchema>;

export const DiagramElementSchema = z.strictObject({
  id: z.string().min(1),
  kind: z.literal("diagram"),
  diagramType: z.enum(["flowchart", "sequence"]),
  width: z.number().finite().positive(),
  height: z.number().finite().positive(),
  offsetX: z.number().finite(),
  offsetY: z.number().finite(),
  flowchartDirection: z.exactOptional(z.enum(["TD", "TB", "BT", "LR", "RL"])),
  groups: z.exactOptional(z.array(DiagramGroupSchema)),
  nodes: z.exactOptional(z.array(DiagramNodeSchema)),
  edges: z.exactOptional(z.array(DiagramEdgeSchema)),
  participants: z.exactOptional(z.array(DiagramParticipantSchema)),
  messages: z.exactOptional(z.array(DiagramMessageSchema)),
  notes: z.exactOptional(z.array(DiagramNoteSchema)),
  dir: DirectionSchema,
  animation: z.exactOptional(ElementAnimationSpecSchema),
  location: SourceLocationSchema,
});
export type DiagramElement = z.infer<typeof DiagramElementSchema>;

export const SlideElementSchema = z.discriminatedUnion("kind", [
  HeadingElementSchema,
  TextElementSchema,
  ListElementSchema,
  CodeElementSchema,
  MathElementSchema,
  ImageElementSchema,
  TableElementSchema,
  ChartElementSchema,
  MemoryElementSchema,
  AlgorithmElementSchema,
  QrElementSchema,
  DiagramElementSchema,
  ShapeElementSchema,
]);
export type SlideElement =
  | HeadingElement
  | TextElement
  | ListElement
  | CodeElement
  | MathElement
  | ImageElement
  | TableElement
  | ChartElement
  | MemoryElement
  | AlgorithmElement
  | QrElement
  | DiagramElement
  | ShapeElement;

export const SlideLayoutTypeSchema = z.enum([
  "title",
  "content",
  "two-column",
  "image",
  "table",
  "code",
  "comparison",
  "full-bleed",
  "quote",
  "timeline",
  "toc",
  "quiz",
  "blank",
]);
export type SlideLayoutType = z.infer<typeof SlideLayoutTypeSchema>;

/** Coordinates in inches relative to the top-left corner of the slide. */
export const LayoutRectSchema = z.strictObject({
  x: z.number().finite(),
  y: z.number().finite(),
  w: z.number().finite().nonnegative(),
  h: z.number().finite().nonnegative(),
});
export type LayoutRect = z.infer<typeof LayoutRectSchema>;

export const OverflowInfoSchema = z.strictObject({
  horizontal: z.boolean(),
  vertical: z.boolean(),
  estimatedWidthIn: z.number().finite().nonnegative(),
  estimatedHeightIn: z.number().finite().nonnegative(),
  availableWidthIn: z.number().finite().nonnegative(),
  availableHeightIn: z.number().finite().nonnegative(),
});
export type OverflowInfo = z.infer<typeof OverflowInfoSchema>;

export const LayoutZoneSchema = z.enum([
  "title",
  "subtitle",
  "body",
  "col-0",
  "col-1",
  "full",
  "background",
  "quote",
  "attribution",
  "timeline",
  "toc",
]);
export type LayoutZone = z.infer<typeof LayoutZoneSchema>;

export const LayoutBoxSchema = z.strictObject({
  id: z.string().min(1),
  rect: LayoutRectSchema,
  element: SlideElementSchema,
  zIndex: z.number().int(),
  zone: z.exactOptional(LayoutZoneSchema),
  overflow: z.exactOptional(OverflowInfoSchema),
});
export interface LayoutBox {
  id: string;
  rect: LayoutRect;
  element: SlideElement;
  zIndex: number;
  zone?: LayoutZone;
  overflow?: OverflowInfo;
}

export const SlideChromeSchema = z.strictObject({
  header: z.boolean(),
  footer: z.boolean(),
  logo: z.boolean(),
  progress: z.boolean(),
  onDark: z.exactOptional(z.boolean()),
});
export type SlideChrome = z.infer<typeof SlideChromeSchema>;

export const SlideIRSchema = z.strictObject({
  id: z.string().min(1),
  index: z.number().int().nonnegative(),
  layout: SlideLayoutTypeSchema,
  dir: ResolvedDirectionSchema,
  transition: z.exactOptional(SlideTransitionSchema),
  notes: z.exactOptional(z.string()),
  columnRatios: z.exactOptional(z.array(z.number().finite().positive()).min(2)),
  chrome: z.exactOptional(SlideChromeSchema),
  boxes: z.array(LayoutBoxSchema),
  animations: z.array(AnimationStepSchema),
  location: SourceLocationSchema,
});
export interface SlideIR {
  id: string;
  index: number;
  layout: SlideLayoutType;
  dir: ResolvedDirection;
  transition?: SlideTransition;
  notes?: string;
  columnRatios?: number[];
  chrome?: SlideChrome;
  boxes: LayoutBox[];
  animations: AnimationStep[];
  location: SourceLocation;
}

export const FontRefSchema = z.strictObject({
  family: z.string().min(1),
  role: z.enum(["persian", "latin", "code"]),
  weight: z.exactOptional(z.number().int().min(100).max(900)),
  style: z.exactOptional(z.enum(["normal", "italic"])),
  assetId: z.exactOptional(z.string().min(1)),
});
export type FontRef = z.infer<typeof FontRefSchema>;

export const ResolvedAssetSchema = z.strictObject({
  id: z.string().min(1),
  sourcePath: z.string().min(1),
  mimeType: z.string().min(1),
  bytes: z.exactOptional(z.instanceof(Uint8Array)),
  widthPx: z.exactOptional(z.number().finite().positive()),
  heightPx: z.exactOptional(z.number().finite().positive()),
});
export type ResolvedAsset = z.infer<typeof ResolvedAssetSchema>;

export const CitationStyleSchema = z.enum(["ieee", "apa"]);
export type CitationStyle = z.infer<typeof CitationStyleSchema>;

export const DeckMetadataSchema = z.strictObject({
  title: z.exactOptional(z.string()),
  subtitle: z.exactOptional(z.string()),
  author: z.exactOptional(z.string()),
  date: z.exactOptional(z.string()),
  header: z.exactOptional(z.string()),
  footer: z.exactOptional(z.string()),
  logo: z.exactOptional(z.string()),
  progressBar: z.exactOptional(z.boolean()),
  bibliography: z.exactOptional(z.string()),
  citationStyle: z.exactOptional(CitationStyleSchema),
  lang: z.enum(["fa", "en"]),
  dir: ResolvedDirectionSchema,
  digits: DigitsModeSchema,
  theme: z.string().min(1),
  aspectRatio: AspectRatioSchema,
  transition: z.exactOptional(SlideTransitionSchema),
});
export type DeckMetadata = z.infer<typeof DeckMetadataSchema>;

export const DeckIRSchema = z.strictObject({
  irVersion: z.literal("1"),
  metadata: DeckMetadataSchema,
  theme: ThemeSchema,
  fonts: z.array(FontRefSchema),
  assets: z.array(ResolvedAssetSchema),
  slides: z.array(SlideIRSchema),
  diagnostics: z.array(DiagnosticSchema),
});
export interface DeckIR {
  irVersion: "1";
  metadata: DeckMetadata;
  theme: ThemeTokens;
  fonts: FontRef[];
  assets: ResolvedAsset[];
  slides: SlideIR[];
  diagnostics: z.infer<typeof DiagnosticSchema>[];
}

export function validateDeckIR(input: unknown): ValidationResult<DeckIR> {
  const result = DeckIRSchema.safeParse(input);
  if (result.success) {
    return { ok: true, data: result.data };
  }
  const diagnostics = result.error.issues.map((issue) => {
    const path = issue.path.length > 0 ? issue.path.join(".") : "deck";
    return createDiagnostic(
      "NEG-IR-001",
      "error",
      `Invalid Deck IR at '${path}': ${issue.message}`,
      DEFAULT_LOCATION,
      `Ensure '${path}' conforms to DeckIRSchema (irVersion "1").`,
    );
  });
  return { ok: false, diagnostics };
}
