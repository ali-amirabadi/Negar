import type {
  AnimationOrigin,
  AnimationStep,
  CardinalDirection,
  SlideTransition,
} from "@negar/core";

export interface ResolvedAnimationTarget {
  readonly spid: number;
  readonly kind: "sp" | "grpSp" | "pic" | "graphicFrame";
  /** 0-based paragraph index inside a `<p:sp>` text shape (for bullet-by-bullet builds). */
  readonly paragraphIndex?: number;
}

export interface SlideTimingResult {
  readonly timingXml: string;
  readonly warningIds: string[];
}

function transitionSpeed(durationMs: number): "fast" | "med" | "slow" {
  if (durationMs <= 300) return "fast";
  if (durationMs >= 700) return "slow";
  return "med";
}

function mapTransitionDir(
  dir: CardinalDirection | undefined,
  fallback: "l" | "r" | "u" | "d",
): string {
  switch (dir) {
    case "left":
      return "l";
    case "right":
      return "r";
    case "up":
      return "u";
    case "down":
      return "d";
    default:
      return fallback;
  }
}

/** Build ECMA-376 `<p:transition>` XML for supported Phase 1 transitions. */
export function buildTransitionXml(transition: SlideTransition | undefined): string {
  if (!transition || transition.type === "none") {
    return "";
  }
  const spd = transitionSpeed(transition.durationMs);
  switch (transition.type) {
    case "fade":
      return `<p:transition spd="${spd}"><p:fade/></p:transition>`;
    case "cut":
      return `<p:transition spd="${spd}"><p:cut/></p:transition>`;
    case "push":
      return `<p:transition spd="${spd}"><p:push dir="${mapTransitionDir(transition.direction, "l")}"/></p:transition>`;
    case "wipe":
      return `<p:transition spd="${spd}"><p:wipe dir="${mapTransitionDir(transition.direction, "r")}"/></p:transition>`;
    case "split": {
      const orient =
        transition.direction === "left" || transition.direction === "right" ? "vert" : "horz";
      return `<p:transition spd="${spd}"><p:split orient="${orient}" dir="out"/></p:transition>`;
    }
    case "morph": {
      const dur = Math.max(100, Math.min(10_000, Math.round(transition.durationMs)));
      return (
        `<mc:AlternateContent xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006">` +
        `<mc:Choice xmlns:p159="http://schemas.microsoft.com/office/powerpoint/2015/09/main" Requires="p159">` +
        `<p:transition spd="${spd}" xmlns:p14="http://schemas.microsoft.com/office/powerpoint/2010/main" p14:dur="${dur}">` +
        `<p159:morph option="byObject"/></p:transition></mc:Choice>` +
        `<mc:Fallback><p:transition spd="${spd}"><p:fade/></p:transition></mc:Fallback></mc:AlternateContent>`
      );
    }
  }
}

function buildTargetXml(target: ResolvedAnimationTarget): string {
  if (target.kind === "sp" && target.paragraphIndex !== undefined) {
    const idx = target.paragraphIndex;
    return `<p:spTgt spid="${target.spid}"><p:txEl><p:pRg st="${idx}" end="${idx}"/></p:txEl></p:spTgt>`;
  }
  return `<p:spTgt spid="${target.spid}"/>`;
}

function buildLinearAnimXml(
  id: string,
  targetXml: string,
  attrName: "ppt_x" | "ppt_y",
  fromExpr: string,
  toExpr: string,
  durationMs: number,
): string {
  return (
    `<p:anim calcmode="lin" valueType="num"><p:cBhvr additive="base">` +
    `<p:cTn id="${id}" dur="${durationMs}" fill="hold"/>` +
    `<p:tgtEl>${targetXml}</p:tgtEl>` +
    `<p:attrNameLst><p:attrName>${attrName}</p:attrName></p:attrNameLst>` +
    `</p:cBhvr><p:tavLst>` +
    `<p:tav tm="0"><p:val><p:strVal val="${fromExpr}"/></p:val></p:tav>` +
    `<p:tav tm="100000"><p:val><p:strVal val="${toExpr}"/></p:val></p:tav>` +
    `</p:tavLst></p:anim>`
  );
}

function flyPresetSubtype(origin: AnimationOrigin): string {
  // PowerPoint built-in Fly In subtypes: top=1, right=2, bottom=4, left=8.
  switch (origin) {
    case "top":
      return "1";
    case "right":
      return "2";
    case "left":
      return "8";
    default:
      return "4";
  }
}

function floatPresetSubtype(origin: AnimationOrigin): string {
  // Float In directional subtypes (bottom-up default=4; match fly bitflags for orientation).
  return flyPresetSubtype(origin);
}

/**
 * Build ECMA-376 `<p:timing>` XML from sorted `AnimationStep[]` and resolved target IDs.
 *
 * - Supports `click` (`clickEffect`), `with` (`withEffect`), and `after` (`afterEffect`)
 *   with accurate `delayMs` and `durationMs`.
 * - Maps `fade` without `from` to plain Fade (`presetID="10"`).
 * - Maps directional `fade` (e.g. `fade-up` -> `{ effect: "fade", from: "bottom" }`)
 *   to Float In (`presetID="42"` with fade filter + gentle linear `ppt_y`/`ppt_x` drift),
 *   never degrading to plain Fade.
 * - Targets bullet paragraphs via `<p:txEl><p:pRg st="i" end="i"/></p:txEl>` and emits
 *   `<p:bldP build="p"/>` only on text `<p:sp>` shapes (never on `<p:grpSp>`).
 */
