import type { Deviation, Finding, ForgeEvent, Requirement, Task, WorkItem, WorkPlan } from "../src/index.ts";

export const requirement: Requirement = {
  id: "REQ-1",
  text: "The CLI prints the balance.",
  kind: "functional",
  priority: "must",
  acceptance: ["`bank balance` prints 0.00 for a new account"],
  source: "prompt",
};

export const task: Task = {
  id: "T-01",
  title: "Balance command",
  goal: "Implement `bank balance`.",
  requirementIds: ["REQ-1"],
  dependsOn: [],
  allowedPaths: ["src/commands/balance.ts"],
  group: "cli",
  interfacesTouched: ["cli.balance"],
  acceptance: ["prints 0.00 for a new account"],
  status: "pending",
  attempts: 0,
  planVersion: 1,
};

export const finding: Finding = {
  id: "F-1",
  severity: "high",
  source: "gate",
  mechanism: "gate.acceptance",
  requirementIds: ["REQ-1"],
  location: "src/commands/balance.ts:12",
  description: "Balance is printed without decimals.",
  fingerprint: "code_error:src/commands/balance.ts:expected 0.00",
  status: "open",
};

export const deviation: Deviation = {
  id: "D-1",
  taskId: "T-01",
  kind: "test",
  observed: "The test compares a parsed object to a string.",
  tests: [{ file: "tests/acceptance/balance.test.ts", name: "REQ-1 prints balance", claim: "compares wrong types" }],
  resolution: { decidedBy: "test-author", verdict: "test_fixed", affectedTasks: ["T-01"] },
};

export const event: ForgeEvent = {
  seq: 0,
  ts: "2026-11-27T10:00:00.000Z",
  type: "task.started",
  payload: { taskId: "T-01" },
};

export const implementItem: WorkItem = {
  id: "W-impl-1",
  kind: "implement",
  role: "implementer",
  dependsOn: ["W-plan"],
  taskIds: ["T-01"],
  inputs: [{ path: ".forge/plan.md", kind: "plan" }],
  writablePaths: ["src/commands/balance.ts"],
  session: { group: "cli" },
  status: "pending",
};

export const reviewItem: WorkItem = {
  id: "W-review-1",
  kind: "review",
  role: "reviewer",
  dependsOn: ["W-impl-1"],
  taskIds: ["T-01"],
  inputs: [],
  writablePaths: [],
  session: "new",
  status: "pending",
};

export const workPlan: WorkPlan = {
  version: 1,
  baselineProfile: "S",
  profile: "S",
  rationale: "One CLI component without persistent state.",
  maxConcurrency: 1,
  items: [implementItem, reviewItem],
};
