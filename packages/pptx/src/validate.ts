import { XMLParser, XMLValidator } from "fast-xml-parser";
import { strFromU8, unzipSync } from "fflate";

export interface OoxmlValidationResult {
  readonly file: string;
  readonly ok: boolean;
  readonly errors: string[];
  readonly warnings: string[];
  readonly stats: {
    readonly partCount: number;
    readonly slideCount: number;
    readonly mediaCount: number;
    readonly notesCount: number;
    readonly fontPartCount: number;
    readonly groupShapeCount: number;
    readonly timingNodeCount: number;
    readonly clickEffectCount: number;
    readonly withEffectCount: number;
    readonly afterEffectCount: number;
    readonly paragraphRangeCount: number;
    readonly floatPresetCount: number;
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

const FORBIDDEN_ISOLATE_RE = /[\u2066-\u2069]/;
const STANDALONE_CONTROL_RE = /^[\u200E\u200F\u202A-\u202E]+$/;
const SLIDE_PART_RE = /^ppt\/slides\/slide\d+\.xml$/;
const NOTES_PART_RE = /^ppt\/notesSlides\/notesSlide\d+\.xml$/;
const MEDIA_PART_RE = /^ppt\/media\//;

function tagName(node: OrderedNode): string | undefined {
  return Object.keys(node).find((k) => k !== ":@" && k !== "#text" && k !== "?xml");
}

function childrenOf(node: OrderedNode, name: string): OrderedNode[] {
  const value = node[name];
  return Array.isArray(value) ? (value as OrderedNode[]) : [];
}

function attrsOf(node: OrderedNode): Record<string, string> {
  const attrs = node[":@"];
  return typeof attrs === "object" && attrs !== null ? (attrs as Record<string, string>) : {};
}

function resolveRelTarget(relsPath: string, target: string): string | null {
  if (target.startsWith("/") || target.includes("\\") || /^[a-zA-Z]:/.test(target)) {
    return null;
  }
  const dir = relsPath.includes("/_rels/") ? relsPath.slice(0, relsPath.indexOf("/_rels/")) : "";
  const baseParts = dir ? dir.split("/") : [];
  for (const seg of target.split("/")) {
    if (!seg || seg === ".") continue;
    if (seg === "..") {
      if (baseParts.length === 0) return null;
      baseParts.pop();
    } else {
      baseParts.push(seg);
    }
  }
  return baseParts.join("/");
}

function checkElementOrder(
  nodes: readonly OrderedNode[],
  expectedOrder: readonly string[],
  label: string,
  errors: string[],
): void {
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

/**
 * Browser-safe structural OOXML validator migrated and hardened from Phase 0.
 * Enforces ADR-0001/ADR-0002 invariants including banning `U+2066..U+2069` isolates
 * and standalone BiDi-control-only `<a:t>` runs as hard errors.
 */
export function validateOoxmlBuffer(zipBytes: Uint8Array, label: string): OoxmlValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const stats = {
    partCount: 0,
    slideCount: 0,
    mediaCount: 0,
    notesCount: 0,
    fontPartCount: 0,
    groupShapeCount: 0,
    timingNodeCount: 0,
    clickEffectCount: 0,
    withEffectCount: 0,
    afterEffectCount: 0,
    paragraphRangeCount: 0,
    floatPresetCount: 0,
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

  const parsedXml = new Map<string, OrderedNode[]>();
  for (const name of partNames) {
    if (name.endsWith("/")) continue;
    const isMedia = MEDIA_PART_RE.test(name);
    if (isMedia) {
      stats.mediaCount += 1;
    }
    if (NOTES_PART_RE.test(name)) {
      stats.notesCount += 1;
    }
    if (name.endsWith(".fntdata")) {
      stats.fontPartCount += 1;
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
          errors.push(`${name}: invalid EOT MagicNumber 0x${magic.toString(16)}`);
        }
        if (version !== 0x00020002 && version !== 0x00020001 && version !== 0x00010000) {
          errors.push(`${name}: unexpected EOT version 0x${version.toString(16)}`);
        }
      }
      continue;
    }
    const lowerName = name.toLowerCase();
    const isXmlLike =
      lowerName.endsWith(".xml") || lowerName.endsWith(".rels") || lowerName.endsWith(".svg");
    if (!isXmlLike) continue;
    const raw = entries[name];
    if (!raw) continue;
    const text = strFromU8(raw);
    const valid = XMLValidator.validate(text, { allowBooleanAttributes: false });
    if (valid !== true) {
      errors.push(
        `${name}: malformed XML at line ${valid.err.line}:${valid.err.col} — ${valid.err.msg}`,
      );
      continue;
    }
    if (!isMedia) {
      parsedXml.set(name, parser.parse(text) as OrderedNode[]);
    }
  }

  // [Content_Types].xml coverage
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

  // Relationships integrity + traversal safety
  const relMaps = new Map<
    string,
    Map<string, { target: string; type: string; resolved: string | null }>
  >();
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

  // Presentation XML ordering & slide references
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
  }

