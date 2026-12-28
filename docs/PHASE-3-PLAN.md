# Phase 3 Plan (`v1.0` — Technical Content & Authoring Quality)

> **Status:** Active (Stage 0 complete pending owner approval to begin Stage 1).
> **Note on user gates:** No real test users are currently available. Both the Phase 2 gate ("10 real users") and the Phase 3 gate ("a newcomer creates their first presentation in 15 minutes") are recorded as **not yet completed** and do **not** block engineering progress.

## Cross-Cutting Rules

1. **One task per branch + PR to `develop`:** no direct pushes to `develop` or `main`, no force-push. Merge only after CI and CodeQL pass.
2. **Dependency approval gate:** before installing **any** new npm dependency, report package name, license, unpacked size, transitive deps, and rationale to the owner and wait for explicit approval. All outputs must remain **100% offline**.
3. **Security:** never execute code found in slides; never load plugins from `.md` frontmatter or slide body; restrict all file reads (`@include`, images, `{src=...}`, CSV, `.bib`) inside the deck root via `validateRelativePath` + `realpathSync`.
4. **Cross-surface parity:** every feature must work in PPTX, HTML, PDF, LSP, and VS Code extension. Where a surface cannot natively support a feature, emit a clear warning and document the limitation.
5. **Native editable PowerPoint:** prefer editable OOXML shapes, connectors, text runs, and `p:timing` animations over flattened SVG/PNG images.
6. **Per-stage stop deliverables:** tests, module docs, `docs/MEMORY.md`, fresh local `.vsix`, a real Computer Engineering course sample deck, local `negar verify` results with exported PNGs inspected visually, and at most 5 manual checks for the owner.
7. **Release boundaries:** merging into `main`, tagging, GitHub Releases, npm/Marketplace publishing, and docs site deployment each require explicit owner approval.

---

## Stage 0: Foundations, Verify Tool & ADRs *(Current — Stop)*

| Item | Deliverable | Status |
|---|---|---|
| Local `verify` tool | `packages/cli/src/verify.ts` (`negar verify <pptx>`), timeout, temp copy, open-PowerPoint PID isolation, `validateOoxmlBuffer` preflight, PNG export, explicit `unverified` flags for animations & editability, unit tests, `docs/modules/verify.md` | Stage 0 |
| Phase 3 plan & SPEC updates | `docs/PHASE-3-PLAN.md`, updated `docs/SPEC.md` and `docs/IMPLEMENTATION.md` with `verify`, `negar doctor`, `{src=... lines=10-30}`, `::: quiz` | Stage 0 |
| Plugin API ADR | [ADR-0004](adr/0004-plugin-api-strategy.md) — explicit user opt-in only, IR-transform contract, zero deps | Stage 0 |
| Mermaid ADR | [ADR-0005](adr/0005-mermaid-rendering-strategy.md) — modular `@mermaid-js/*` vs alternatives, editable OOXML shapes, zero deps installed yet | Stage 0 |
| Real CE sample deck | `examples/ce-cpu-pipeline-sample.md` (CPU Pipeline & Hazards) built & verified with PNG inspection | Stage 0 |

---

## Stage 1: Code Authoring, Quiz & Handout Mode *(Next — Stop After Stage 1)*

**New dependencies required:** None (expected zero).

| Task | Scope | PPTX | HTML | PDF | LSP / VS Code |
|---|---|---|---|---|---|
| `P3-1a` Code steps & callouts | `steps="1\|2-3\|4"` + `callout="1: ..."` on fenced code blocks; highlight active lines and animate per click | Native dimmed/highlighted runs + callout shapes (`p:timing` click groups) | Highlighted line ranges + animated Persian callouts | `--pdf-steps` emits one page per step; default shows final or annotated state | Completions for `steps=`/`callout=`, syntax validation diagnostics, preview click steps |
| `P3-1b` Code from file | `{src=./algo.cpp lines=10-30}` with deck-root sandbox (`NEG-ASSET-001`) and invalid/out-of-bounds range error (`NEG-CODE-001`) | Same Shiki/Courier New block as inline code | Same Shiki block | Same | File-existence & range diagnostics; preview live reload on source change |
| `P3-1c` `::: quiz` slide | Question + options (`- A) ...`) + `answer:` + optional `explanation:` with click-to-reveal | Native editable card + `p:timing` click reveal highlighting answer & explanation | Interactive click-to-reveal answer button/click step | Default shows question (or `--pdf-steps` emits question page then revealed answer page) | Snippet & completion; diagnostic if answer missing/invalid |
| `P3-1d` `::: only slide/handout` | Conditional blocks; `--mode slide\|handout` (default `slide`); `handout` shows `only handout` + speaker notes layout | Filtered IR -> slide deck or handout deck | Filtered IR -> slide deck or printable handout HTML | Filtered IR -> slide PDF or handout PDF | Diagnostics for invalid mode; preview toggle or command for mode |

---

## Stage 2: Diagrams, Data Charts, QR & Citations *(Stop After Stage 2)*

**New dependencies (proposal only — DO NOT install until owner approves at Stage 2 start):**

