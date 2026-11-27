import { execFile } from "node:child_process";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { promisify } from "node:util";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Finding, Requirement, TaskGraphFile, WorkPlan } from "@forge/shared";
import { StateError, StateStore, forgePaths } from "../src/index.ts";
import { tempDir } from "./helpers.ts";

const exec = promisify(execFile);

let dir: string;
let cleanup: () => Promise<void>;
let store: StateStore;
beforeEach(async () => {
  ({ dir, cleanup } = await tempDir("store"));
  store = await StateStore.open(dir, { now: () => new Date("2026-11-27T10:00:00.000Z") });
});
afterEach(async () => {
  await store.close();
  await cleanup();
});

const requirements: Requirement[] = [
  { id: "REQ-1", text: "Print the balance.", kind: "functional", priority: "must", acceptance: ["prints 0.00"], source: "prompt" },
];
const tasks: TaskGraphFile = {
  planVersion: 1,
  sharedPaths: ["package.json"],
  tasks: [
    {
      id: "T-01", title: "Balance", goal: "Implement balance.", requirementIds: ["REQ-1"], dependsOn: [],
      allowedPaths: ["src/balance.ts"], group: "cli", interfacesTouched: [], acceptance: ["prints 0.00"],
      status: "pending", attempts: 0, planVersion: 1,
    },
  ],
};
const workplan: WorkPlan = {
  version: 1, baselineProfile: "S", profile: "S", rationale: "Small CLI.", maxConcurrency: 1,
  items: [{
    id: "W-1", kind: "implement", role: "implementer", dependsOn: [], taskIds: ["T-01"], inputs: [],
    writablePaths: ["src/balance.ts"], session: { group: "cli" }, status: "pending",
  }],
};
const finding: Finding = {
  id: "F-1", severity: "low", source: "review", mechanism: "reviewer", requirementIds: [],
  description: "Naming.", fingerprint: "review:naming", status: "open",
};

describe("open", () => {
  it("creates the .forge layout and keeps the log out of git", async () => {
    const paths = forgePaths(dir);
    expect(await readFile(paths.gitignore, "utf8")).toBe("log/\n");
    expect((await readdir(paths.root)).sort()).toEqual([".gitignore", "log"]);
    expect(await readdir(paths.logDir)).toEqual(expect.arrayContaining(["events.jsonl", "runs"]));

    await exec("git", ["init", "-q"], { cwd: dir });
    await store.commit({ type: "spec.written" }, [{ text: "spec", content: "We build X.\n" }]);
    await store.appendRunRecord("run-1", { role: "implementer" });
    const { stdout } = await exec("git", ["status", "--porcelain", "--untracked-files=all"], { cwd: dir });
    const listed = stdout.trim().split("\n").map((l) => l.slice(3)).sort();
    expect(listed).toEqual([".forge/.gitignore", ".forge/spec.md"]);
  });

  it("is idempotent and keeps existing events", async () => {
    await store.commit({ type: "a.one" });
    await store.close();
    store = await StateStore.open(dir);
    expect((await store.events()).map((e) => e.type)).toEqual(["a.one"]);
  });

  it("removes temporary files of interrupted writes", async () => {
    const stale = join(forgePaths(dir).root, ".forge-tmp-tasks.json.123.abcd");
    await writeFile(stale, "{");
    await store.close();
    store = await StateStore.open(dir);
    expect(await readdir(forgePaths(dir).root)).not.toContain(".forge-tmp-tasks.json.123.abcd");
  });
});

describe("typed documents", () => {
  it("round-trip every document type", async () => {
    await store.commit({ type: "state.seeded" }, [
      { doc: "requirements", value: requirements },
      { doc: "tasks", value: tasks },
      { doc: "workplan", value: workplan },
      { doc: "findings", value: [finding] },
      { doc: "deviations", value: [] },
    ]);
    expect(await store.read("requirements")).toEqual(requirements);
    expect(await store.read("tasks")).toEqual(tasks);
    expect(await store.read("workplan")).toEqual(workplan);
    expect(await store.read("findings")).toEqual([finding]);
    expect(await store.read("deviations")).toEqual([]);
    expect(await readFile(forgePaths(dir).requirements, "utf8")).toMatch(/^- id: REQ-1\n/);
  });

  it("returns undefined for documents not written yet", async () => {
    expect(await store.read("tasks")).toBeUndefined();
    expect(await store.readText("plan")).toBeUndefined();
  });

  it("rejects a corrupted file with an error naming it", async () => {
    await writeFile(forgePaths(dir).tasks, '{"planVersion": 1}');
    const error = await store.read("tasks").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(StateError);
    expect((error as StateError).file).toBe(forgePaths(dir).tasks);
    await writeFile(forgePaths(dir).workplan, "{");
    await expect(store.read("workplan")).rejects.toThrow(/not valid JSON/);
  });
});

