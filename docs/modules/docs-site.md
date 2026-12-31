# Static Offline Landing & Docs Site (`P3-4.5`)

## Purpose

Generates a zero-external-request static website in `out/site/` (`index.html` and `docs.html`) implementing `01-landing` and `05-docs` from `docs/design/UI_SPEC.md` and `docs/design/tokens.json`. Pages `02-editor`, `03-presenter`, `04-templates`, and `06-mobile` remain Phase 4 (documented only, not implemented).

## Key Guarantees

- **Real compiler output:** embedded slide frames (`out/site/demos/*.html`) are compiled directly by `@negar/core`, `@negar/bidi`, `@negar/themes`, and `@negar/html`.
- **Offline & licensed fonts:** local `Vazirmatn`, `Sora`, and `JetBrains Mono` `.woff2` files are copied with their SIL OFL 1.1 license files (`out/site/fonts/LICENSES.txt`).
- **Honest CTAs & copy:** zero fake statistics, testimonials, or unreleased claims; download buttons link to `https://github.com/ali-amirabadi/Negar/releases`.
- **No deployment configured:** `out/site/` is built locally and verified in CI (`--verify-examples` compiles every `examples/*.md` deck).

## Commands

```bash
pnpm site:build
node scripts/build-site.mjs --verify-examples
node tests/e2e/site-e2e.ts
```
