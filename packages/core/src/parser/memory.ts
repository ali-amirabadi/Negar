import { parseDocument } from "yaml";
import { z } from "zod";
import { createDiagnostic, type Diagnostic, type SourceLocation } from "../diagnostics.ts";
import type { Direction, MemoryElement, MemoryHeapObject, MemoryStackEntry } from "../ir.ts";

const RawStackItemSchema = z.string().min(1);
const RawHeapItemSchema = z.strictObject({
  id: z.string().min(1),
  label: z.exactOptional(z.string()),
  cells: z
    .array(z.union([z.string(), z.number(), z.boolean()]))
    .min(1)
    .max(16),
  highlight: z.exactOptional(
    z.union([z.number().int().nonnegative(), z.array(z.number().int().nonnegative())]),
  ),
});
const MemoryBlockSpecSchema = z.strictObject({
  title: z.exactOptional(z.string()),
  stack: z.exactOptional(z.array(RawStackItemSchema).max(12)),
  heap: z.exactOptional(z.array(RawHeapItemSchema).max(8)),
});

/**
 * Parse a declarative `::: memory` block (Stack frames, Heap array objects, and `ptr:<id>`
 * pointers) into a validated `MemoryElement`. Never executes code. Browser-safe.
 */
export function parseMemoryBlock(
  rawSource: string,
  loc: SourceLocation,
  slideDir: Direction,
  elementId: string,
  diagnostics: Diagnostic[],
): MemoryElement | null {
  if (rawSource.trim().length === 0) {
    diagnostics.push(
      createDiagnostic(
        "NEG-MEMORY-001",
        "error",
        "Empty '::: memory' directive block.",
        loc,
        "Add `stack:` and/or `heap:` entries inside `::: memory`.",
      ),
    );
    return null;
  }

  const doc = parseDocument(rawSource, { schema: "core", uniqueKeys: true, prettyErrors: false });
  if (doc.errors.length > 0) {
    const first = doc.errors[0];
    diagnostics.push(
      createDiagnostic(
        "NEG-MEMORY-001",
        "error",
        `Invalid YAML in '::: memory': ${first?.message ?? "syntax error"}.`,
        loc,
        "Check indentation and YAML list syntax under `stack:` and `heap:`.",
      ),
    );
    return null;
  }

  const checked = MemoryBlockSpecSchema.safeParse(doc.toJS());
  if (!checked.success) {
    const issue = checked.error.issues[0];
    diagnostics.push(
      createDiagnostic(
        "NEG-MEMORY-001",
        "error",
        `Invalid '::: memory' schema at '${issue?.path.join(".") || "block"}': ${issue?.message ?? "invalid value"}.`,
        loc,
        "Use `title:`, `stack:` (`- name = value` or `name = ptr:heap_id`), and `heap:` (`id`, `label`, `cells`, `highlight`).",
      ),
    );
    return null;
  }

  const spec = checked.data;
  const heap: MemoryHeapObject[] = (spec.heap ?? []).map((h) => {
    const highlightArr =
      h.highlight === undefined
        ? undefined
        : Array.isArray(h.highlight)
          ? h.highlight
          : [h.highlight];
    const validHighlights = highlightArr?.filter((i) => i >= 0 && i < h.cells.length);
    return {
      id: h.id.trim(),
      ...(h.label !== undefined ? { label: h.label } : {}),
      cells: h.cells.map((c) => String(c)),
      ...(validHighlights && validHighlights.length > 0 ? { highlight: validHighlights } : {}),
    };
  });
  const heapIds = new Set(heap.map((h) => h.id));

  const stack: MemoryStackEntry[] = [];
  for (const item of spec.stack ?? []) {
    const eqIdx = item.indexOf("=");
    if (eqIdx === -1) {
      diagnostics.push(
        createDiagnostic(
          "NEG-MEMORY-001",
          "error",
          `Invalid stack entry '${item}'. Expected 'name = value' or 'name = ptr:<heapId>'.`,
          loc,
          "Write entries such as `- arr = ptr:heap_arr` or `- x = 42`.",
        ),
      );
      return null;
    }
    const name = item.slice(0, eqIdx).trim();
    const rawVal = item.slice(eqIdx + 1).trim();
    if (!name) {
      diagnostics.push(
        createDiagnostic(
          "NEG-MEMORY-001",
          "error",
          `Stack entry '${item}' is missing a variable name.`,
          loc,
          "Provide a variable name before '='.",
        ),
      );
      return null;
    }
    if (rawVal.toLowerCase().startsWith("ptr:")) {
      const target = rawVal.slice(4).trim();
      if (!heapIds.has(target)) {
        diagnostics.push(
          createDiagnostic(
            "NEG-MEMORY-001",
            "error",
            `Stack pointer '${name}' references unknown heap object '${target}'.`,
            loc,
            `Define a heap object with \`id: ${target}\` or fix the pointer target.`,
          ),
        );
        return null;
      }
      stack.push({ name, value: `→ ${target}`, ptrTarget: target });
    } else {
      stack.push({ name, value: rawVal });
    }
  }

  if (stack.length === 0 && heap.length === 0) {
    diagnostics.push(
      createDiagnostic(
        "NEG-MEMORY-001",
        "error",
        "'::: memory' must define at least one stack entry or heap object.",
        loc,
        "Add entries under `stack:` or `heap:`.",
      ),
    );
    return null;
  }

  return {
    id: elementId,
    kind: "memory",
    ...(spec.title !== undefined ? { title: spec.title } : {}),
    stack,
    heap,
    dir: slideDir,
    location: loc,
  };
}
