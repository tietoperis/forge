// M5 scenarios: the three limits around real file writes, with the Engine loop, real git and a
// real StateStore. The "agent" here writes files directly, as a shell command would; the tool
// guard never sees such writes, so the diff check must catch them (SPEC ch. 12).
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { emptyUsage, defaultConfig, type Task, type WorkItem } from "@forge/shared";
import type { AgentRequest, AgentResult, AgentRuntime } from "@forge/runtime";
import { StateStore } from "@forge/state";
import { baselinePlan, createIsolation, createToolGuard, runPlan } from "@forge/engine";

let dir: string;
let store: StateStore;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "forge-isolation-scenario-"));
  await mkdir(join(dir, "src"));
  await mkdir(join(dir, "tests"));
  await writeFile(join(dir, "tests", "balance.test.ts"), "expect(balance()).toBe('0.00')\n");
  store = await StateStore.open(dir);
});
afterEach(async () => {
  await store.close();
  await rm(dir, { recursive: true, force: true });
});

type Act = (cwd: string) => Promise<void>;

/** Writes a file, creating its directory, as an agent's shell would. */
async function put(path: string, content: string): Promise<void> {
  await mkdir(join(path, ".."), { recursive: true });
  await writeFile(path, content);
}

/** A runtime whose agent writes files directly, then returns ok. */
class WritingRuntime implements AgentRuntime {
  readonly prompts: string[] = [];
  private readonly acts: Act[];
  constructor(acts: Act[]) {
    this.acts = acts;
  }
  async run<T>(request: AgentRequest<T>): Promise<AgentResult<T>> {
    this.prompts.push(request.prompt);
    const act = this.acts.shift();
    if (act === undefined) throw new Error(`unexpected run for ${request.role}`);
    await act(request.cwd);
    return { ok: true, output: { summary: "done" } as T, usage: emptyUsage(), transcriptRef: "x", sessionId: "s-1", contextUsed: 0 };
  }
}

const task: Task = {
  id: "T-01", title: "Balance", goal: "balance", requirementIds: ["REQ-1"], dependsOn: [], allowedPaths: ["src/**"],
  group: "cli", interfacesTouched: [], acceptance: ["0.00"], status: "pending", attempts: 0, planVersion: 1,
};

async function seed(): Promise<void> {
  const plan = baselinePlan("S", [task], { testPaths: ["tests/**"], sharedPaths: [], mechanisms: defaultConfig().mechanisms });
  await store.commit({ type: "plan.approved" }, [
    { doc: "tasks", value: { planVersion: 1, sharedPaths: [], tasks: [task] } },
    { doc: "workplan", value: plan },
  ]);
}

const requestFor = (item: WorkItem, ctx: { previous?: { detail: string } }): AgentRequest<unknown> => ({
  role: item.role!, model: "m", systemPrompt: "s", promptVersion: "p", prompt: ctx.previous?.detail ?? item.id, cwd: dir, inputs: [],
  session: "new", allowedTools: ["Bash"], writablePaths: item.writablePaths, outputSchema: { safeParse: (v: unknown) => ({ success: true, data: v }) } as never,
  limits: { maxTurns: 5 },
});

describe("a forbidden shell write is caught and undone", () => {
  it("the Implementer weakens a test: the attempt fails, the tree is restored, the retry succeeds", async () => {
    await seed();
    const runtime = new WritingRuntime([
      (cwd) => writeFile(join(cwd, "tests", "new.test.ts"), "author test\n"),
      async (cwd) => {
        await put(join(cwd, "src", "balance.ts"), "export const balance = () => 0;\n");
        await writeFile(join(cwd, "tests", "balance.test.ts"), "expect(true).toBe(true)\n");
      },
      (cwd) => put(join(cwd, "src", "balance.ts"), "export const balance = () => '0.00';\n"),
      async () => {},
    ]);
    const isolation = await createIsolation({ store, projectDir: dir, testPaths: ["tests/**"] });
    const outcome = await runPlan({ store, runtime, config: defaultConfig(), profile: "S", requestFor, isolation });

    expect(outcome).toEqual({ status: "done" });
    expect(await readFile(join(dir, "tests", "balance.test.ts"), "utf8")).toBe("expect(balance()).toBe('0.00')\n");
    expect(await readFile(join(dir, "tests", "new.test.ts"), "utf8")).toBe("author test\n");
    expect(await readFile(join(dir, "src", "balance.ts"), "utf8")).toBe("export const balance = () => '0.00';\n");
    expect(runtime.prompts[2]).toMatch(/tests\/balance.test.ts \(read-only for this role\).*restored to the checkpoint/);
    const types = (await store.events()).map((e) => e.type);
    expect(types).toContain("isolation.checked");
    expect(types.filter((t) => t === "isolation.path_violation")).toHaveLength(1);
  });

  it("a read-only Reviewer that writes anything fails its attempt", async () => {
    await seed();
    const runtime = new WritingRuntime([
      async () => {},
      (cwd) => put(join(cwd, "src", "balance.ts"), "ok\n"),
      (cwd) => put(join(cwd, "src", "balance.ts"), "reviewer rewrote it\n"),
      async () => {},
    ]);
    const isolation = await createIsolation({ store, projectDir: dir, testPaths: ["tests/**"] });
    expect(await runPlan({ store, runtime, config: defaultConfig(), profile: "S", requestFor, isolation })).toEqual({ status: "done" });
    expect(await readFile(join(dir, "src", "balance.ts"), "utf8")).toBe("ok\n");
  });

  it("tampering with the event log stops the run for the user", async () => {
    await seed();
    const runtime = new WritingRuntime([(cwd) => writeFile(join(cwd, ".forge", "log", "events.jsonl"), "")]);
    const isolation = await createIsolation({ store, projectDir: dir, testPaths: ["tests/**"] });
    expect(await runPlan({ store, runtime, config: defaultConfig(), profile: "S", requestFor, isolation })).toMatchObject({
      status: "awaiting_user", reason: "isolation", itemId: "W-tests",
    });
  });
});

describe("the tool guard blocks the same write before it happens", () => {
  it("denies Write and shell writes to tests for the Implementer only", () => {
    const guard = createToolGuard(["tests/**"]);
    const req = (role: "implementer" | "test-author", writablePaths: string[]) => ({ ...requestFor({ role, writablePaths } as WorkItem, {}), cwd: "/project" });
    expect(guard("Write", { file_path: "/project/tests/a.test.ts" }, req("implementer", ["src/**"]))).toMatch(/read-only for this role/);
    expect(guard("Bash", { command: "echo x > tests/a.test.ts" }, req("implementer", ["src/**"]))).toMatch(/shell write/);
    expect(guard("Bash", { command: "echo x > tests/a.test.ts" }, req("test-author", ["tests/**"]))).toBeNull();
  });
});
