# Negar Slide Design Rules

1. **One idea per slide**: target `<= 6` content elements, `<= 6` bullets, and `<= 90` words. Split dense content with `---`.
2. **Use Persian half-space (ZWNJ)** properly (`می\u200cکنیم`, `داده\u200cها`, `مرتب\u200cسازی`). Run `negar lint --fix` if Arabic Yeh (`ي`) or Kaf (`ك`) sneaks into prose.
3. **Keep click timelines meaningful**: use `{anim=fade click}` on sequential bullets and reasoning steps rather than decorating every line.
4. **Always write descriptive alt text**: never leave `![]` empty or write generic labels like `تصویر` or `image`.
5. **Respect WCAG AA contrast (`>= 4.5:1`)**: avoid pale text overrides on `#FAF7F2` paper backgrounds. On light surfaces, use `#B45309` for saffron-toned text instead of `#F5A524`.
6. **Check RTL/LTR flow**: keep Persian prose `rtl` and code/formulas `ltr`; Negar mirrors `comparison`, `timeline`, `toc`, and `memory` layouts automatically.
7. **Target ~1–3 minutes per slide**: move extra prose to `::: notes` and check pacing with `negar doctor`.
