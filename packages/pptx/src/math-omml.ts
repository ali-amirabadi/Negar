import { stripIsolates } from "@negar/bidi";
import { XMLParser } from "fast-xml-parser";
import temml from "temml";
import { escapeXml, ptToHundredths, solidFillXml } from "./xml.ts";

export interface MathOmmlOptions {
  readonly display: boolean;
  readonly sizePt: number;
  readonly color: string;
  readonly persianFont: string;
  readonly latinFont: string;
  readonly mathFont?: string;
}

export type MathOmmlResult =
  | { readonly ok: true; readonly ommlXml: string; readonly mathml: string }
  | { readonly ok: false; readonly reason: string };

type OrderedNode = Record<string, unknown>;

const mathmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  parseAttributeValue: false,
  parseTagValue: false,
  preserveOrder: true,
  trimValues: false,
  processEntities: true,
});

const PERSIAN_SCRIPT_RE = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
const NARY_OPS = new Set(["∑", "∏", "∐", "∫", "∬", "∭", "∮", "⋃", "⋂"]);
const ACCENT_CHARS = new Set(["^", "ˆ", "¯", "‾", "˜", "~", "˙", "¨", "→", "←", "⃗", "˘", "ˇ"]);
const UPRIGHT_FUNCTIONS = new Set([
  "sin",
  "cos",
  "tan",
  "cot",
  "sec",
  "csc",
  "arcsin",
  "arccos",
  "arctan",
  "sinh",
  "cosh",
  "tanh",
  "log",
  "ln",
  "lg",
  "exp",
  "lim",
  "max",
  "min",
  "sup",
  "inf",
  "det",
  "dim",
  "ker",
  "deg",
  "gcd",
  "mod",
  "Pr",
]);

function tagOf(node: OrderedNode): string | undefined {
  return Object.keys(node).find((k) => k !== ":@" && k !== "#text" && k !== "?xml");
}

function childrenOf(node: OrderedNode, tag: string): OrderedNode[] {
  const raw = node[tag];
  return Array.isArray(raw) ? (raw as OrderedNode[]) : [];
}

function attrsOf(node: OrderedNode): Record<string, string> {
  const raw = node[":@"];
  return typeof raw === "object" && raw !== null ? (raw as Record<string, string>) : {};
}

function extractText(nodes: readonly OrderedNode[]): string {
  let out = "";
  for (const n of nodes) {
    if (typeof n["#text"] === "string") {
      out += n["#text"];
    } else if (typeof n["#text"] === "number") {
      out += String(n["#text"]);
    } else {
      const t = tagOf(n);
      if (t) out += extractText(childrenOf(n, t));
    }
  }
  return out;
}

function unwrapSingleMrow(node: OrderedNode): OrderedNode {
  const t = tagOf(node);
  if (t !== "mrow") return node;
  const kids = elementChildren(childrenOf(node, "mrow"));
  return kids.length === 1 && kids[0] ? kids[0] : node;
}

function elementChildren(nodes: readonly OrderedNode[]): OrderedNode[] {
  return nodes.filter((n) => tagOf(n) !== undefined);
}

function isFenceMo(node: OrderedNode, form: "prefix" | "postfix"): boolean {
  if (tagOf(node) !== "mo") return false;
  const a = attrsOf(node);
  return a["@_fence"] === "true" && a["@_form"] === form;
}

