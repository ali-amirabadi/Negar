# @negar/cli

## 1.0.0-rc.1

### Major Changes

- Negar `1.0` release candidate (Phase 3 complete: code steps/callouts, code-from-file, `::: quiz`, `::: only slide/handout`, native Mermaid `flowchart`/`sequenceDiagram`, CSV charts with embedded `.xlsx`, offline vector QR codes, BibTeX citations, Morph/Memory/Algorithm visualizers, custom data-only themes, `negar doctor`, opt-in Plugin API, Agent Skill, and offline landing/docs site).

### Minor Changes

- 60ee38e: Add `negar verify <pptx>` local structural + Windows PowerPoint COM verifier with timeout, temp-copy open-file safety, PNG export, and honest `unverified` flags for animations and editability (Phase 3 Stage 0).
- dfe3662: Add `::: only slide/handout` conditional blocks and CLI `--mode slide|handout` (`-handout` output suffix for handout builds), LSP snippets, and VS Code `Negar: Export Handout PDF` (`P3-1d`).
- 0a98136: Add sandboxed data-only custom themes (`P3-4.1`): YAML/JSON theme files with optional `extends` of built-in themes, strict Zod validation (`NEG-THEME-001`), WCAG AA contrast checks (`NEG-THEME-003`), deck-root path traversal protection, and shared resolution across CLI, HTML, PDF, PPTX, LSP, and VS Code preview.
- 4d71c25: Add `negar doctor` (`P3-4.2`): pure `Deck IR` analyzer (`analyzeDeckHealth`) checking overflow/crowding, WCAG AA contrast, image alt text, RTL/LTR reading order, and estimated talk time with `file:line` fixes across CLI (`negar doctor [--json]`) and VS Code (`Negar: Run Deck Doctor`).
- 6de583f: Add the explicit opt-in Plugin API (`P3-4.3`, `ADR-0004`): browser-safe `NegarPlugin` contract and IR validation in `@negar/core`, frontmatter `plugins:` blocking (`NEG-PLUGIN-001`), CLI `--plugin <path>` loader with sandboxed `readDeckFile`, and sample `examples/plugins/badge-plugin.mjs`. VS Code plugin activation is deferred to Phase 4 (unused `negar.trustedPlugins` removed for `v1.0`).

### Patch Changes

- 28079ca: Add the `skills/negar-slides/` Agent Skill (`P3-4.4`) with `SKILL.md`, real syntax/design references, `validate-deck.mjs`, and three tested sample decks (`lecture-rtls.md`, `thesis-defense.md`, `diagram-memory-handout.md`).
- Updated dependencies [ee8790b]
- Updated dependencies [648e9a3]
- Updated dependencies [4718258]
- Updated dependencies [0199ace]
- Updated dependencies [34f8b29]
- Updated dependencies [64ee7e2]
- Updated dependencies [dfe3662]
- Updated dependencies [5dbbdf7]
- Updated dependencies [10466c2]
- Updated dependencies [b031267]
- Updated dependencies [f448c1e]
- Updated dependencies [7a21963]
- Updated dependencies [322e9cd]
- Updated dependencies [0a98136]
- Updated dependencies [4d71c25]
- Updated dependencies [6de583f]
- Updated dependencies [e0af2d1]
- Updated dependencies
  - @negar/bidi@1.0.0-rc.1
  - @negar/core@1.0.0-rc.1
  - @negar/pptx@1.0.0-rc.1
  - @negar/html@1.0.0-rc.1
  - @negar/themes@1.0.0-rc.1

## 0.2.0

### Minor Changes

