import type { Task, WorkItem, WorkPlan } from "@forge/shared";

export function task(id: string, fields: Partial<Task> = {}): Task {
  return {
    id, title: id, goal: `implement ${id}`, requirementIds: ["REQ-1"], dependsOn: [], allowedPaths: [`src/${id}.ts`],
    group: "core", interfacesTouched: [], acceptance: ["works"], status: "pending", attempts: 0, planVersion: 1,
    ...fields,
  };
}

export function wi(id: string, fields: Partial<WorkItem> = {}): WorkItem {
  return {
    id, kind: "implement", role: "implementer", dependsOn: [], taskIds: [], inputs: [], writablePaths: [`src/${id}.ts`],
    session: "new", status: "pending", ...fields,
  };
}

export function plan(items: WorkItem[], fields: Partial<WorkPlan> = {}): WorkPlan {
  return { version: 1, baselineProfile: "S", profile: "S", rationale: "test", maxConcurrency: 4, items, ...fields };
}
