import type { BaselineFeatures, ForgeConfig, MechanismFlags, Profile, Task, WorkItem, WorkPlan } from "@forge/shared";
import { PROFILES } from "@forge/shared";
import { withSerializingDeps } from "./graph.ts";

export type BaselineThresholds = ForgeConfig["orchestration"]["baseline"];

export type Baseline = { profile: Profile; reasons: string[] };

/** The deterministic baseline profile (SPEC ch. 9, "Perustason säännöt"). */
export function computeBaseline(f: BaselineFeatures, t: BaselineThresholds): Baseline {
  const large: string[] = [];
  if (f.ui && f.networkApi && f.persistentState) large.push("UI, network API and persistent state");
  if (f.mustRequirements >= t.mustRequirements.L) large.push(`${f.mustRequirements} must requirements ≥ ${t.mustRequirements.L}`);
  if (f.components >= t.components.L) large.push(`${f.components} components ≥ ${t.components.L}`);
  if (large.length > 0) return { profile: "L", reasons: large };

  const medium: string[] = [];
  if (f.networkApi) medium.push("network API");
  if (f.ui) medium.push("user interface");
  if (f.persistentState) medium.push("persistent state");
  if (f.externalIntegrations > 0) medium.push(`${f.externalIntegrations} external integration(s)`);
  if (f.components >= t.components.M) medium.push(`${f.components} components ≥ ${t.components.M}`);
  if (f.mustRequirements >= t.mustRequirements.M) medium.push(`${f.mustRequirements} must requirements ≥ ${t.mustRequirements.M}`);
  if (medium.length > 0) return { profile: "M", reasons: medium };

  return { profile: "S", reasons: ["one component without UI, network API or persistent state"] };
}

/** Planning work items run in the PLAN phase, before tasks exist (SPEC ch. 9). */
export const PLANNING_KINDS = ["plan", "critique"] as const;

export type BaselinePlanContext = {
  /** Acceptance test directories (the plan's test paths); written only by the Test Author. */
  testPaths: readonly string[];
  sharedPaths: readonly string[];
  mechanisms: MechanismFlags;
  rationale?: string;
  version?: number;
};

function item(fields: Omit<WorkItem, "status" | "inputs"> & Partial<Pick<WorkItem, "inputs">>): WorkItem {
  return { inputs: [], status: "pending", ...fields };
}

/**
 * The baseline work plan of a profile (SPEC ch. 9): exactly the profile's floor for the work
 * after APPROVE. With concurrency 1 the plan order is the run order.
 */
export function baselinePlan(profile: Profile, tasks: readonly Task[], ctx: BaselinePlanContext): WorkPlan {
  const def = PROFILES[profile];
  const required = new Set<string>(def.requiredKinds);
  const allTaskPaths = [...new Set(tasks.flatMap((t) => t.allowedPaths))];
  const items: WorkItem[] = [];

  const skeletonDeps: string[] = [];
  if (required.has("conventions")) {
    items.push(item({ id: "W-conventions", kind: "conventions", role: "architect", dependsOn: [], taskIds: [], writablePaths: [], session: "new" }));
    skeletonDeps.push("W-conventions");
  }
  const afterSkeleton: string[] = [];
  if (required.has("skeleton")) {
    items.push(item({
      id: "W-skeleton", kind: "skeleton", role: "implementer", dependsOn: skeletonDeps, taskIds: [],
      writablePaths: [...allTaskPaths, ...ctx.sharedPaths], session: ctx.mechanisms.sessionContinuity ? { group: "skeleton" } : "new",
    }));
    afterSkeleton.push("W-skeleton");
  }
  if (required.has("tests")) {
    items.push(item({
      id: "W-tests", kind: "tests", role: "test-author", dependsOn: afterSkeleton, taskIds: tasks.map((t) => t.id),
      writablePaths: [...ctx.testPaths], session: "new",
    }));
  }
  const implId = (taskId: string) => `W-impl-${taskId}`;
  for (const task of tasks) {
    items.push(item({
      id: implId(task.id), kind: "implement", role: "implementer",
      dependsOn: [...afterSkeleton, ...task.dependsOn.map(implId)],
      taskIds: [task.id],
      writablePaths: [...task.allowedPaths, ...ctx.sharedPaths],
      session: ctx.mechanisms.sessionContinuity ? { group: task.group } : "new",
    }));
  }
  const buildItems = items.filter((i) => i.kind === "tests" || i.kind === "implement").map((i) => i.id);
  items.push(item({ id: "W-verify", kind: "final_verify", dependsOn: buildItems, taskIds: [], writablePaths: [], session: "new" }));
  if (required.has("review")) {
    items.push(item({ id: "W-review", kind: "review", role: "reviewer", dependsOn: ["W-verify"], taskIds: tasks.map((t) => t.id), writablePaths: [], session: "new" }));
  }
  if (required.has("ui_review")) {
    items.push(item({ id: "W-ui-review", kind: "ui_review", role: "ui-reviewer", dependsOn: ["W-verify"], taskIds: [], writablePaths: [], session: "new" }));
  }

  const plan: WorkPlan = {
    version: ctx.version ?? 1,
    baselineProfile: profile,
    profile,
    rationale: ctx.rationale ?? `baseline plan for profile ${profile}`,
    maxConcurrency: def.maxConcurrency,
    items,
  };
  return withSerializingDeps(plan, tasks, ctx.sharedPaths);
}

const ORDER: readonly Profile[] = ["S", "M", "L"];

/**
 * The chosen profile (SPEC ch. 7): the proposal when it is at most one step from the baseline,
 * otherwise one step from the baseline towards the proposal.
 */
export function chooseProfile(proposed: Profile, baseline: Profile): { profile: Profile; reason: string } {
  const p = ORDER.indexOf(proposed);
  const b = ORDER.indexOf(baseline);
  if (Math.abs(p - b) <= 1) {
    return { profile: proposed, reason: proposed === baseline ? "proposal equals the baseline" : `proposal ${proposed} is one step from the baseline ${baseline}` };
  }
  const moved = ORDER[b + Math.sign(p - b)]!;
  return { profile: moved, reason: `proposal ${proposed} is more than one step from the baseline ${baseline}; moved to ${moved}` };
}
