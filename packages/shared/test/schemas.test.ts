import { describe, expect, expectTypeOf, it } from "vitest";
import type { z } from "zod";
import {
  ArtifactRefSchema,
  DeviationSchema,
  FAILURE_KINDS,
  FailureKindSchema,
  FindingSchema,
  ForgeEventSchema,
  RequirementIdSchema,
  RequirementSchema,
  RoleIdSchema,
  TaskGraphFileSchema,
  TaskSchema,
  WorkItemSchema,
  WorkPlanSchema,
  type Requirement,
  type RoleId,
  type Task,
  type WorkItem,
  type WorkPlan,
} from "../src/index.ts";
import { deviation, event, finding, implementItem, requirement, reviewItem, task, workPlan } from "./fixtures.ts";

describe("Requirement", () => {
  it("accepts a valid requirement", () => {
    expect(RequirementSchema.parse(requirement)).toEqual(requirement);
  });

  it.each(["REQ-1", "REQ-12", "REQ-305"])("accepts id %s", (id) => {
    expect(RequirementIdSchema.safeParse(id).success).toBe(true);
  });

  it.each(["REQ-0", "REQ-01", "REQ--1", "REQ-1.5", "REQ-", "req-1", "R-1"])("rejects id %s", (id) => {
    expect(RequirementIdSchema.safeParse(id).success).toBe(false);
  });

  it("rejects an unknown priority and unknown keys", () => {
    expect(RequirementSchema.safeParse({ ...requirement, priority: "won't" }).success).toBe(false);
    expect(RequirementSchema.safeParse({ ...requirement, extra: 1 }).success).toBe(false);
  });
});

describe("Task", () => {
  it("accepts a valid task", () => {
    expect(TaskSchema.parse(task)).toEqual(task);
  });

  it("knows every status from SPEC ch. 4", () => {
    for (const status of [
      "pending", "ready", "running", "blocked", "needs_update",
      "verifying", "done", "failed", "escalated", "cancelled",
    ]) {
      expect(TaskSchema.safeParse({ ...task, status }).success).toBe(true);
    }
    expect(TaskSchema.safeParse({ ...task, status: "merging" }).success).toBe(false);
  });

  it("requires acceptance conditions and a non-negative integer attempt count", () => {
    const { acceptance: _omit, ...withoutAcceptance } = task;
    expect(TaskSchema.safeParse(withoutAcceptance).success).toBe(false);
    expect(TaskSchema.safeParse({ ...task, attempts: -1 }).success).toBe(false);
    expect(TaskSchema.safeParse({ ...task, attempts: 1.5 }).success).toBe(false);
  });

  it("stores sharedPaths next to the tasks in tasks.json", () => {
    const file = { planVersion: 1, sharedPaths: ["package.json", "pnpm-lock.yaml"], tasks: [task] };
    expect(TaskGraphFileSchema.parse(file)).toEqual(file);
    expect(TaskGraphFileSchema.safeParse({ planVersion: 1, tasks: [task] }).success).toBe(false);
  });
});

describe("Finding", () => {
  it("accepts a valid finding and one without location", () => {
    expect(FindingSchema.parse(finding)).toEqual(finding);
    const { location: _omit, ...withoutLocation } = finding;
    expect(FindingSchema.safeParse(withoutLocation).success).toBe(true);
  });

  it("requires the mechanism that found it", () => {
    expect(FindingSchema.safeParse({ ...finding, mechanism: "" }).success).toBe(false);
    const { mechanism: _omit, ...withoutMechanism } = finding;
    expect(FindingSchema.safeParse(withoutMechanism).success).toBe(false);
  });

  it("rejects an unknown severity or source", () => {
    expect(FindingSchema.safeParse({ ...finding, severity: "blocker" }).success).toBe(false);
    expect(FindingSchema.safeParse({ ...finding, source: "linter" }).success).toBe(false);
  });
});

describe("Deviation", () => {
  it("accepts a test deviation that names its tests", () => {
    expect(DeviationSchema.parse(deviation)).toEqual(deviation);
  });

  it("rejects a test deviation without tests", () => {
    const { tests: _omit, ...withoutTests } = deviation;
    const result = DeviationSchema.safeParse(withoutTests);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(["tests"]);
    expect(DeviationSchema.safeParse({ ...deviation, tests: [] }).success).toBe(false);
  });

  it("accepts other kinds without tests", () => {
    const { tests: _t, resolution: _r, ...rest } = deviation;
    expect(DeviationSchema.safeParse({ ...rest, kind: "interface", proposal: "Rename the flag." }).success).toBe(true);
  });

  it("requires decidedBy to be a catalog role", () => {
    const bad = { ...deviation, resolution: { ...deviation.resolution, decidedBy: "qa-bot" } };
    expect(DeviationSchema.safeParse(bad).success).toBe(false);
  });
});

