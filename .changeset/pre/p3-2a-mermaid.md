---
"@negar/core": minor
"@negar/bidi": minor
"@negar/pptx": minor
"@negar/html": minor
"@negar/lsp": minor
---

Accept ADR-0005 and add modular DOM-free Mermaid v13 (`flowchart` and `sequenceDiagram` only; `stateDiagram` deferred) via `::: mermaid`, `::: diagram`, and fenced ` ```mermaid ` blocks. PPTX exports native editable shapes with glued `<p:cxnSp>` connectors (`<a:stCxn>`/`<a:endCxn>`), exact 90-degree bent-connector flip mapping, 8-site ellipse anchoring, and word-wrap-safe diamond text sizing; HTML/PDF exports matching offline inline SVG. Unsupported diagram types and syntax errors emit `NEG-MERMAID-001` with `file:line:column`.
