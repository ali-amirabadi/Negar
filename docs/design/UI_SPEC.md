# Negar UI Design Specification

> Translated from the owner's Persian design brief (`UI_SPEC.fa.md`, kept local-only in `negar-ui/`). Reference mockups live in [`mockups/`](mockups/). These mockups are **visual proposals**, not shipped product features. Source syntax inside mockup images is illustrative; always use real Negar Markdown compiled from `Deck IR`.

## 1. Core Idea: Make Clicks Visible

A text editor shows a document; Negar builds a presentation. Negar's visual signature is the **click timeline**:

- Numbered saffron circles — one per presentation click.
- The matching click number appears beside each Markdown line revealed on that click.
- Selecting a circle jumps the preview to that exact moment; not-yet-revealed content stays dimmed.
- Saffron (`#F5A524`) is reserved **exclusively** for clicks, timing, and inline warning indicators next to text.

## 2. Design Tokens

Canonical reusable definitions live in [`tokens.json`](tokens.json) and `@negar/themes` (`NEGAR_UI_TOKENS` / `buildDesignTokensCss()`).

### Colors

| Role | Token | Value | Notes |
|---|---|---|---|
| Ink (light text) | `colors.ink` | `#1E1B4B` | `14.96:1` on Paper |
| Violet (primary action, selection) | `colors.violet` | `#6D4AFF` | `4.82:1` on Paper; `#FFFFFF` on Violet is `5.15:1` |
| Turquoise (success, progress) | `colors.teal` | `#14B8A6` | Decorative/bars/dark-panel code only (`2.33:1` on Paper) |
| Saffron (click indicator) | `colors.saffron` | `#F5A524` | Filled circle bg (`#0F0E1A` text = `9.37:1`) and rings/borders only (`2.04:1` text on white — see alignment note below) |
| Paper (light canvas) | `colors.paper` | `#FAF7F2` | Matches `negar-light` background |
| Night (dark canvas) | `colors.night` | `#0F0E1A` | Matches `negar-dark` background |
| Dark panel surface | `colors.panelDark` | `#17162A` | UI surface (`#ECEAF8` text = `14.93:1`) |
| Dark hairline border | `colors.lineDark` | `#2B2945` | UI divider/border in dark mode |
| Light hairline border | `colors.lineLight` | `#E9E4DA` | UI divider/border in light mode |
| Light muted text | `colors.mutedLight` | `#5B587A` | Matches `negar-light.inkMuted` (`6.29:1` on Paper; brief suggested `#6E6A8A` = `4.80:1`) |
| Dark text | `colors.textDark` | `#ECEAF8` | `16.11:1` on Night |
| Dark muted text | `colors.mutedDark` | `#9B97B8` | `6.34:1` on Dark Panel, `6.84:1` on Night |
| Saffron text on light bg | `colors.saffronTextLight` | `#B45309` | WCAG AA accessible text (`5.02:1` on white; matches `negar-light.warning`) |
| Saffron text on dark bg | `colors.saffronTextDark` | `#FBBF24` | Matches `negar-dark.warning` |

### Typography, Scale, Spacing, Radii & Motion

- **Fonts (local only, zero CDN, redistributed with license):**
  - `Vazirmatn` — Persian and UI (`line-height: 1.8` for Persian prose)
  - `Sora` — Latin brand wordmark and Latin UI numerals
  - `JetBrains Mono` — code (note: PPTX uses `Courier New` until `JetBrains Mono` embedding is verified on a clean machine; web/docs site uses local `JetBrains Mono`)
- **Type scale (`px`):** `13`, `15`, `19`, `32`, `52`
- **Spacing grid:** multiples of `4px` (`4, 8, 12, 16, 20, 24, 32, 40, 48, 64`)
- **Corner radii (`px`):** button `10`, card `14`, large frame `18`
- **Motion:** `150–250ms` transitions; disabled automatically under `prefers-reduced-motion: reduce`

## 3. Components

| Component | Behavior & States |
|---|---|
| Button | Primary, secondary, disabled, busy/loading. Only **one** primary button per view. |
| Click timeline | Empty ("This slide has no animations"), active, past. Keyboard-navigable with arrow keys; scrolls horizontally past 8 clicks. |
| Slide canvas | Always intact and `16:9`; never clipped. |
| Code row | Independent direction per line; line number; click badge. |
| Deck check panel | `negar doctor` output: issue, `file:line` location, fix action. Empty state: "No issues found." |
| Template card | Real rendered slide preview, never a decorative illustration. |
| Message | Error states explain what happened and what to do next, with `file:line`. |

