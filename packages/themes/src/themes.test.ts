import { validateTheme } from "@negar/core";
import { describe, expect, it } from "vitest";
import { DEFAULT_THEME_ID, darkTheme, getTheme, lightTheme, listThemes, themes } from "./index.ts";

function relativeLuminance(hex: string): number {
  const clean = hex.slice(1, 7);
  const channels = [0, 2, 4].map((offset) => {
    const raw = Number.parseInt(clean.slice(offset, offset + 2), 16) / 255;
    return raw <= 0.03928 ? raw / 12.92 : ((raw + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * (channels[0] ?? 0) + 0.7152 * (channels[1] ?? 0) + 0.0722 * (channels[2] ?? 0);
}

function contrastRatio(fgHex: string, bgHex: string): number {
  const l1 = relativeLuminance(fgHex);
  const l2 = relativeLuminance(bgHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

describe("@negar/themes", () => {
  it("validates built-in light and dark themes against ThemeSchema", () => {
    for (const theme of listThemes()) {
      const check = validateTheme(theme);
      expect(check.ok).toBe(true);
    }
    expect(Object.keys(themes)).toEqual(["negar-light", "negar-dark"]);
    expect(DEFAULT_THEME_ID).toBe("negar-light");
  });

  it("looks up themes safely without prototype pollution", () => {
    expect(getTheme("negar-light")).toBe(lightTheme);
    expect(getTheme("negar-dark")).toBe(darkTheme);
    expect(getTheme("unknown-theme")).toBeUndefined();
    expect(getTheme("toString")).toBeUndefined();
  });

  it("matches BRAND.md palette, fonts, and accessible contrast for body/code text", () => {
    expect(lightTheme.colors.background).toBe("#FAF7F2");
    expect(lightTheme.colors.ink).toBe("#1E1B4B");
    expect(lightTheme.colors.primary).toBe("#6D4AFF");
    expect(lightTheme.colors.secondary).toBe("#14B8A6");
    expect(lightTheme.colors.accent).toBe("#F5A524");
    expect(darkTheme.colors.background).toBe("#0F0E1A");
    expect(darkTheme.colors.surface).toBe("#1E1B4B");

    for (const theme of listThemes()) {
      expect(theme.typography.persianFont).toBe("Vazirmatn");
      expect(theme.typography.latinFont).toBe("Sora");
      expect(theme.typography.codeFont).toBe("Courier New");
      expect(theme.typography.codeFontAdvanceRatio).toBe(0.6001);
      expect(theme.rtlMirror).toBe(true);
      // WCAG AA >= 4.5:1 for primary/muted text and code foreground.
      expect(contrastRatio(theme.colors.ink, theme.colors.background)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(theme.colors.inkMuted, theme.colors.background)).toBeGreaterThanOrEqual(
        4.5,
      );
      expect(
        contrastRatio(theme.colors.codeInk, theme.colors.codeBackground),
      ).toBeGreaterThanOrEqual(4.5);
    }

    // Light theme must not use Turquoise or Saffron as body or muted text.
    expect(lightTheme.colors.ink).not.toBe("#14B8A6");
    expect(lightTheme.colors.ink).not.toBe("#F5A524");
    expect(lightTheme.colors.inkMuted).not.toBe("#14B8A6");
    expect(lightTheme.colors.inkMuted).not.toBe("#F5A524");
  });
});
