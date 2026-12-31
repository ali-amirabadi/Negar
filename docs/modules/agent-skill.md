# Agent Skill (`P3-4.4` — `skills/negar-slides/`)

## Purpose

Provides a reusable authoring skill (`SKILL.md`, syntax reference, design rules, validator script, and sample decks) so coding assistants generate valid, offline, accessible Negar presentations instead of guessing syntax.

## Contents

- `skills/negar-slides/SKILL.md` — workflow and hard security rules (no `plugins:` in frontmatter, no external URLs, no `../` traversal).
- `skills/negar-slides/references/syntax.md` — real Negar syntax reference covering layouts, animations, Morph, math, code steps, `{src}`, `quiz`, `mermaid`, `chart`, `qr`, `memory`, `algorithm`, `only`.
- `skills/negar-slides/references/design-rules.md` — pacing, ZWNJ, WCAG AA contrast, RTL mirroring, alt text.
- `skills/negar-slides/scripts/validate-deck.mjs` — runs `negar build` + `negar doctor --json` via the compiled CLI.
- `skills/negar-slides/examples/` — three sample prompt outputs tested in CI (`lecture-rtls.md`, `thesis-defense.md`, `diagram-memory-handout.md`).

## How to Test

```bash
pnpm vitest run tests/agent-skill.test.ts
```