## 4. Screens & Rollout Schedule

| # | Screen | Reference Mockup | Build Phase |
|---|---|---|---|
| 1 | Landing page | [`mockups/01-landing.png`](mockups/01-landing.png) | **Phase 3 Stage 4** (with docs site) |
| 2 | Docs / "First deck in 15 min" | [`mockups/05-docs.png`](mockups/05-docs.png) | **Phase 3 Stage 4** |
| 3 | Web editor | [`mockups/02-editor.png`](mockups/02-editor.png) | **Phase 4** (documented only) |
| 4 | New presentation / Templates gallery | [`mockups/04-templates.png`](mockups/04-templates.png) | **Phase 4** (documented only) |
| 5 | Presenter view | [`mockups/03-presenter.png`](mockups/03-presenter.png) | **Phase 4** (documented only) |
| 6 | Mobile editor & remote control | [`mockups/06-mobile.png`](mockups/06-mobile.png) | **Phase 4** (documented only) |

**VS Code extension (no reference PNG; Phase 4 UI refresh):** inherits VS Code's own theme colors and adds only the click timeline and `negar doctor` check panel.

### Per-Screen Notes

- **Landing (`01-landing`):** Headline, two buttons, and one live "text → slide → click" demo compiled by Negar's real engine. Zero fake user counts, testimonials, or unreleased feature claims. Download CTA links to GitHub Releases (not VS Code Marketplace).
- **Docs (`05-docs`):** Every example paired side-by-side with its real compiler-rendered result; all examples built in CI. Includes offline client-side search (`Ctrl+K`).
- **Web editor (`02-editor`, Phase 4):** Right-to-left column order: thumbnails, Markdown source, preview. Mirrors for LTR decks. Local and offline storage.
- **Templates (`04-templates`, Phase 4):** Real `16:9` rendered previews for `lecture`, `thesis-defense`, `paper-presentation`, `lab-report`, `default`/blank, plus drop zone for an existing `.md` file.
- **Presenter view (`03-presenter`, Phase 4):** Elapsed timer (`Sora`), current and next slide previews, large speaker notes, next-click text. Shortcuts: `Space`/arrows, `B` blackout, `Esc`.
- **Mobile (`06-mobile`, Phase 4):** Large thumb-reachable controls. **Connecting phone to desktop requires a dedicated security ADR** before any networking code is written.

## 5. Acceptance Criteria (All Screens)

- Both RTL and LTR directions; both light and dark themes.
- Widths `375`, `768`, `1280`, `1440` with **zero horizontal scroll**.
- Minimum text contrast `4.5:1` (WCAG AA); full keyboard operability with visible focus rings.
- Zero external network requests (local fonts and assets only).
- Screenshot comparison against the corresponding reference PNG reported with explicit deviations.

## 6. Architecture & Token Alignment Notes (Pre-Implementation Review)

The following items differ between the visual mockups and Negar's current codebase and are recorded transparently:

1. **Saffron outlined text contrast:** Raw `#F5A524` text on `#FFFFFF` (`2.04:1`) or `#FAF7F2` (`1.91:1`) fails WCAG AA `4.5:1`. Outlined click badges and saffron labels on light surfaces use `#B45309` (`5.02:1`, matching `negar-light.warning`) or `#92400E` (`6.63:1`), while preserving `#F5A524` borders and filled active circles (`#0F0E1A` on `#F5A524` = `9.37:1`).
2. **UI surface tokens vs slide theme tokens:** `UI_SPEC` defines `panelDark: #17162A`, `lineDark: #2B2945`, `lineLight: #E9E4DA`, and `mutedLight: #6E6A8A` (`4.80:1`), whereas `packages/themes/src/themes.ts` uses `surface: #1E1B4B`, `border: #363173` / `#DDD6CC`, and `inkMuted: #5B587A` (`6.29:1`). `NEGAR_UI_TOKENS` keeps both aligned under clear semantic names (`mutedLight` standardized on `#5B587A` for higher AA headroom).
3. **Top-bar links on `01-landing`:** The mockup shows a "Templates" link and "EN" toggle. Since the `04-templates` gallery is Phase 4, the landing link points to the real CLI academic templates section inside Docs (never a dead or fake page), and `05-docs` provides an English quick overview alongside the Persian guide.
4. **Download CTA:** `negar-vscode` is not published on the VS Code Marketplace; all download buttons link to `https://github.com/ali-amirabadi/Negar/releases`.
5. **PPTX code font vs web code font:** PPTX continues using `Courier New` (`hmtx` advance ratio `0.6001`) until `JetBrains Mono` clean-machine embedding is verified (`docs/MEMORY.md`). The static web/docs site uses local `JetBrains Mono`.
6. **`Sora` font redistribution:** `assets/fonts/vazirmatn/` and `assets/fonts/jetbrains-mono/` are already stored with `OFL.txt` and `SOURCE.md`. `assets/fonts/sora/` is not yet checked in and requires downloading/verifying its SIL OFL 1.1 license before bundling `Sora` in Stage `4.5`.
7. **Illustrative mockup syntax:** Landing/docs demos compile real Negar Markdown (including `- item {anim=fade click}` and `$T(n) = 2T(n/2) + n$`) through `@negar/core`, `@negar/bidi`, and `@negar/html`.

