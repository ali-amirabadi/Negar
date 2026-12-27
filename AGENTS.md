# Negar: Agent Rules

Negar is a Persian-first Markdown presentation compiler that produces editable PPTX (with native animations) and HTML.
Repository: https://github.com/ali-amirabadi/Negar.git

## Sources of truth
| File | Purpose |
|---|---|
| `docs/MEMORY.md` | Your persistent memory: current state and next step |
| `docs/SPEC.md` | What to build (English translation of `Project-Description.md`) |
| `docs/IMPLEMENTATION.md` | Order of work, stack, acceptance criteria |
| `docs/GIT_WORKFLOW.md` | Branches, commits, pull requests, releases |
| `docs/DEPLOYMENT.md` | CI/CD, publishing, security |
| `BRAND.md`, `Logo/` | Visual identity |

If documents conflict, `IMPLEMENTATION.md` decides the order. Report conflicts; never change scope silently.

## Language
Everything in the repository is English: code, identifiers, comments, docs, commits, branches, PRs, issues.
The only exception is Persian content needed as product data (test fixtures, examples, RTL samples).

## Memory protocol
- Start of every session: read `docs/MEMORY.md`, then check `git status` and `git log -10`. If memory and repository disagree, trust the repository and fix the memory.
- After every completed task and before stopping: update it (state, next step, open issues, lessons learned).
- Keep it under 200 lines. Summarize old entries. Architecture decisions go to `docs/adr/`.
- Never store secrets, tokens or personal data in it: the repository may be public.

## Work loop (one task at a time)
1. Read memory and pick the next task of the current phase.
2. Post a short plan.
3. Create a branch (see GIT_WORKFLOW).
4. Implement with tests.
5. Run build, typecheck, lint and tests. Report the real output.
6. Write or update the module doc in `docs/modules/<name>.md` (purpose, public API, usage, design notes, limitations, how to test).
7. Update `CHANGELOG` via a changeset and update memory.
8. Commit, push, open a PR, wait for CI, merge into `develop`.

## Definition of done
Tests written and passing, CI green, docs written, memory updated, pushed.

## Hard rules
- Never delete, skip or weaken a test to make it pass.
- Never force-push `main` or `develop`, and never rewrite published history.
- Never commit secrets, `.env` files, build output or `node_modules`.
- Commit with the repository owner's existing git identity. Never invent a name or email; if unset, ask.
- Publishing to npm or a marketplace, creating a release, and merging into `main` require the owner's explicit approval.
- Only the owner can confirm that a PPTX opens and animates correctly in PowerPoint. Provide a sample and checklist; record it as unverified until confirmed.
- Stop at the end of each phase and wait for approval.
- Check official docs for library versions and APIs; do not guess.
- Justify every new dependency and check its license.

## Code rules
- TypeScript strict; no unjustified `any`.
- `core`, `bidi` and `pptx` must also run in a browser: no direct `node:` imports; inject file access.
- All outputs are generated from the `Deck IR` only.
- Errors carry a code, line, column and suggested fix.
- Security: block path traversal, sanitize HTML, never execute code found in slides.

## Communication
Always reply to the owner in Persian (chat, plans, reports, questions). Everything written to the repository stays in English.

## Fonts
- Vazirmatn (Persian and UI), Sora (Latin brand name), JetBrains Mono (code). See `BRAND.md`.
- Download them only when a task needs them, from their official repositories, and only after checking the license (expected: SIL OFL).
- Put them in `assets/fonts/<name>/` with the license file, and record source and version.
- If a download fails or is blocked, never substitute another font silently: tell the owner in Persian the exact link, files and destination folder.
