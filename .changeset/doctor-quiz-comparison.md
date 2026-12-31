---
"@negar/core": patch
---

Fix false `NEG-DOCTOR-001` crowding warnings on `::: quiz` slides by counting generated quiz sub-elements as one logical component, and fix false `NEG-DOCTOR-004` vertical reading-order warnings across multi-column `comparison` zones while still checking cross-column RTL/LTR ordering and intra-column / `title -> body` ordering.
