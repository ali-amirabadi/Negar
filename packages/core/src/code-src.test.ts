import { describe, expect, it } from "vitest";
import { parseDeck } from "./index.ts";

describe("P3-1b core parser: sandboxed code from file ({src=... lines=...})", () => {
  const files = new Map<string, string>([["algo.cpp", "line1\nline2\nline3\nline4\nline5"]]);
  const resolver = {
    resolveCanonical(spec: string): string | null {
      if (spec.includes("escape")) return null;
      return spec.replace(/^\.\//, "");
    },
    readText(canonical: string): string | null {
      return files.get(canonical) ?? null;
    },
  };

  it("loads an exact 1-based line range from src= and warns if inline body is overridden", () => {
    const res = parseDeck('```cpp {src="./algo.cpp" lines=2-4}\nignored body\n```', {
      file: "deck.md",
      includeResolver: resolver,
    });
    expect(res.diagnostics.some((d) => d.code === "NEG-CODE-002")).toBe(true);
    expect(res.diagnostics.filter((d) => d.severity === "error")).toHaveLength(0);
    const code = res.slides[0]?.elements[0];
    expect(code?.kind).toBe("code");
    if (code?.kind === "code") {
      expect(code.code).toBe("line2\nline3\nline4");
    }
  });

  it("loads full file when lines= omitted and rejects traversal, symlink escape, missing file, and invalid ranges", () => {
    const full = parseDeck('```cpp {src="./algo.cpp"}\n```', {
      file: "deck.md",
      includeResolver: resolver,
    });
    const fullCode = full.slides[0]?.elements[0];
    if (fullCode?.kind === "code") {
      expect(fullCode.code).toContain("line5");
    }

    const badTraversal = parseDeck('```cpp {src="../secret.cpp"}\n```', {
      file: "deck.md",
      includeResolver: resolver,
    });
    expect(badTraversal.diagnostics[0]?.code).toBe("NEG-ASSET-001");

    const badSymlink = parseDeck('```cpp {src="./escape.cpp"}\n```', {
      file: "deck.md",
      includeResolver: resolver,
    });
    expect(badSymlink.diagnostics[0]?.code).toBe("NEG-ASSET-001");

    const missing = parseDeck('```cpp {src="./missing.cpp"}\n```', {
      file: "deck.md",
      includeResolver: resolver,
    });
    expect(missing.diagnostics[0]?.code).toBe("NEG-CODE-001");

    const outOfBounds = parseDeck('```cpp {src="./algo.cpp" lines=2-99}\n```', {
      file: "deck.md",
      includeResolver: resolver,
    });
    expect(outOfBounds.diagnostics[0]?.code).toBe("NEG-CODE-001");

    const badRange = parseDeck('```cpp {src="./algo.cpp" lines=5-2}\n```', {
      file: "deck.md",
      includeResolver: resolver,
    });
    expect(badRange.diagnostics[0]?.code).toBe("NEG-CODE-001");

    const badSyntax = parseDeck('```cpp {src="" lines=abc}\n```', {
      file: "deck.md",
      includeResolver: resolver,
    });
    expect(badSyntax.diagnostics.filter((d) => d.code === "NEG-CODE-001").length).toBe(2);

    const noResolver = parseDeck('```cpp {src="./algo.cpp"}\n```', { file: "deck.md" });
    expect(noResolver.diagnostics[0]?.code).toBe("NEG-CODE-001");

    const linesOnly = parseDeck("```cpp {lines=1-2}\nint a;\nint b;\n```", { file: "deck.md" });
    expect(linesOnly.diagnostics[0]?.code).toBe("NEG-CODE-001");
  });
});
