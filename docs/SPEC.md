# Negar — Product Specification

**Persian-first Markdown presentation compiler: write plain text, deliver editable presentations.**

> **Status:** Design & feasibility stage. This document is the product blueprint and technical design baseline; no product features have been implemented yet.
> **Provisional name:** "Negar" is provisional. Confirm availability on npm, GitHub, and extension marketplaces before the first publish.
> **Alignment note:** Where this specification and [IMPLEMENTATION.md](IMPLEMENTATION.md) differ on delivery order, `IMPLEMENTATION.md` decides the phase sequence. This English specification reflects owner-approved scope decisions (see "Phase Alignment Summary" below).

## Contents

1. [Problem and Goal](#1-problem-and-goal)
2. [The Negar Language](#2-the-negar-language)
3. [Feature List](#3-feature-list)
4. [Outputs and Applications](#4-outputs-and-applications)
5. [Artificial Intelligence](#5-artificial-intelligence)
6. [Architecture and Technical Design](#6-architecture-and-technical-design)
7. [Technical Challenges](#7-technical-challenges)
8. [Roadmap](#8-roadmap)
9. [Testing and Success Criteria](#9-testing-and-success-criteria)
10. [Future Ideas](#10-future-ideas)
11. [License](#11-license)

## Phase Alignment Summary (Owner Decisions)

- **Lean Phase 1 (`v0.1.0`):** Strictly follows `IMPLEMENTATION.md`. Extra v1 items from the original design draft (LaTeX math, PDF export, header/footer/university logo, progress bar, table of contents, extra layouts beyond core layouts, and guillemet conversion) are moved to **Phase 2 (`v0.2.0`)**.
- **Font embedding in PPTX:** Time-boxed feasibility experiment in **Phase 0**. Included in Phase 1 only if Phase 0 succeeds; otherwise deferred to a later phase.
- **Normalization rule:** Automatic Persian normalization applies to the compiled **Deck IR only**. Source `.md` files are modified only when the user explicitly runs `negar lint --fix`. Code, math, and URLs are never rewritten.
- **PowerPoint acceptance target:** Desktop Microsoft PowerPoint on **Windows** is the primary reference. **PowerPoint Web** is secondary. macOS PowerPoint, LibreOffice, and Google Slides follow later.
- **Tooling & prerequisites:** Changesets starts in Phase 1; CodeQL activates after TypeScript code lands; math rendering engine is decided via ADR before Phase 2; vector SVG brand assets are created before Phase 2; npm package name/scope is finalized before first publish.

---

## 1. Problem and Goal

Building technical Persian presentations is frustrating: mixing Persian, English, code, and math breaks layout and punctuation; manually configuring animations is time-consuming; and binary slide files cannot be managed cleanly with Git.

### Existing Tools

| Tool | What it does |
|---|---|
| [Marp](https://marp.app/) | Slides from Markdown |
| [Slidev](https://slidev.antfu.me/guide/) | Web-based slides for developers |
| [slidown](https://github.com/Songmu/slidown), [marp2pptx](https://github.com/ebibibi/marp2pptx), [markdown-pptx](https://github.com/pseudosavant/markdown-pptx) | Markdown-to-PPTX converters |
| [SliDesk](https://github.com/slidesk/slidesk) | Presentations with presenter view and PDF/PPTX export |
| [presentation-md](https://github.com/isatimur/presentation-md) | Slides for AI agents; includes Persian and Hebrew tests |

Converting Markdown to slides alone is not novel. **Negar's differentiation** is the combination of three pillars:

1. **Persian-first from the foundation:** correct bidirectional layout across prose, tables, charts, code, math, and safe font embedding.
2. **Native, editable PPTX with real PowerPoint animations:** outputs are not flattened images, allowing instructors and students to make last-minute edits in PowerPoint.
3. **Educational automation:** step-by-step visualization of algorithms, code, memory structures, and diagrams from plain text.

Primary audience: university students, teaching assistants (TAs), and faculty in technical disciplines.

---

## 2. The Negar Language

Deck files use the `.md` extension and remain readable in ordinary editors. The syntax below is proposed and avoids destructive conflicts with standard Markdown.

> Note: Persian text inside the example below is intentional product sample data.

````markdown
---
title: مرتب‌سازی ادغامی
author: علی
theme: sharif-light
lang: fa
digits: persian
date: jalali
transition: fade
bibliography: ./refs.bib
header: "ساختمان داده و الگوریتم‌ها"
footer: "{{author}} | {{slide}}/{{total}}"
---

# مرتب‌سازی ادغامی {.title-slide}

---

## ایده‌ی اصلی {transition=morph}

- تقسیم آرایه به دو نیمه {anim=fade-up click}
- مرتب‌سازی بازگشتی {anim=fade-up click}
- ادغام دو نیمه {anim=fade-up after=0.3s} [@cormen2022]

::: notes
اینجا مثال کارت‌های بازی را بگو.
:::

::: only handout
توضیح تکمیلی که فقط در نسخه‌ی جزوه چاپ می‌شود و اسلاید را شلوغ نمی‌کند.
:::

---

::: columns 60/40
```java {steps="1|2-3|4" callout="1: محاسبه‌ی نقطه‌ی میانی|4: هزینه‌ی ادغام O(n)"}
int mid = (lo + hi) / 2;
sort(a, lo, mid);
sort(a, mid + 1, hi);
merge(a, lo, mid, hi);
```
+++
$$T(n) = 2T(n/2) + O(n)$$
:::

---

::: algorithm mergesort
input: [5, 2, 4, 1]
:::

::: memory stack-heap
stack: [mid=2, lo=0, hi=3]
heap: { a: [5, 2, 4, 1] }
:::

::: chart line
data: ./times.csv
x: n
y: ms
:::

::: qr
url: https://github.com/example/mergesort
label: کد کامل در گیت‌هاب
:::

@include ./outro.md
````

| Directive | Purpose |
|---|---|
| `---` | Slide separator (parsed before Markdown Setext heading rules, ignoring code fences) |
| `{anim=... click}` | Click-triggered element animation |
| `{transition=...}` | Slide transition |
| `callout="line: explanation"` | Persian annotation attached to a specific code line |
| `::: columns` | Multi-column layout with custom ratios |
| `::: notes` | Speaker notes |
| `::: only slide/handout` | Conditional content separating slides and handouts |
| `::: algorithm` | Auto-generated step-by-step algorithm visuals |
| `::: memory` / `::: diagram` | Memory layouts, trees, graphs, and diagrams |
| `::: chart` | Native chart from CSV/JSON data |
| `::: qr` | Auto-generated QR code for a repo, form, or resource link |
| `[@key]` | Academic citation from `.bib` with auto-generated references slide |
| `@include` | Reusable file inclusion (sandboxed to project root) |
| `{dir=ltr}` | Explicit text direction override |

---

## 3. Feature List

Legend: **🟢 Phase 1 (`v0.1` lean)** | **🟡 Phase 2–3 (next)** | **🔵 Long-term**

### Persian and Bidirectional Text
- 🟢 Automatic direction detection per paragraph with manual override (`{dir=ltr}` / `{dir=rtl}`)
- 🟢 Accurate mixing of English terms, numbers, parentheses, and technical expressions (e.g., `std::vector<int>`, `O(n log n)`) inside Persian sentences:
  - **HTML output:** Unicode Directional Isolates (`FSI`/`LRI`/`PDI`, `U+2066..U+2069`).
  - **PPTX output:** contiguous `fa-IR` / `en-US` `<a:r>` runs with `lang` and `<a:pPr algn="r" rtl="1"/>` and **zero hidden BiDi control characters** (isolates `U+2066..U+2069` are strictly forbidden in PPTX because Windows PowerPoint renders them as visible dashed squares and reverses text; see [ADR-0002](adr/0002-pptx-bidi-strategy.md)).
- 🟢 Code blocks always left-to-right, supporting Persian comments and annotations (inline Persian comments in PPTX use a separate `rtl="1"` comment shape until single-paragraph RTL embedding works reliably; see [ADR-0002](adr/0002-pptx-bidi-strategy.md)). **P1-6 requirement:** tabs (`\t`) and Persian text inside string literals appearing *before* an inline comment shift the rendered horizontal offset of the Method 3 comment box and must be accounted for and tested.
- 🟢 Configurable Persian or Latin digits (preserving Latin digits inside code and math)
- 🟢 Default Persian font: Vazirmatn
- 🟢 Arabic-to-Persian character normalization (`ی`/`ک`) applied to the **IR only** (`negar lint --fix` required to update `.md` files); code, math, and URLs are never altered
- 🟡 **PPTX font embedding:** spike built in Phase 0 (`spike-font-embed.pptx`), currently **unverified** pending clean-machine testing without locally installed `Vazirmatn` (and `JetBrains Mono` for exact code-comment alignment). Promote to Phase 1 only after clean-PC verification succeeds.
- 🟡 Punctuation normalization (`<< >>` → `«»`) on IR only (never inside code, math, or URLs)
- 🟡 Persian text inside LaTeX formulas (e.g., `\text{اگر } n > 1`)
- 🟡 ZWNJ (half-space) suggestions and orthography lint warnings (no silent edits)
- 🟡 Automatic Jalali (Persian) calendar date
- 🟡 RTL layout mirroring for flowcharts and timelines

### Design and Academic Templates
- 🟢 Light and dark themes built on Design Tokens
- 🟢 Core layouts: title, content/bullets, two-column, image, table
- 🟢 Text overflow detection and warning
- 🟡 Header, footer, university logo, and progress bar configurable via frontmatter (moved from original v1 draft to Phase 2)
- 🟡 Additional layouts: comparison, full-bleed image, quote, timeline (moved to Phase 2)
- 🟡 Iranian academic template pack: thesis defense, paper presentation, lab report, lecture slides (Phase 2)
- 🟡 Auto-splitting overcrowded slides
- 🟡 Importing custom institutional/corporate `.potx` / `.pptx` templates
- 🟡 Contrast ratio and minimum font-size checks
- 🔵 Theme marketplace and automatic layout suggestions

### Animations
- 🟢 Entrances: appear, fade, fly
  - **Motion vs origin contract:** `{anim=...}` suffix describes the **direction of motion** (e.g., `fade-up` moves upward; `fly-left` moves left). In `DeckIR`, the `from` field records the **entry origin edge** (so `fade-up` → `{ effect: "fade", from: "bottom" }`, `fly-left` → `{ effect: "fly", from: "right" }`).
  - **PowerPoint mapping (`P1-7`):** `fade` without `from` maps to plain PowerPoint **Fade**; `fade-up` (and directional `fade-*`) must **not** degrade to plain Fade — map it to a directional entrance such as **Float In** (or equivalent OOXML entrance preset with vertical/horizontal motion + fade).
- 🟢 Ordering: on click, with previous, or after delay
- 🟢 Slide transitions
- 🟡 Emphasis, exit, zoom, and motion paths
- 🟡 Morph transition and **Code Magic Move / Code Diff** between two versions of a snippet
- 🟡 Step-by-step code lines with Persian callouts
- 🟡 Progressive diagram and chart builds
- 🔵 Style presets: calm, classroom, conference

### Technical and Scientific Content
- 🟢 Syntax highlighting with Shiki/TextMate producing matching colors in both HTML and PPTX
- 🟡 LaTeX math rendering (moved to Phase 2; rendering engine decided via ADR before Phase 2)
- 🟡 Editable PowerPoint formulas (LaTeX to OMML)
- 🟡 Mermaid diagrams rendered as editable shapes
- 🟡 Native charts from CSV
- 🟡 Academic citations (BibTeX) with automatic references slide and footnotes
- 🟡 Algorithm visualizations: sorting, searching, BFS/DFS, dynamic programming
- 🟡 Data structure and memory visualizers: Stack/Heap, array with pointers, linked list, tree, graph
- 🟡 State machines, CPU pipeline, Karnaugh maps, logic circuits
- 🟡 QR code block for sharing resources at the end of a talk
- 🔵 Code execution with output insertion (explicit opt-in and sandboxed only)

### Automation
- 🟢 Watch mode rebuild on save (`negar watch`)
- 🟡 Table of contents and slide numbering variables (moved to Phase 2)
- 🟡 Conditional content (`only slide` / `only handout`) for dual slide + handout builds from one source
- 🟡 Reusable variables and components
- 🟡 Batch builds: one template + one CSV -> multiple decks
- 🟡 GitHub Action for automated build and GitHub Pages publishing
- 🟡 Estimated presentation timing based on text, code, and speaker notes
- 🔵 Round-trip preservation of manual PowerPoint edits across rebuilds

### Presenting
- 🟡 Presenter view with timer, notes, and next-slide preview
- 🟡 Mobile remote control over local network
- 🔵 Live polls and quizzes, audience slide-follow, pen, highlighter, and laser pointer

---

## 4. Outputs and Applications

### File Outputs

| Output | Description | Priority |
|---|---|---|
| PPTX | Native and editable, with animations (font embedding conditional on Phase 0 result) | 🟢 Phase 1 |
| HTML | Single-file, offline-ready (runs in classrooms without internet) | 🟢 Phase 1 |
| PDF | Static export with optional per-step pages (moved to Phase 2) | 🟡 Phase 2 |
| PNG / SVG | Slide images (carousels and previews) | 🟡 |
| Handout (PDF / DOCX) | Slides paired with notes and `only handout` blocks | 🟡 |
| MP4 / GIF | Presentation video | 🔵 |
| ODP, Google Slides | Separate compatibility testing | 🔵 |
| PPTX to Markdown | Legacy deck import | 🔵 |

### Applications

| Application | Proposed Stack | Core Capabilities | Priority |
|---|---|---|---|
| CLI (compiler) | Node.js + TypeScript | `build`, `watch`, `lint`, `new` | 🟢 Phase 1 |
| VS Code extension | Extension API + Webview | Live preview, autocomplete, diagnostics, export action | 🟡 Phase 2 |
| Web app | React + Web Worker | Editor and preview, in-browser compilation | 🟡 Phase 4 |
| Desktop app | Tauri | Local files, offline, drag-and-drop | 🔵 Phase 5 |
| JetBrains plugin | Kotlin + JCEF | Preview and export | 🔵 Phase 5 |
| Mobile app | PWA, then Capacitor | Viewing, light edits, presenter remote | 🔵 Phase 5 |
| Obsidian plugin | TypeScript | Build slides from notes | 🔵 |
| Library | npm package; Python bindings later | Programmatic embedding | 🟡 |

Example CLI usage:

```bash
negar build talk.md --to pptx,html
negar build talk.md --to pptx,pdf,html   # once Phase 2 adds PDF
negar build talk.md --mode handout --to pdf
negar watch talk.md
negar lint talk.md --fix
negar new --template thesis-defense
```

---

## 5. Artificial Intelligence

Core principle: **the compiler works completely without AI.** AI only generates or edits visible `.md` source files that the user reviews.

### Agent Skill
[Agent Skills](https://agentskills.io/home.md) is an open format for teaching agents a workflow. Proposed layout (Phase 3):

```text
negar-slides/
├── SKILL.md            # When and how to use the skill
├── references/
│   ├── syntax.md
│   └── design-rules.md
├── assets/themes/
└── scripts/validate.js
```

Workflow: receive topic or notes -> propose outline -> user confirms -> write `.md` -> run `lint` and `build` -> inspect rendered preview -> fix overflows.

### MCP Server (Phase 4)
For web assistants and coding tools supporting Model Context Protocol:

| Tool | Purpose |
|---|---|
| `validate_deck` | Report syntax errors and text overflow with line numbers |
| `build_deck` | Build outputs in requested formats |
| `render_preview` | Render slide images for visual inspection by a model |
| `list_themes` | List available themes, layouts, and templates |
| `get_syntax` | Return language syntax and `:::` directive reference |

### Smart Features (🔵)
- PDF or paper to draft slides with source page citations
- Condensing crowded slides and suggesting splits
- Drafting speaker notes and anticipated reviewer/instructor questions
- Presentation translation (Persian <-> English) preserving code, math, and citations
- Bring-your-own API key; keys are never stored inside project files

---

## 6. Architecture and Technical Design

```text
.md -> Parser -> AST -> Resolve -> Deck IR -> Layout -+-> PPTX (OOXML)
                        (include,   (output-          +-> HTML -> PDF / PNG
                         theme,     independent)      +-> Video / Handout
                         vars,
                         plugins)
                            |
                          Lint -> CLI / LSP / Editor
```

Target repository layout (empty folders for later phases are **not** created before Phase 3 approval):

```text
negar/
├── packages/
│   ├── core/        # parser, AST, IR, layout, asset resolver
│   ├── bidi/        # Persian rules, bidirectional handling, normalization
│   ├── pptx/        # OOXML generation, animations, optional font embedding
│   ├── html/        # single-file offline output and presenter view
│   ├── themes/      # Design Tokens and base themes
│   ├── plugins/     # algorithm, memory, chart, qr, bibtex
│   ├── cli/
│   ├── lsp/
│   └── mcp/
├── apps/
│   ├── vscode/
│   ├── web/
│   ├── desktop/
│   └── jetbrains/
├── skills/negar-slides/
├── examples/
└── tests/
```

### Conceptual `Deck IR`
To add outputs (PPTX, HTML, PDF, video) without duplicating logic, `Deck IR` is the canonical output of `core`:

- **Deck:** metadata (`title`, `lang`, `dir`, `aspectRatio`), theme tokens, font list, and resolved assets.
- **Slide:** unique ID, layout type, `transition`, speaker notes, and ordered `LayoutBox` list.
- **LayoutBox:** relative and absolute coordinates (`x`, `y`, `w`, `h`) computed by the core layout engine.
- **Element:** structured text (`Run`s with explicit direction and styling), Shiki-tokenized code blocks, formulas, images, tables, or vector shapes.
- **AnimationTrack:** animation steps bound to `Element` IDs (effect type, trigger `click`/`after`/`with`, delay, duration).

### Theme System (Design Tokens)
Each theme is a JSON/YAML file of standard tokens (background, foreground, code palette, Persian/Latin fonts, heading sizes, margins, and RTL mirroring rules). Both HTML and PPTX renderers read the exact same tokens so visual output stays aligned.

### Plugin API (Phase 3 — see [ADR-0004](adr/0004-plugin-api-strategy.md))
Specialized blocks (`::: algorithm`, `::: memory`, `::: qr`, etc.) and user-authored extensions transform textual block input into standard `Deck IR` elements (shapes, text runs, animation tracks), so plugins automatically work across PPTX, HTML, PDF, LSP, and VS Code preview. **Security invariant:** external plugins require **explicit user activation** via CLI flag, user config, or VS Code allowlist setting — they are **never** discovered or executed from inside `.md` slide frontmatter or body.

### Key Decisions and Security
- All clients share the single `core` engine.
- `core`, `bidi`, and `pptx` run in browsers too: no direct `node:` imports; file access is injected.
- Parsing uses `unified`/`remark` with a custom preprocessor preserving original line numbers for `---` slide splitting and `:::`/`+++` blocks.
- Errors carry a code, line number, column number, and suggested fix.
- **Asset resolution:** images, fonts, CSV, and BibTeX files are collected and validated before rendering so HTML and PPTX outputs are self-contained.
- **Normalization:** Persian normalization runs on the IR only; `.md` source files are modified only with explicit `negar lint --fix`; code, math, and URLs are never touched.
- **Security:** `@include` and asset paths must stay inside the deck root (block path traversal, drive/UNC escapes, and escaping symlinks), raw HTML/SVG is sanitized, and code inside slides is never executed by default.

---

## 7. Technical Challenges

| Challenge | Description | Proposed Approach |
|---|---|---|
| PPTX animations | Common JS libraries lack native `p:timing` and `p:transition` | Accepted Approach B: direct OOXML writer using `fflate` (see [ADR-0001](adr/0001-pptx-generation-strategy.md)) |
| Persian in PPTX | Direction and complex script must be set on paragraph and run | `<a:pPr algn="r" rtl="1"/>`, contiguous `fa-IR`/`en-US` `<a:r>` runs with `lang`, `<a:cs>`, zero hidden control chars; `U+2066..U+2069` isolates forbidden in PPTX and used for HTML only (see [ADR-0002](adr/0002-pptx-bidi-strategy.md)) |
| Font embedding in PPTX | Missing Persian fonts (and missing `JetBrains Mono` for code-comment offsets) break slides | Phase 0 EOT `.fntdata` spike built (**unverified** pending clean-PC test without local `Vazirmatn`); fallback metric `Courier New` (`0.6001`) matches `JetBrains Mono` (`0.6000`) |
| Code highlighting in PPTX | PowerPoint has no syntax highlighter | Tokenize with Shiki and emit `<a:r>` runs with color and monospace LTR styling |
| Text measurement | Predicting overflow without PowerPoint is approximate | Measure with `harfbuzzjs` plus a safety margin |
| Viewer differences | PowerPoint, LibreOffice, and Google Slides diverge | Primary target: Windows desktop PowerPoint; secondary: PowerPoint Web; document compatibility matrix honestly |
| Editable formulas | LaTeX-to-OMML conversion is complex | SVG first (engine chosen via ADR before Phase 2), then OMML later |
| HTML vs PPTX parity | Avoid layout drift between two engines | Compute box coordinates once in `core` and share Design Tokens |

**First experiment before any product code:** generate a PPTX containing three mixed Persian/English paragraphs, a syntax-highlighted LTR code block with a Persian comment, and two on-click animations + one transition, and confirm it opens cleanly in Windows desktop PowerPoint.

---

## 8. Roadmap

Estimates are approximate and assume ~10 human hours/week. See [IMPLEMENTATION.md](IMPLEMENTATION.md) for exact task order.

### Phase 0: Feasibility (`spikes/`) — Verified (awaiting owner approval to enter Phase 1)
- [x] Mixed Persian/English, highlighted LTR code, on-click animations (`p:timing`), and transition (`p:transition`) in PPTX
- [x] Compare PptxGenJS post-processing vs direct OOXML writer (`fflate`); accepted Approach B in [ADR-0001](adr/0001-pptx-generation-strategy.md)
- [x] General PPTX BiDi run-segmentation algorithm validated in Windows PowerPoint (`spike-bidi-verified.pptx`, no Repair, all 4 slides correct) + `fast-check` property tests; recorded in [ADR-0002](adr/0002-pptx-bidi-strategy.md)
- [ ] Vazirmatn (and optional JetBrains Mono) font embedding in OOXML — spike built (`spike-font-embed.pptx`), **unverified** on clean machine without local `Vazirmatn` (non-blocking)
- [x] Cross-platform OOXML structure validation script (`validate-ooxml.ts`, forbids `U+2066..U+2069` and standalone control-only `<a:t>` runs)
- [ ] *(Owner, parallel, non-blocking)* Collect 20 real slides as test samples and interview 5 students/TAs
- **Gate:** Owner confirmed `spike-bidi-verified.pptx` opens without repair in Windows desktop PowerPoint and all 4 slides render correctly; animations verified earlier. Awaiting explicit approval to begin Phase 1.

### Phase 1: Core and CLI — `v0.1`
- [ ] Monorepo, Changesets, CodeQL (after TS code lands), CI
- [ ] `Deck IR`, theme schema, parser (`---`, `{attrs}`, `:::`, safe `@include`)
- [ ] `bidi` (direction detection, runs, isolates, digits, IR-only Persian normalization)
- [ ] Layout engine and overflow detection
- [ ] PPTX (text, lists, images, tables, Shiki code; font embedding only if Phase 0 succeeded) and entrance animations/transitions
- [ ] Single-file offline HTML, light and dark themes
- [ ] CLI (`build`, `watch`, `lint`, `new`) and quick-start examples
- **Gate:** Real course presentation builds to both outputs; 30 slides in under 3 s; IR and XML snapshot tests passing.

### Phase 2: VS Code, Math, and PDF — `v0.2.0` (formerly planned as `v0.5`; `negar-vscode` versioned separately at `0.6.0`)
- [x] Pre-phase: SVG brand assets (`assets/brand/`) and math-engine ADR (`ADR-0003`: native OMML primary)
- [x] VS Code extension (`negar-vscode` `0.6.0` — live preview, autocomplete, diagnostics, quick fixes via `@negar/lsp`)
- [x] PDF export via Playwright (with system Edge/Chrome/Chromium fallback) and LaTeX math (OMML + `temml` MathML)
- [x] Header/footer/logo, progress bar, TOC, extra layouts, Iranian academic templates, guillemet IR normalization
- [ ] Marketplace package publishing (held pending final npm/marketplace name and explicit owner approval)
- **Gate:** 10 real users — **not yet completed** (pending real-user testing).

- **Code from file (`{src=... lines=10-30}`):** include a line range from a local source file inside the deck root (sandboxed with `validateRelativePath` + `realpathSync`; clear error diagnostic on missing file, traversal, or invalid line range).
- **Interactive quiz slide (`::: quiz`):** question, options, and click-to-reveal answer (+ optional explanation) across PPTX (`p:timing` click reveal), HTML (interactive click reveal), PDF (`--pdf-steps` reveals answer on the second page), LSP, and VS Code preview.
- **Local `verify` tool (`negar verify`):** Windows PowerPoint COM verifier that copies the target PPTX to a temp directory, checks OOXML structure first, opens read-only without touching the user's open PowerPoint files or window, enforces a hard timeout (killing only a `POWERPNT` PID spawned by the run), exports slides as PNGs for visual inspection, and marks live animation playback and manual editability as `unverified` unless actually measured.
- **`negar doctor`:** deck quality & accessibility audit covering overflow/slide crowding, WCAG contrast ratios, missing `alt` text, reading order, and estimated presentation duration.
- **Plugin API security rule:** plugins are **explicit user opt-in only** (CLI flag / user config / VS Code allowlist setting) — **never** loaded or executed automatically from inside slide `.md` frontmatter or body (see [ADR-0004](adr/0004-plugin-api-strategy.md)).

### Phase 3: Technical Content — `v1.0` (Stages 0–4; see [PHASE-3-PLAN.md](PHASE-3-PLAN.md))
- [ ] **Stage 0:** Local `verify` tool (PowerPoint COM + timeout + open-file safety), full Phase 3 plan, `ADR-0004` (Plugin API), `ADR-0005` (Mermaid)
- [ ] **Stage 1:** Code steps & Persian callouts, code from file (`{src=... lines=10-30}`), `::: quiz` click-to-reveal, `::: only slide/handout`
- [ ] **Stage 2:** Mermaid (native editable shapes per ADR-0005), CSV charts, QR code, BibTeX (`[@key]` + auto references slide)
- [ ] **Stage 3:** Magic Move / Code Diff, `::: memory` (Stack/Heap/array pointers), two algorithm visualizers (`mergesort` & `bfs`)
- [ ] **Stage 4:** Custom themes, `negar doctor`, Plugin API (explicit opt-in only), Agent Skill (`skills/negar-slides/`), docs site (no deploy without owner approval)
- **User gates (non-blocking):** Phase 2 "10 real users" gate and Phase 3 "newcomer creates first presentation in 15 minutes" gate are **not yet completed** (no test users available yet; development proceeds without blocking).

### Phase 4: Web and AI — `v1.5`
- [ ] Web app / PWA
- [ ] MCP server
- [ ] Presenter view and mobile remote

### Phase 5: Expansion — `v2.0` (feedback-driven)
- [ ] Desktop (Tauri), JetBrains plugin, mobile app
- [ ] Video export, PPTX import, theme marketplace, community plugins

> Do not build every platform at once. Wait for real CLI and VS Code adoption before starting later apps.

---

## 9. Testing and Success Criteria

- **Unit tests:** parser, bidirectional rules, and Persian normalization
- **Golden / snapshot tests:** AST, `Deck IR`, and normalized OOXML XML
- **Visual regression:** compare rendered HTML slides and converted PPTX slides (when LibreOffice/headless renderer is available)
- **Manual viewer validation:** Windows desktop PowerPoint (primary) and PowerPoint Web (secondary) open without Repair prompts
- **Fuzz / property tests:** malformed or very long inputs never crash the compiler (`fast-check`)

| Metric | Target (unmeasured goal) |
|---|---|
| Build 30-slide PPTX | Under 3 seconds |
| Sample slides requiring no manual fixes | Over 90% |
| Active users 3 months after `1.0` | 50 |

These are aspirational targets and must not be cited as achieved results until measured.

---

## 10. Future Ideas

- "Chalkboard" mode: line-by-line progressive math proofs
- Visual Git diff between two versions of a presentation
- Persian narration and subtitles in video export
- Accessibility mode: alt text and reading order validation
- Open-source community bank of university course decks
- Input repair tool for text copied out of Persian PDFs

---

## 11. License

[MIT](../LICENSE) © 2026 Ali Amirabadizadeh. Check and ship licenses separately for every bundled font, icon, and theme asset.
