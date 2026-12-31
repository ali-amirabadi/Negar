import { describe, expect, it } from "vitest";
import {
  checkThemeContrast,
  computeContrastRatio,
  DEFAULT_SLIDE_SIZES,
  isThemeFilePath,
  parseCustomTheme,
  type ThemeTokens,
} from "./theme.ts";

const BASE_LIGHT: ThemeTokens = {
  id: "negar-light",
  name: "Negar Light",
  mode: "light",
  slideSize: DEFAULT_SLIDE_SIZES["16:9"],
  colors: {
    background: "#FAF7F2",
    surface: "#FFFFFF",
    surfaceAlt: "#F1ECE4",
    ink: "#1E1B4B",
    inkMuted: "#5B587A",
    primary: "#6D4AFF",
    secondary: "#14B8A6",
    accent: "#F5A524",
    border: "#DDD6CC",
    codeBackground: "#1E1B4B",
    codeBorder: "#312E81",
    codeInk: "#F8FAFC",
    tableHeaderBg: "#1E1B4B",
    tableHeaderInk: "#FFFFFF",
    tableStripeBg: "#F4F0E9",
    error: "#DC2626",
    warning: "#B45309",
  },
  typography: {
    persianFont: "Vazirmatn",
    latinFont: "Sora",
    codeFont: "Courier New",
    codeFontAdvanceRatio: 0.6001,
    titleSizePt: 38,
    subtitleSizePt: 20,
    headingSizePt: 26,
    bodySizePt: 18,
    codeSizePt: 14,
    tableSizePt: 14,
    captionSizePt: 12,
    lineHeight: 1.4,
    codeLineHeight: 1.45,
  },
  codePalette: {
    background: "#1E1B4B",
    foreground: "#F8FAFC",
    comment: "#94A3B8",
    keyword: "#C084FC",
    string: "#5EEAD4",
    number: "#FCD34D",
    type: "#93C5FD",
    function: "#38BDF8",
    operator: "#F472B6",
    punctuation: "#CBD5E1",
  },
  spacing: {
    marginTopIn: 0.6,
    marginRightIn: 0.7,
    marginBottomIn: 0.6,
    marginLeftIn: 0.7,
    gapIn: 0.25,
    boxPaddingIn: 0.25,
    bulletIndentIn: 0.35,
    cornerRadiusIn: 0.08,
  },
  rtlMirror: true,
};

const BUILTINS = { "negar-light": BASE_LIGHT };

describe("custom data-only theme helpers (@negar/core)", () => {
  it("computes WCAG contrast ratios and detects relative theme file paths", () => {
    expect(computeContrastRatio("#000000", "#FFFFFF")).toBeCloseTo(21, 1);
    expect(computeContrastRatio("#FAF7F2", "#1E1B4B")).toBeGreaterThan(14);
    expect(checkThemeContrast(BASE_LIGHT)).toEqual([]);

    expect(isThemeFilePath("./uni.yaml")).toBe(true);
    expect(isThemeFilePath("../evil.json")).toBe(true);
    expect(isThemeFilePath("theme.yml")).toBe(true);
    expect(isThemeFilePath("dir/custom")).toBe(true);
    expect(isThemeFilePath("negar-light")).toBe(false);
  });

  it("parses valid YAML and JSON custom themes extending a built-in theme and audits contrast", () => {
    const yamlRes = parseCustomTheme(
      `extends: negar-light\nid: uni-teal\nname: Uni Teal\ncolors:\n  primary: "#0F766E"\n`,
      "yaml",
      BUILTINS,
    );
    expect(yamlRes.theme?.colors.primary).toBe("#0F766E");
    expect(yamlRes.diagnostics).toEqual([]);

    const jsonRes = parseCustomTheme(
      JSON.stringify({
        extends: "negar-light",
        id: "low-c",
        colors: { ink: "#F1F5F9", inkMuted: "#E2E8F0", background: "#FAF7F2" },
      }),
      "json",
      BUILTINS,
    );
    expect(jsonRes.theme?.id).toBe("low-c");
    expect(
      jsonRes.diagnostics.some((d) => d.code === "NEG-THEME-003" && d.severity === "error"),
    ).toBe(true);
    expect(
      jsonRes.diagnostics.some((d) => d.code === "NEG-THEME-003" && d.severity === "warning"),
    ).toBe(true);

    // Full standalone theme without extends
    const full = parseCustomTheme(JSON.stringify(BASE_LIGHT), "json", BUILTINS);
    expect(full.theme?.id).toBe("negar-light");
  });

  it("rejects bad JSON/YAML, non-objects, prototype keys, unknown extends, and invalid schemas", () => {
    expect(parseCustomTheme("{bad", "json", BUILTINS).diagnostics[0]?.code).toBe("NEG-THEME-001");
    expect(parseCustomTheme("colors: [bad", "yaml", BUILTINS).diagnostics[0]?.code).toBe(
      "NEG-THEME-001",
    );
    expect(parseCustomTheme("[]", "json", BUILTINS).diagnostics[0]?.code).toBe("NEG-THEME-001");
    expect(parseCustomTheme('{"__proto__":{"a":1}}', "json", BUILTINS).diagnostics[0]?.code).toBe(
      "NEG-THEME-001",
    );
    expect(
      parseCustomTheme('{"extends":"nope","id":"x"}', "json", BUILTINS).diagnostics[0]?.code,
    ).toBe("NEG-THEME-001");
    expect(
      parseCustomTheme('extends: negar-light\nid: BAD\ncolors: "oops"\n', "yaml", BUILTINS)
        .diagnostics.length,
    ).toBeGreaterThanOrEqual(2);
  });
});