  // Slide checks: ECMA-376 order, unique cNvPr ids, group shapes, timing targets, BiDi safety
  const slideNames = partNames.filter((n) => SLIDE_PART_RE.test(n));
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

    const relsName = `${sName.replace("ppt/slides/", "ppt/slides/_rels/")}.rels`;
    const sRels = relMaps.get(relsName);

    const shapeIds = new Set<string>();
    const spShapeIds = new Set<string>();
    const cTnIds = new Set<string>();
    const spTargets: string[] = [];
    const bldTargets: string[] = [];
    let hasTmRoot = false;
    let hasMainSeq = false;

    const walk = (nodes: readonly OrderedNode[], currentOwner: string): void => {
      for (const node of nodes) {
        const t = tagName(node);
        if (!t) continue;
        const a = attrsOf(node);
        const kids = childrenOf(node, t);

        if (t === "p:grpSp") {
          stats.groupShapeCount += 1;
        }
        if (t === "p:cNvPr") {
          const id = a["@_id"];
          if (id) {
            if (shapeIds.has(id)) {
              errors.push(`${sName}: duplicate p:cNvPr id="${id}"`);
            }
            shapeIds.add(id);
            if (currentOwner === "p:sp") {
              spShapeIds.add(id);
            }
          }
        }
        if (t === "a:blip" && a["@_r:embed"]) {
          const rid = a["@_r:embed"];
          const rel = sRels?.get(rid);
          if (!rel?.resolved) {
            errors.push(`${sName}: a:blip r:embed="${rid}" missing in ${relsName}`);
          }
        }
        if (t === "a:hlinkClick" && a["@_r:id"]) {
          const rid = a["@_r:id"];
          const rel = sRels?.get(rid);
          if (!rel || (!rel.resolved && rel.target === "")) {
            errors.push(`${sName}: a:hlinkClick r:id="${rid}" missing or dangling in ${relsName}`);
          }
        }
        if (t === "p:cTn") {
          stats.timingNodeCount += 1;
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
          if (a["@_nodeType"] === "clickEffect") stats.clickEffectCount += 1;
          if (a["@_nodeType"] === "withEffect") stats.withEffectCount += 1;
          if (a["@_nodeType"] === "afterEffect") stats.afterEffectCount += 1;
          if (a["@_presetID"] === "42" && a["@_presetClass"] === "entr") {
            stats.floatPresetCount += 1;
          }
        }
        if (t === "p:pRg") {
          stats.paragraphRangeCount += 1;
        }
        if (t === "p:spTgt" && a["@_spid"]) {
          spTargets.push(a["@_spid"]);
        }
        if (t === "p:bldP" && a["@_spid"]) {
          bldTargets.push(a["@_spid"]);
        }
        if (t === "a:t" || t === "m:t") {
          for (const child of kids) {
            if (typeof child["#text"] === "string") {
              const txt = child["#text"];
              if (FORBIDDEN_ISOLATE_RE.test(txt)) {
                errors.push(
                  `${sName}: forbidden Unicode directional isolate (U+2066..U+2069) in <${t}>`,
                );
              }
              if (t === "a:t" && txt.length > 0 && STANDALONE_CONTROL_RE.test(txt)) {
                errors.push(
                  `${sName}: standalone BiDi-control-only <a:t> run is forbidden (ADR-0002)`,
                );
              }
            }
          }
        }

        const nextOwner =
          t === "p:sp" || t === "p:grpSp" || t === "p:pic" || t === "p:graphicFrame"
            ? t
            : currentOwner;
        walk(kids, nextOwner);
      }
    };

    walk(sldChildren, "");

    const timingNode = sldChildren.find((n) => tagName(n) === "p:timing");
    if (timingNode) {
      if (!hasTmRoot) errors.push(`${sName}: p:timing missing nodeType="tmRoot"`);
      if (!hasMainSeq) errors.push(`${sName}: p:timing missing nodeType="mainSeq"`);
    }
    for (const spid of spTargets) {
      if (!shapeIds.has(spid)) {
        errors.push(`${sName}: p:spTgt spid="${spid}" does not match any p:cNvPr id`);
      }
    }
    for (const spid of bldTargets) {
      if (!spShapeIds.has(spid)) {
        errors.push(
          `${sName}: p:bldP spid="${spid}" must target a <p:sp> text shape (not <p:grpSp> or missing id)`,
        );
      }
    }
  }

  return { file: label, ok: errors.length === 0, errors, warnings, stats };
}
