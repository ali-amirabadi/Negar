import { describe, expect, it } from "vitest";
import {
  formatBibEntry,
  formatShortApaCitation,
  type IncludeResolver,
  parseBibtex,
  parseDeck,
} from "./index.ts";

function makeResolver(files: Record<string, string>, blocked: string[] = []): IncludeResolver {
  return {
    resolveCanonical(specifier: string): string | null {
      if (blocked.includes(specifier) || specifier.includes("..")) return null;
      return specifier.replace(/^\.\//, "");
    },
    readText(canonicalPath: string): string | null {
      return files[canonicalPath] ?? null;
    },
  };
}

const SAMPLE_BIB = `\uFEFF@comment{ignored comment}
@string{acl = "Proc. ACL"}
@article{vaswani2017,
  author = {Vaswani, Ashish and Shazeer, Noam and Parmar, Niki},
  title = {{Attention} Is All You Need},
  journal = "Advances in Neural Information Processing Systems",
  volume = {30},
  pages = {5998--6008},
  year = 2017,
}
@inproceedings{devlin2019,
  author = {Jacob Devlin and Ming-Wei Chang},
  title = {BERT: Pre-training of Deep Bidirectional Transformers},
  booktitle = acl # " 2019",
  year = {2019},
}
@book{patterson2020,
  author = {David Patterson and John Hennessy},
  title = {Computer Organization and Design},
  publisher = {Morgan Kaufmann},
  year = {2020},
}
@misc{persian2025,
  author = {علی امیرابادی},
  title = {آشنایی با کامپایلر نگار},
  howpublished = {دانشگاه صنعتی شریف},
  year = {2025},
}
`;

describe("parseBibtex", () => {
  const loc = { line: 1, column: 1, file: "refs.bib" };

  it("parses entries, nested braces, @string macros, @comment skips, LaTeX dashes, and Persian UTF-8", () => {
    const res = parseBibtex(SAMPLE_BIB, loc);
    expect(res.diagnostics).toEqual([]);
    expect(res.entries.size).toBe(4);
    expect(res.entries.get("vaswani2017")?.fields["pages"]).toBe("5998–6008");
    expect(res.entries.get("devlin2019")?.fields["booktitle"]).toBe("Proc. ACL 2019");
    expect(res.entries.get("persian2025")?.fields["author"]).toBe("علی امیرابادی");

    expect(formatShortApaCitation(res.entries.get("vaswani2017")!)).toBe("Vaswani et al., 2017");
    expect(formatShortApaCitation(res.entries.get("devlin2019")!)).toBe("Devlin & Chang, 2019");
    expect(formatShortApaCitation(res.entries.get("persian2025")!)).toBe("امیرابادی, 2025");

    expect(formatBibEntry(res.entries.get("vaswani2017")!, "ieee", 1)).toContain(
      '[1] Vaswani, Ashish, Shazeer, Noam, Parmar, Niki, "Attention Is All You Need,"',
    );
    expect(formatBibEntry(res.entries.get("patterson2020")!, "apa", 2)).toContain(
      "(2020). Computer Organization and Design. Morgan Kaufmann.",
    );
  });

  it("handles LaTeX accents, escaped symbols, duplicate warnings, and malformed entries", () => {
    const tricky = `@article{a1,
      author = {M\\"uller, J. \\& Co.},
      title = {Caf\\'e \\% \\$ \\{test\\} ~ line},
      year = {2024},
    }
    @article{a1, title = {Dup}, year = {2025}}`;
    const okRes = parseBibtex(tricky, loc);
    expect(okRes.diagnostics.some((d) => d.code === "NEG-BIB-002")).toBe(true);
    expect(okRes.entries.get("a1")?.fields["year"]).toBe("2025");

    expect(parseBibtex("@article bad {a,}", loc).diagnostics[0]?.code).toBe("NEG-BIB-001");
    expect(parseBibtex("@article{a, title = {unclosed}", loc).diagnostics[0]?.code).toBe(
      "NEG-BIB-001",
    );
    expect(parseBibtex("@article{a, title {x}}", loc).diagnostics[0]?.code).toBe("NEG-BIB-001");
    expect(parseBibtex("@article{, title = {x}}", loc).diagnostics[0]?.code).toBe("NEG-BIB-001");

    // Paren-delimited entry, unexpected char, unclosed entry, missing author/venue, LaTeX \x escape
    const parenRes = parseBibtex(
      `@string{conf = {NeurIPS}}\n@misc(m1, title = {\\textit{Note} \\{ok\\}}, booktitle = conf, year = 2023)`,
      loc,
    );
    expect(parenRes.diagnostics).toEqual([]);
    const m1 = parenRes.entries.get("m1");
    expect(m1).toBeDefined();
    if (m1) {
      expect(formatShortApaCitation(m1)).toBe("m1, 2023");
      expect(formatBibEntry(m1, "ieee", 1)).toContain("[1]");
      expect(formatBibEntry(m1, "apa", 1)).toContain("(2023).");
    }
    expect(parseBibtex("@article{a, !bad}", loc).diagnostics[0]?.code).toBe("NEG-BIB-001");
    expect(parseBibtex("@article{a, title = {ok}", loc).diagnostics[0]?.code).toBe("NEG-BIB-001");
    expect(parseBibtex('@article{a, title = "unclosed', loc).diagnostics[0]?.code).toBe(
      "NEG-BIB-001",
    );
  });
});

describe("BibTeX citations in parseDeck", () => {
  it("resolves IEEE and APA citations, links to auto-generated references slide, and skips code spans", () => {
    const resolver = makeResolver({ "refs.bib": SAMPLE_BIB });
    const md = [
      "---",
      "title: معماری پردازنده",
      "lang: fa",
      "bibliography: ./refs.bib",
      "citationStyle: ieee",
      "---",
      "",
      "## مرور",
      "در کتاب مرجع [@patterson2020] و مقالات [@vaswani2017; @devlin2019] بحث شده است.",
      "کد `[@not_a_citation]` نباید تغییر کند.",
      "",
      "---",
      "",
      "## مثال فارسی",
      "- منبع اصلی [@persian2025]",
    ].join("\n");

    const parsed = parseDeck(md, { file: "deck.md", includeResolver: resolver });
    expect(parsed.diagnostics.filter((d) => d.severity === "error")).toEqual([]);
    expect(parsed.slides).toHaveLength(3);

    const refSlide = parsed.slides[2];
    expect(refSlide?.elements[0]?.kind).toBe("heading");
    expect(refSlide?.elements[1]?.kind).toBe("list");
    if (refSlide?.elements[1]?.kind === "list") {
      expect(refSlide.elements[1].items).toHaveLength(4);
      expect(refSlide.elements[1].items[0]?.paragraph.spans[0]?.text).toContain("[1]");
      expect(refSlide.elements[1].items[0]?.paragraph.spans[0]?.text).toContain(
        "Computer Organization and Design",
      );
    }

    const pEl = parsed.slides[0]?.elements.find((e) => e.kind === "text");
    expect(pEl?.kind).toBe("text");
    if (pEl?.kind === "text") {
      const linkSpans = pEl.paragraphs.flatMap((p) => p.spans).filter((s) => s.style?.href);
      expect(linkSpans.map((s) => [s.text, s.style?.href])).toEqual([
        ["[1]", "#slide-3"],
        ["[2، 3]", "#slide-3"],
      ]);
      const codeSpans = pEl.paragraphs.flatMap((p) => p.spans).filter((s) => s.style?.code);
      expect(codeSpans[0]?.text).toBe("[@not_a_citation]");
    }

    // Reversed multi-citation keys sort ascending with Persian comma `[1، 2]`, and English keeps `[1, 2]`.
    const reversedFa = parseDeck(
      [
        "---",
        "lang: fa",
        "bibliography: ./refs.bib",
        "---",
        "اول [@patterson2020] و دوم [@wulf1995]؛ سپس [@wulf1995; @patterson2020].",
      ]
        .join("\n")
        .replaceAll("wulf1995", "vaswani2017"),
      { file: "deck.md", includeResolver: resolver },
    );
    const revEl = reversedFa.slides[0]?.elements.find((e) => e.kind === "text");
    if (revEl?.kind === "text") {
      const links = revEl.paragraphs.flatMap((p) => p.spans).filter((s) => s.style?.href);
      expect(links.map((s) => s.text)).toEqual(["[1]", "[2]", "[1، 2]"]);
    }
    const enDeck = parseDeck(
      [
        "---",
        "lang: en",
        "bibliography: ./refs.bib",
        "---",
        "First [@patterson2020] and [@vaswani2017]; both [@vaswani2017; @patterson2020].",
      ].join("\n"),
      { file: "deck.md", includeResolver: resolver },
    );
    const enEl = enDeck.slides[0]?.elements.find((e) => e.kind === "text");
    if (enEl?.kind === "text") {
      const links = enEl.paragraphs.flatMap((p) => p.spans).filter((s) => s.style?.href);
      expect(links.map((s) => s.text)).toEqual(["[1]", "[2]", "[1, 2]"]);
    }

    // APA mode
    const apa = parseDeck(md.replace("citationStyle: ieee", "citationStyle: apa"), {
      file: "deck.md",
      includeResolver: resolver,
    });
    const apaP = apa.slides[0]?.elements.find((e) => e.kind === "text");
    if (apaP?.kind === "text") {
      const hrefText = apaP.paragraphs.flatMap((p) => p.spans).find((s) => s.style?.href)?.text;
      expect(hrefText).toBe("(Patterson & Hennessy, 2020)");
    }
  });

  it("blocks path traversal, reports missing file/resolver/key, and rejects bad citationStyle", () => {
    const resolver = makeResolver({ "refs.bib": SAMPLE_BIB }, ["escape.bib"]);
    const traverse = parseDeck("---\nbibliography: ../secret.bib\n---\n\nText", {
      file: "deck.md",
      includeResolver: resolver,
    });
    expect(traverse.diagnostics.some((d) => d.code === "NEG-ASSET-001")).toBe(true);

    const symlink = parseDeck("---\nbibliography: escape.bib\n---\n\nText", {
      file: "deck.md",
      includeResolver: resolver,
    });
    expect(symlink.diagnostics.some((d) => d.code === "NEG-ASSET-001")).toBe(true);

    const missingKey = parseDeck("---\nbibliography: ./refs.bib\n---\n\nRef [@ghost2099]", {
      file: "deck.md",
      includeResolver: resolver,
    });
    expect(missingKey.diagnostics.some((d) => d.code === "NEG-BIB-001")).toBe(true);

    const noBib = parseDeck("Ref [@patterson2020]", { file: "deck.md" });
    expect(noBib.diagnostics.some((d) => d.code === "NEG-BIB-001")).toBe(true);

    const badStyle = parseDeck("---\ncitationStyle: chicago\n---\n\nText", { file: "deck.md" });
    expect(badStyle.diagnostics.some((d) => d.code === "NEG-PARSE-002")).toBe(true);

    const noResolver = parseDeck("---\nbibliography: ./refs.bib\n---\n\nText", { file: "deck.md" });
    expect(noResolver.diagnostics.some((d) => d.code === "NEG-BIB-001")).toBe(true);

    const missingFile = parseDeck("---\nbibliography: ./missing.bib\n---\n\nText", {
      file: "deck.md",
      includeResolver: resolver,
    });
    expect(missingFile.diagnostics.some((d) => d.code === "NEG-BIB-001")).toBe(true);

    const nonCiteBracket = parseDeck(
      "---\nbibliography: ./refs.bib\n---\n\nNot [@a b] citation and [unclosed [@patterson2020]",
      { file: "deck.md", includeResolver: resolver },
    );
    expect(nonCiteBracket.diagnostics.filter((d) => d.severity === "error")).toEqual([]);
  });
});