function buildOmmlRun(
  text: string,
  opts: MathOmmlOptions,
  style: { normal?: boolean; upright?: boolean; bold?: boolean } = {},
): string {
  const clean = stripIsolates(text).replaceAll("\u2061", ""); // strip invisible function application
  if (clean.length === 0) {
    return "";
  }
  const hasPersian = PERSIAN_SCRIPT_RE.test(clean);
  const mathFont = opts.mathFont ?? "Cambria Math";
  const sz = ptToHundredths(opts.sizePt);
  const lang = hasPersian ? "fa-IR" : "en-US";
  const boldAttr = style.bold ? ' b="1"' : "";

  const mRPrParts: string[] = [];
  if (style.normal || hasPersian) {
    mRPrParts.push("<m:nor/>");
  } else if (style.upright) {
    mRPrParts.push('<m:sty m:val="p"/>');
  } else if (style.bold) {
    mRPrParts.push('<m:sty m:val="b"/>');
  }
  const mRPr = mRPrParts.length > 0 ? `<m:rPr>${mRPrParts.join("")}</m:rPr>` : "";

  const fonts = hasPersian
    ? `<a:latin typeface="${escapeXml(opts.persianFont)}"/><a:ea typeface="${escapeXml(opts.persianFont)}"/><a:cs typeface="${escapeXml(opts.persianFont)}"/>`
    : style.normal
      ? `<a:latin typeface="${escapeXml(opts.latinFont)}"/><a:ea typeface="${escapeXml(opts.latinFont)}"/><a:cs typeface="${escapeXml(opts.persianFont)}"/>`
      : `<a:latin typeface="${escapeXml(mathFont)}"/>`;

  return (
    `<m:r>${mRPr}<a:rPr lang="${lang}" sz="${sz}"${boldAttr}>` +
    `${solidFillXml(opts.color)}${fonts}</a:rPr>` +
    `<m:t>${escapeXml(clean)}</m:t></m:r>`
  );
}

class UnsupportedMathError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UnsupportedMathError";
  }
}

