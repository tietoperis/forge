import type { Task, WorkItem, WorkPlan } from "@forge/shared";
import { conflicts } from "./graph.ts";

/** v0.1 runs one work item at a time (SPEC ch. 9 and 18). */
export const VERSION_MAX_CONCURRENCY = 1;

const FINISHED = new Set<WorkItem["status"]>(["done", "cancelled"]);
const SCHEDULABLE = new Set<WorkItem["status"]>(["pending", "ready"]);

export type ScheduleLimits = {
  maxConcurrency: number;
  sharedPaths?: readonly string[];
  /** For interface conflicts (interfacesTouched). */
  tasks?: readonly Task[];
};

/**
 * Work items that may start now (SPEC ch. 5 and 9): pending, all dependencies done, no
 * write-area conflict with a running or an already picked item, within the concurrency limit.
 * Plan order breaks ties, so the result is deterministic.
 */
export function schedule(plan: WorkPlan, running: readonly string[], limits: ScheduleLimits): WorkItem[] {
  const byId = new Map(plan.items.map((item) => [item.id, item]));
  const sharedPaths = limits.sharedPaths ?? [];
  const tasks = new Map((limits.tasks ?? []).map((t) => [t.id, t]));
  const active = running.map((id) => byId.get(id)).filter((item): item is WorkItem => item !== undefined);
  const slots = limits.maxConcurrency - active.length;
  const picked: WorkItem[] = [];
  for (const item of plan.items) {
    if (picked.length >= slots) break;
    if (!SCHEDULABLE.has(item.status) || running.includes(item.id)) continue;
    if (!item.dependsOn.every((dep) => byId.get(dep)?.status === "done")) continue;
    if ([...active, ...picked].some((other) => conflicts(item, other, sharedPaths, tasks))) continue;
    picked.push(item);
  }
  return picked;
}

/** The concurrency ceiling: the smallest of plan, profile, configuration and version (SPEC ch. 9). */
export function effectiveConcurrency(limits: {
  plan: number;
  profile: number;
  config?: number | undefined;
  version?: number;
}): number {
  return Math.min(limits.plan, limits.profile, limits.config ?? Infinity, limits.version ?? VERSION_MAX_CONCURRENCY);
}

export type GraphStatus =
  | { status: "done" }
  | { status: "progress" }
  | { status: "stuck"; failed: string[]; blocked: string[] };

/** Whether the graph is finished, can progress, or cannot progress because of failed items. */
export function graphStatus(plan: WorkPlan): GraphStatus {
  if (plan.items.every((item) => FINISHED.has(item.status))) return { status: "done" };
  const byId = new Map(plan.items.map((item) => [item.id, item]));
  const failed = plan.items.filter((i) => i.status === "failed").map((i) => i.id);
  const blockedIds = new Set<string>();
  const isBlocked = (item: WorkItem, seen = new Set<string>()): boolean => {
    if (seen.has(item.id)) return false;
    seen.add(item.id);
    return item.dependsOn.some((dep) => {
      const d = byId.get(dep);
      return d !== undefined && (d.status === "failed" || d.status === "cancelled" || isBlocked(d, seen));
    });
  };
  for (const item of plan.items) {
    if (SCHEDULABLE.has(item.status) && isBlocked(item)) blockedIds.add(item.id);
  }
  const canProgress = plan.items.some(
    (item) => item.status === "running" || item.status === "merging" || (SCHEDULABLE.has(item.status) && !blockedIds.has(item.id)),
  );
  return canProgress ? { status: "progress" } : { status: "stuck", failed, blocked: [...blockedIds] };
}
