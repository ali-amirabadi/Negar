import { parseDocument } from "yaml";
import { z } from "zod";
import { createDiagnostic, type Diagnostic, type SourceLocation } from "../diagnostics.ts";
import type {
  AlgoGraphEdge,
  AlgoGraphNode,
  AlgorithmElement,
  BfsStep,
  Direction,
  MergeSortStep,
} from "../ir.ts";

const MergeSortSpecSchema = z.strictObject({
  title: z.exactOptional(z.string()),
  input: z.array(z.number().finite()).min(2).max(12),
});

const BfsSpecSchema = z.strictObject({
  title: z.exactOptional(z.string()),
  start: z.string().min(1),
  edges: z.array(z.string().min(1)).min(1).max(32),
});

const MAX_STEPS = 24;

function buildMergeSortSteps(input: readonly number[], isFa: boolean): MergeSortStep[] {
  const arr = [...input];
  const steps: MergeSortStep[] = [
    {
      label: isFa ? `آرایه‌ی اولیه: [${arr.join("، ")}]` : `Initial array: [${arr.join(", ")}]`,
      array: [...arr],
      active: [],
      merged: [],
      rangeStart: 0,
      rangeEnd: arr.length - 1,
    },
  ];

  const mergeSort = (l: number, r: number): void => {
    if (l >= r || steps.length >= MAX_STEPS - 1) return;
    const mid = Math.floor((l + r) / 2);
    const activeSplit: number[] = [];
    for (let i = l; i <= r; i += 1) activeSplit.push(i);
    if (steps.length < MAX_STEPS - 1) {
      steps.push({
        label: isFa
          ? `تقسیم بازه‌ی [${l}..${r}] در میانه ${mid}`
          : `Split range [${l}..${r}] at mid ${mid}`,
        array: [...arr],
        active: activeSplit,
        merged: [],
        rangeStart: l,
        rangeEnd: r,
      });
    }
    mergeSort(l, mid);
    mergeSort(mid + 1, r);

    const left = arr.slice(l, mid + 1);
    const right = arr.slice(mid + 1, r + 1);
    let i = 0;
    let j = 0;
    let k = l;
    const mergedIndices: number[] = [];
    while (i < left.length && j < right.length) {
      const lv = left[i] ?? 0;
      const rv = right[j] ?? 0;
      if (lv <= rv) {
        arr[k] = lv;
        i += 1;
      } else {
        arr[k] = rv;
        j += 1;
      }
      mergedIndices.push(k);
      k += 1;
    }
    while (i < left.length) {
      arr[k] = left[i] ?? 0;
      mergedIndices.push(k);
      i += 1;
      k += 1;
    }
    while (j < right.length) {
      arr[k] = right[j] ?? 0;
      mergedIndices.push(k);
      j += 1;
      k += 1;
    }
    if (steps.length < MAX_STEPS - 1) {
      steps.push({
        label: isFa ? `ادغام مرتب‌شده‌ی بازه‌ی [${l}..${r}]` : `Merged sorted range [${l}..${r}]`,
        array: [...arr],
        active: [],
        merged: mergedIndices,
        rangeStart: l,
        rangeEnd: r,
      });
    }
  };

  mergeSort(0, arr.length - 1);
  steps.push({
    label: isFa
      ? `نتیجه‌ی نهایی مرتب‌شده: [${arr.join("، ")}]`
      : `Sorted result: [${arr.join(", ")}]`,
    array: [...arr],
    active: [],
    merged: arr.map((_, idx) => idx),
    rangeStart: 0,
    rangeEnd: arr.length - 1,
  });
  return steps;
}

