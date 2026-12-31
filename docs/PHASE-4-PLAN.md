# Phase 4 Plan — Offline Web Editor & Agent Integration

> **Status:** M0 complete (stopping for owner review before M1).
> **Scope principle:** Focus strictly on Negar's two core differentiators before broader outreach: (1) **zero-server offline Web Editor** and (2) **frictionless, low-token AI coding-agent integration**. Desktop (Tauri), JetBrains plugin, other Office formats (`ODP`, `DOCX`, Google Slides), and phone-to-desktop remote control are intentionally **deferred until after real user feedback**.

## Cross-Cutting Rules

1. **One milestone task per branch + PR to `develop`:** no direct pushes to `develop` or `main`, no force-push. Wait for CI and CodeQL green before merging.
2. **No new npm dependencies without explicit owner approval** (report name, license, unpacked size, transitive deps, and rationale first).
3. **Security & offline invariant:** sanitize all user input in the browser; never execute code found in slide Markdown; never load plugins from `.md` frontmatter (`NEG-PLUGIN-001`); keep runtime 100% offline with zero external requests (no CDN fonts/scripts).
4. **Release boundaries:** merging into `main`, tagging, GitHub Releases, GitHub Pages deployment, and npm publishing each require explicit owner approval.
5. **Honest status reporting:** never mark unbuilt or untested features/tool-install paths as completed or verified.

---

## Scope Table

| In Scope (This Round: M0–M4) | Deferred (After Feedback) |
|---|---|
| Offline Web Editor (`02-editor`) & Templates gallery (`04-templates`) | Desktop app (Tauri) |
| Standalone installable CLI (no clone/build) | JetBrains plugin |
| Multi-tool `SKILL.md` installer & slim progressive-loading Skill | ODP / DOCX / Google Slides export |
| Honest token-usage benchmark vs `python-pptx` + MCP analysis | Phone-to-desktop remote control (requires security ADR) |
| Presenter view (`03-presenter`) & mobile-friendly editor (`06-mobile`) | WASM plugin sandbox & VS Code `negar.trustedPlugins` UI |
| `v1.0.0-rc.2` prep + GitHub Pages & npm publishing plan | Marketplace / Open VSX publishing |

---

## Milestones

### M0: Foundations & Browser Feasibility Spike *(Complete — Stop)*

