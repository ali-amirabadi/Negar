export type EntranceEffect =
  | { kind: "fade"; spid: string; durationMs?: number }
  | { kind: "appear"; spid: string }
  | { kind: "flyBottom"; spid: string; durationMs?: number };

export function buildFadeTransitionXml(speed: "slow" | "med" | "fast" = "med"): string {
  return `<p:transition spd="${speed}"><p:fade/></p:transition>`;
}

export function buildClickTimingXml(steps: EntranceEffect[]): string {
  let nextId = 1;
  const id = () => String(nextId++);

  const tmRootId = id();
  const mainSeqId = id();

  const stepXmls: string[] = [];
  const bldPs: string[] = [];

  for (const step of steps) {
    const outerParId = id();
    const innerParId = id();
    const effectNodeId = id();
    const setNodeId = id();

    let presetId = "10";
    let presetSubtype = "0";
    let behaviors = "";

    const visibilitySet = `<p:set><p:cBhvr><p:cTn id="${setNodeId}" dur="1" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst></p:cTn><p:tgtEl><p:spTgt spid="${step.spid}"/></p:tgtEl><p:attrNameLst><p:attrName>style.visibility</p:attrName></p:attrNameLst></p:cBhvr><p:to><p:strVal val="visible"/></p:to></p:set>`;

    if (step.kind === "appear") {
      presetId = "1";
      presetSubtype = "0";
      behaviors = visibilitySet;
    } else if (step.kind === "fade") {
      presetId = "10";
      presetSubtype = "0";
      const dur = step.durationMs ?? 500;
      const animId = id();
      behaviors =
        visibilitySet +
        `<p:animEffect transition="in" filter="fade"><p:cBhvr><p:cTn id="${animId}" dur="${dur}"/><p:tgtEl><p:spTgt spid="${step.spid}"/></p:tgtEl></p:cBhvr></p:animEffect>`;
    } else {
      // Fly In from bottom (PowerPoint built-in presetID=2, presetSubtype=4)
      presetId = "2";
      presetSubtype = "4";
      const dur = step.durationMs ?? 500;
      const animXId = id();
      const animYId = id();
      behaviors =
        visibilitySet +
        `<p:anim calcmode="lin" valueType="num"><p:cBhvr additive="base"><p:cTn id="${animXId}" dur="${dur}" fill="hold"/><p:tgtEl><p:spTgt spid="${step.spid}"/></p:tgtEl><p:attrNameLst><p:attrName>ppt_x</p:attrName></p:attrNameLst></p:cBhvr><p:tavLst><p:tav tm="0"><p:val><p:strVal val="#ppt_x"/></p:val></p:tav><p:tav tm="100000"><p:val><p:strVal val="#ppt_x"/></p:val></p:tav></p:tavLst></p:anim>` +
        `<p:anim calcmode="lin" valueType="num"><p:cBhvr additive="base"><p:cTn id="${animYId}" dur="${dur}" fill="hold"/><p:tgtEl><p:spTgt spid="${step.spid}"/></p:tgtEl><p:attrNameLst><p:attrName>ppt_y</p:attrName></p:attrNameLst></p:cBhvr><p:tavLst><p:tav tm="0"><p:val><p:strVal val="1+#ppt_h/2"/></p:val></p:tav><p:tav tm="100000"><p:val><p:strVal val="#ppt_y"/></p:val></p:tav></p:tavLst></p:anim>`;
    }

    stepXmls.push(
      `<p:par><p:cTn id="${outerParId}" fill="hold"><p:stCondLst><p:cond delay="indefinite"/></p:stCondLst><p:childTnLst><p:par><p:cTn id="${innerParId}" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst><p:par><p:cTn id="${effectNodeId}" presetID="${presetId}" presetClass="entr" presetSubtype="${presetSubtype}" fill="hold" grpId="0" nodeType="clickEffect"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst>${behaviors}</p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn></p:par>`,
    );
    bldPs.push(`<p:bldP spid="${step.spid}" grpId="0" animBg="1"/>`);
  }

  return `<p:timing><p:tnLst><p:par><p:cTn id="${tmRootId}" dur="indefinite" restart="never" nodeType="tmRoot"><p:childTnLst><p:seq concurrent="1" nextAc="seek"><p:cTn id="${mainSeqId}" dur="indefinite" nodeType="mainSeq"><p:childTnLst>${stepXmls.join("")}</p:childTnLst></p:cTn><p:prevCondLst><p:cond evt="onPrev" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:prevCondLst><p:nextCondLst><p:cond evt="onNext" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:nextCondLst></p:seq></p:childTnLst></p:cTn></p:par></p:tnLst><p:bldLst>${bldPs.join("")}</p:bldLst></p:timing>`;
}
