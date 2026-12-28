import { parseDeck } from "@negar/core";
import { describe, expect, it } from "vitest";
import {
  applyBidiToDeck,
  expandTemplateVars,
  formatJalaliDate,
  gregorianToJalali,
  normalizeGuillemets,
  resolveDeckDate,
} from "./index.ts";

describe("P2-2 typography, Jalali dates, and template variables", () => {
  it("converts Gregorian dates to Jalali deterministically across Nowruz and leap years", () => {
    expect(gregorianToJalali(2026, 12, 28)).toEqual({ year: 1405, month: 10, day: 7 });
    expect(gregorianToJalali(2026, 3, 20)).toEqual({ year: 1404, month: 12, day: 29 });
    expect(gregorianToJalali(2026, 3, 21)).toEqual({ year: 1405, month: 1, day: 1 });
    expect(gregorianToJalali(2025, 3, 20)).toEqual({ year: 1403, month: 12, day: 30 });
    expect(gregorianToJalali(2025, 3, 21)).toEqual({ year: 1404, month: 1, day: 1 });
    expect(gregorianToJalali(1500, 1, 1)).toEqual({ year: 878, month: 10, day: 12 });

    const sample = new Date(2026, 11, 28);
    expect(formatJalaliDate(sample, "fa", "persian")).toBe("۷ دی ۱۴۰۵");
    expect(formatJalaliDate(sample, "fa", "latin")).toBe("7 دی 1405");
    expect(formatJalaliDate(sample, "en", "latin")).toBe("1405/10/07");
    expect(formatJalaliDate(sample, "en", "persian")).toBe("۱۴۰۵/۱۰/۰۷");

    expect(resolveDeckDate(undefined, "fa", "persian", sample)).toBeUndefined();
    expect(resolveDeckDate("jalali", "fa", "persian", sample)).toBe("۷ دی ۱۴۰۵");
    expect(resolveDeckDate("jalali:2026-03-21", "fa", "persian")).toBe("۱ فروردین ۱۴۰۵");
    expect(resolveDeckDate("jalali:bad-date", "fa", "persian")).toBe("jalali:bad-date");
    expect(resolveDeckDate("jalali:2026-02-30", "fa", "persian")).toBe("jalali:2026-02-30");
    expect(resolveDeckDate("2026-12-28", "fa", "persian")).toBe("2026-12-28");
  });

  it("normalizes ASCII guillemets to Persian «» while protecting URLs and edge cases", () => {
    expect(normalizeGuillemets("مفهوم <<تقسیم و حل>> و << ادغام >> مهم است.")).toBe(
      "مفهوم «تقسیم و حل» و «ادغام» مهم است.",
    );
    expect(normalizeGuillemets("بدون جفت << فقط متن")).toBe("بدون جفت << فقط متن");
    expect(normalizeGuillemets("خالی <<>> و <<   >> دست‌نخورده")).toBe(
      "خالی <<>> و <<   >> دست‌نخورده",
    );
    expect(normalizeGuillemets("لینک https://example.com/a<<b>> و http://test.ir/x<<y>>")).toBe(
      "لینک https://example.com/a<<b>> و http://test.ir/x<<y>>",
    );
    expect(normalizeGuillemets("متن بدون گیومه")).toBe("متن بدون گیومه");
    expect(normalizeGuillemets("تو در تو << الف <<ب>> >>")).toBe("تو در تو << الف «ب» >>");
  });

  it("expands known template variables and leaves unknown tokens and URLs verbatim", () => {
    const vars = {
      title: "مرتب‌سازی",
      subtitle: "جلسه اول",
      author: "علی",
      date: "۷ دی ۱۴۰۵",
      slide: 2,
      total: 5,
    };
    expect(
      expandTemplateVars(
        "{{title}} - {{subtitle}} | {{author}} | {{date}} | {{slide}}/{{total}} | {{unknown}}",
        vars,
      ),
    ).toBe("مرتب‌سازی - جلسه اول | علی | ۷ دی ۱۴۰۵ | 2/5 | {{unknown}}");
    expect(expandTemplateVars("https://example.com/{{author}} {{author}}", vars)).toBe(
      "https://example.com/{{author}} علی",
    );
    expect(expandTemplateVars("متن ساده", vars)).toBe("متن ساده");
    expect(expandTemplateVars("{{author}} {{subtitle}}", { slide: 1, total: 1 })).toBe(
      "{{author}} {{subtitle}}",
    );
  });

  it("applies guillemets, Jalali date, and variables in IR only without altering code, math, or LTR", () => {
    const md = `---
title: <<الگوریتم>> كلاس
subtitle: بخش {{unused}}
author: علي
date: jalali:2026-12-28
lang: fa
digits: persian
---

## اسلاید {{slide}} از {{total}}

متن <<مهم>> توسط {{author}} در {{date}} با \`<<code_var>>\` و $x + 1$

- مورد با {{title}} و [مستند](https://example.com/a%3C%3Cb%3E%3E) و [متغیر](https://example.com/{{author}})

::: columns 50/50
ستون راست <<الف>>
+++
ستون چپ {{slide}}/{{total}}
:::

---

## بخش انگلیسی {dir=ltr}

Stream << x >> {{slide}}
`;
    const parsed = parseDeck(md, { file: "p2-2.md" });
    const deck = applyBidiToDeck(parsed, { now: new Date(2026, 11, 28) });

    expect(deck.metadata.title).toBe("«الگوریتم» کلاس");
    expect(deck.metadata.author).toBe("علی");
    expect(deck.metadata.date).toBe("۷ دی ۱۴۰۵");

    const s1 = deck.slides[0];
    expect(s1).toBeDefined();
    const s1Text = JSON.stringify(s1?.elements);
    expect(s1Text).toContain("اسلاید ۱ از ۲");
    expect(s1Text).toContain("«مهم»");
    expect(s1Text).toContain("علی");
    expect(s1Text).toContain("۷ دی ۱۴۰۵");
    expect(s1Text).toContain("<<code_var>>");
    expect(s1Text).toContain("https://example.com/{{author}}");
    expect(s1Text).toContain("https://example.com/a%3C%3Cb%3E%3E");
    expect(JSON.stringify(s1?.columnElements)).toContain("«الف»");
    expect(JSON.stringify(s1?.columnElements)).toContain("۱/۲");

    // Explicit LTR slide keeps ASCII << x >> untouched while expanding {{slide}}.
    const s2 = deck.slides[1];
    const s2Text = JSON.stringify(s2?.elements);
    expect(s2Text).toContain("<< x >>");
    expect(s2Text).toContain("2");

    // Original parsed AST stays unmutated (IR-only rule).
    expect(parsed.metadata.title).toBe("<<الگوریتم>> كلاس");
    expect(parsed.metadata.date).toBe("jalali:2026-12-28");
  });
});