describe("text files and ADRs", () => {
  it("writes text files into their subdirectories", async () => {
    await store.commit({ type: "intake.prompt_saved" }, [
      { text: "prompt", content: "Build a bank CLI.\n" },
      { adr: 2, content: "# ADR-002\n" },
      { adr: 1, content: "# ADR-001\n" },
    ]);
    expect(await store.readText("prompt")).toBe("Build a bank CLI.\n");
    expect(await readFile(join(dir, ".forge", "intake", "prompt.md"), "utf8")).toBe("Build a bank CLI.\n");
    expect(await store.readAdr(2)).toBe("# ADR-002\n");
    expect(await store.listAdrs()).toEqual([1, 2]);
  });
});

describe("commit", () => {
  it("appends the event before writing the files", async () => {
    const event = await store.commit({ type: "plan.written", payload: { version: 1 } }, [{ text: "plan", content: "# Plan\n" }]);
    expect(event).toEqual({ seq: 0, ts: "2026-11-27T10:00:00.000Z", type: "plan.written", payload: { version: 1 } });
    expect(await store.events()).toEqual([event]);
    expect(await store.readText("plan")).toBe("# Plan\n");
  });

  it("writes nothing, not even the event, when a write is invalid", async () => {
    await store.commit({ type: "state.seeded" }, [{ doc: "tasks", value: tasks }]);
    const broken = { ...tasks, tasks: [{ ...tasks.tasks[0]!, status: "almost" }] } as unknown as TaskGraphFile;
    await expect(
      store.commit({ type: "task.updated" }, [{ text: "plan", content: "x" }, { doc: "tasks", value: broken }]),
    ).rejects.toThrow(/refusing to write invalid state/);
    expect(await store.read("tasks")).toEqual(tasks);
    expect(await store.readText("plan")).toBeUndefined();
    expect((await store.events()).map((e) => e.type)).toEqual(["state.seeded"]);
  });

  it("keeps the event when a file write fails after it (event first)", async () => {
    // A directory in place of plan.md makes the rename fail after the event is appended.
    await mkdir(forgePaths(dir).plan);
    await expect(store.commit({ type: "plan.written" }, [{ text: "plan", content: "# Plan\n" }])).rejects.toThrow();
    expect((await store.events()).map((e) => e.type)).toEqual(["plan.written"]);
    expect((await readdir(forgePaths(dir).root)).filter((n) => n.startsWith(".forge-tmp-"))).toEqual([]);
  });
});

describe("run transcripts", () => {
  it("appends JSON lines per run", async () => {
    await store.appendRunRecord("run-1", { n: 1 });
    await store.appendRunRecord("run-1", { n: 2 });
    expect(await readFile(forgePaths(dir).run("run-1"), "utf8")).toBe('{"n":1}\n{"n":2}\n');
  });

  it.each(["../escape", "a/b", "", ".hidden", "x..y"])("rejects run id %j", async (runId) => {
    await expect(store.appendRunRecord(runId, {})).rejects.toThrow(RangeError);
  });
});

describe("paths", () => {
  it("formats ADR and handoff names and rejects unsafe numbers", () => {
    const paths = forgePaths("/p");
    expect(paths.adr(7)).toBe("/p/.forge/decisions/ADR-007.md");
    expect(paths.handoff(3)).toBe("/p/.forge/handoffs/3.md");
    expect(() => paths.adr(0)).toThrow(RangeError);
    expect(() => paths.adr(1.5)).toThrow(RangeError);
    expect(() => paths.handoff(-1)).toThrow(RangeError);
  });
});
