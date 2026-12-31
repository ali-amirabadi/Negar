---
name: negar-slides
description: Create, edit, and validate Persian-first animated Markdown presentation decks compiled by Negar to editable PPTX, offline HTML, and vector PDF. Use when asked to author lecture slides, thesis defenses, paper talks, algorithm walkthroughs, quizzes, or RTL technical presentations in Negar Markdown.
---

# Negar Slides Authoring Skill

Author valid, accessible, Persian-first Markdown decks that compile cleanly through Negar's `Deck IR` into editable PowerPoint (`.pptx`), single-file offline `.html`, and vector `.pdf`.

## Workflow

1. **Choose deck language and defaults** in YAML frontmatter (`lang: fa`, `dir: rtl`, `digits: persian`, `theme: negar-light`, `aspectRatio: 16:9`). Switch to `lang: en`, `dir: ltr`, `digits: latin` for English decks.
2. **Keep every slide focused**: aim for at most 6 bullets and 90 words per slide, descriptive `alt` text on every image, and speaker notes inside `::: notes`.
3. **Use real Negar syntax** from [`references/syntax.md`](references/syntax.md) and visual pacing rules from [`references/design-rules.md`](references/design-rules.md).
4. **Always verify before finishing**: run the validator script (requires the monorepo CLI to be built first with `pnpm build`, since it resolves `../../../packages/cli/dist/cli.js`):
   ```bash
   node skills/negar-slides/scripts/validate-deck.mjs path/to/deck.md
   ```
   Or directly via CLI:
   ```bash
   negar build path/to/deck.md --to pptx,html
   negar doctor path/to/deck.md
   ```
   Fix every reported error (`file:line:column [NEG-...]`) and any actionable crowding, contrast, or missing `alt` warning.

## Security & Offline Rules

- **Never** declare `plugins:` inside `.md` frontmatter — Negar ignores it and emits `NEG-PLUGIN-001`.
- **Never** embed external HTTP(S) image, font, or media URLs. Reference only local relative files inside the deck directory (e.g., `./assets/diagram.png`).
- **Never** include executable scripts or raw HTML `<script>` / `<iframe>` blocks in slides.
- **Never** put `../` path traversal in `@include`, image paths, `{src=...}`, CSV paths, or custom theme paths.
