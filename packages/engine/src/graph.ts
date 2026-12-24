import type { Task, WorkItem, WorkPlan } from "@forge/shared";

export class GraphError extends Error {
  override name = "GraphError";
  readonly itemId: string | undefined;

  constructor(message: string, itemId?: string) {
    super(message);
    this.itemId = itemId;
  }
}

/**
 * Structural checks of a work graph: unique ids, existing dependencies, no cycles.
 * Returns the item ids in a topological order that keeps plan order where it can.
 */
export function validateGraph(plan: WorkPlan): string[] {
  const ids = new Set<string>();
  for (const item of plan.items) {
    if (ids.has(item.id)) throw new GraphError(`duplicate work item id ${item.id}`, item.id);
    ids.add(item.id);
  }
  for (const item of plan.items) {
    for (const dep of item.dependsOn) {
      if (dep === item.id) throw new GraphError(`${item.id} depends on itself`, item.id);
      if (!ids.has(dep)) throw new GraphError(`${item.id} depends on unknown item ${dep}`, item.id);
    }
  }
  const order: string[] = [];
  const done = new Set<string>();
  let remaining = [...plan.items];
  while (remaining.length > 0) {
    const next = remaining.find((item) => item.dependsOn.every((dep) => done.has(dep)));
    if (next === undefined) {
      throw new GraphError(`dependency cycle among ${remaining.map((i) => i.id).join(", ")}`, remaining[0]!.id);
    }
    order.push(next.id);
    done.add(next.id);
    remaining = remaining.filter((item) => item !== next);
  }
  return order;
}

const GLOB_CHARS = /[*?[{]/;

/** The path segments of a glob before its first wildcard, e.g. "src/api/**" → ["src", "api"]. */
export function staticPrefix(pattern: string): string[] {
  const segments = pattern.replace(/^\.\//, "").split("/").filter((s) => s.length > 0 && s !== ".");
  const index = segments.findIndex((s) => GLOB_CHARS.test(s));
  return index === -1 ? segments : segments.slice(0, index);
}

function nested(a: string[], b: string[]): boolean {
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) if (a[i] !== b[i]) return false;
  return true;
}

/**
 * Whether two sets of path globs may touch the same file. Conservative: compares the static
 * prefixes, so it may report an overlap that is not there, never the other way around.
 */
export function pathsOverlap(a: readonly string[], b: readonly string[]): boolean {
  return a.some((pa) => b.some((pb) => nested(staticPrefix(pa), staticPrefix(pb))));
}

/** Writable paths of an item without the plan's shared paths (those conflicts go to the merge, SPEC ch. 9). */
export function ownPaths(item: WorkItem, sharedPaths: readonly string[]): string[] {
  return item.writablePaths.filter((p) => !sharedPaths.includes(p));
}

/** Interfaces an implement item changes; other kinds (tests, review) change none. */
function interfacesOf(item: WorkItem, tasks: ReadonlyMap<string, Task>): Set<string> {
  if (item.kind !== "implement") return new Set();
  return new Set(item.taskIds.flatMap((id) => tasks.get(id)?.interfacesTouched ?? []));
}

/** Items in conflict: overlapping own write areas or a shared interface (SPEC ch. 9). */
export function conflicts(a: WorkItem, b: WorkItem, sharedPaths: readonly string[], tasks: ReadonlyMap<string, Task> = new Map()): boolean {
  const pa = ownPaths(a, sharedPaths);
  const pb = ownPaths(b, sharedPaths);
  if (pa.length === 0 || pb.length === 0) return false;
  if (pathsOverlap(pa, pb)) return true;
  const ia = interfacesOf(a, tasks);
  return [...interfacesOf(b, tasks)].some((i) => ia.has(i));
}

function reachable(plan: WorkPlan, from: string, to: string): boolean {
  const byId = new Map(plan.items.map((i) => [i.id, i]));
  const stack = [from];
  const seen = new Set<string>();
  while (stack.length > 0) {
    const id = stack.pop()!;
    if (id === to) return true;
    if (seen.has(id)) continue;
    seen.add(id);
    stack.push(...(byId.get(id)?.dependsOn ?? []));
  }
  return false;
}

/**
 * Adds a serializing dependency between two writing items whose own write areas overlap or
 * whose tasks touch the same interface, in plan order (SPEC ch. 9). Returns a new plan.
 */
export function withSerializingDeps(plan: WorkPlan, tasks: readonly Task[], sharedPaths: readonly string[]): WorkPlan {
  validateGraph(plan);
  const taskMap = new Map(tasks.map((t) => [t.id, t]));
  const items = plan.items.map((item) => ({ ...item, dependsOn: [...item.dependsOn] }));
  const current = (): WorkPlan => ({ ...plan, items });
  for (let j = 0; j < items.length; j++) {
    for (let i = 0; i < j; i++) {
      const earlier = items[i]!;
      const later = items[j]!;
      if (!conflicts(earlier, later, sharedPaths, taskMap)) continue;
      if (reachable(current(), later.id, earlier.id) || reachable(current(), earlier.id, later.id)) continue;
      later.dependsOn.push(earlier.id);
    }
  }
  const result = current();
  validateGraph(result);
  return result;
}
