import { describe, expect, it } from "vitest";
import { GraphError, pathsOverlap, staticPrefix, validateGraph, withSerializingDeps } from "../src/index.ts";
import { plan, task, wi } from "./fixtures.ts";

describe("validateGraph", () => {
  it("returns a topological order that keeps plan order", () => {
    const p = plan([wi("b", { dependsOn: ["a"] }), wi("a"), wi("c")]);
    expect(validateGraph(p)).toEqual(["a", "b", "c"]);
  });

  it.each([
    [[wi("a"), wi("a")], /duplicate work item id a/],
    [[wi("a", { dependsOn: ["x"] })], /a depends on unknown item x/],
    [[wi("a", { dependsOn: ["a"] })], /a depends on itself/],
    [[wi("a", { dependsOn: ["b"] }), wi("b", { dependsOn: ["a"] })], /dependency cycle among a, b/],
  ])("rejects a broken graph (%#)", (items, message) => {
    expect(() => validateGraph(plan(items))).toThrow(GraphError);
    expect(() => validateGraph(plan(items))).toThrow(message);
  });
});

describe("path overlap", () => {
  it("takes the static prefix of a glob", () => {
    expect(staticPrefix("src/api/**/*.ts")).toEqual(["src", "api"]);
    expect(staticPrefix("./src/a.ts")).toEqual(["src", "a.ts"]);
    expect(staticPrefix("**/*.ts")).toEqual([]);
  });

  it.each([
    [["src/**"], ["src/a.ts"], true],
    [["src/a.ts"], ["src/a.ts"], true],
    [["src/a.ts"], ["src/b.ts"], false],
    [["src/api/**"], ["src/ui/**"], false],
    [["src/api*"], ["src/apis/x.ts"], true],
    [["**/*.ts"], ["tests/x.ts"], true],
    [["src/a.ts"], ["src/a.tsx"], false],
    [[], ["src/**"], false],
  ])("%j vs %j overlap: %s", (a, b, expected) => {
    expect(pathsOverlap(a, b)).toBe(expected);
    expect(pathsOverlap(b, a)).toBe(expected);
  });
});

describe("withSerializingDeps", () => {
  it("orders two writers with overlapping paths in plan order", () => {
    const p = withSerializingDeps(plan([wi("a", { writablePaths: ["src/**"] }), wi("b", { writablePaths: ["src/b.ts"] })]), [], []);
    expect(p.items.find((i) => i.id === "b")!.dependsOn).toEqual(["a"]);
  });

  it("orders implement items whose tasks touch the same interface", () => {
    const tasks = [task("T-1", { interfacesTouched: ["cli.report"] }), task("T-2", { interfacesTouched: ["cli.report"] })];
    const p = withSerializingDeps(plan([wi("a", { taskIds: ["T-1"] }), wi("b", { taskIds: ["T-2"] })]), tasks, []);
    expect(p.items[1]!.dependsOn).toEqual(["a"]);
  });

  it("ignores shared paths, read-only items and existing orderings", () => {
    const shared = ["package.json"];
    const p = withSerializingDeps(
      plan([
        wi("a", { writablePaths: ["src/a.ts", "package.json"] }),
        wi("b", { writablePaths: ["src/b.ts", "package.json"] }),
        wi("r", { kind: "review", role: "reviewer", writablePaths: [] }),
        wi("c", { writablePaths: ["src/a.ts"], dependsOn: ["a"] }),
      ]),
      [],
      shared,
    );
    expect(p.items.map((i) => i.dependsOn)).toEqual([[], [], [], ["a"]]);
  });

  it("does not order the Test Author against implement items through task interfaces", () => {
    const tasks = [task("T-1", { interfacesTouched: ["cli"] })];
    const p = withSerializingDeps(
      plan([wi("tests", { kind: "tests", role: "test-author", taskIds: ["T-1"], writablePaths: ["tests/**"] }), wi("impl", { taskIds: ["T-1"] })]),
      tasks,
      [],
    );
    expect(p.items[1]!.dependsOn).toEqual([]);
  });

  it("never creates a cycle when the later item is already a dependency of the earlier one", () => {
    const p = withSerializingDeps(plan([wi("a", { writablePaths: ["src/**"], dependsOn: ["b"] }), wi("b", { writablePaths: ["src/**"] })]), [], []);
    expect(p.items.map((i) => i.dependsOn)).toEqual([["b"], []]);
  });
});
