# @negar/pptx

## 0.1.0

### Minor Changes

- 7bad4d0: Implement P1-7 entrance animations and slide transitions in `@negar/pptx` (`appear`, `fade`, directional `fade-*` mapped to Float In `presetID="42"`, `fly`, paragraph-by-paragraph bullet builds via `<p:pRg>` + `<p:bldP build="p"/>`, outer `<p:grpSp>` code+comment group animation without `<p:bldP>` on groups, `click`/`with`/`after` beat sequencing with `delayMs`/`durationMs`, and stricter validator checks). Also add optional `delay=` attribute support in `@negar/core`.
- 3fab4ff: Add browser-safe `@negar/pptx` package (P1-6): direct OOXML writer (`fflate`), Shiki highlighting, explicit `Courier New` code font (`hmtx`-verified `0.6001` for ASCII and all 31 Persian glyphs), `<p:grpSp>`-grouped Method 3 inline Persian comments, 4-column tab expansion, RTL `marR` bullets, tables, PNG/JPEG media, speaker notes, and hardened cross-platform OOXML validator.

### Patch Changes

- Updated dependencies [0fcd165]
- Updated dependencies [524f880]
- Updated dependencies [a450382]
- Updated dependencies [adca75d]
- Updated dependencies [99b14a0]
- Updated dependencies [7bad4d0]
  - @negar/bidi@0.1.0
  - @negar/core@0.1.0