- e211ed8: Add LaTeX math (`$...$` inline and `$$...$$` display) via `remark-math` and `temml` (MIT, 0 deps): native editable PowerPoint OMML (`<mc:AlternateContent>` + `<a14:m>`, never falling back to inline image overlays; `NEG-MATH-001` on unsupported commands), offline HTML MathML, math overflow sizing, animations on formulas and bullets with inline formulas, and strict XML validation of all ZIP entries including embedded `.svg` files.
- ce16638: Add P2-2 IR-only Persian guillemet normalization (`<< >>` -> `«»`), pure Jalali date resolution (`date: jalali` and `date: jalali:YYYY-MM-DD`), deck template variables (`{{title}}`, `{{subtitle}}`, `{{author}}`, `{{date}}`, `{{slide}}`, `{{total}}`), non-destructive ZWNJ lint warnings (`NEG-LINT-002`), LSP Quick Fix and completions, and bump `negar-vscode` to `0.3.0`.
- d8aed59: Add P2-3 slide chrome (`header`, `footer`, user-supplied sandboxed PNG/SVG `logo`, and RTL-aware `progressBar`), Slide Master/Layout editability (`slideLayout2.xml`) with native PowerPoint `<a:fld type="slidenum">` slide numbers, per-slide hide overrides (`{chrome=false}`, `{no-chrome}`, `{header=false}`, `{footer=false}`, `{logo=false}`, `{progress=false}`), overflow height reservation, `NEG-ASSET-002` SVG PPTX warning, LSP completions, and `negar-vscode` v0.4.0.
- 480ca0a: Add P2-4 extra slide layouts (`comparison`, `full-bleed`, `quote`, `timeline`, and auto-generated `toc`) using native editable shapes and text from `DeckIR`: RTL mirroring (flipped by `{dir=ltr}`), `::: comparison` and `::: timeline` directives, pure `blockquote` → `quote` inference, safe local-only `full-bleed` image guards (`NEG-ASSET-001` on external/traversal paths, `NEG-ASSET-002` on SVG PPTX), PNG/JPEG `<a:srcRect>` cover cropping, `#0F0E1A` 72% readability scrim with `onDark` chrome support, native `ellipse` timeline nodes, internal `#slide-N` slide links (`<a:hlinkClick action="ppaction://hlinksldjump"/>` in PPTX + validator checks, interactive jumps in HTML/VS Code Preview, internal anchor links in PDF), dark-theme `<a:hlink>` contrast, LSP completions, and `negar-vscode` v0.5.0. Also document the P2-3 static progress-bar limitation (`ProgressBarFill` requires rebuild after manual PowerPoint reordering).
- e86c8ea: Add P2-5 Iranian academic template pack (`thesis-defense`, `paper-presentation`, `lab-report`, enhanced `lecture`, and `default`) in `@negar/themes` (browser-safe, neutral placeholders, zero copyrighted logos or external URLs). Wire into `negar new --template <id>` / `--list` (explicit error on unknown template IDs) and VS Code command `Negar: New Deck from Template` (`negar-vscode` v0.6.0).
- 187ca8d: Add offline vector PDF export (`negar build --to pdf` and `--pdf-steps` for one page per animation click group) backed by `@negar/html` `@media print` styles and optional Playwright Chromium (`NEG-PDF-001`, `NEG-PDF-002`).

### Patch Changes

- f941cf4: Fix half-screen preview scaling (`flex: 0 0 auto` + `ResizeObserver`), isolate slide counter (`dir="ltr"`, respecting `digits`), add `Negar` right-click submenu in Editor/Explorer, switch editor title button to light/dark 16px Negar SVG icons, add preview bottom-bar Export button with `Open File`/`Reveal in Folder`, cache and bundle Shiki highlighting in the extension, sync preview slide with cursor/edits, and add system Edge/Chrome offline PDF fallback for standalone `.vsix` installs (`negar-vscode` `0.2.0`).
- Updated dependencies [e211ed8]
- Updated dependencies [17ae4cb]
- Updated dependencies [b1cb2d4]
- Updated dependencies [ce16638]
- Updated dependencies [d8aed59]
- Updated dependencies [480ca0a]
- Updated dependencies [e86c8ea]
- Updated dependencies [187ca8d]
- Updated dependencies [34f81bd]
- Updated dependencies [f941cf4]
  - @negar/core@0.2.0
  - @negar/bidi@0.2.0
  - @negar/pptx@0.2.0
  - @negar/html@0.2.0
  - @negar/themes@0.2.0

## 0.1.0

### Minor Changes

- 0c251c8: Add `@negar/cli` (`negar build`, `watch`, `lint [--fix]`, `new`) with `realpathSync` sandboxing for `@include` and local images, non-destructive Arabic Yeh/Kaf fixing outside code/math/URLs, and verified Windows space+Persian path support.

### Patch Changes

- Updated dependencies [0fcd165]
- Updated dependencies [524f880]
- Updated dependencies [a450382]
- Updated dependencies [adca75d]
- Updated dependencies [99b14a0]
- Updated dependencies [0de17c6]
- Updated dependencies [7bad4d0]
- Updated dependencies [3fab4ff]
- Updated dependencies [051644f]
  - @negar/bidi@0.1.0
  - @negar/core@0.1.0
  - @negar/html@0.1.0
  - @negar/pptx@0.1.0
  - @negar/themes@0.1.0
