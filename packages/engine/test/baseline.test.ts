import { describe, expect, it } from "vitest";
import { PROFILES, WorkPlanSchema, defaultConfig, type BaselineFeatures, type Profile } from "@forge/shared";
import { PLANNING_KINDS, baselinePlan, computeBaseline, validateGraph } from "../src/index.ts";
import { task } from "./fixtures.ts";

const t = defaultConfig().orchestration.baseline;
const f = (over: Partial<BaselineFeatures> = {}): BaselineFeatures => ({
  mustRequirements: 10, components: 1, networkApi: false, ui: false, persistentState: false, externalIntegrations: 0, ...over,
});

describe("computeBaseline", () => {
  it("lands the K4 specs on S, M and L with the default thresholds", () => {
    // cli-bank: a CLI reading CSV and TOML files; library-api: CRUD API with a database; task-flow: UI + API + database.
    expect(computeBaseline(f({ mustRequirements: 17 }), t).profile).toBe("S");
    expect(computeBaseline(f({ mustRequirements: 16, networkApi: true, persistentState: true }), t).profile).toBe("M");
    expect(computeBaseline(f({ mustRequirements: 25, components: 3, networkApi: true, ui: true, persistentState: true }), t).profile).toBe("L");
  });

  it.each([
    [{ networkApi: true }, "M"],
    [{ ui: true }, "M"],
    [{ persistentState: true }, "M"],
    [{ externalIntegrations: 1 }, "M"],
    [{ components: 2 }, "M"],
    [{ mustRequirements: 25 }, "M"],
    [{ mustRequirements: 24 }, "S"],
    [{ ui: true, networkApi: true }, "M"],
    [{ ui: true, networkApi: true, persistentState: true }, "L"],
    [{ mustRequirements: 40 }, "L"],
    [{ components: 6 }, "L"],
    [{ components: 5 }, "M"],
  ] as const)("%j → %s", (over, profile) => {
    expect(computeBaseline(f(over), t).profile).toBe(profile);
  });

  it("explains its choice", () => {
    expect(computeBaseline(f({ networkApi: true, externalIntegrations: 2 }), t).reasons).toEqual(["network API", "2 external integration(s)"]);
    expect(computeBaseline(f(), t).reasons).toHaveLength(1);
  });

  it("uses configured thresholds", () => {
    const strict = { mustRequirements: { M: 5, L: 8 }, components: { M: 2, L: 6 } };
    expect(computeBaseline(f({ mustRequirements: 9 }), strict).profile).toBe("L");
  });
});

describe("baselinePlan", () => {
  const tasks = [
    task("T-01", { group: "cli", allowedPaths: ["src/parse.ts"] }),
    task("T-02", { group: "cli", allowedPaths: ["src/report.ts"], dependsOn: ["T-01"] }),
    task("T-03", { group: "rules", allowedPaths: ["src/rules.ts"] }),
  ];
  const ctx = { testPaths: ["tests/acceptance/**"], sharedPaths: ["package.json"], mechanisms: defaultConfig().mechanisms };

  it.each(["S", "M", "L"] as const)("%s contains exactly the floor after APPROVE", (profile: Profile) => {
    const p = baselinePlan(profile, tasks, ctx);
    expect(WorkPlanSchema.safeParse(p).success).toBe(true);
    validateGraph(p);
    const floor = PROFILES[profile].requiredKinds.filter((k) => !(PLANNING_KINDS as readonly string[]).includes(k));
    expect([...new Set(p.items.map((i) => i.kind))].sort()).toEqual([...floor].sort());
    expect(p.maxConcurrency).toBe(PROFILES[profile].maxConcurrency);
    expect(p.baselineProfile).toBe(profile);
    expect(p.profile).toBe(profile);
  });

  it("S runs tests, one implement item per task in dependency order, gates, then the review", () => {
    const p = baselinePlan("S", tasks, ctx);
    expect(p.items.map((i) => i.id)).toEqual(["W-tests", "W-impl-T-01", "W-impl-T-02", "W-impl-T-03", "W-verify", "W-review"]);
    const byId = new Map(p.items.map((i) => [i.id, i]));
    expect(byId.get("W-impl-T-02")!.dependsOn).toEqual(["W-impl-T-01"]);
    expect(byId.get("W-impl-T-01")!.dependsOn).toEqual([]);
    expect(byId.get("W-verify")!.dependsOn).toEqual(["W-tests", "W-impl-T-01", "W-impl-T-02", "W-impl-T-03"]);
    expect(byId.get("W-review")!.dependsOn).toEqual(["W-verify"]);
  });

  it("gives the Implementer its task's paths plus shared paths and a group session", () => {
    const impl = baselinePlan("S", tasks, ctx).items.find((i) => i.id === "W-impl-T-03")!;
    expect(impl).toMatchObject({ role: "implementer", writablePaths: ["src/rules.ts", "package.json"], session: { group: "rules" }, taskIds: ["T-03"] });
  });

  it("checking roles are read-only or test-only and always start fresh", () => {
    const p = baselinePlan("L", tasks, ctx);
    for (const i of p.items.filter((x) => x.role === "reviewer" || x.role === "ui-reviewer")) {
      expect(i).toMatchObject({ writablePaths: [], session: "new" });
    }
    expect(p.items.find((i) => i.kind === "tests")).toMatchObject({ role: "test-author", writablePaths: ["tests/acceptance/**"], session: "new" });
    expect(p.items.find((i) => i.kind === "final_verify")!.role).toBeUndefined();
  });

  it("M and L build the skeleton first after the conventions", () => {
    const p = baselinePlan("M", tasks, ctx);
    const byId = new Map(p.items.map((i) => [i.id, i]));
    expect(byId.get("W-skeleton")!.dependsOn).toEqual(["W-conventions"]);
    expect(byId.get("W-tests")!.dependsOn).toEqual(["W-skeleton"]);
    expect(byId.get("W-impl-T-01")!.dependsOn).toContain("W-skeleton");
  });

  it("does not make the Implementer wait for the acceptance tests", () => {
    const p = baselinePlan("S", tasks, ctx);
    expect(p.items.filter((i) => i.kind === "implement").every((i) => !i.dependsOn.includes("W-tests"))).toBe(true);
  });

  it("sessionContinuity: false gives every implement item a new session", () => {
    const p = baselinePlan("S", tasks, { ...ctx, mechanisms: { ...ctx.mechanisms, sessionContinuity: false } });
    expect(p.items.filter((i) => i.kind === "implement").every((i) => i.session === "new")).toBe(true);
  });

  it("adds a serializing dependency for tasks with overlapping paths", () => {
    const overlapping = [task("T-01", { allowedPaths: ["src/**"] }), task("T-02", { allowedPaths: ["src/b.ts"] })];
    const p = baselinePlan("S", overlapping, ctx);
    expect(p.items.find((i) => i.id === "W-impl-T-02")!.dependsOn).toEqual(["W-impl-T-01"]);
  });
});
