---
"@negar/core": minor
"@negar/bidi": minor
"@negar/pptx": minor
"@negar/html": minor
"@negar/lsp": minor
---

Add Phase 3 Stage 3 features with zero new dependencies:

- **Magic Move (`transition: morph` + `morph=<id>`):** OOXML `p159:morph` inside `<mc:AlternateContent>` (verified opening cleanly in PowerPoint 16.0 with `EntryEffect=3954`) with `!!<morphId>` shape matching, offline HTML Web Animations API FLIP morph respecting `prefers-reduced-motion`, and LSP completions.
- **`::: memory`:** Native editable Stack/Heap memory diagram with indexed array cells, RTL mirroring, and glued `<p:cxnSp>` pointer connectors in PPTX plus matching offline inline SVG in HTML.
- **`::: algorithm mergesort` and `::: algorithm bfs`:** Deterministic step-by-step interactive click groups in PPTX (`<p:grpSp>` + `<p:timing>`) and layered inline SVGs in HTML (`data-anim-id` compatible with Space/Arrow and `--pdf-steps`).
