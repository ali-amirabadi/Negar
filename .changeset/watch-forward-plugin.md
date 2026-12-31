---
"@negar/cli": patch
---

Forward `--plugin` (via shared `buildOptionsFromCliFlags`) in `negar watch` during both initial builds and file-save rebuilds, matching `negar build`.
