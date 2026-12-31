import { describe, expect, it } from "vitest";
import { parseDeck } from "./index.ts";

describe("P3-1c core parser: ::: quiz directive", () => {
  it("parses Persian quiz options, label prefix answer, explanation, and click/with reveal steps", () => {
    const res = parseDeck(
      [
        "## سؤال مفهومی",
        "",
        "::: quiz",
        "question: چرا ارسال مستقیم توقف load-use را صفر نمی‌کند؟",
        "- الف) چون داده پس از MEM آماده می‌شود",
        "- ب) چون PC دو بار جمع می‌شود",
        "- ج) چون ALU فقط ضرب دارد",
        "answer: الف",
        "explanation: مقدار lw در پایان MEM آماده می‌شود و یک حباب لازم است.",
        ":::",
      ].join("\n"),
      { file: "quiz.md" },
    );
    expect(res.diagnostics.filter((d) => d.severity === "error")).toHaveLength(0);
    const slide = res.slides[0];
    expect(slide?.layout).toBe("quiz");
    expect(slide?.quiz?.answerIndex).toBe(0);
    expect(slide?.quiz?.options).toHaveLength(3);
    expect(slide?.quiz?.explanation).toContain("MEM");
    expect(slide?.animations.filter((a) => a.trigger === "click")).toHaveLength(1);
    expect(slide?.animations.filter((a) => a.trigger === "with")).toHaveLength(2);
  });

  it("supports 1-based Persian/ASCII numeric answers and reports NEG-QUIZ-001 on invalid blocks", () => {
    const numOk = parseDeck("::: quiz\nquestion: Q?\n- One\n- Two\nanswer: ۲\n:::", {
      file: "num.md",
    });
    expect(numOk.slides[0]?.quiz?.answerIndex).toBe(1);

    const noQ = parseDeck("::: quiz\n- A\n- B\nanswer: 1\n:::", { file: "noq.md" });
    expect(noQ.diagnostics[0]?.code).toBe("NEG-QUIZ-001");

    const oneOpt = parseDeck("::: quiz\nquestion: Q?\n- Only one\nanswer: 1\n:::", {
      file: "one.md",
    });
    expect(oneOpt.diagnostics[0]?.code).toBe("NEG-QUIZ-001");

    const noAns = parseDeck("::: quiz\nquestion: Q?\n- A\n- B\n:::", { file: "noans.md" });
    expect(noAns.diagnostics[0]?.code).toBe("NEG-QUIZ-001");

    const badAns = parseDeck("::: quiz\nquestion: Q?\n- A) x\n- B) y\nanswer: Z\n:::", {
      file: "badans.md",
    });
    expect(badAns.diagnostics[0]?.code).toBe("NEG-QUIZ-001");
  });
});