| Feature | Candidate Package(s) | License | Unpacked Size (npm) | Transitive Deps | Notes |
|---|---|---|---|---|---|
| Mermaid (per ADR-0005) | `@mermaid-js/mermaid-base@13.0.0`, `@mermaid-js/core@13.0.0`, `@mermaid-js/diagram-{flowchart,sequence,state}@13.0.0` | MIT | ~3.3 MB total | 0 third-party runtime deps | Verify v13 DOM-free API before install; fallback: custom subset parser (0 deps) |
| QR Code | `qrcode@1.5.4` (or pure-TS zero-dep encoder evaluated before Stage 2) | MIT | 135 KB | `pngjs`, `yargs`, `dijkstrajs` (3) | Prefer evaluating a smaller browser-safe zero-dep encoder (no `yargs` CLI bloat) |
| CSV Charts | Zero-dep RFC 4180 parser in `@negar/core` (or `csv-parse@7.0.3`, MIT, 1.6 MB) | Custom / MIT | 0 KB / 1.6 MB | 0 | A 60-line RFC 4180 parser handles quotes/escapes with 0 deps |
| BibTeX | Zero-dep `.bib` parser + APA/IEEE formatter (vs `citation-js@0.9.0`, MIT, 6.48 MB, 12 deps) | Custom / MIT | 0 KB / 6.48 MB | 0 / 12 | Custom focused parser stays tiny, offline, and browser-safe |

| Task | PPTX | HTML | PDF | LSP / VS Code |
|---|---|---|---|---|
| `P3-2a` `::: mermaid` | Native editable shapes + connectors + RTL-safe labels for `flowchart`/`sequence`/`state` (clear error `NEG-MERMAID-001` for unsupported types) | Offline SVG from identical IR / diagram model | Vector SVG | Syntax error diagnostics + snippet |
| `P3-2b` `::: chart` (CSV) | Native editable DrawingML shapes (bar/line/pie) OR native `<c:chart>` XML (decide clean OOXML in Stage 2) | Accessible inline SVG | Vector SVG | CSV path/column validation + completions |
| `P3-2c` `::: qr` | Native crisp QR vector/PNG matrix (offline, zero external URL) | Inline SVG QR | Vector SVG | Snippet & URL warning (`http`/`https`/text) |
| `P3-2d` BibTeX `[@key]` | Auto-generated references slide with clickable links or footnotes, RTL-safe | Linked citations + references slide | Linked citations | Key completion from `.bib` + missing-key diagnostic |

---

## Stage 3: Magic Move, Memory & Algorithms *(Stop After Stage 3)*

**New dependencies required:** None (expected zero).

| Task | Scope | PPTX | HTML | PDF | LSP / VS Code |
|---|---|---|---|---|---|
| `P3-3a` Magic Move / Code Diff | `{transition=morph}` / consecutive code blocks marked for diff | OOXML PowerPoint Morph transition (`p159:morph`) with honest warning for older viewers; matched line highlights | Smooth CSS/FLIP line diff transition | Before/after highlight pages (`--pdf-steps`) | Transition completion & diff preview |
| `P3-3b` `::: memory` | Stack frame, Heap objects, array cells with named pointers (Persian/English labels) | Native editable rounded rects, cells, arrows & labels | Inline SVG matching IR coordinates | Vector SVG | Schema diagnostics + snippet |
| `P3-3c` `::: algorithm mergesort` | Step-by-step split & merge states from `input: [...]` | Native editable array cells + state badges across click steps (`p:timing`) | Interactive step controls + click parity | One page per step with `--pdf-steps` | Input validation + snippet |
| `P3-3d` `::: algorithm bfs` | Graph nodes/edges, queue state, visited/active colors step-by-step | Native editable ellipses, arrows, queue box across click steps | Interactive step controls + click parity | One page per step with `--pdf-steps` | Input validation + snippet |

---

## Stage 4: Custom Themes, Doctor, Plugin API, Skill & Docs *(Stop After Stage 4)*

**New dependencies:** Docs site framework (e.g., VitePress / Starlight — proposal presented before install; **NO deploy** until owner approves). Everything else: expected zero new deps.

| Task | Scope |
|---|---|
| `P3-4a` Custom themes | Load validated user theme YAML/JSON from deck root (Zod schema, sandboxed, clear errors), live in CLI/HTML/PDF/LSP/VS Code |
| `P3-4b` `negar doctor` | Check overflow & crowding density, WCAG AA contrast ratio, missing image `alt` text, reading order (RTL/LTR box order vs visual layout), and estimated presentation time (Persian/English WPM + code + speaker notes); exposed in CLI (`negar doctor`), LSP diagnostics (opt-in severity), and VS Code command |
| `P3-4c` Plugin API | Implement [ADR-0004](adr/0004-plugin-api-strategy.md) (`@negar/core` plugin registry + explicit CLI `--plugin` / user config / VS Code allowlist setting; never loaded from `.md`); refactor/expose internal directive adapters as reference plugins |
| `P3-4d` Agent Skill | Create `skills/negar-slides/` (`SKILL.md`, `references/syntax.md`, `references/design-rules.md`, sample validation script) with strict offline & no-code-exec rules |
| `P3-4e` Docs site | Static documentation site generated locally (Persian/English docs, syntax reference, examples gallery); **no GitHub Pages / public deployment until owner approves** |

---

## Verification & Done Criteria (Every Stage)

1. `pnpm lint`, `pnpm build`, `pnpm typecheck`, `pnpm test:coverage` (preserving `>= 85%` on `core` & `bidi`), `pnpm test:e2e`, and `pnpm check:licenses` pass.
2. Module docs updated under `docs/modules/` and Changesets added for changed packages (`negar-vscode` versioned independently).
3. `docs/MEMORY.md` updated (< 200 lines).
4. Fresh local `.vsix` built and audited in `out/` (gitignored).
5. Real Computer Engineering sample deck compiled to PPTX/HTML/PDF and verified via `negar verify` with exported PNGs visually inspected (animation playback and manual editability explicitly kept `unverified` unless actually tested in PowerPoint).
6. At most **5 manual check items** listed for the owner.
