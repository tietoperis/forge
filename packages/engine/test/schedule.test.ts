import { describe, expect, it } from "vitest";
import { VERSION_MAX_CONCURRENCY, effectiveConcurrency, graphStatus, schedule } from "../src/index.ts";
import { plan, task, wi } from "./fixtures.ts";

const ids = (items: { id: string }[]) => items.map((i) => i.id);

describe("schedule", () => {
  it("picks only items whose dependencies are done, in plan order", () => {
    const p = plan([wi("c", { dependsOn: ["a"] }), wi("a"), wi("b"), wi("d", { dependsOn: ["b"], status: "pending" })]);
    expect(ids(schedule(p, [], { maxConcurrency: 4 }))).toEqual(["a", "b"]);
    const afterA = plan(p.items.map((i) => (i.id === "a" ? { ...i, status: "done" as const } : i)));
    expect(ids(schedule(afterA, [], { maxConcurrency: 4 }))).toEqual(["c", "b"]);
  });

  it("respects the concurrency limit, counting running items", () => {
    const p = plan([wi("a", { status: "running" }), wi("b"), wi("c")]);
    expect(ids(schedule(p, ["a"], { maxConcurrency: 2 }))).toEqual(["b"]);
    expect(schedule(p, ["a"], { maxConcurrency: 1 })).toEqual([]);
    expect(ids(schedule(plan([wi("b"), wi("c")]), [], { maxConcurrency: 1 }))).toEqual(["b"]);
  });

  it("does not start a writer whose write area overlaps a running or picked item", () => {
    const p = plan([
      wi("a", { status: "running", writablePaths: ["src/**"] }),
      wi("b", { writablePaths: ["src/b.ts"] }),
      wi("t1", { writablePaths: ["tests/a.ts"] }),
      wi("t2", { writablePaths: ["tests/**"] }),
    ]);
    expect(ids(schedule(p, ["a"], { maxConcurrency: 4 }))).toEqual(["t1"]);
  });

  it("does not let shared paths or read-only items block", () => {
    const p = plan([
      wi("a", { writablePaths: ["src/a.ts", "package.json"] }),
      wi("b", { writablePaths: ["src/b.ts", "package.json"] }),
      wi("r1", { kind: "review", role: "reviewer", writablePaths: [] }),
      wi("r2", { kind: "review", role: "reviewer", writablePaths: [] }),
    ]);
    expect(ids(schedule(p, [], { maxConcurrency: 4, sharedPaths: ["package.json"] }))).toEqual(["a", "b", "r1", "r2"]);
  });

  it("serializes implement items whose tasks touch the same interface", () => {
    const tasks = [task("T-1", { interfacesTouched: ["api"] }), task("T-2", { interfacesTouched: ["api"] })];
    const p = plan([wi("a", { taskIds: ["T-1"] }), wi("b", { taskIds: ["T-2"] })]);
    expect(ids(schedule(p, [], { maxConcurrency: 4, tasks }))).toEqual(["a"]);
  });

  it("skips finished, failed and running items", () => {
    const p = plan([wi("a", { status: "done" }), wi("b", { status: "failed" }), wi("c", { status: "running" }), wi("d", { status: "cancelled" })]);
    expect(schedule(p, ["c"], { maxConcurrency: 4 })).toEqual([]);
  });
});

describe("effectiveConcurrency", () => {
  it("is the smallest of plan, profile, configuration and version", () => {
    expect(VERSION_MAX_CONCURRENCY).toBe(1);
    expect(effectiveConcurrency({ plan: 3, profile: 3 })).toBe(1);
    expect(effectiveConcurrency({ plan: 3, profile: 2, version: 4 })).toBe(2);
    expect(effectiveConcurrency({ plan: 4, profile: 4, config: 2, version: 4 })).toBe(2);
    expect(effectiveConcurrency({ plan: 1, profile: 4, version: 4 })).toBe(1);
  });
});

describe("graphStatus", () => {
  it("is done when every item is done or cancelled", () => {
    expect(graphStatus(plan([wi("a", { status: "done" }), wi("b", { status: "cancelled" })]))).toEqual({ status: "done" });
  });

  it("can progress while something is runnable or running", () => {
    expect(graphStatus(plan([wi("a", { status: "running" })])).status).toBe("progress");
    expect(graphStatus(plan([wi("a", { status: "failed" }), wi("b")])).status).toBe("progress");
  });

  it("is stuck when everything left depends on a failed item", () => {
    const p = plan([wi("a", { status: "failed" }), wi("b", { dependsOn: ["a"] }), wi("c", { dependsOn: ["b"] })]);
    expect(graphStatus(p)).toEqual({ status: "stuck", failed: ["a"], blocked: ["b", "c"] });
  });
});
