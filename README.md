<p align="center">
  <img src="assets/brand/negar-logo.svg" alt="Negar logo" width="96" height="96">
</p>

<h1 align="center">Negar</h1>

<p align="center">
  <strong>Persian-first Markdown presentation compiler — write plain text, ship editable PowerPoint, offline HTML, and vector PDF.</strong>
</p>

<p align="center">
  <a href="README.md"><strong>English</strong></a> · <a href="README.fa.md"><strong>فارسی</strong></a>
</p>

<p align="center">
  <a href="https://github.com/ali-amirabadi/Negar/actions/workflows/ci.yml"><img src="https://github.com/ali-amirabadi/Negar/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="https://github.com/ali-amirabadi/Negar/actions/workflows/codeql.yml"><img src="https://github.com/ali-amirabadi/Negar/actions/workflows/codeql.yml/badge.svg" alt="CodeQL"></a>
  <a href="https://github.com/ali-amirabadi/Negar/releases/tag/v1.0.0-rc.1"><img src="https://img.shields.io/github/v/release/ali-amirabadi/Negar?include_prereleases&label=release&color=6D4AFF" alt="Latest release"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/ali-amirabadi/Negar?color=14B8A6" alt="MIT License"></a>
</p>

<p align="center">
  <img src="assets/media/negar-teaser.gif" alt="Negar teaser — Persian Markdown compiling into animated slides" width="640">
</p>

