import { describe, expect, it } from "vitest";
import { buildDesignTokensCss, NEGAR_UI_TOKENS } from "./design-tokens.ts";

function relLum(hex: string): number {
  const clean = hex.replace(/^#/, "");
  const r = Number.parseInt(clean.slice(0, 2), 16) / 255;
  const g = Number.parseInt(clean.slice(2, 4), 16) / 255;
  const b = Number.parseInt(clean.slice(4, 6), 16) / 255;
  const toLin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * toLin(r) + 0.7152 * toLin(g) + 0.0722 * toLin(b);
}

function contrastRatio(a: string, b: string): number {
  const l1 = relLum(a);
  const l2 = relLum(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

describe("Negar UI design tokens", () => {
  it("enforces WCAG AA (>= 4.5:1) contrast on all text token pairs and emits reduced-motion CSS", () => {
    const c = NEGAR_UI_TOKENS.colors;
    expect(contrastRatio(c.ink, c.paper)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(c.mutedLight, c.paper)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(c.violet, c.paper)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio("#FFFFFF", c.violet)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(c.saffronTextLight, c.surfaceLight)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(c.night, c.saffron)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(c.textDark, c.night)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(c.textDark, c.panelDark)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(c.mutedDark, c.panelDark)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(c.saffronTextDark, c.panelDark)).toBeGreaterThanOrEqual(4.5);

    const css = buildDesignTokensCss();
    expect(css).toContain("--negar-violet:#6D4AFF");
    expect(css).toContain('[data-theme="dark"]');
    expect(css).toContain("prefers-reduced-motion:reduce");
  });
});