function convertNode(node: OrderedNode, opts: MathOmmlOptions): string {
  const tag = tagOf(node);
  if (!tag) return "";
  const kids = elementChildren(childrenOf(node, tag));
  const attrs = attrsOf(node);

  switch (tag) {
    case "math":
    case "mstyle":
    case "mpadded":
      return convertList(kids, opts);

    case "mrow": {
      if (kids.length >= 2 && kids[0] && kids[kids.length - 1]) {
        const first = kids[0];
        const last = kids[kids.length - 1];
        if (last && isFenceMo(first, "prefix") && isFenceMo(last, "postfix")) {
          const beg = stripIsolates(extractText(childrenOf(first, "mo"))).trim();
          const end = stripIsolates(extractText(childrenOf(last, "mo"))).trim();
          const inner = convertList(kids.slice(1, -1), opts);
          return (
            `<m:d><m:dPr>` +
            `<m:begChr m:val="${escapeXml(beg)}"/>` +
            `<m:endChr m:val="${escapeXml(end)}"/>` +
            `</m:dPr><m:e>${inner}</m:e></m:d>`
          );
        }
      }
      return convertList(kids, opts);
    }

    case "mi": {
      const text = extractText(childrenOf(node, "mi"));
      const variant = attrs["@_mathvariant"];
      const upright =
        variant === "normal" || (text.length > 1 && UPRIGHT_FUNCTIONS.has(text.trim()));
      return buildOmmlRun(text, opts, {
        upright,
        bold: variant === "bold",
      });
    }

    case "mn": {
      return buildOmmlRun(extractText(childrenOf(node, "mn")), opts, { upright: true });
    }

    case "mo": {
      const text = extractText(childrenOf(node, "mo"));
      return buildOmmlRun(text, opts, { upright: true });
    }

    case "mtext": {
      const text = extractText(childrenOf(node, "mtext")).replaceAll("\u00A0", " ");
      return buildOmmlRun(text, opts, { normal: true });
    }

    case "mspace": {
      const w = attrs["@_width"] ?? "";
      if (w.startsWith("0") || w.startsWith("-")) return "";
      return buildOmmlRun("\u2009", opts, { normal: true });
    }

    case "mfrac": {
      const [numNode, denNode] = kids;
      if (!numNode || !denNode) {
        throw new UnsupportedMathError("Malformed <mfrac> element missing numerator/denominator.");
      }
      return (
        `<m:f><m:fPr><m:type m:val="bar"/></m:fPr>` +
        `<m:num>${convertNode(numNode, opts)}</m:num>` +
        `<m:den>${convertNode(denNode, opts)}</m:den></m:f>`
      );
    }

    case "msup": {
      const [base, sup] = kids;
      if (!base || !sup) throw new UnsupportedMathError("Malformed <msup> element.");
      return (
        `<m:sSup><m:e>${convertNode(base, opts)}</m:e>` +
        `<m:sup>${convertNode(sup, opts)}</m:sup></m:sSup>`
      );
    }

    case "msub": {
      const [base, sub] = kids;
      if (!base || !sub) throw new UnsupportedMathError("Malformed <msub> element.");
      return (
        `<m:sSub><m:e>${convertNode(base, opts)}</m:e>` +
        `<m:sub>${convertNode(sub, opts)}</m:sub></m:sSub>`
      );
    }

    case "msubsup": {
      const [base, sub, sup] = kids;
      if (!base || !sub || !sup) throw new UnsupportedMathError("Malformed <msubsup> element.");
      const baseText = extractText(childrenOf(base, tagOf(base) ?? "")).trim();
      if (NARY_OPS.has(baseText)) {
        return (
          `<m:nary><m:naryPr><m:chr m:val="${escapeXml(baseText)}"/><m:limLoc m:val="subSup"/></m:naryPr>` +
          `<m:sub>${convertNode(sub, opts)}</m:sub>` +
          `<m:sup>${convertNode(sup, opts)}</m:sup>` +
          `<m:e>${buildOmmlRun("\u2009", opts, { normal: true })}</m:e></m:nary>`
        );
      }
      return (
        `<m:sSubSup><m:e>${convertNode(base, opts)}</m:e>` +
        `<m:sub>${convertNode(sub, opts)}</m:sub>` +
        `<m:sup>${convertNode(sup, opts)}</m:sup></m:sSubSup>`
      );
    }

    case "munder": {
      const [base, under] = kids;
      if (!base || !under) throw new UnsupportedMathError("Malformed <munder> element.");
      return (
        `<m:limLow><m:e>${convertNode(base, opts)}</m:e>` +
        `<m:lim>${convertNode(under, opts)}</m:lim></m:limLow>`
      );
    }

    case "mover": {
      const [base, over] = kids;
      if (!base || !over) throw new UnsupportedMathError("Malformed <mover> element.");
      const overText = extractText(childrenOf(over, tagOf(over) ?? "")).trim();
      if (ACCENT_CHARS.has(overText)) {
        return (
          `<m:acc><m:accPr><m:chr m:val="${escapeXml(overText)}"/></m:accPr>` +
          `<m:e>${convertNode(base, opts)}</m:e></m:acc>`
        );
      }
      return (
        `<m:limUpp><m:e>${convertNode(base, opts)}</m:e>` +
        `<m:lim>${convertNode(over, opts)}</m:lim></m:limUpp>`
      );
    }

    case "munderover": {
      const [base, under, over] = kids;
      if (!base || !under || !over) {
        throw new UnsupportedMathError("Malformed <munderover> element.");
      }
      const baseText = extractText(childrenOf(base, tagOf(base) ?? "")).trim();
      if (NARY_OPS.has(baseText)) {
        return (
          `<m:nary><m:naryPr><m:chr m:val="${escapeXml(baseText)}"/><m:limLoc m:val="undOvr"/></m:naryPr>` +
          `<m:sub>${convertNode(under, opts)}</m:sub>` +
          `<m:sup>${convertNode(over, opts)}</m:sup>` +
          `<m:e/></m:nary>`
        );
      }
      return (
        `<m:limUpp><m:e><m:limLow><m:e>${convertNode(base, opts)}</m:e>` +
        `<m:lim>${convertNode(under, opts)}</m:lim></m:limLow></m:e>` +
        `<m:lim>${convertNode(over, opts)}</m:lim></m:limUpp>`
      );
    }

    case "msqrt": {
      return (
        `<m:rad><m:radPr><m:degHide m:val="1"/></m:radPr><m:deg/>` +
        `<m:e>${convertList(kids, opts)}</m:e></m:rad>`
      );
    }

    case "mroot": {
      const [base, index] = kids;
      if (!base || !index) throw new UnsupportedMathError("Malformed <mroot> element.");
      return (
        `<m:rad><m:deg>${convertNode(index, opts)}</m:deg>` +
        `<m:e>${convertNode(base, opts)}</m:e></m:rad>`
      );
    }

    case "mtable": {
      const rows = kids.filter((k) => tagOf(k) === "mtr");
      let maxCols = 1;
      let isLeft = false;
      const rowXmls: string[] = [];
      for (const row of rows) {
        const cells = elementChildren(childrenOf(row, "mtr")).filter((k) => tagOf(k) === "mtd");
        maxCols = Math.max(maxCols, cells.length);
        const cellXmls = cells.map((cell) => {
          const cls = attrsOf(cell)["@_class"] ?? "";
          if (cls.includes("tml-left")) isLeft = true;
          return `<m:e>${convertList(elementChildren(childrenOf(cell, "mtd")), opts)}</m:e>`;
        });
        rowXmls.push(`<m:mr>${cellXmls.join("")}</m:mr>`);
      }
      const align = isLeft ? "left" : "center";
      return (
        `<m:m><m:mPr><m:mcs><m:mc><m:mcPr><m:count m:val="${maxCols}"/>` +
        `<m:mcJc m:val="${align}"/></m:mcPr></m:mc></m:mcs></m:mPr>` +
        `${rowXmls.join("")}</m:m>`
      );
    }

    default:
      throw new UnsupportedMathError(`Unsupported MathML construct <${tag}> for PowerPoint OMML.`);
  }
}

