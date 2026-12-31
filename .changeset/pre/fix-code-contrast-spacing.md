---
"@negar/pptx": patch
"@negar/html": patch
"@negar/core": patch
---

Fix code syntax-highlighting contrast (`highlightDeckCode` now selects `github-dark`/`github-light` from actual `codeBackground` luminance and enforces WCAG >= 4.5:1 token fallback across PPTX, HTML, PDF, and VS Code preview), increase display-math fraction box breathing room, and use high-contrast `#C4B5FD` inline code on dark and `full-bleed` slides.
