// M4 scenarios: the sequential Engine loop on ScriptedRuntime answers and a real StateStore
// (SPEC ch. 9 and 15). Gates (M7) and the diff check (M5) are stubbed through the hooks.
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { defaultConfig, parseConfig, type ForgeConfig, type Task, type TaskGraphFile, type WorkItem } from "@forge/shared";
import { ScriptedRuntime, fail, ok, storeRecorder, type AgentRequest } from "@forge/runtime";
import { StateStore } from "@forge/state";
import { baselinePlan, runPlan, type AttemptContext, type RunPlanDeps } from "@forge/engine";

const Output = z.strictObject({ summary: z.string() });

function task(id: string, group: string, fields: Partial<Task> = {}): Task {
  return {
    id, title: id, goal: `implement ${id}`, requirementIds: ["REQ-1"], dependsOn: [], allowedPaths: [`src/${id}.ts`],
    group, interfacesTouched: [], acceptance: ["works"], status: "pending", attempts: 0, planVersion: 1, ...fields,
  };
}

let dir: string;
let store: StateStore;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "forge-engine-"));
  store = await StateStore.open(dir);
});
afterEach(async () => {
  await store.close();
  await rm(dir, { recursive: true, force: true });
});

const contexts: { itemId: string; ctx: AttemptContext }[] = [];
function requestFor(item: WorkItem, ctx: AttemptContext): AgentRequest<unknown> {
  contexts.push({ itemId: item.id, ctx });
  return {
    role: item.role!, model: "claude-sonnet-5-5", systemPrompt: "system", promptVersion: "test@0",
    prompt: `${item.id}${ctx.previous === undefined ? "" : ` (previous: ${ctx.previous.detail})`}`,
    cwd: dir, inputs: item.inputs, session: ctx.session, allowedTools: ["Read"], writablePaths: item.writablePaths,
    outputSchema: Output, limits: { maxTurns: 10 }, ...(item.taskIds.length === 1 ? { taskId: item.taskIds[0] } : {}),
  };
}

async function seed(tasks: Task[], config: ForgeConfig = defaultConfig()): Promise<void> {
  const taskFile: TaskGraphFile = { planVersion: 1, sharedPaths: ["package.json"], tasks };
  const plan = baselinePlan("S", tasks, { testPaths: ["tests/**"], sharedPaths: taskFile.sharedPaths, mechanisms: config.mechanisms });
  await store.commit({ type: "plan.approved" }, [{ doc: "tasks", value: taskFile }, { doc: "workplan", value: plan }]);
}

function deps(runtime: ScriptedRuntime, extra: Partial<RunPlanDeps> = {}): RunPlanDeps {
  return { store, runtime, config: defaultConfig(), profile: "S", requestFor, ...extra };
}

const done = ok({ summary: "done" });
const statuses = async () => Object.fromEntries((await store.read("workplan"))!.items.map((i) => [i.id, i.status]));

beforeEach(() => {
  contexts.length = 0;
});

describe("an S plan runs to the end", () => {
  it("runs items in dependency order with one Implementer session per group", async () => {
    await seed([task("T-01", "cli"), task("T-02", "cli", { dependsOn: ["T-01"] }), task("T-03", "rules")]);
    const runtime = new ScriptedRuntime(
      [
        { role: "test-author", returns: done },
        { role: "implementer", task: "T-01", returns: done },
        { role: "implementer", task: "T-02", returns: done },
        { role: "implementer", task: "T-03", returns: done },
        { role: "reviewer", returns: ok({ summary: "no findings" }) },
      ],
      { recorder: storeRecorder(store) },
    );
    const verified: string[] = [];
    const outcome = await runPlan(deps(runtime, { runEngineItem: (item) => (verified.push(item.id), Promise.resolve({ ok: true })) }));

    expect(outcome).toEqual({ status: "done" });
    runtime.assertDone();
    expect(verified).toEqual(["W-verify"]);
    const [t01, t02, t03] = runtime.calls.filter((c) => c.role === "implementer");
    expect(t01!.session).toBe("new");
    expect(t02!.session).toEqual({ resume: t01!.sessionId });
    expect(t03!.session).toBe("new");
    expect(t03!.sessionId).not.toBe(t01!.sessionId);
    expect(runtime.calls.find((c) => c.role === "reviewer")!.session).toBe("new");

    expect(Object.values(await statuses()).every((s) => s === "done")).toBe(true);
    const sessions = (await store.read("sessions"))!;
    expect(Object.keys(sessions).sort()).toEqual(["cli", "rules"]);
    expect(sessions.cli!.sessionId).toBe(t01!.sessionId);

    const types = (await store.events()).map((e) => e.type);
    expect(types.filter((t) => t === "workitem.done")).toHaveLength(6);
    expect(types.filter((t) => t === "agent.finished")).toHaveLength(5);
    expect(types.at(-1)).toBe("engine.plan_done");
  });
});