describe("ForgeEvent", () => {
  it("accepts a valid event with any payload", () => {
    expect(ForgeEventSchema.parse(event)).toEqual(event);
    expect(ForgeEventSchema.safeParse({ ...event, payload: null }).success).toBe(true);
    expect(ForgeEventSchema.safeParse({ ...event, ts: "2026-11-27T12:00:00+02:00" }).success).toBe(true);
  });

  it("rejects a negative seq, a non-ISO timestamp and an undotted type", () => {
    expect(ForgeEventSchema.safeParse({ ...event, seq: -1 }).success).toBe(false);
    expect(ForgeEventSchema.safeParse({ ...event, ts: "27.11.2026 10:00" }).success).toBe(false);
    expect(ForgeEventSchema.safeParse({ ...event, type: "started" }).success).toBe(false);
  });
});

describe("WorkItem and WorkPlan", () => {
  it("accepts a valid work plan", () => {
    expect(WorkPlanSchema.parse(workPlan)).toEqual(workPlan);
  });

  it("knows needs_update as a work item status", () => {
    expect(WorkItemSchema.safeParse({ ...implementItem, status: "needs_update" }).success).toBe(true);
    expect(WorkItemSchema.safeParse({ ...implementItem, status: "blocked" }).success).toBe(false);
  });

  it.each(["reviewer", "test-author", "critic", "judge", "ui-reviewer"] as const)(
    "rejects a continued session for the checking role %s",
    (role) => {
      const result = WorkItemSchema.safeParse({ ...reviewItem, role, session: { group: "cli" } });
      expect(result.success).toBe(false);
      expect(result.error?.issues[0]?.path).toEqual(["session"]);
    },
  );

  it("allows the Implementer to continue a group session", () => {
    expect(WorkItemSchema.safeParse(implementItem).success).toBe(true);
    expect(WorkItemSchema.safeParse({ ...implementItem, session: "new" }).success).toBe(true);
  });

  it("rejects roles outside the catalog and unknown kinds", () => {
    expect(WorkItemSchema.safeParse({ ...implementItem, role: "security-reviewer" }).success).toBe(false);
    expect(WorkItemSchema.safeParse({ ...implementItem, kind: "deploy" }).success).toBe(false);
  });

  it("rejects a non-positive version or concurrency", () => {
    expect(WorkPlanSchema.safeParse({ ...workPlan, version: 0 }).success).toBe(false);
    expect(WorkPlanSchema.safeParse({ ...workPlan, maxConcurrency: 0 }).success).toBe(false);
    expect(WorkPlanSchema.safeParse({ ...workPlan, profile: "XL" }).success).toBe(false);
  });
});

describe("common types", () => {
  it("lists the failure classes of SPEC ch. 10", () => {
    expect(FAILURE_KINDS).toEqual([
      "code_error", "flaky_test", "environment", "invalid_output",
      "path_violation", "rate_limited", "plan_defect", "stuck",
    ]);
    expect(FailureKindSchema.safeParse("timeout").success).toBe(false);
  });

  it("requires a non-empty artifact path", () => {
    expect(ArtifactRefSchema.safeParse({ path: ".forge/spec.md" }).success).toBe(true);
    expect(ArtifactRefSchema.safeParse({ path: "" }).success).toBe(false);
  });
});

describe("types are derived from the schemas", () => {
  it("matches the SPEC shapes", () => {
    expectTypeOf<Requirement>().toEqualTypeOf<z.infer<typeof RequirementSchema>>();
    expectTypeOf<Requirement["id"]>().toEqualTypeOf<`REQ-${number}`>();
    expectTypeOf<Task["status"]>().toEqualTypeOf<
      "pending" | "ready" | "running" | "blocked" | "needs_update"
      | "verifying" | "done" | "failed" | "escalated" | "cancelled"
    >();
    expectTypeOf<WorkItem["session"]>().toEqualTypeOf<"new" | { group: string }>();
    expectTypeOf<WorkPlan["profile"]>().toEqualTypeOf<"S" | "M" | "L">();
    expectTypeOf<RoleId>().toEqualTypeOf<z.infer<typeof RoleIdSchema>>();
  });
});

describe("final_verify and roles", () => {
  const verify = { ...reviewItem, id: "W-verify", kind: "final_verify" as const, role: undefined, taskIds: [] };
  it("final_verify has no role", () => {
    const { role: _omit, ...withoutRole } = verify;
    expect(WorkItemSchema.safeParse(withoutRole).success).toBe(true);
    expect(WorkItemSchema.safeParse({ ...withoutRole, role: "reviewer" }).success).toBe(false);
  });
  it("every other kind needs a role", () => {
    const { role: _omit, ...withoutRole } = implementItem;
    expect(WorkItemSchema.safeParse(withoutRole).error?.issues[0]?.path).toEqual(["role"]);
  });
});
