---
"@negar/core": patch
"@negar/pptx": patch
---

Emit native editable OMML (`<mc:AlternateContent>` wrapping `<p:graphicFrame>`) for inline math inside PPTX table cells, include inline table math in row height measurement, and add a linear-time Pandoc-style single-dollar guard so ordinary currency text (`$5 تا $10`) remains plain text.