describe("retries and exhausted attempts", () => {
  it("retries a failed check in the same session, then succeeds", async () => {
    await seed([task("T-01", "cli")]);
    const runtime = new ScriptedRuntime([
      { role: "test-author", returns: done },
      { role: "implementer", task: "T-01", returns: done },
      { role: "implementer", task: "T-01", returns: done },
      { role: "reviewer", returns: done },
    ]);
    let checks = 0;
    const outcome = await runPlan(deps(runtime, {
      afterItem: (item) =>
        Promise.resolve(item.kind === "implement" && checks++ === 0 ? { ok: false, failure: "code_error", detail: "unit: TypeError at src/T-01.ts:3" } : { ok: true }),
    }));
    expect(outcome).toEqual({ status: "done" });
    const [first, second] = runtime.calls.filter((c) => c.role === "implementer");
    expect(second!.session).toEqual({ resume: first!.sessionId });
    expect(contexts.find((c) => c.itemId === "W-impl-T-01" && c.ctx.attempt === 2)!.ctx.previous).toEqual({
      failure: "code_error", detail: "unit: TypeError at src/T-01.ts:3",
    });
  });

  it("stops for the user after maxAttempts and blocks dependent items", async () => {
    await seed([task("T-01", "cli"), task("T-02", "cli", { dependsOn: ["T-01"] })]);
    const runtime = new ScriptedRuntime([
      { role: "test-author", returns: done },
      { role: "implementer", returns: fail("agent_error", "boom 1") },
      { role: "implementer", returns: fail("max_turns", "boom 2") },
      { role: "implementer", returns: fail("agent_error", "boom 3") },
    ]);
    const outcome = await runPlan(deps(runtime));
    expect(outcome).toEqual({ status: "awaiting_user", reason: "attempts_exhausted", itemId: "W-impl-T-01", detail: "boom 3" });
    runtime.assertDone();
    expect(await statuses()).toMatchObject({ "W-impl-T-01": "failed", "W-impl-T-02": "pending" });

    // A later run sees that nothing can progress.
    const again = await runPlan(deps(new ScriptedRuntime([])));
    expect(again).toMatchObject({ status: "awaiting_user", reason: "stuck" });
  });
});

describe("limits pause and the run continues after a restart", () => {
  it("returns paused_limit and resumes the Implementer session on the next run", async () => {
    await seed([task("T-01", "cli"), task("T-02", "cli")]);
    const first = new ScriptedRuntime([
      { role: "test-author", returns: done },
      { role: "implementer", task: "T-01", returns: done },
      { role: "implementer", task: "T-02", returns: fail("rate_limited", "You've hit your session limit", { resetsAt: "2026-11-27T20:00:00.000Z" }) },
    ]);
    expect(await runPlan(deps(first))).toEqual({ status: "paused_limit", itemId: "W-impl-T-02", resetsAt: "2026-11-27T20:00:00.000Z" });
    expect(await statuses()).toMatchObject({ "W-impl-T-01": "done", "W-impl-T-02": "pending" });
    const cliSession = first.calls.find((c) => c.taskId === "T-01")!.sessionId;

    // Restart: a new store and a new runtime that knows the sessions from before.
    await store.close();
    store = await StateStore.open(dir);
    expect((await store.read("sessions"))!.cli!.sessionId).toBe(cliSession);
    const second = new ScriptedRuntime(
      [
        { role: "implementer", task: "T-02", returns: done },
        { role: "reviewer", returns: done },
      ],
      { knownSessions: [cliSession] },
    );
    expect(await runPlan(deps(second))).toEqual({ status: "done" });
    expect(second.calls.find((c) => c.taskId === "T-02")!.session).toEqual({ resume: cliSession });
  });

  it("requeues an item left running by a crash", async () => {
    await seed([task("T-01", "cli")]);
    const plan = (await store.read("workplan"))!;
    const crashed = { ...plan, items: plan.items.map((i) => (i.id === "W-tests" ? { ...i, status: "running" as const } : i)) };
    await store.commit({ type: "workitem.started" }, [{ doc: "workplan", value: crashed }]);
    const runtime = new ScriptedRuntime([
      { role: "test-author", returns: done },
      { role: "implementer", returns: done },
      { role: "reviewer", returns: done },
    ]);
    expect(await runPlan(deps(runtime))).toEqual({ status: "done" });
    expect((await store.events()).some((e) => e.type === "workitem.requeued")).toBe(true);
  });
});

