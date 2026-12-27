import type { AnimationEffect, AnimationOrigin, AnimationStep } from "@negar/core";

export interface ScheduledHtmlEffect {
  readonly targetId: string;
  readonly effect: AnimationEffect;
  readonly from?: AnimationOrigin;
  readonly startOffsetMs: number;
  readonly durationMs: number;
}

export interface ScheduledClickGroup {
  readonly autoStart: boolean;
  readonly effects: ScheduledHtmlEffect[];
}

/**
 * Build click-group timing schedule mirroring `@negar/pptx` (`timing.ts`) exactly:
 * - `click`: starts a new click group at offset 0.
 * - `with`: runs concurrently with the previous effect inside the current group
 *   starting at `prevStart + step.delayMs`.
 * - `after`: runs inside the current group (no extra click) starting at
 *   `prevEnd + step.delayMs`.
 * - If the very first animation on a slide is `with` or `after`, `autoStart` is true.
 */
export function buildHtmlAnimationSchedule(steps: readonly AnimationStep[]): ScheduledClickGroup[] {
  const ordered = [...steps].sort((a, b) => a.order - b.order);
  const groups: ScheduledClickGroup[] = [];
  let currentGroup: ScheduledClickGroup | null = null;
  let lastStartMs = 0;
  let lastEndMs = 0;

  for (const step of ordered) {
    const dur = step.effect === "appear" ? 0 : Math.max(0, step.durationMs);
    let startOffsetMs = 0;

    if (step.trigger === "click" || !currentGroup) {
      const autoStart = step.trigger !== "click" && groups.length === 0;
      currentGroup = { autoStart, effects: [] };
      groups.push(currentGroup);
      startOffsetMs = Math.max(0, step.delayMs);
      lastStartMs = startOffsetMs;
      lastEndMs = startOffsetMs + dur;
    } else if (step.trigger === "with") {
      startOffsetMs = lastStartMs + Math.max(0, step.delayMs);
      lastEndMs = Math.max(lastEndMs, startOffsetMs + dur);
    } else {
      startOffsetMs = lastEndMs + Math.max(0, step.delayMs);
      lastStartMs = startOffsetMs;
      lastEndMs = startOffsetMs + dur;
    }

    currentGroup.effects.push({
      targetId: step.targetId,
      effect: step.effect,
      ...(step.from !== undefined ? { from: step.from } : {}),
      startOffsetMs,
      durationMs: dur,
    });
  }

  return groups;
}
