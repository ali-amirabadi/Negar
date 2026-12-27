import { XMLParser, XMLValidator } from "fast-xml-parser";
import { strFromU8, unzipSync } from "fflate";

export interface ValidationResult {
  file: string;
  ok: boolean;
  errors: string[];
  warnings: string[];
  stats: {
    partCount: number;
    slideCount: number;
    fontPartCount: number;
    timingNodeCount: number;
    clickEffectCount: number;
  };
}

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  parseAttributeValue: false,
  parseTagValue: false,
  preserveOrder: true,
});

type OrderedNode = Record<string, unknown>;

function tagName(node: OrderedNode): string | undefined {
  return Object.keys(node).find((k) => k !== ":@" && k !== "#text" && k !== "?xml");
}

function childrenOf(node: OrderedNode, name: string): OrderedNode[] {
  const v = node[name];
  return Array.isArray(v) ? (v as OrderedNode[]) : [];
}

function attrsOf(node: OrderedNode): Record<string, string> {
  const a = node[":@"];
  return typeof a === "object" && a !== null ? (a as Record<string, string>) : {};
}

function resolveRelTarget(relsPath: string, target: string): string | null {
  if (target.startsWith("/") || target.includes("\\") || /^[a-zA-Z]:/.test(target)) {
    return null;
  }
  const dir = relsPath.includes("/_rels/")
    ? relsPath.slice(0, relsPath.indexOf("/_rels/"))
    : "";
  const baseParts = dir ? dir.split("/") : [];
  for (const seg of target.split("/")) {
    if (!seg || seg === ".") continue;
    if (seg === "..") {
      if (baseParts.length === 0) return null; // traversal above archive root
      baseParts.pop();
    } else {
      baseParts.push(seg);
    }
  }
  return baseParts.join("/");
}

function checkElementOrder(nodes: OrderedNode[], expectedOrder: string[], label: string, errors: string[]): void {
  let maxIdx = -1;
  for (const node of nodes) {
    const t = tagName(node);
    if (!t) continue;
    const idx = expectedOrder.indexOf(t);
    if (idx === -1) continue;
    if (idx < maxIdx) {
      errors.push(`${label}: element <${t}> is out of ECMA-376 sequence order`);
    } else {
      maxIdx = idx;
    }
  }
}