describe("agent-run cap", () => {
  it("stops before exceeding build.agentRuns", async () => {
    const config = parseConfig({ build: { agentRuns: { base: 2, perTask: 0, ceiling: 2 } } });
    await seed([task("T-01", "cli"), task("T-02", "cli")], config);
    const runtime = new ScriptedRuntime([{ role: "test-author", returns: done }, { role: "implementer", returns: done }]);
    expect(await runPlan(deps(runtime, { config }))).toEqual({ status: "budget_exceeded", agentRuns: 2, cap: 2 });
    runtime.assertDone();
    expect((await store.events()).some((e) => e.type === "budget.exceeded")).toBe(true);
  });

  it("counts runs of earlier engine runs from the event log", async () => {
    const config = parseConfig({ build: { agentRuns: { base: 3, perTask: 0, ceiling: 3 } } });
    await seed([task("T-01", "cli"), task("T-02", "cli")], config);
    const first = new ScriptedRuntime([
      { role: "test-author", returns: done },
      { role: "implementer", returns: fail("rate_limited", "limit") },
    ]);
    expect((await runPlan(deps(first, { config }))).status).toBe("paused_limit");
    const second = new ScriptedRuntime([{ role: "implementer", returns: done }]);
    expect(await runPlan(deps(second, { config }))).toEqual({ status: "budget_exceeded", agentRuns: 3, cap: 3 });
  });
});

describe("mechanism flags", () => {
  it("sessionContinuity: false starts a new Implementer session for every item", async () => {
    const config = parseConfig({ mechanisms: { sessionContinuity: false } });
    await seed([task("T-01", "cli"), task("T-02", "cli")], config);
    const runtime = new ScriptedRuntime([
      { role: "test-author", returns: done },
      { role: "implementer", returns: done },
      { role: "implementer", returns: done },
      { role: "reviewer", returns: done },
    ]);
    expect(await runPlan(deps(runtime, { config }))).toEqual({ status: "done" });
    expect(runtime.calls.filter((c) => c.role === "implementer").map((c) => c.session)).toEqual(["new", "new"]);
    expect(await store.read("sessions")).toBeUndefined();
  });
});

describe("dependencies", () => {
  it("runs a task after the task it depends on even when it is listed first", async () => {
    await seed([task("T-02", "cli", { dependsOn: ["T-01"] }), task("T-01", "cli")]);
    const runtime = new ScriptedRuntime([
      { role: "test-author", returns: done },
      { role: "implementer", task: "T-01", returns: done },
      { role: "implementer", task: "T-02", returns: done },
      { role: "reviewer", returns: done },
    ]);
    expect(await runPlan(deps(runtime))).toEqual({ status: "done" });
    expect(runtime.calls.filter((c) => c.role === "implementer").map((c) => c.taskId)).toEqual(["T-01", "T-02"]);
  });
});

describe("write areas", () => {
  it("orders tasks with overlapping write areas even without a declared dependency", async () => {
    await seed([task("T-01", "a", { allowedPaths: ["src/**"] }), task("T-02", "b", { allowedPaths: ["src/b.ts"] })]);
    const plan = (await store.read("workplan"))!;
    expect(plan.items.find((i) => i.id === "W-impl-T-02")!.dependsOn).toEqual(["W-impl-T-01"]);
  });
});