| Deliverable | Status |
|---|---|
| Fix `negar watch --plugin` forwarding (PR #81, shared `buildOptionsFromCliFlags` + live rebuild test) | Done (`6e0b470`) |
| Merge `PR #80` (README EN/FA) into `main` & sync `develop` | Done (`0d3db18`) |
| Browser compiler spike (`spikes/src/run-browser-spike.mjs`) tested in headless Chromium Web Worker (100% offline) | Done |
| `docs/adr/0006-browser-compiler-strategy.md` recording real sizes, `decode-named-character-reference` worker blocker, Shiki bloat, byte-for-byte PPTX parity, and font findings | Done |
| `docs/PHASE-4-PLAN.md` (this file) | Done |

### M1: Offline Web Editor & Templates (`02-editor`, `04-templates`) *(Next — Stop After M1)*

Build a 100% client-side, zero-server web app under `apps/web/` (following `docs/design/UI_SPEC.md` and `docs/design/tokens.json` / `NEGAR_UI_TOKENS`):

- **Compiler Web Worker:** bundles `@negar/core`, `@negar/bidi`, `@negar/themes`, `@negar/html`, `@negar/pptx` + `shiki/core` JS regex engine (10 core CS languages, zero WASM; per [ADR-0006](adr/0006-browser-compiler-strategy.md)), aliasing `decode-named-character-reference` to pure-JS `index.js`.
- **Virtual deck workspace:** in-memory file map persisted in `IndexedDB` supporting `@include`, local images, CSV charts, `.bib` citations, `{src=... lines=...}`, and custom YAML/JSON themes (browser-safe `resolveDeckTheme` moved or mirrored out of `@negar/cli`).
- **Live preview + click timeline:** real compiled HTML/slide output (`Deck IR`), numbered saffron click timeline synced with editor lines, RTL/LTR & light/dark toggle, slide counter, and estimated talk time.
- **Exports:**
  - **PPTX:** direct download (`Blob`) from worker `renderPptxWithDiagnostics`. **Parity test required** asserting Web Worker `.pptx` matches Node CLI `.pptx` for identical input (both without Shiki and with Shiki).
  - **HTML:** single-file offline `.html` download.
  - **PDF:** offline browser `@media print` / `window.print()` via sandboxed iframe (standard and step-by-step print mode; honestly document browser Print dialog header/margin dependency).
- **Local storage & file I/O:** autosave drafts in `IndexedDB` / `localStorage`, open & save `.md` files (File System Access API with `<input type="file">` / download fallback for Firefox/Safari).
- **PWA offline:** Web App Manifest + Service Worker precaching app shell, worker bundle, and bundled SIL OFL `.woff2` fonts (`270.6 KB` total in `assets/fonts/`).
- **Templates gallery (`04-templates`):** real `16:9` rendered previews of all 5 built-in templates (`default`, `lecture`, `thesis-defense`, `paper-presentation`, `lab-report`) plus drag-and-drop for an existing `.md` file.
- **Deck check panel:** live `analyzeDeckHealth` (`negar doctor`) results with `file:line` jump-to-line navigation and empty state ("No issues found.").
- **Verification:** Playwright E2E covering offline mode (external requests aborted), `375`/`768`/`1280`/`1440` widths (zero horizontal scroll), WCAG AA `>= 4.5:1` contrast, keyboard operability, XSS sanitization, and Node↔Web `.pptx` parity test.

**Dependency choice needed from owner before M1:**
- **Option 1 (zero new runtime/dev deps):** TypeScript + `esbuild` + lightweight vanilla web components / DOM modules reusing `NEGAR_UI_TOKENS` (already available in repo; tiny bundle, zero React overhead).
- **Option 2 (React + Vite):** propose exact versions, licenses, unpacked sizes, and transitive deps separately for approval before installing.

### M2: Agent Integration & Standalone CLI *(Stop After M2)*

- **Standalone installable CLI:** bundle/publish `@negar/cli` (exact package name/scope confirmed by owner first — note `@1irani/negar` already exists on npm) with `bin.negar`, self-contained templates/assets, and no monorepo clone/build requirement.
- **Multi-tool `SKILL.md` installer (`negar skill install --tool <name>`):** verify exact official skill paths and frontmatter schemas directly from each tool's **current official docs** (do not guess) for:
  - Claude Code
  - Codex
  - Cursor
  - Antigravity
  - ZCode
  - Mark any tool that cannot be tested locally as **`unverified`**.
- **Slim, progressive-loading `SKILL.md`:** keep top-level `SKILL.md` compact (~80–120 lines) pointing to focused on-demand files under `references/` to minimize context tokens, and fix the 5 minor polish items noted in Stage 4's second fresh-agent test (box height guidance, `negar lint` mention, 1-based `callout` lines, `--no-highlight` note, `{layout=...}` inference rules).
- **MCP server evaluation:** analyze concrete benefits vs `SKILL.md` + CLI (tool calls like `validate_deck`, `render_preview`, `build_deck`, `list_themes`) and submit a clear build-vs-defer recommendation.
- **Honest token-usage benchmark:** run identical Persian presentation prompts comparing Negar Skill vs building editable PPTX via `python-pptx`. Report exact methodology, tokenizer/model, input+output+retry tokens, and resulting slide quality honestly — even if a case favors `python-pptx`.

### M3: Presenter View & Mobile-Friendly Editor (`03-presenter`, `06-mobile`) *(Stop After M3)*

- **Presenter view (`03-presenter`):** dark high-contrast layout readable from 2 m, elapsed `Sora` timer, turquoise progress bar, slide counter, current & next `16:9` previews, large speaker notes, click timeline, next-click hint, keyboard shortcuts (`Space`/arrows, `B` blackout, `Esc`). Works with same-origin `BroadcastChannel` / popup window (no network server).
- **Mobile-friendly editor (`06-mobile` — editor only, NO remote control):** responsive `375px` layout with segmented tabs (text / preview / slides), thumb-reachable controls, and zero horizontal scroll. Phone-to-desktop remote control stays deferred until a dedicated security ADR is approved.

### M4: `v1.0.0-rc.2` & Launch Plan *(Stop for Approval Before Any Publish/Deploy)*

- Prepare `release/1.0.0-rc.2` via Changesets (`pre` mode `rc`), rebuild & audit `.vsix`, update `CHANGELOG.md` / `README.md` / `README.fa.md`.
- Write concrete GitHub Pages deployment workflow (inactive / manual approval until owner enables Pages) and npm publishing checklist (provenance/OIDC trusted publishing, 2FA, package name reservation).
- **Stop** and wait for explicit owner approval before merging to `main`, tagging, releasing, enabling GitHub Pages, or publishing to npm.

---

## Risks & Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| `decode-named-character-reference` DOM export in Web Worker | Hard runtime crash (`document is not defined`) | Alias to pure-JS `index.js` (or `worker` export condition) in bundler config; enforced by Web Worker E2E test |
| Full `shiki` bundle size (`12.6 MB` raw / `2.51 MB` gzip / `430` chunks) | Slow first load & large PWA precache | Use `shiki/core` + `createJavaScriptRegexEngine()` + 10 core CS languages (`1.45 MB` raw / `180.1 KB` gzip, 0 WASM) and lazy-load extra grammars on demand |
| `shiki/core` JS regex vs Node Oniguruma token drift | Subtle `.pptx` byte mismatch on highlighted code | Parity test in M1 comparing Node CLI vs Web Worker tokens/PPTX across C++/TS/Python/Java/ASM; document fallback if any grammar differs |
| Browser PDF vs Playwright PDF differences | Margins/headers/page breaks vary by browser print dialog | Provide crisp `@page { size: Wpx Hpx; margin: 0 }` CSS + user instructions ("Disable Headers & Footers, Enable Background Graphics") |
| Missing `Courier New` on Linux/Android/macOS | Code preview/PPTX fallback drift | Web preview uses bundled SIL OFL `JetBrains Mono` `.woff2`; PPTX keeps explicit `Courier New` (`0.6001` `hmtx`) and documents clean-machine embedding status honestly |
| Service Worker stale cache after updates | Users stuck on old app shell | Versioned cache names + non-intrusive "Update available — Reload" prompt |
| npm package name collision (`@1irani/negar` exists) | Blocked CLI publish | Confirm unscoped vs scoped name (`@negar-slides/cli` or `@ali-amirabadi/negar-cli` etc.) before M2 packaging |
| Unverified third-party Skill paths (especially ZCode) | Broken installer for users | Verify from live official docs in M2; explicitly label untested tools `unverified` |

## Owner Decisions / Accounts Needed Before M1–M4

1. **Before M1:** choose **zero-new-dep TypeScript + `esbuild`** (recommended for speed, size, and offline simplicity) vs approving **React + Vite** (exact deps would be proposed first).
2. **Before M1:** confirm whether `shiki/core` JS regex engine with 10 initial CS languages (`cpp`, `c`, `java`, `python`, `typescript`, `bash`, `json`, `yaml`, `sql`, `asm`) + on-demand fallback for other languages is acceptable.
3. **Before M2:** choose the npm package name / scope (and create/confirm an **npm account with 2FA**; check availability of `negar` vs scoped name).
4. **Before M2 (optional for real testing):** let us know which of Claude Code / Codex / Cursor / Antigravity / ZCode are installed locally or which you want tested manually.
5. **Before M4:** enable **GitHub Pages** (`GitHub Actions` source) in repository settings when ready to review the deployed Web Editor URL.