export function validateOoxmlBuffer(zipBytes: Uint8Array, label: string): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const stats = {
    partCount: 0,
    slideCount: 0,
    fontPartCount: 0,
    timingNodeCount: 0,
    clickEffectCount: 0,
  };

  let entries: Record<string, Uint8Array>;
  try {
    entries = unzipSync(zipBytes);
  } catch (err) {
    return {
      file: label,
      ok: false,
      errors: [`Invalid ZIP archive: ${String(err)}`],
      warnings,
      stats,
    };
  }

  const partNames = Object.keys(entries).sort();
  stats.partCount = partNames.length;
  const partSet = new Set(partNames);

  // 1. Validate XML well-formedness on every .xml / .rels part
  const parsedXml = new Map<string, OrderedNode[]>();
  for (const name of partNames) {
    if (name.endsWith(".fntdata")) {
      stats.fontPartCount++;
      const bytes = entries[name];
      if (!bytes || bytes.length < 80) {
        errors.push(`${name}: .fntdata file too short for EOT header`);
      } else {
        const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
        const eotSize = dv.getUint32(0, true);
        const magic = dv.getUint16(34, true);
        const version = dv.getUint32(8, true);
        if (eotSize !== bytes.length) {
          errors.push(`${name}: EOTSize (${eotSize}) != file length (${bytes.length})`);
        }
        if (magic !== 0x504c) {
          errors.push(`${name}: invalid EOT MagicNumber 0x${magic.toString(16)} (expected 0x504c)`);
        }
        if (version !== 0x00020002 && version !== 0x00020001 && version !== 0x00010000) {
          errors.push(`${name}: unexpected EOT version 0x${version.toString(16)}`);
        }
      }
      continue;
    }
    if (!name.endsWith(".xml") && !name.endsWith(".rels")) continue;
    const raw = entries[name];
    if (!raw) continue;
    const text = strFromU8(raw);
    const valid = XMLValidator.validate(text, { allowBooleanAttributes: false });
    if (valid !== true) {
      errors.push(`${name}: malformed XML at line ${valid.err.line}:${valid.err.col} — ${valid.err.msg}`);
      continue;
    }
    parsedXml.set(name, parser.parse(text) as OrderedNode[]);
  }

  // 2. [Content_Types].xml coverage
  const ctDoc = parsedXml.get("[Content_Types].xml");
  if (!ctDoc) {
    errors.push("Missing required [Content_Types].xml");
  } else {
    const defaults = new Set<string>();
    const overrides = new Set<string>();
    const typesNode = ctDoc.find((n) => tagName(n) === "Types");
    for (const child of typesNode ? childrenOf(typesNode, "Types") : []) {
      const t = tagName(child);
      const a = attrsOf(child);
      if (t === "Default" && a["@_Extension"]) defaults.add(a["@_Extension"].toLowerCase());
      if (t === "Override" && a["@_PartName"]) overrides.add(a["@_PartName"].replace(/^\//, ""));
    }
    for (const name of partNames) {
      if (name === "[Content_Types].xml" || name.endsWith("/")) continue;
      const ext = name.includes(".") ? (name.split(".").pop() ?? "").toLowerCase() : "";
      if (!overrides.has(name) && !defaults.has(ext)) {
        errors.push(`[Content_Types].xml missing Default or Override for part: ${name}`);
      }
    }
  }

  // 3. Relationship integrity + path traversal check
  const relMaps = new Map<string, Map<string, { target: string; type: string; resolved: string | null }>>();
  for (const [name, doc] of parsedXml.entries()) {
    if (!name.endsWith(".rels")) continue;
    const relsNode = doc.find((n) => tagName(n) === "Relationships");
    const map = new Map<string, { target: string; type: string; resolved: string | null }>();
    for (const child of relsNode ? childrenOf(relsNode, "Relationships") : []) {
      if (tagName(child) !== "Relationship") continue;
      const a = attrsOf(child);
      const id = a["@_Id"] ?? "";
      const target = a["@_Target"] ?? "";
      const type = a["@_Type"] ?? "";
      const mode = a["@_TargetMode"] ?? "";
      if (!id) {
        errors.push(`${name}: Relationship missing Id`);
        continue;
      }
      if (map.has(id)) {
        errors.push(`${name}: duplicate Relationship Id "${id}"`);
      }
      if (mode === "External") {
        map.set(id, { target, type, resolved: null });
        continue;
      }
      const resolved = resolveRelTarget(name, target);
      if (!resolved) {
        errors.push(`${name}: unsafe or absolute relationship Target "${target}"`);
      } else if (!partSet.has(resolved)) {
        errors.push(`${name}: dangling relationship ${id} -> "${resolved}"`);
      }
      map.set(id, { target, type, resolved });
    }
    relMaps.set(name, map);
  }

  // 4. Presentation structural check
  const presDoc = parsedXml.get("ppt/presentation.xml");
  const presRels = relMaps.get("ppt/_rels/presentation.xml.rels");
  if (!presDoc) {
    errors.push("Missing required ppt/presentation.xml");
  } else {
    const presNode = presDoc.find((n) => tagName(n) === "p:presentation");
    const children = presNode ? childrenOf(presNode, "p:presentation") : [];
    checkElementOrder(
      children,
      [
        "p:sldMasterIdLst",
        "p:notesMasterIdLst",
        "p:handoutMasterIdLst",
        "p:sldIdLst",
        "p:sldSz",
        "p:notesSz",
        "p:embeddedFontLst",
        "p:custShowLst",
        "p:photoAlbum",
        "p:custDataLst",
        "p:kinsoku",
        "p:defaultTextStyle",
        "p:modifyVerifier",
        "p:extLst",
      ],
      "ppt/presentation.xml",
      errors,
    );

    const sldIdLst = children.find((n) => tagName(n) === "p:sldIdLst");
    for (const sld of sldIdLst ? childrenOf(sldIdLst, "p:sldIdLst") : []) {
      const rid = attrsOf(sld)["@_r:id"] ?? "";
      const rel = presRels?.get(rid);
      if (!rel?.resolved) {
        errors.push(`ppt/presentation.xml: sldId r:id="${rid}" missing in presentation.xml.rels`);
      }
    }

    const embLst = children.find((n) => tagName(n) === "p:embeddedFontLst");
    if (embLst) {
      for (const ef of childrenOf(embLst, "p:embeddedFontLst")) {
        if (tagName(ef) !== "p:embeddedFont") continue;
        for (const sub of childrenOf(ef, "p:embeddedFont")) {
          const st = tagName(sub);
          if (st && ["p:regular", "p:bold", "p:italic", "p:boldItalic"].includes(st)) {
            const rid = attrsOf(sub)["@_r:id"] ?? "";
            const rel = presRels?.get(rid);
            if (!rel?.resolved || !rel.resolved.endsWith(".fntdata")) {
              errors.push(`ppt/presentation.xml: embeddedFont ${st} r:id="${rid}" does not resolve to .fntdata`);
            }
          }
        }
      }
    }
  }

  // 5. Slide checks: element order, unique cNvPr id, timing cTn id uniqueness & spTgt/bldP targets
  const slideNames = partNames.filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n));
  stats.slideCount = slideNames.length;

  for (const sName of slideNames) {
    const doc = parsedXml.get(sName);
    if (!doc) continue;
    const sldNode = doc.find((n) => tagName(n) === "p:sld");
    const sldChildren = sldNode ? childrenOf(sldNode, "p:sld") : [];
    checkElementOrder(
      sldChildren,
      ["p:cSld", "p:clrMapOvr", "p:transition", "p:timing", "p:extLst"],
      sName,
      errors,
    );

    const shapeIds = new Set<string>();
    const textShapeIds = new Set<string>();
    const cTnIds = new Set<string>();
    const spTargets: string[] = [];
    const bldTargets: string[] = [];
    let hasTmRoot = false;
    let hasMainSeq = false;

    const walk = (nodes: OrderedNode[], insideSp: boolean) => {
      for (const node of nodes) {
        const t = tagName(node);
        if (!t) continue;
        const a = attrsOf(node);
        const kids = childrenOf(node, t);

        if (t === "p:cNvPr") {
          const id = a["@_id"];
          if (id) {
            if (shapeIds.has(id)) errors.push(`${sName}: duplicate p:cNvPr id="${id}"`);
            shapeIds.add(id);
            if (insideSp) textShapeIds.add(id);
          }
        }
        if (t === "p:cTn") {
          stats.timingNodeCount++;
          const id = a["@_id"];
          if (!id) {
            errors.push(`${sName}: p:cTn missing id`);
          } else if (cTnIds.has(id)) {
            errors.push(`${sName}: duplicate p:cTn id="${id}"`);
          } else {
            cTnIds.add(id);
          }
          if (a["@_nodeType"] === "tmRoot") hasTmRoot = true;
          if (a["@_nodeType"] === "mainSeq") hasMainSeq = true;
          if (a["@_nodeType"] === "clickEffect") stats.clickEffectCount++;
        }
        if (t === "p:spTgt" && a["@_spid"]) {
          spTargets.push(a["@_spid"]);
        }
        if (t === "p:bldP" && a["@_spid"]) {
          bldTargets.push(a["@_spid"]);
        }
        if (t === "a:t") {
          for (const child of kids) {
            if (typeof child["#text"] === "string") {
              const txt = child["#text"];
              if (/[\u2066-\u2069]/.test(txt)) {
                errors.push(`${sName}: forbidden Unicode directional isolate (U+2066..U+2069) in <a:t>`);
              }
              if (txt.length > 0 && /^[\u200E\u200F\u202A-\u202E]+$/.test(txt)) {
                errors.push(`${sName}: standalone BiDi-control-only <a:t> run is forbidden (suspected PowerPoint Repair trigger)`);
              }
            }
          }
        }

        walk(kids, insideSp || t === "p:sp");
      }
    };

    walk(sldChildren, false);

    const timingNode = sldChildren.find((n) => tagName(n) === "p:timing");
    if (timingNode) {
      if (!hasTmRoot) errors.push(`${sName}: p:timing missing nodeType="tmRoot"`);
      if (!hasMainSeq) errors.push(`${sName}: p:timing missing nodeType="mainSeq"`);
    }
    for (const spid of spTargets) {
      if (!shapeIds.has(spid)) errors.push(`${sName}: p:spTgt spid="${spid}" does not match any p:cNvPr id`);
    }
    for (const spid of bldTargets) {
      if (!textShapeIds.has(spid)) errors.push(`${sName}: p:bldP spid="${spid}" does not match any p:sp shape id`);
    }
  }

  return { file: label, ok: errors.length === 0, errors, warnings, stats };
}