function buildBfsLayoutAndSteps(
  start: string,
  edges: readonly AlgoGraphEdge[],
  isFa: boolean,
): { nodes: AlgoGraphNode[]; steps: BfsStep[] } {
  const nodeOrder: string[] = [start];
  const adj = new Map<string, string[]>();
  const ensureNode = (id: string): void => {
    if (!adj.has(id)) adj.set(id, []);
    if (!nodeOrder.includes(id)) nodeOrder.push(id);
  };
  ensureNode(start);
  for (const e of edges) {
    ensureNode(e.from);
    ensureNode(e.to);
    const list = adj.get(e.from);
    if (list && !list.includes(e.to)) list.push(e.to);
  }

  // Deterministic BFS level layout in normalized [0..1000, 0..320] coordinates.
  const depth = new Map<string, number>([[start, 0]]);
  const queue: string[] = [start];
  const visited: string[] = [];
  const steps: BfsStep[] = [
    {
      label: isFa
        ? `شروع از گره‌ی ${start}؛ صف: [${start}]`
        : `Start at ${start}; queue: [${start}]`,
      visited: [],
      queue: [start],
    },
  ];

  while (queue.length > 0 && steps.length < MAX_STEPS) {
    const u = queue.shift();
    if (u === undefined) break;
    if (!visited.includes(u)) visited.push(u);
    const added: string[] = [];
    for (const v of adj.get(u) ?? []) {
      if (!depth.has(v)) {
        depth.set(v, (depth.get(u) ?? 0) + 1);
      }
      if (!visited.includes(v) && !queue.includes(v)) {
        queue.push(v);
        added.push(v);
      }
    }
    const addedStr =
      added.length > 0
        ? isFa
          ? `؛ افزودن به صف: ${added.join("، ")}`
          : `; enqueue: ${added.join(", ")}`
        : "";
    steps.push({
      label: isFa ? `بازدید گره‌ی ${u}${addedStr}` : `Visit ${u}${addedStr}`,
      current: u,
      visited: [...visited],
      queue: [...queue],
    });
  }

  // Assign any unreachable nodes to the deepest layer + 1.
  let maxDepth = 0;
  for (const d of depth.values()) maxDepth = Math.max(maxDepth, d);
  for (const id of nodeOrder) {
    if (!depth.has(id)) depth.set(id, maxDepth + 1);
  }
  const layers = new Map<number, string[]>();
  for (const id of nodeOrder) {
    const d = depth.get(id) ?? 0;
    const bucket = layers.get(d) ?? [];
    bucket.push(id);
    layers.set(d, bucket);
  }
  const totalLayers = Math.max(1, layers.size);
  const nodes: AlgoGraphNode[] = [];
  const sortedDepths = [...layers.keys()].sort((a, b) => a - b);
  for (let lIdx = 0; lIdx < sortedDepths.length; lIdx += 1) {
    const d = sortedDepths[lIdx];
    const bucket = d !== undefined ? (layers.get(d) ?? []) : [];
    const y = totalLayers === 1 ? 140 : 45 + (lIdx / (totalLayers - 1)) * 210;
    for (let i = 0; i < bucket.length; i += 1) {
      const id = bucket[i];
      if (!id) continue;
      const x = ((i + 1) / (bucket.length + 1)) * 900 + 50;
      nodes.push({ id, x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 });
    }
  }

  return { nodes, steps };
}

/**
 * Parse a declarative `::: algorithm mergesort` or `::: algorithm bfs` block into a
 * validated `AlgorithmElement` with precomputed step states. Never executes code. Browser-safe.
 */