function convertList(nodes: readonly OrderedNode[], opts: MathOmmlOptions): string {
  const out: string[] = [];
  for (let i = 0; i < nodes.length; i += 1) {
    const node = nodes[i];
    if (!node) continue;
    const unwrapped = unwrapSingleMrow(node);
    const t = tagOf(unwrapped);

    // Attach the following operand inside `<m:e>` for n-ary operators emitted by `temml`
    // (e.g., `<mrow><munderover>∑</munderover></mrow><msup>i 2</msup>`).
    if ((t === "munderover" || t === "msubsup") && i + 1 < nodes.length) {
      const naryKids = elementChildren(childrenOf(unwrapped, t));
      const base = naryKids[0];
      const baseText = base ? extractText(childrenOf(base, tagOf(base) ?? "")).trim() : "";
      const nextNode = nodes[i + 1];
      if (NARY_OPS.has(baseText) && nextNode) {
        const sub = naryKids[1];
        const sup = naryKids[2];
        const limLoc = t === "munderover" ? "undOvr" : "subSup";
        if (sub && sup) {
          out.push(
            `<m:nary><m:naryPr><m:chr m:val="${escapeXml(baseText)}"/><m:limLoc m:val="${limLoc}"/></m:naryPr>` +
              `<m:sub>${convertNode(sub, opts)}</m:sub>` +
              `<m:sup>${convertNode(sup, opts)}</m:sup>` +
              `<m:e>${convertNode(nextNode, opts)}</m:e></m:nary>`,
          );
          i += 1;
          continue;
        }
      }
    }

    out.push(convertNode(node, opts));
  }
  return out.join("");
}

/**
 * Convert LaTeX to native editable PowerPoint OMML (`<m:oMathPara>` or `<m:oMath>`)
 * via `temml` (MIT, zero deps) -> browser-safe MathML-to-DrawingML-OMML converter.
 * Never silently falls back to an image; returns `{ ok: false, reason }` on error
 * or unsupported constructs so callers emit a structured `NEG-MATH-001` error.
 */
export function latexToOmml(latex: string, opts: MathOmmlOptions): MathOmmlResult {
  const trimmed = latex.trim();
  if (trimmed.length === 0) {
    return { ok: false, reason: "Empty LaTeX expression." };
  }

  let mathml: string;
  try {
    mathml = temml.renderToString(trimmed, {
      displayMode: opts.display,
      annotate: false,
      throwOnError: true,
      strict: false,
      trust: false,
    });
  } catch (err) {
    return {
      ok: false,
      reason: err instanceof Error ? err.message : String(err),
    };
  }

  try {
    const parsed = mathmlParser.parse(mathml) as OrderedNode[];
    const root = parsed.find((n) => tagOf(n) === "math");
    if (!root) {
      return { ok: false, reason: "temml did not emit a <math> root element." };
    }
    const inner = convertNode(root, opts);
    const ommlXml = opts.display
      ? `<m:oMathPara xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math">` +
        `<m:oMathParaPr><m:jc m:val="centerGroup"/></m:oMathParaPr>` +
        `<m:oMath>${inner}</m:oMath></m:oMathPara>`
      : `<m:oMath xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math">${inner}</m:oMath>`;
    return { ok: true, ommlXml, mathml };
  } catch (err) {
    return {
      ok: false,
      reason: err instanceof Error ? err.message : String(err),
    };
  }
}
