# Bidirectional Text Engine (`@negar/bidi`)

## Purpose

Implements browser-safe bidirectional text handling, HTML Unicode Directional Isolates, PPTX-safe `fa-IR`/`en-US` run segmentation (per ADR-0002), digit conversion, direction detection, and IR-only Persian character normalization (`ی`/`ک`).

## Public API

Exported from `packages/bidi/src/index.ts`:

- `segmentBidiRuns(text, baseLang?)`: returns contiguous `BidiRun[]` (`{ text, lang, dir }`) with **zero** hidden BiDi control characters injected.
- `detectDirection(text, fallback?)`: detects `"rtl"` or `"ltr"` from the first strong character (UAX #9 P2/P3).
- `wrapHtmlIsolates(runs, baseLang?)` and `isolateForHtml(text, baseLang?)`: wraps opposite-direction runs with `LRI`/`RLI` + `PDI` (**HTML output only**; forbidden in PPTX).
- `stripIsolates(text)`: removes `U+2066..U+2069` before PPTX serialization.
- `toPersianDigits(text)`, `toLatinDigits(text)`, `convertDigitsForRuns(runs, mode)`: digit conversion respecting `persian`, `latin`, and `auto` modes (leaving `en-US` technical spans like `O(1)` untouched in `persian`/`auto`).
- `normalizePersianChars(text)`: converts Arabic Yeh (`ي`, `ى`) → `ی` and Kaf (`ك`) → `ک`, returning `{ text, changes }` (reusable by `negar lint --fix`).
- `mapOutsideMath(text, transform)`: applies a text transform outside inline/display math (`$...$`, `$$...$$`).
- `applyBidiToDeck(deck)`: applies IR-only normalization, digit policy, direction resolution, and run segmentation to a `ParsedDeck` while leaving source `.md`, inline code, code blocks, URLs, and math untouched.

## Usage

```ts
import { applyBidiToDeck, isolateForHtml, segmentBidiRuns } from "@negar/bidi";
import { parseDeck } from "@negar/core";

const deck = applyBidiToDeck(parseDeck(markdown));
const pptxRuns = segmentBidiRuns("ساختار std::vector<int> سریع است.", "fa-IR");
const htmlText = isolateForHtml("ساختار std::vector<int> سریع است.", "fa-IR");
```

## Design Notes

- **Clean migration from Phase 0 spike:** reviewed `spikes/src/bidi-segment.ts` before porting — removed all non-null assertions (`!`), replaced quadratic bracket/quote rescans with `O(n)` stack/pair precomputation, and enforced strict `types: []` browser safety.
- **ADR-0002 separation:** `segmentBidiRuns` never injects `LRM`/`RLM`/`LRI`/`PDI`/`RLE`/`PDF`; HTML opts in via `wrapHtmlIsolates`/`isolateForHtml`.
- **Generic type parameters preserved in `@negar/core`:** integration testing `applyBidiToDeck` with `parseDeck` caught `remark` dropping `<int>` in `std::vector<int>` as inline HTML. `parse-deck.ts` now preserves non-HTML angle-bracket type parameters as literal text (linear `O(n)` scan, no ReDoS) while continuing to block HTML tags like `<span>` and `<script>`.
- **IR-only safety:** `applyBidiToDeck` never alters `CodeElement.code`, `CodeLine.raw`, inline `style.code`, `style.href`, or math expressions; it only attaches `comment.runs` on Persian code comments.
- **Dependencies:** `@negar/core` (`workspace:*`), `fast-check@5.0.1` (MIT, dev).

## Limitations

- ZWNJ suggestions and guillemet (`<< >>` → `«»`) normalization are scheduled for Phase 2 (`negar lint`).
- `applyBidiToDeck` does not mutate `CodeElement` comment text (even if Arabic `ي`/`ك` appears inside a code comment), strictly honoring the rule that code is never rewritten.

## How to Test

```bash
pnpm lint
pnpm typecheck
pnpm build
pnpm test:coverage
```

`packages/bidi/src/bidi.test.ts` runs 15 exact unit/edge cases, 1,500 `fast-check` property runs (round-trip, zero hidden control chars, alternating non-empty runs, determinism), deep/long stress inputs, isolate/digit/normalization tests, and `applyBidiToDeck` integration tests.