## 7. Reference Image Generation Prompts

AI image generators often corrupt Persian text. Treat prompts as mood guidance and use the PNGs in `mockups/` as the exact layout reference.

**Shared prefix:**
> High-fidelity UI mockup, flat front view, 16:10, desktop 1440x900. Product "Negar": a tool that turns Persian Markdown into animated presentations. Right-to-left layout. Palette: ink #1E1B4B, violet #6D4AFF, turquoise #14B8A6, saffron #F5A524, paper #FAF7F2, night #0F0E1A. Signature element: a "click timeline" of numbered saffron circles joined by a thin line. Calm, precise, generous spacing, 14px rounded corners. No 3D, no glassmorphism, no stock people, no fake logos or testimonials. Use short placeholder bars where Persian text cannot be rendered correctly.

**Shared negative:** `blurry text, lorem ipsum paragraphs, 3D, perspective tilt, neon glow, glassmorphism, stock photos, people, watermarks, extra panels`

- **`01-landing`:** Light theme on `#FAF7F2`. 64px top bar (wordmark right, 3 links, 1 outlined button left). Centered 52px two-line headline, 1 muted subtitle, violet primary + quiet secondary buttons. Single wide framed demo (~1100px, 18px radius): dark `#0F0E1A` Markdown editor on right with saffron click badges 1–3; light 16:9 slide on left with third bullet dimmed; 3-circle click timeline underneath. No feature grid, stats, or logos.
- **`05-docs`:** Light theme. 64px header with wordmark and search field (`Ctrl K`). 260px sidebar on right with active lesson bar in violet. Max-760px content column ("first presentation in 15 minutes", intro, numbered steps). Split demo card (dark source right, rendered 16:9 slide left), troubleshooting callout with saffron right border, previous/next buttons.
- **`02-editor` (Phase 4):** Dark theme (`#0F0E1A` bg, `#17162A` panels, `#2B2945` hairlines). 60px top bar. Three RTL columns: thumbnails strip, ~560px Markdown source with click badges + bottom `deck check` card, widest preview column with 16:9 slide, click timeline, slide counter, and estimated talk time.
- **`04-templates` (Phase 4):** Light theme, centered title, 3×2 grid of real 16:9 template previews (lecture, thesis defense, paper talk, lab report, blank, dashed drop zone), selected card outlined in 3px violet, one dark preview, single violet Create button.
- **`03-presenter` (Phase 4):** Dark theme readable from 2 m. Top bar with large `Sora` elapsed timer, turquoise progress bar, slide counter. Current 16:9 slide on right, smaller next slide + large notes on left, full-width click timeline with big Previous/Next controls at bottom.
- **`06-mobile` (Phase 4):** Two `390×844` phones side by side on `#0F0E1A`: remote control (timer, current slide, short notes, click timeline, large violet Next button) and mobile editor (segmented tabs for text/preview/slides, wrapped Markdown with click circles, slide preview).

## 8. Implementation Prompt Template

> Implement screen `<name>` following `docs/design/UI_SPEC.md` and reference `<png>`. Treat the PNG as the target for layout and hierarchy; take real content from the compiler (same renderer as the preview), not hand-drawn slides. Use design tokens only, local fonts, no external requests. Cover empty, loading and error states, RTL and LTR, light and dark, keyboard access, and widths 375/768/1280/1440. Add Playwright screenshot and accessibility tests. Report every deviation from the reference.