export function buildSlideTimingXml(
  steps: readonly AnimationStep[],
  targets: ReadonlyMap<string, ResolvedAnimationTarget>,
): SlideTimingResult {
  const warningIds: string[] = [];
  const ordered = [...steps].sort((a, b) => a.order - b.order);

  const resolvedSteps: Array<{ step: AnimationStep; target: ResolvedAnimationTarget }> = [];
  for (const step of ordered) {
    const target = targets.get(step.targetId);
    if (!target) {
      warningIds.push(step.targetId);
      continue;
    }
    resolvedSteps.push({ step, target });
  }

  if (resolvedSteps.length === 0) {
    return { timingXml: "", warningIds };
  }

  let nextId = 1;
  const allocId = (): string => {
    const val = String(nextId);
    nextId += 1;
    return val;
  };

  const tmRootId = allocId();
  const mainSeqId = allocId();

  interface BeatGroup {
    startDelayMs: number;
    effectXmls: string[];
  }
  interface ClickGroup {
    autoStart: boolean;
    beats: BeatGroup[];
  }

  const clickGroups: ClickGroup[] = [];
  let currentGroup: ClickGroup | null = null;
  let currentBeat: BeatGroup | null = null;
  let lastEffectStartOffsetInGroup = 0;
  let lastEffectEndOffsetInGroup = 0;

  // Deduplicate build-list entries strictly for `<p:sp>` shapes only (never `<p:grpSp>` / `<p:pic>`).
  const bldEntries = new Map<number, "p" | "bg">();

  for (const { step, target } of resolvedSteps) {
    const targetXml = buildTargetXml(target);
    const dur = Math.max(step.effect === "appear" ? 1 : 0, step.durationMs);

    if (target.kind === "sp") {
      if (target.paragraphIndex !== undefined) {
        bldEntries.set(target.spid, "p");
      } else if (!bldEntries.has(target.spid)) {
        bldEntries.set(target.spid, "bg");
      }
    }

    let nodeType: "clickEffect" | "withEffect" | "afterEffect";
    let effectDelayMs: number;

    if (step.trigger === "click" || !currentGroup || !currentBeat) {
      const autoStart = step.trigger !== "click" && clickGroups.length === 0;
      nodeType =
        step.trigger === "with"
          ? "withEffect"
          : step.trigger === "after"
            ? "afterEffect"
            : "clickEffect";
      currentBeat = { startDelayMs: 0, effectXmls: [] };
      currentGroup = { autoStart, beats: [currentBeat] };
      clickGroups.push(currentGroup);
      effectDelayMs = step.delayMs;
      lastEffectStartOffsetInGroup = effectDelayMs;
      lastEffectEndOffsetInGroup = effectDelayMs + (step.effect === "appear" ? 0 : dur);
    } else if (step.trigger === "with") {
      nodeType = "withEffect";
      const relStartInBeat = Math.max(0, lastEffectStartOffsetInGroup - currentBeat.startDelayMs);
      effectDelayMs = relStartInBeat + step.delayMs;
      const absStart = currentBeat.startDelayMs + effectDelayMs;
      lastEffectEndOffsetInGroup = Math.max(
        lastEffectEndOffsetInGroup,
        absStart + (step.effect === "appear" ? 0 : dur),
      );
    } else {
      // `after`: new beat inside the SAME click group starting when previous effect finishes.
      nodeType = "afterEffect";
      currentBeat = { startDelayMs: lastEffectEndOffsetInGroup, effectXmls: [] };
      currentGroup.beats.push(currentBeat);
      effectDelayMs = step.delayMs;
      lastEffectStartOffsetInGroup = currentBeat.startDelayMs + effectDelayMs;
      lastEffectEndOffsetInGroup =
        lastEffectStartOffsetInGroup + (step.effect === "appear" ? 0 : dur);
    }

    const effectNodeId = allocId();
    const setNodeId = allocId();
    const visibilitySet =
      `<p:set><p:cBhvr><p:cTn id="${setNodeId}" dur="1" fill="hold">` +
      `<p:stCondLst><p:cond delay="0"/></p:stCondLst></p:cTn>` +
      `<p:tgtEl>${targetXml}</p:tgtEl>` +
      `<p:attrNameLst><p:attrName>style.visibility</p:attrName></p:attrNameLst>` +
      `</p:cBhvr><p:to><p:strVal val="visible"/></p:to></p:set>`;

    let presetId = "10";
    let presetSubtype = "0";
    let behaviors = visibilitySet;

    if (step.effect === "appear") {
      presetId = "1";
      presetSubtype = "0";
    } else if (step.effect === "fade" && !step.from) {
      // Plain Fade
      presetId = "10";
      presetSubtype = "0";
      const fadeId = allocId();
      behaviors +=
        `<p:animEffect transition="in" filter="fade"><p:cBhvr>` +
        `<p:cTn id="${fadeId}" dur="${dur}"/>` +
        `<p:tgtEl>${targetXml}</p:tgtEl>` +
        `</p:cBhvr></p:animEffect>`;
    } else if (step.effect === "fade" && step.from) {
      // Directional fade (e.g. `fade-up` -> `from: "bottom"`): PowerPoint Float In (Ascend/Descend).
      presetId = "42";
      presetSubtype = floatPresetSubtype(step.from);
      const drift = "0.08";
      const fadeId = allocId();
      const moveId = allocId();
      const axisAnim =
        step.from === "bottom"
          ? buildLinearAnimXml(moveId, targetXml, "ppt_y", `#ppt_y+${drift}`, "#ppt_y", dur)
          : step.from === "top"
            ? buildLinearAnimXml(moveId, targetXml, "ppt_y", `#ppt_y-${drift}`, "#ppt_y", dur)
            : step.from === "right"
              ? buildLinearAnimXml(moveId, targetXml, "ppt_x", `#ppt_x+${drift}`, "#ppt_x", dur)
              : buildLinearAnimXml(moveId, targetXml, "ppt_x", `#ppt_x-${drift}`, "#ppt_x", dur);
      behaviors +=
        axisAnim +
        `<p:animEffect transition="in" filter="fade"><p:cBhvr>` +
        `<p:cTn id="${fadeId}" dur="${dur}"/>` +
        `<p:tgtEl>${targetXml}</p:tgtEl>` +
        `</p:cBhvr></p:animEffect>`;
    } else {
      // Fly In from edge (PowerPoint presetID=2)
      const origin: AnimationOrigin = step.from ?? "bottom";
      presetId = "2";
      presetSubtype = flyPresetSubtype(origin);
      const animXId = allocId();
      const animYId = allocId();
      const startX =
        origin === "right" ? "1+#ppt_w/2" : origin === "left" ? "0-#ppt_w/2" : "#ppt_x";
      const startY =
        origin === "bottom" ? "1+#ppt_h/2" : origin === "top" ? "0-#ppt_h/2" : "#ppt_y";
      behaviors +=
        buildLinearAnimXml(animXId, targetXml, "ppt_x", startX, "#ppt_x", dur) +
        buildLinearAnimXml(animYId, targetXml, "ppt_y", startY, "#ppt_y", dur);
    }

    currentBeat.effectXmls.push(
      `<p:par><p:cTn id="${effectNodeId}" presetID="${presetId}" presetClass="entr" ` +
        `presetSubtype="${presetSubtype}" fill="hold" grpId="0" nodeType="${nodeType}">` +
        `<p:stCondLst><p:cond delay="${effectDelayMs}"/></p:stCondLst>` +
        `<p:childTnLst>${behaviors}</p:childTnLst></p:cTn></p:par>`,
    );
  }

  const groupXmls = clickGroups.map((group) => {
    const outerParId = allocId();
    const outerCond = group.autoStart
      ? `<p:cond evt="onBegin" delay="0"><p:tn val="${mainSeqId}"/></p:cond>`
      : '<p:cond delay="indefinite"/>';
    const beatsXml = group.beats
      .map((beat) => {
        const innerParId = allocId();
        return (
          `<p:par><p:cTn id="${innerParId}" fill="hold">` +
          `<p:stCondLst><p:cond delay="${beat.startDelayMs}"/></p:stCondLst>` +
          `<p:childTnLst>${beat.effectXmls.join("")}</p:childTnLst></p:cTn></p:par>`
        );
      })
      .join("");
    return (
      `<p:par><p:cTn id="${outerParId}" fill="hold">` +
      `<p:stCondLst>${outerCond}</p:stCondLst>` +
      `<p:childTnLst>${beatsXml}</p:childTnLst></p:cTn></p:par>`
    );
  });

  const bldItems = [...bldEntries.entries()].map(([spid, mode]) =>
    mode === "p"
      ? `<p:bldP spid="${spid}" grpId="0" build="p"/>`
      : `<p:bldP spid="${spid}" grpId="0" animBg="1"/>`,
  );
  const bldLstXml = bldItems.length > 0 ? `<p:bldLst>${bldItems.join("")}</p:bldLst>` : "";

  const timingXml =
    `<p:timing><p:tnLst><p:par><p:cTn id="${tmRootId}" dur="indefinite" restart="never" nodeType="tmRoot">` +
    `<p:childTnLst><p:seq concurrent="1" nextAc="seek">` +
    `<p:cTn id="${mainSeqId}" dur="indefinite" nodeType="mainSeq">` +
    `<p:childTnLst>${groupXmls.join("")}</p:childTnLst></p:cTn>` +
    `<p:prevCondLst><p:cond evt="onPrev" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:prevCondLst>` +
    `<p:nextCondLst><p:cond evt="onNext" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:nextCondLst>` +
    `</p:seq></p:childTnLst></p:cTn></p:par></p:tnLst>${bldLstXml}</p:timing>`;

  return { timingXml, warningIds };
}
