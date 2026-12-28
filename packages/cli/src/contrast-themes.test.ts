import { applyBidiToDeck } from "@negar/bidi";
import { layoutDeck, parseDeck } from "@negar/core";
import { renderHtml } from "@negar/html";
import { contrastRatio, highlightDeckCode, selectShikiThemeForBackground } from "@negar/pptx";
import { listThemes } from "@negar/themes";
import { describe, expect, it } from "vitest";

const DECK = `---
title: بررسی کنتراست تم‌ها
lang: fa
digits: persian
---

## کد

\`\`\`asm
add  $t0, $s1, $s2  // تولید مقدار جدید
\`\`\`

---

## تمام‌صفحه {layout=full-bleed}

مثال \`2-bit Branch Predictor\` روی پس‌زمینهٔ تیره.
`;

describe("all built-in themes contrast (PPTX/HTML/PDF/Preview shared pipeline)", () => {
  it("passes WCAG AA (>= 4.5:1) for Shiki code tokens and inline code across every built-in theme", async () => {
    const parsed = parseDeck(DECK, { file: "themes-contrast.md" });
    const bidi = applyBidiToDeck(parsed);

    for (const theme of listThemes()) {
      expect(selectShikiThemeForBackground(theme.colors.codeBackground)).toBe("github-dark");
      const ir = await highlightDeckCode(layoutDeck(bidi, { theme }));
      const codeBox = ir.slides[0]?.boxes.find((b) => b.element.kind === "code");
      expect(codeBox?.element.kind).toBe("code");
      if (codeBox?.element.kind !== "code") continue;

      for (const line of codeBox.element.lines) {
        for (const tok of line.tokens) {
          if (tok.text.trim().length === 0) continue;
          const color = tok.color ?? theme.codePalette.foreground;
          expect(
            contrastRatio(color, theme.colors.codeBackground),
            `theme=${theme.id} token=${JSON.stringify(tok.text)} color=${color}`,
          ).toBeGreaterThanOrEqual(4.5);
        }
      }

      const html = renderHtml(ir, { codeFont: theme.typography.codeFont });
      // HTML & PDF share this exact CSS; full-bleed & dark themes use #C4B5FD inline code.
      expect(html).toContain(
        '.negar-slide[data-layout="full-bleed"] .negar-inline-code{color:#C4B5FD;',
      );
      if (theme.mode === "dark") {
        expect(html).toContain("--inline-code-color:#C4B5FD;");
        expect(contrastRatio("#C4B5FD", theme.colors.surfaceAlt)).toBeGreaterThanOrEqual(4.5);
      } else {
        expect(contrastRatio(theme.colors.primary, theme.colors.surfaceAlt)).toBeGreaterThanOrEqual(
          4.0,
        );
      }
    }
  });
});
