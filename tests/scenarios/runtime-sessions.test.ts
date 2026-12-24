// M3 scenarios: AgentRuntime behaviour the Engine relies on, with ScriptedRuntime answers and
// a real StateStore, without model calls (SPEC ch. 15).
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { UsageSchema, type RoleId } from "@forge/shared";
import { ScriptMismatchError, ScriptedRuntime, fail, ok, storeRecorder, type AgentRequest, type AgentSession } from "@forge/runtime";
import { StateStore } from "@forge/state";

const Implementation = z.strictObject({ files: z.array(z.string()) });
const Review = z.strictObject({ findings: z.array(z.string()) });

let dir: string;
let store: StateStore;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "forge-scenario-"));
  store = await StateStore.open(dir);
});
afterEach(async () => {
  await store.close();
  await rm(dir, { recursive: true, force: true });
});

function req<T>(role: RoleId, taskId: string, session: AgentSession, outputSchema: z.ZodType<T>): AgentRequest<T> {
  return {
    role, taskId, session, outputSchema,
    model: "claude-sonnet-5-5", systemPrompt: "system", promptVersion: "test@0", prompt: `do ${taskId}`, cwd: dir,
    inputs: [], allowedTools: ["Read"], writablePaths: [], limits: { maxTurns: 10 },
  };
}

describe("Implementer session continuity within a task group", () => {
  it("continues the same session from one task to the next", async () => {
    const runtime = new ScriptedRuntime([
      { role: "implementer", task: "T-01", returns: ok({ files: ["src/a.ts"] }) },
      { role: "implementer", task: "T-02", returns: ok({ files: ["src/b.ts"] }) },
    ]);
    const first = await runtime.run(req("implementer", "T-01", "new", Implementation));
    expect(first.ok).toBe(true);
    if (!first.ok) return;
    const second = await runtime.run(req("implementer", "T-02", { resume: first.sessionId }, Implementation));
    expect(second.ok && second.sessionId).toBe(first.sessionId);
    expect(runtime.calls.map((c) => c.sessionId)).toEqual([first.sessionId, first.sessionId]);
    runtime.assertDone();
  });

  it("a resume of a session that never existed fails the scenario", async () => {
    const runtime = new ScriptedRuntime([{ role: "implementer", returns: ok({ files: [] }) }]);
    await expect(runtime.run(req("implementer", "T-01", { resume: "made-up" }, Implementation))).rejects.toThrow(ScriptMismatchError);
  });
});

describe("checking roles start fresh", () => {
  it("each Reviewer run gets a new session", async () => {
    const runtime = new ScriptedRuntime([
      { role: "reviewer", task: "T-01", returns: ok({ findings: [] }) },
      { role: "reviewer", task: "T-02", returns: ok({ findings: ["naming"] }) },
    ]);
    const a = await runtime.run(req("reviewer", "T-01", "new", Review));
    const b = await runtime.run(req("reviewer", "T-02", "new", Review));
    expect(a.ok && b.ok && a.sessionId !== b.sessionId).toBe(true);
  });

  it.each(["reviewer", "test-author", "critic", "judge", "ui-reviewer"] as const)("%s cannot resume a session", async (role) => {
    const runtime = new ScriptedRuntime([]);
    await expect(runtime.run(req(role, "T-01", { resume: "s" }, Review))).rejects.toThrow(/fresh context/);
  });
});

describe("invalid output", () => {
  it("is retried once in the same session and then accepted", async () => {
    const runtime = new ScriptedRuntime([
      { role: "implementer", returns: ok({ file: "src/a.ts" }) },
      { role: "implementer", returns: ok({ files: ["src/a.ts"] }) },
    ]);
    const result = await runtime.run(req("implementer", "T-01", "new", Implementation));
    expect(result.ok && result.output).toEqual({ files: ["src/a.ts"] });
    expect(runtime.calls[1]).toMatchObject({ attempt: 2, session: { resume: runtime.calls[0]!.sessionId } });
    expect(runtime.calls[1]!.prompt).toMatch(/Validation errors/);
  });

  it("fails as invalid_output when the retry is invalid too", async () => {
    const runtime = new ScriptedRuntime([
      { role: "implementer", returns: ok({ file: 1 }) },
      { role: "implementer", returns: ok({ file: 2 }) },
    ]);
    const result = await runtime.run(req("implementer", "T-01", "new", Implementation));
    expect(result).toMatchObject({ ok: false, failure: "invalid_output" });
    runtime.assertDone();
  });
});

describe("limits stop the run", () => {
  it("returns rate_limited with the reset time and does not retry", async () => {
    const runtime = new ScriptedRuntime([
      { role: "implementer", returns: fail("rate_limited", "You've hit your session limit", { resetsAt: "2026-11-27T15:00:00.000Z" }) },
    ]);
    const result = await runtime.run(req("implementer", "T-01", "new", Implementation));
    expect(result).toMatchObject({ ok: false, failure: "rate_limited", resetsAt: "2026-11-27T15:00:00.000Z" });
    expect(runtime.calls).toHaveLength(1);
  });
});

describe("usage and transcripts are recorded through the state package", () => {
  it("writes the transcript to .forge/log/runs and agent events with usage", async () => {
    const runtime = new ScriptedRuntime(
      [{ role: "implementer", task: "T-01", returns: ok({ files: ["src/a.ts"] }, { usage: { inputTokens: 1200, outputTokens: 300, costUsd: 0.02 } }) }],
      { recorder: storeRecorder(store) },
    );
    const result = await runtime.run({ ...req("implementer", "T-01", "new", Implementation), runId: "impl-T-01" });
    expect(result.ok && result.transcriptRef).toBe(".forge/log/runs/impl-T-01.jsonl");

    const transcript = (await readFile(join(dir, ".forge", "log", "runs", "impl-T-01.jsonl"), "utf8")).trim().split("\n");
    expect(transcript).toHaveLength(1);
    expect(JSON.parse(transcript[0]!)).toMatchObject({ attempt: 1, prompt: "do T-01" });

    const events = await store.events();
    expect(events.map((e) => e.type)).toEqual(["agent.started", "agent.finished"]);
    const finished = events[1]!.payload as { ok: boolean; usage: unknown; taskId: string };
    expect(finished).toMatchObject({ ok: true, taskId: "T-01" });
    expect(UsageSchema.parse(finished.usage)).toMatchObject({ inputTokens: 1200, outputTokens: 300, costUsd: 0.02 });
  });

  it("records the summed usage of both attempts after a retry", async () => {
    const runtime = new ScriptedRuntime(
      [
        { role: "implementer", returns: ok({ bad: true }, { usage: { inputTokens: 100 } }) },
        { role: "implementer", returns: ok({ files: [] }, { usage: { inputTokens: 50 } }) },
      ],
      { recorder: storeRecorder(store) },
    );
    const result = await runtime.run(req("implementer", "T-01", "new", Implementation));
    expect(result.usage.inputTokens).toBe(150);
    const finished = (await store.events()).at(-1)!.payload as { attempts: number };
    expect(finished.attempts).toBe(2);
  });
});