export function parseAlgorithmBlock(
  arg: string,
  rawSource: string,
  loc: SourceLocation,
  slideDir: Direction,
  elementId: string,
  diagnostics: Diagnostic[],
): AlgorithmElement | null {
  const kind = arg.trim().toLowerCase();
  if (kind !== "mergesort" && kind !== "bfs") {
    diagnostics.push(
      createDiagnostic(
        "NEG-ALGO-001",
        "error",
        `Unsupported algorithm '${arg.trim() || "(missing)"}'. Expected 'mergesort' or 'bfs'.`,
        loc,
        "Use `::: algorithm mergesort` or `::: algorithm bfs`.",
      ),
    );
    return null;
  }

  const doc = parseDocument(rawSource, { schema: "core", uniqueKeys: true, prettyErrors: false });
  if (doc.errors.length > 0) {
    diagnostics.push(
      createDiagnostic(
        "NEG-ALGO-001",
        "error",
        `Invalid YAML in '::: algorithm ${kind}': ${doc.errors[0]?.message ?? "syntax error"}.`,
        loc,
        kind === "mergesort"
          ? "Use `input: [8, 3, 5, 1]` and optional `title:`."
          : "Use `start: A`, `edges: ['A -> B, C']`, and optional `title:`.",
      ),
    );
    return null;
  }

  const isFa = slideDir === "rtl";
  if (kind === "mergesort") {
    const checked = MergeSortSpecSchema.safeParse(doc.toJS());
    if (!checked.success) {
      diagnostics.push(
        createDiagnostic(
          "NEG-ALGO-001",
          "error",
          `Invalid mergesort spec: ${checked.error.issues[0]?.message ?? "invalid input"}.`,
          loc,
          "Provide `input: [8, 3, 5, 1]` with 2 to 12 finite numbers.",
        ),
      );
      return null;
    }
    return {
      id: elementId,
      kind: "algorithm",
      algorithmType: "mergesort",
      ...(checked.data.title !== undefined ? { title: checked.data.title } : {}),
      mergeSortSteps: buildMergeSortSteps(checked.data.input, isFa),
      dir: slideDir,
      location: loc,
    };
  }

  const checked = BfsSpecSchema.safeParse(doc.toJS());
  if (!checked.success) {
    diagnostics.push(
      createDiagnostic(
        "NEG-ALGO-001",
        "error",
        `Invalid BFS spec: ${checked.error.issues[0]?.message ?? "invalid input"}.`,
        loc,
        "Provide `start: A` and `edges:` entries like `- A -> B, C`.",
      ),
    );
    return null;
  }

  const edges: AlgoGraphEdge[] = [];
  const allNodes = new Set<string>([checked.data.start.trim()]);
  for (const rawEdge of checked.data.edges) {
    const arrowIdx = rawEdge.indexOf("->");
    if (arrowIdx === -1) {
      diagnostics.push(
        createDiagnostic(
          "NEG-ALGO-001",
          "error",
          `Invalid BFS edge '${rawEdge}'. Expected 'FROM -> TO1, TO2'.`,
          loc,
          "Format edges as `- A -> B, C`.",
        ),
      );
      return null;
    }
    const from = rawEdge.slice(0, arrowIdx).trim();
    const targets = rawEdge
      .slice(arrowIdx + 2)
      .split(",")
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    if (!from || targets.length === 0) {
      diagnostics.push(
        createDiagnostic(
          "NEG-ALGO-001",
          "error",
          `Invalid BFS edge '${rawEdge}'. Source or target node is empty.`,
          loc,
          "Format edges as `- A -> B, C`.",
        ),
      );
      return null;
    }
    allNodes.add(from);
    for (const to of targets) {
      allNodes.add(to);
      edges.push({ from, to });
    }
  }

  if (allNodes.size < 2 || allNodes.size > 12) {
    diagnostics.push(
      createDiagnostic(
        "NEG-ALGO-001",
        "error",
        `BFS graph must contain between 2 and 12 nodes (got ${allNodes.size}).`,
        loc,
        "Adjust the graph edges to have 2–12 unique nodes.",
      ),
    );
    return null;
  }

  const { nodes, steps } = buildBfsLayoutAndSteps(checked.data.start.trim(), edges, isFa);
  return {
    id: elementId,
    kind: "algorithm",
    algorithmType: "bfs",
    ...(checked.data.title !== undefined ? { title: checked.data.title } : {}),
    bfsNodes: nodes,
    bfsEdges: edges,
    bfsSteps: steps,
    dir: slideDir,
    location: loc,
  };
}
