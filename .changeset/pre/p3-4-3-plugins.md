---
"@negar/core": minor
"@negar/cli": minor
---

Add the explicit opt-in Plugin API (`P3-4.3`, `ADR-0004`): browser-safe `NegarPlugin` contract and IR validation in `@negar/core`, frontmatter `plugins:` blocking (`NEG-PLUGIN-001`), CLI `--plugin <path>` loader with sandboxed `readDeckFile`, and sample `examples/plugins/badge-plugin.mjs`. VS Code plugin activation is deferred to Phase 4 (unused `negar.trustedPlugins` removed for `v1.0`).
