---
"@negar/bidi": patch
---

Attach leading Latin token prefixes (`--plugin`, `-v`, `-O2`, `./path`, `../path`, `/usr/bin`, `~/dir`, `.env`) in `segmentBidiRuns` when not glued to a preceding Persian letter/digit, fixing reversed tokens in PPTX, HTML, and PDF while preserving normal Persian hyphens and spaced dashes.
