import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { runDoctor } from "./index.ts";

describe("CLI negar doctor", () => {
  it("reports findings with file:line and estimated time, and errors on missing input", () => {
    const missing = runDoctor("Z:/does/not/exist.md");
    expect(missing.ok).toBe(false);
    expect(missing.diagnostics[0]?.code).toBe("NEG-CLI-001");

    const dir = mkdtempSync(join(tmpdir(), "negar-doctor-"));
    try {
      const mdPath = join(dir, "slides.md");
      writeFileSync(
        mdPath,
        `---
lang: fa
---

## عنوان

![عکس](./photo.png)
`,
        "utf8",
      );
      const report = runDoctor(mdPath);
      expect(report.ok).toBe(true);
      expect(
        report.diagnostics.some(
          (d) => d.code === "NEG-DOCTOR-003" && d.location.file === "slides.md",
        ),
      ).toBe(true);
      expect(report.estimatedMinutes).toBeGreaterThanOrEqual(1);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
