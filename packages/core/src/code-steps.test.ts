import { describe, expect, it } from "vitest";
import { parseDeck } from "./index.ts";

describe("P3-1a core parser: code steps and callouts", () => {
  it("parses valid steps and callouts and records click/with animation order", () => {
    const ok = parseDeck(
      [
        '```java {steps="1|2-3|4" callout="1: محاسبه نقطه میانی|4: هزینه ادغام O(n)"}',
        "int mid = (lo + hi) / 2;",
        "sort(a, lo, mid);",
        "sort(a, mid + 1, hi);",
        "merge(a, lo, mid, hi);",
        "```",
      ].join("\n"),
      { file: "steps.md" },
    );
    expect(ok.diagnostics.filter((d) => d.severity === "error")).toHaveLength(0);
    const codeEl = ok.slides[0]?.elements.find((e) => e.kind === "code");
    expect(codeEl?.kind).toBe("code");
    if (codeEl?.kind !== "code") return;
    expect(codeEl.steps).toEqual([[1], [2, 3], [4]]);
    expect(codeEl.callouts).toHaveLength(2);
    expect(codeEl.callouts?.[0]?.stepIndex).toBe(0);
    expect(codeEl.callouts?.[1]?.stepIndex).toBe(2);
    const anims = ok.slides[0]?.animations ?? [];
    expect(anims.filter((s) => s.trigger === "click")).toHaveLength(3);
    expect(anims.filter((s) => s.trigger === "with")).toHaveLength(2);
  });

  it("emits NEG-CODE-001 for invalid/out-of-range steps & callouts and warns on non-code blocks", () => {
    const bad = parseDeck(
      [
        '# عنوان {steps="1" callout="1: متن"}',
        "",
        '```js {steps="1|9" callout="bad|7: متن"}',
        "const x = 1;",
        "```",
        "",
        '```js {steps="1|" callout="1: "}',
        "const a = 1;",
        "```",
        "",
        '```js {steps="abc"}',
        "const b = 2;",
        "```",
        "",
        '```js {callout="0: صفر"}',
        "const c = 3;",
        "```",
        "",
        '```js {callout="1: توضیح مستقل"}',
        "const y = 4;",
        "```",
      ].join("\n"),
      { file: "edges.md" },
    );
    expect(bad.diagnostics.some((d) => d.code === "NEG-PARSE-005")).toBe(true);
    expect(bad.diagnostics.filter((d) => d.code === "NEG-CODE-001").length).toBeGreaterThanOrEqual(
      6,
    );
    const clicks = (bad.slides[0]?.animations ?? []).filter((a) => a.trigger === "click");
    expect(clicks.length).toBeGreaterThanOrEqual(1);
  });
});