> **Distribution status:** Source releases are published on [GitHub Releases](https://github.com/ali-amirabadi/Negar/releases) only (`v0.2.0` stable, `v1.0.0-rc.1` pre-release; `negar-vscode` `0.11.2` as a downloadable `.vsix`). **Nothing has been published to npm, VS Code Marketplace, or Open VSX**, and the static docs site is not deployed. The name **Negar** is provisional pending registry availability checks.

---

## What Is Negar?

Preparing technical Persian presentations is harder than it should be. Mixing right-to-left prose with English terms (`std::vector<int>`, `O(n log n)`), CLI flags (`--plugin`, `-v`), code comments, and equations routinely breaks direction, punctuation, and layout. Building PowerPoint animations by hand is slow, and binary `.pptx` files do not diff cleanly in Git.

Negar solves this by compiling a single plain-text Markdown deck into one canonical **`Deck IR`**, then rendering every output from that shared model:

1. **Purpose-built RTL & BiDi engine ([ADR-0002](docs/adr/0002-pptx-bidi-strategy.md)):** HTML uses Unicode Directional Isolates (`LRI`/`RLI`+`PDI`), while PPTX emits clean contiguous `fa-IR`/`en-US` `<a:r>` runs with zero hidden BiDi control characters (preventing dashed-box glyphs and reversed text in Windows PowerPoint). Leading flags and paths such as `--plugin`, `-v`, `-O2`, `./src/index.ts`, and `C++` stay intact even without backticks, while ordinary Persian hyphens are preserved.
2. **Native, editable PPTX — not flattened images ([ADR-0001](docs/adr/0001-pptx-generation-strategy.md)):** Direct OOXML generation via `fflate` gives you editable text boxes, native OMML math formulas, Slide Master chrome, glued Mermaid connectors, charts with embedded `.xlsx` workbooks, vector QR paths, and ECMA-376 animations and Morph transitions.
3. **Offline-first & Git-friendly:** Zero external network requests at render time across HTML, PDF, and VS Code preview, strict deck-root path sandboxing, and plain `.md` files you can version, review, and diff.

---

## Markdown In, Real PowerPoint Out

<table>
  <tr>
    <th width="46%">Markdown Input</th>
    <th width="54%">Real PowerPoint 16.0 Output</th>
  </tr>
  <tr>
    <td>

````markdown
---
title: مرتب‌سازی ادغامی
author: ساختمان داده و الگوریتم‌ها
date: jalali
lang: fa
digits: persian
theme: negar-light
header: "ساختمان داده و الگوریتم‌ها"
footer: "{{author}} | {{date}} | اسلاید {{slide}} از {{total}}"
progressBar: true
---

## مرتب‌سازی ادغامی (Merge Sort)

پیاده‌سازی در C++ با `std::vector<int>` و رابطه‌ی بازگشتی $T(n) = 2T(n/2) + O(n)$ است.

- تقسیم آرایه به دو نیمه‌ی برابر {anim=fade-up click}
- مرتب‌سازی بازگشتی و ادغام خطی در زمان O(n) {anim=fade-up click}

```cpp
int mid = (lo + hi) / 2; // محاسبه‌ی نقطه‌ی میانی
merge(a, lo, mid, hi);   // ادغام دو نیمه‌ی مرتب
```
````

</td>
    <td align="center">
      <img src="assets/media/showcase-hero.png" alt="Real PowerPoint 16.0 export of the Negar Merge Sort showcase slide" width="100%">
      <br>
      <sub>Exported directly via <code>negar build</code> + <code>negar verify</code> (Windows PowerPoint 16.0).</sub>
    </td>
  </tr>
</table>

<details>
<summary><strong>More real PowerPoint 16.0 exports from <code>examples/</code></strong></summary>

<br>

| Feature | Real PowerPoint 16.0 Output |
|---|---|
| Code steps & Persian callouts ([`ce-stage1-pipeline-sample.md`](examples/ce-stage1-pipeline-sample.md)) | <img src="assets/media/sample-code-steps.png" alt="Code steps and Persian callouts in PowerPoint 16.0" width="460"> |
| Native Mermaid flowchart ([`ce-stage2-complete-sample.md`](examples/ce-stage2-complete-sample.md)) | <img src="assets/media/sample-mermaid.png" alt="Native Mermaid flowchart in PowerPoint 16.0" width="460"> |
| Native CSV bar chart + embedded `.xlsx` ([`ce-stage2-complete-sample.md`](examples/ce-stage2-complete-sample.md)) | <img src="assets/media/sample-chart.png" alt="Native CSV bar chart in PowerPoint 16.0" width="460"> |
| Stack / Heap memory diagram ([`ce-stage3-morph-memory-algo-sample.md`](examples/ce-stage3-morph-memory-algo-sample.md)) | <img src="assets/media/sample-memory.png" alt="Stack and Heap memory diagram in PowerPoint 16.0" width="460"> |
| BFS step-by-step graph visualizer ([`ce-stage3-morph-memory-algo-sample.md`](examples/ce-stage3-morph-memory-algo-sample.md)) | <img src="assets/media/sample-bfs.png" alt="BFS graph visualizer in PowerPoint 16.0" width="460"> |
| Offline vector QR code ([`ce-stage2-complete-sample.md`](examples/ce-stage2-complete-sample.md)) | <img src="assets/media/sample-qr.png" alt="Offline vector QR code in PowerPoint 16.0" width="460"> |

</details>

---

## Features

Everything listed below is implemented in this repository (click expandable sections for full syntax and options).

### Syntax & Layouts

- Slide separator `---` parsed before CommonMark Setext heading rules (ignores separators inside code fences and directives).
- Frontmatter fields: `title`, `subtitle`, `author`, `date` (including `jalali` / `jalali:YYYY-MM-DD`), `lang` (`fa` | `en`), `dir` (`rtl` | `ltr` | `auto`), `digits` (`persian` | `latin` | `auto`), `theme` (`negar-light` | `negar-dark` | relative `.yaml`/`.yml`/`.json`), `aspectRatio` (`16:9` | `4:3`), `header`, `footer`, `logo`, `progressBar`, `transition`, `bibliography`, `citationStyle` (`ieee` | `apa`).
- **13 layouts:** `title`, `content`, `two-column`, `image`, `table`, `code`, `comparison`, `full-bleed`, `quote`, `timeline`, `toc` (with clickable internal slide links), `quiz`, and `blank`.
- **Directives:** `::: columns 60/40`, `::: comparison 50/50`, `::: timeline`, `::: quiz`, `::: chart`, `::: memory`, `::: algorithm mergesort|bfs`, `::: qr`, `::: mermaid` (`::: diagram`), `::: only slide|handout`, `::: notes`, and sandboxed `@include ./part.md`.
- **Slide Master chrome:** `header`, `footer`, local raster `logo` (PNG/JPEG in PPTX; PNG/JPEG/SVG in HTML/PDF), native PowerPoint `<a:fld type="slidenum">`, RTL/LTR `progressBar`, and per-slide overrides (`{chrome=false}`, `{no-chrome}`, `{header=false}`, `{footer=false}`, `{logo=false}`, `{progress=false}`).

<details>
<summary><strong>Example: layout, columns, timeline, chrome overrides, and <code>@include</code></strong></summary>

```markdown
## Section Title {layout=comparison dir=ltr transition=fade}

::: comparison 50/50
### Approach A
- Fast prototyping
+++
### Approach B
- Predictable layout
:::

---

## Project Timeline

::: timeline
- 2024 | Problem definition
- 2025 | Prototype
- 2026 | Release candidate
:::

---

## Clean Canvas {no-chrome}

@include ./appendix.md

::: notes
Speaker notes stay hidden on the slide and appear in HTML via the N key.
:::
```

</details>

### Persian & Bidirectional Text

- Automatic per-paragraph direction detection (`fa`/`en`) with explicit `{dir=rtl}` / `{dir=ltr}` overrides and automatic RTL layout mirroring (`comparison`, `timeline`, `toc`, `memory`, progress bar).
- **Separate output-safe BiDi strategies ([ADR-0002](docs/adr/0002-pptx-bidi-strategy.md)):** HTML/PDF wrap opposite-direction runs with `LRI`/`RLI`+`PDI`; PPTX emits clean `fa-IR`/`en-US` `<a:r>` runs with zero hidden BiDi control characters.
- Preserves inline Latin tokens even without backticks: `std::vector<int>`, `O(n log n)`, `C++`, `42%`, `--plugin`, `-v`, `-O2`, `./src/index.ts`, `../config.yaml`, `/usr/bin/node`, `~/negar`, `.env`, and Windows paths — while leaving ordinary Persian hyphens and spaced dashes untouched.
- Configurable digits (`digits: persian | latin | auto`) keeping technical Latin/Greek spans intact.
- **IR-only normalization:** Arabic `ي`/`ى`/`ك` → `ی`/`ک` and ASCII `<< >>` → `«»` run on the compiled `Deck IR` only; source `.md` files change only when you explicitly run `negar lint --fix` (code, math, frontmatter, and URLs are never rewritten).
- Opt-in non-destructive ZWNJ (half-space) lint warnings (`NEG-LINT-002`) with LSP quick fixes.
- Pure locale-independent Jalali calendar conversion (`date: jalali` or deterministic `date: jalali:YYYY-MM-DD`) and template variables: `{{title}}`, `{{subtitle}}`, `{{author}}`, `{{date}}`, `{{slide}}`, `{{total}}`.

### Animations & Morph

- **Element entrance effects:** `appear`, `fade`, directional `fade-up`/`fade-down`/`fade-left`/`fade-right` (mapped to PowerPoint **Float In**, never plain Fade), and `fly`/`fly-up`/`fly-down`/`fly-left`/`fly-right` (**Fly In**).
- **Timing triggers:** `click`, `with`, `after` (or `after=0.3s`), `delay=0.2s`, `duration=0.6s`.
- Paragraph-by-paragraph bullet builds, GFM table `{anim=...}`, and grouped code + Persian comment animation.
- **Slide transitions:** `none`, `fade`, `push`, `wipe` (with optional `-left`/`-right`/`-up`/`-down`), `split`, `cut`, and **`morph`** (`p159:morph` in PPTX with `fade` fallback; Web Animations FLIP in HTML respecting `prefers-reduced-motion`).
- Shared object matching via `morph=<id>` on headings, text, code, images, and shapes.

```markdown
## Step 1 {transition=morph morph=stage_title}

- First point {anim=fade-up click}
- Second point {anim=fade with delay=0.2s}
- Third point {anim=fly-left after=0.3s}
```

### Code & Education

- **Shiki syntax highlighting** across PPTX, HTML, PDF, and VS Code preview; chooses `github-dark` or `github-light` from the actual luminance of `codeBackground` and enforces WCAG AA (`>= 4.5:1`) token contrast. Inline code uses high-contrast `#C4B5FD` on dark surfaces and `full-bleed` scrims.
- **Persian inline code comments in PPTX (Method 3):** grouped inside `<p:grpSp>` with explicit `Courier New` (`0.6001` `hmtx` advance ratio across ASCII and 31/31 Persian glyphs), accounting for 4-column tabs (`\t`) and Persian characters inside string literals. Supports `asm` `//` comments too.
- **Step-by-step code & Persian callouts:** `highlight="2"`, `steps="1|2-3|4"`, and `callout="1: توضیح خط اول | 4: توضیح خط چهارم"`.
- **Sandboxed code from file:** `` ```c {src="./assets/pipeline-hazard.c" lines=1-19} `` restricted to the deck root (`NEG-ASSET-001` / `NEG-CODE-001`).
- **Interactive quiz slides:** `::: quiz` with question, options, `answer:`, and optional `explanation:` revealed on click in PPTX, HTML, VS Code preview, and on a second page under `--pdf-steps`.
- **Dual slide & handout builds:** `::: only slide` and `::: only handout` compiled via `--mode slide|handout` (handout appends `-handout` to output stems).

<details>
<summary><strong>Example: code steps, callouts, sandboxed source, quiz, and handout blocks</strong></summary>

````markdown
```ts {steps="1-2|3-4" callout="2: Base case | 3: Recursive call"}
function fact(n: number): number {
  if (n <= 1) return 1;
  return n * fact(n - 1);
}
```

```c {src="./assets/pipeline-hazard.c" lines=1-10}
```

::: quiz
question: What is the worst-case time complexity of Merge Sort?
- A) O(n)
- B) O(n log n)
- C) O(n^2)
answer: B
explanation: Each recursion level performs O(n) work across log n levels.
:::

::: only handout
Extra explanation printed only in handout mode (`--mode handout`).
:::
````

</details>

### Math (LaTeX → Native OMML & MathML)

- Inline (`$...$`) and display (`$$...$$`) LaTeX parsed via `remark-math@6.0.0` and `temml@0.14.1` ([ADR-0003](docs/adr/0003-math-rendering-strategy.md)).
- **PPTX:** native editable DrawingML OMML (`<mc:AlternateContent>` + `<a14:m>`) — **inline math is OMML-only, never flattened to SVG/PNG overlays**. Supports Persian `\text{...}` and inline math inside GFM table cells. Unsupported LaTeX emits a structured `NEG-MATH-001` error with `file:line:column`.
- **HTML & PDF:** offline native MathML via `temml` (`trust: false`, zero webfont requests).
- **Currency guard:** Pandoc-style single-dollar boundaries keep ordinary currency text like `$5 تا $10` or `\$100` as plain prose.

```markdown
Display formula: $$T(n) = 2T\left(\frac{n}{2}\right) + O(n)$$

Inline Persian text inside math: $\text{اگر } n > 1$ — plain price: $5 تا $10.
```

### Charts & Diagrams

- **Native Mermaid diagrams ([ADR-0005](docs/adr/0005-mermaid-rendering-strategy.md)):** modular DOM-free `@mermaid-js/*` v13 supports **`flowchart`** and **`sequenceDiagram`** via `::: mermaid`, `::: diagram`, or ```` ```mermaid ```` fences. PPTX exports native editable shapes with glued `<p:cxnSp>` connectors; HTML/PDF export matching offline inline SVG. Unsupported diagram types (including `stateDiagram`, deferred) emit `NEG-DIAG-001`.
- **CSV charts (`::: chart`):** zero-dependency RFC 4180 parser supporting `bar`, `line`, and `pie` charts (Persian or Latin digits). PPTX emits native `<c:chartSpace>` parts with **embedded `.xlsx` workbooks** so **Edit Data** opens in Excel; HTML/PDF emit matching offline inline SVG.

<details>
<summary><strong>Example: Mermaid flowchart and CSV bar chart</strong></summary>

```markdown
::: mermaid
flowchart TD
  Start["شروع"] --> Check{"آیا داده در Cache است؟"}
  Check -->|"بله"| Hit["Hit"]
  Check -->|"خیر"| Miss["Miss"]
:::

::: chart
type: bar
title: Cache Latency
data: ./assets/cache-latency.csv
x: Level
y: Latency, Bandwidth
:::
```

</details>

### Algorithms & Memory

Deterministic, zero-code-execution educational visualizers compiled to native editable OOXML shapes/connectors in PPTX and matching inline SVGs in HTML/PDF:

- **`::: memory`:** Stack frames, Heap objects, indexed array cells, highlights, RTL mirroring (Stack right, Heap left), and glued pointer arrows (`ptr:<heapId>`). Validates dangling pointers (`NEG-MEMORY-001`).
- **`::: algorithm mergesort`:** step-by-step split and merge states (`input: [...]`, 2–12 numbers, max 24 steps).
- **`::: algorithm bfs`:** graph traversal nodes, perimeter-clipped directed edges, visited/active colors, and FIFO queue state (`start:`, `edges:`, 2–12 nodes).

<details>
<summary><strong>Example: <code>::: memory</code>, <code>mergesort</code>, and <code>bfs</code></strong></summary>

```markdown
::: memory
title: Dynamic Array (Stack ↔ Heap)
stack:
  - n = 5
  - arr = ptr:heap_arr
heap:
  - id: heap_arr
    label: int[5]
    cells: [10, 27, 38, 42, 82]
    highlight: [3]
:::

::: algorithm mergesort
input: [38, 27, 43, 10]
:::

::: algorithm bfs
start: S
edges:
  - S -> A, B
  - A -> C, D
  - B -> D, E
:::
```

</details>

### QR Codes & Academic Citations (BibTeX)

- **Offline vector QR (`::: qr`):** powered by `lean-qr@2.7.4` (MIT, zero deps, browser-safe). PPTX emits a single merged `<a:custGeom>` dark-module shape with quiet zone and caption; HTML/PDF emit inline `<svg>`. Unsafe URL schemes (`javascript:`, `data:`, etc.) are blocked with `NEG-QR-001`.
- **BibTeX citations:** zero-dependency `.bib` parser supporting `bibliography: ./refs.bib`, `citationStyle: ieee | apa`, inline `[@key]` / `[@k2; @k1]` citations (Persian-sorted `[۱، ۲]` in RTL decks), LSP `@` key completion, and an auto-appended linked `مراجع` / `References` slide.

```markdown
According to [@cormen2022; @hennessy2019], cache hierarchy dominates latency.

::: qr
url: https://github.com/ali-amirabadi/Negar
label: Source repository on GitHub
ecc: M
:::
```

### Templates & Custom Themes

- **Built-in themes:** `negar-light` (`#FAF7F2` Paper canvas, `#1E1B4B` Ink) and `negar-dark` (`#0F0E1A` Night canvas).
- **Custom data-only themes:** local relative `.yaml`, `.yml`, or `.json` files (`theme: ./my-theme.yaml`) with optional `extends: negar-light | negar-dark`, strict Zod validation (`NEG-THEME-001`), deck-root sandboxing, prototype-pollution protection, and WCAG AA contrast auditing (`NEG-THEME-003`).
- **5 built-in templates** (`negar new --list`): `default`, `lecture`, `thesis-defense`, `paper-presentation`, `lab-report` (neutral placeholders, zero copyrighted university emblems).

### Outputs

| Format | Key Capabilities |
|---|---|
| **PPTX** | Editable OOXML (`fflate`), ADR-0002 BiDi runs, Slide Master `slideLayout2.xml` chrome, native `<a:fld type="slidenum">`, native OMML math, Shiki code + Method 3 comments, glued Mermaid/Memory connectors, charts with embedded `.xlsx`, vector QR, ECMA-376 animations & `p159:morph`, internal TOC slide jumps |
| **HTML** | Single-file, 100% offline HTML5 (base64 `image/*` data URIs, zero external requests), `LRI`/`RLI`+`PDI` isolates, `temml` MathML, inline SVGs, RTL-aware keyboard nav (`ArrowLeft` = next in RTL, `N` notes, `F` fullscreen), FLIP Morph, and PPTX-parity timing |
| **PDF** | Strictly offline vector PDF rendered via Playwright Chromium or system-installed Edge/Chrome/Chromium fallback (blocks external URLs with `NEG-PDF-002`); `--pdf-steps` emits one page per animation click step; preserves internal TOC link annotations |

### VS Code Extension (`negar-vscode` `0.11.2`)

Available as a downloadable local `.vsix` on [GitHub Releases](https://github.com/ali-amirabadi/Negar/releases) (**not** published on VS Code Marketplace or Open VSX):

- **Live offline preview:** CSP-hardened Webview (`default-src 'none'`), responsive scaling, Persian slide counter, Shiki highlighting, editor cursor sync, clickable TOC links, and an inline `Export ▾` bar.
- **Language Server (`@negar/lsp`):** live diagnostics (`NEG-PARSE-*`, `NEG-LAYOUT-*`, `NEG-MATH-001`, `NEG-LINT-001/002`, `NEG-THEME-*`, `NEG-CHART-*`, `NEG-BIB-*`, etc.), completions (frontmatter, `{{vars}}`, `{attrs}`, `:::` directives, sandboxed `@include`, `.bib` keys), and surgical quick fixes (Arabic `ي`/`ك`, ZWNJ, attribute typos).
- **Commands & right-click `Negar` submenu:** `Open Live Preview`, `Export to PowerPoint`, `Export to HTML`, `Export to PDF`, `Export Handout PDF`, `Fix Arabic Yeh/Kaf Characters`, `New Deck from Template`, `Run Deck Doctor`.
- Standalone PDF export falls back automatically to system-installed Edge/Chrome/Chromium when Playwright is absent.

### CLI Commands

Run from a built clone with `node packages/cli/dist/cli.js <command>`:

| Command | Flags & Description |
|---|---|
| `build <input>` | Compile to `--to pptx,html,pdf` (default `pptx,html`), `-o/--out <dir>`, `-t/--theme <id\|path>`, `--mode slide\|handout`, `--pdf-steps`, `--no-highlight`, `--plugin <path>` (repeatable) |
| `watch <input>` | Watch entry deck directory (non-recursive) and rebuild on `.md` saves; supports the same build flags (`--plugin` accepted by CLI parser; rebuild uses core options) |
| `lint <input>` | Check syntax, overflow, Arabic `ي`/`ك` (`NEG-LINT-001`), and ZWNJ (`NEG-LINT-002`); `--fix` rewrites Arabic `ي`/`ك` in prose only (never code, math, frontmatter, or URLs); `-t/--theme <id>` |
| `new [dir]` | Scaffold a deck with `--template default\|lecture\|thesis-defense\|paper-presentation\|lab-report`; `--list` prints templates without creating files |
| `verify <pptx>` | Run `validateOoxmlBuffer` and (on Windows) open a temp copy read-only in installed PowerPoint COM to export slide PNGs (`-o/--out <dir>`, `--timeout <ms>`, `--width <px>`, `--no-com`, `--force-com`, `--json`); always marks `animations` and `editability` as `unverified` |
| `doctor <input>` | Read-only `Deck IR` audit (`NEG-DOCTOR-001..005`: overflow/crowding, WCAG AA contrast, missing/generic alt text, RTL/LTR reading order, talk-time estimate) with `-t/--theme`, `--mode slide\|handout`, `--json` |

### Plugin API ([ADR-0004](docs/adr/0004-plugin-api-strategy.md))

- **Explicit opt-in only:** Markdown frontmatter `plugins:` is **always ignored** and emits `NEG-PLUGIN-001`. Decks can never load or execute code automatically.
- **CLI usage:** `node packages/cli/dist/cli.js build slides.md --plugin ./examples/plugins/badge-plugin.mjs`
- Browser-safe `NegarPlugin` contract emitting standard `Deck IR` elements (automatically works across PPTX, HTML, and PDF) with sandboxed `ctx.readDeckFile(relPath)` (`<= 1 MB`, deck-root restricted) and structured errors `NEG-PLUGIN-001..004`.
- **Trust notice:** local JS plugins passed via `--plugin` run as user-trusted code with OS permissions until a future WASM sandbox exists. Unused VS Code `negar.trustedPlugins` was removed for `v1.0` and deferred to Phase 4 (`scope: "machine"` + interactive SHA256 approval UX).

### Agent Skill (`skills/negar-slides/`)

An authoring skill following the open Agent Skills format so AI coding assistants generate valid, offline, accessible Negar decks instead of guessing syntax:

- [`skills/negar-slides/SKILL.md`](skills/negar-slides/SKILL.md) — workflow and hard security rules (no `plugins:`, no external URLs, no `../` traversal).
- [`skills/negar-slides/references/syntax.md`](skills/negar-slides/references/syntax.md) and [`design-rules.md`](skills/negar-slides/references/design-rules.md).
- [`skills/negar-slides/scripts/validate-deck.mjs`](skills/negar-slides/scripts/validate-deck.mjs) — compiles via `negar build` and audits via `negar doctor --json` (requires `pnpm build` first).
- Three CI-tested sample decks under [`skills/negar-slides/examples/`](skills/negar-slides/examples/) and regression guards in [`tests/agent-skill.test.ts`](tests/agent-skill.test.ts).

---

## Installation & Quick Start

> There is **no** npm package or VS Code Marketplace/Open VSX listing yet. Install only from [GitHub Releases](https://github.com/ali-amirabadi/Negar/releases) or build from source.

### Option A: VS Code Extension from GitHub Release

1. Download **`negar-0.11.2.vsix`** and **`negar-0.11.2.vsix.sha256`** from the [`v1.0.0-rc.1` pre-release](https://github.com/ali-amirabadi/Negar/releases/tag/v1.0.0-rc.1).
2. Verify the checksum before installing:

   **Windows PowerShell:**

   ```powershell
   Get-FileHash .\negar-0.11.2.vsix -Algorithm SHA256
   Get-Content .\negar-0.11.2.vsix.sha256
   ```

   **Linux / macOS:**

   ```bash
   sha256sum -c negar-0.11.2.vsix.sha256
   ```

3. Install the extension in VS Code:

   ```bash
   code --install-extension negar-0.11.2.vsix
   ```

4. Open any `.md` file and click the Negar preview icon in the editor title bar (or run **Negar: Open Live Preview** from the Command Palette). PDF export uses system-installed Edge/Chrome/Chromium when Playwright is not present.

### Option B: Build CLI & Libraries from Source

**Prerequisites:** Node.js `>= 24.0.0`, pnpm `>= 10.0.0` (repo pins `pnpm@12.31.0`), Git. Optional for PDF export: Playwright Chromium or system-installed Edge/Chrome/Chromium.

**Windows PowerShell:**

```powershell
git clone https://github.com/ali-amirabadi/Negar.git
cd Negar
pnpm.cmd install --frozen-lockfile
pnpm.cmd build
node packages/cli/dist/cli.js new --list
node packages/cli/dist/cli.js build "examples\ce-stage3-morph-memory-algo-sample.md" --to pptx,html,pdf --out "out\demo"
```

**Linux / macOS:**

```bash
git clone https://github.com/ali-amirabadi/Negar.git
cd Negar
pnpm install --frozen-lockfile
pnpm build
node packages/cli/dist/cli.js new --list
node packages/cli/dist/cli.js build examples/ce-stage3-morph-memory-algo-sample.md --to pptx,html,pdf --out out/demo
```

**Common commands:**

```bash
node packages/cli/dist/cli.js new my-defense --template thesis-defense
node packages/cli/dist/cli.js lint my-defense/slides.md
node packages/cli/dist/cli.js lint my-defense/slides.md --fix
node packages/cli/dist/cli.js build my-defense/slides.md --to pdf --pdf-steps --out out/steps
node packages/cli/dist/cli.js build my-defense/slides.md --mode handout --to pdf --out out/handout
node packages/cli/dist/cli.js doctor examples/ce-stage3-morph-memory-algo-sample.md
node packages/cli/dist/cli.js verify out/demo/ce-stage3-morph-memory-algo-sample.pptx --no-com
node packages/cli/dist/cli.js build my-defense/slides.md --plugin examples/plugins/badge-plugin.mjs --to pptx,html --out out/plugin-demo
```

> **Windows tip:** Quote paths containing spaces or Persian characters. In Markdown, wrap spaced local image paths in angle brackets: `![diagram](<./my images/fig 1.png>)`.

### Local Quality Checks & Static Docs Site

```bash
pnpm lint
pnpm typecheck
pnpm build
pnpm test:coverage
pnpm test:e2e
pnpm check:licenses
pnpm site:build
```

---

## Architecture

Every output is generated strictly from the single canonical **`Deck IR`**. Packages marked *browser-safe* contain zero `node:` imports and receive file access by injection.

```mermaid
flowchart LR
  md["Markdown (.md)"] --> core["@negar/core (IR, Parser, Layout, Doctor, Plugin Contract)"]
  core --> bidi["@negar/bidi (BiDi Runs, Isolates, Normalization, Jalali)"]
  core --> themes["@negar/themes (Built-in Themes, Templates, UI Tokens)"]
  bidi --> pptx["@negar/pptx (OOXML, OMML, Shiki, Charts, Mermaid, QR)"]
  core --> pptx
  bidi --> html["@negar/html (Offline Single-file HTML, MathML, SVG)"]
  core --> html
  core --> cli["@negar/cli (CLI, PDF, Verify, Sandbox, Plugin Loader)"]
  bidi --> cli
  themes --> cli
  pptx --> cli
  html --> cli
  core --> lsp["@negar/lsp (Diagnostics, Completions, Quick Fixes)"]
  bidi --> lsp
  themes --> lsp
  pptx --> lsp
  cli --> lsp
  cli --> vscode["negar-vscode (VS Code Extension 0.11.2)"]
  lsp --> vscode
  html --> vscode
  pptx --> vscode
  bidi --> vscode
  themes --> vscode
  core --> vscode
```

See all module docs under [`docs/modules/`](docs/modules/) and Architecture Decision Records: [ADR-0001](docs/adr/0001-pptx-generation-strategy.md), [ADR-0002](docs/adr/0002-pptx-bidi-strategy.md), [ADR-0003](docs/adr/0003-math-rendering-strategy.md), [ADR-0004](docs/adr/0004-plugin-api-strategy.md), [ADR-0005](docs/adr/0005-mermaid-rendering-strategy.md).

---

## Limitations & Unverified Items

### Manually Verified by Repository Owner (`v1.0.0-rc.1`)
- Morph transition smoothness in desktop PowerPoint
- Click-step playback for `mergesort` and `bfs`
- `Memory` pointer arrow moving with its box
- Correct `--plugin` BiDi rendering inside Persian prose
- `negar-0.11.2.vsix` installation in VS Code
- Local offline landing and docs site (`out/site/`)

### Still Unverified
- Click-step playback for **code `steps`/`callout`** and **`::: quiz`** reveals in desktop PowerPoint
- **Full manual editability** of all generated shapes in desktop PowerPoint
- **PPTX font embedding** (`spike-font-embed.pptx`) on a clean machine without local `Vazirmatn` installed (`Courier New` `0.6001` is used explicitly for PPTX code blocks until `JetBrains Mono` embedding is verified)
- **User adoption gates** in [`docs/SPEC.md`](docs/SPEC.md): Phase 2 ("10 real users") and Phase 3 ("first deck in 15 minutes") are not yet completed

### Known Limitations
- **Static progress bar:** unlike `{{slide}}` (native `<a:fld type="slidenum">`), `ProgressBarFill` is a compile-time rectangle; reordering slides manually inside PowerPoint requires rebuilding from Markdown.
- **SVG logos & `full-bleed` backgrounds:** rendered in HTML/PDF/Preview; PowerPoint requires local PNG/JPEG (`NEG-ASSET-002` warning on PPTX).
- **Mermaid `stateDiagram`:** deferred (only `flowchart` and `sequenceDiagram` are supported in `v1.0.0-rc.1`).
- **Non-recursive `watch` & single-file LSP:** `negar watch` watches only the entry deck directory; `negar watch` does not forward `--plugin` to `buildDeck` yet.
- **Plugin trust model:** local JS plugins passed via CLI `--plugin` execute with host OS permissions; VS Code plugin loading is deferred to Phase 4.

---

## Roadmap

Items below are **planned and not yet built**:

| Phase | Target | Planned Scope |
|---|---|---|
| Phase 4 | `v1.5` | Web editor & PWA (`02-editor`), templates gallery UI (`04-templates`), presenter view (`03-presenter`), mobile editor & remote control (`06-mobile`, pending security ADR), MCP server, VS Code `negar.trustedPlugins` with `scope: "machine"` + SHA256 approval UX |
| Phase 5 | `v2.0` | Desktop app (Tauri), JetBrains plugin, mobile app, MP4/GIF slide export, PPTX import, WASM plugin sandbox, Mermaid `stateDiagram`, theme marketplace, community plugins |
| Distribution | Pending approval | Final package/brand name check, npm publishing, VS Code Marketplace / Open VSX publishing, and docs site deployment |

Completed milestones: Phase 0 (feasibility spikes & ADR-0001/0002), Phase 1 (`v0.1.0`), Phase 2 (`v0.2.0`), and Phase 3 (`v1.0.0-rc.1` pre-release — see [`CHANGELOG.md`](CHANGELOG.md)).

---

## Contributing & Security

- Read [`CONTRIBUTING.md`](CONTRIBUTING.md), [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md), and [`docs/GIT_WORKFLOW.md`](docs/GIT_WORKFLOW.md) before opening a pull request.
- Report security vulnerabilities privately per [`SECURITY.md`](SECURITY.md).
- Explore all 14 sample decks in [`examples/README.md`](examples/README.md).
- Design identity & tokens: [`BRAND.md`](BRAND.md), [`docs/design/UI_SPEC.md`](docs/design/UI_SPEC.md).

---

## License

[MIT](LICENSE) © 2026 Ali Amirabadizadeh. Bundled fonts (`Vazirmatn`, `Sora`, `JetBrains Mono`) and dependencies are licensed separately under SIL OFL 1.1 / MIT / Apache-2.0 / ISC and audited in CI by [`scripts/check-licenses.ts`](scripts/check-licenses.ts).
