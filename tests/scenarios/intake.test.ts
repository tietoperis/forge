// M6 scenarios: INTAKE and SPEC on ScriptedRuntime answers, a real StateStore and real git
// (SPEC ch. 5 and 7).
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { defaultConfig, parseConfig, type Answer, type ForgeConfig, type Question } from "@forge/shared";
import { ScriptedRuntime, fail, ok, storeRecorder } from "@forge/runtime";
import { StateStore } from "@forge/state";
import { UserStopRequest, continueIntake, createIsolation, startIntake, stopProject, type IntakeDeps, type IntakeIO } from "@forge/engine";

const promptsDir = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "prompts");

let dir: string;
let store: StateStore;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "forge-intake-"));
  store = await StateStore.open(dir);
});
afterEach(async () => {
  await store.close();
  await rm(dir, { recursive: true, force: true });
});

const draft = (impact: "architecture" | "scope" | "detail", question: string) => ({ category: "ambiguity" as const, impact, question, suggestedAnswer: `yes to ${question}`, rationale: "matters" });
const size = { size: "S" as const, rationale: "one CLI" };
const questionsOut = (...qs: ReturnType<typeof draft>[]) => ok({ questions: qs, assumptions: ["UTF-8 input"], sizeProfile: size });
const noFollowups = ok({ questions: [], assumptions: [] });
const specOut = (text = "We are building wordfreq, which counts words.") => ok({ specMd: text, sizeProfile: size, assumptions: ["no stemming"] });
const requirement = (n: number, priority: "must" | "should" = "must", acceptance = ["prints the top words"]) => ({
  id: `REQ-${n}`, text: `req ${n}`, kind: "functional", priority, acceptance, source: "prompt",
});
const analystOut = (requirements = [requirement(1), requirement(2), requirement(3, "should")]) =>
  ok({
    requirements,
    criteria: { constraints: [{ id: "C-1", text: "Python 3.11, standard library", source: "prompt" }], dimensions: [{ dimension: "simplicity", weight: "high" }] },
    scope: { components: 1, networkApi: false, ui: false, persistentState: false, externalIntegrations: 0, rationale: "one CLI" },
  });

/** A user who answers with scripted replies and confirms or changes the spec. */
class ScriptedIO implements IntakeIO {
  readonly asked: Question[][] = [];
  readonly specs: string[] = [];
  readonly notes: string[] = [];
  private readonly reply: (q: Question) => Answer;
  private readonly specReplies: string[];
  constructor(reply: (q: Question) => Answer = (q) => ({ questionId: q.id, answer: q.suggestedAnswer, source: "suggested" }), specReplies: string[] = []) {
    this.reply = reply;
    this.specReplies = specReplies;
  }
  answer(questions: readonly Question[]) {
    this.asked.push([...questions]);
    return Promise.resolve({ answers: questions.map(this.reply), activeMs: 30_000 * questions.length });
  }
  confirmSpec(spec: string) {
    this.specs.push(spec);
    const change = this.specReplies.shift();
    return Promise.resolve(change === undefined ? { confirmed: true as const, activeMs: 5_000 } : { confirmed: false as const, changes: change, activeMs: 5_000 });
  }
  notify(message: string) {
    this.notes.push(message);
  }
}

function deps(runtime: ScriptedRuntime, io: IntakeIO, config: ForgeConfig = defaultConfig(), extra: Partial<IntakeDeps> = {}): IntakeDeps {
  return { store, runtime, config, projectDir: dir, promptsDir, io, ...extra };
}

const input = { prompt: "I want a word frequency CLI.", attachments: [{ name: "interface.md", content: "# wordfreq\n" }] };

describe("the whole intake", () => {
  it("asks, follows up, writes and confirms the spec, then SPEC writes requirements and picks the profile", async () => {
    const runtime = new ScriptedRuntime(
      [
        { role: "prompt-reader", returns: questionsOut(draft("scope", "Count digits?"), draft("architecture", "Library or CLI?")) },
        { role: "prompt-reader", returns: ok({ questions: [draft("scope", "Then also count apostrophes?")], assumptions: [] }) },
        { role: "prompt-reader", returns: noFollowups },
        { role: "prompt-reader", returns: specOut() },
        { role: "spec-analyst", returns: analystOut() },
      ],
      { recorder: storeRecorder(store) },
    );
    const io = new ScriptedIO();
    const outcome = await startIntake(deps(runtime, io, defaultConfig(), { isolation: await createIsolation({ store, projectDir: dir, testPaths: [] }) }), input);
    expect(outcome).toEqual({ status: "done", profile: "S" });
    runtime.assertDone();

    // One Prompt Reader session through the whole intake; Spec Analyst starts fresh.
    const reader = runtime.calls.filter((c) => c.role === "prompt-reader");
    expect(reader[0]!.session).toBe("new");
    expect(reader.slice(1).every((c) => JSON.stringify(c.session) === JSON.stringify({ resume: reader[0]!.sessionId }))).toBe(true);
    expect(runtime.calls.at(-1)).toMatchObject({ role: "spec-analyst", session: "new" });

    // Questions ordered by impact and numbered across rounds.
    expect(io.asked.map((round) => round.map((q) => `${q.id}:${q.impact}`))).toEqual([["Q1:architecture", "Q2:scope"], ["Q3:scope"]]);

    const intake = (await store.read("questions"))!;
    expect(intake.rounds.map((r) => r.answers?.map((a) => a.source))).toEqual([["suggested", "suggested"], ["suggested"]]);
    expect(intake).toMatchObject({ followupsDone: true, specWritten: true, specConfirmed: true, proposedProfile: size });
    expect(await store.readText("spec")).toBe("We are building wordfreq, which counts words.\n");
    expect(await store.readText("prompt")).toBe(input.prompt);
    expect(await store.readAttachment("interface.md")).toBe("# wordfreq\n");
    expect((await store.read("requirements"))!.map((r) => r.id)).toEqual(["REQ-1", "REQ-2", "REQ-3"]);
    expect((await store.read("criteria"))!.constraints[0]!.id).toBe("C-1");

    const project = (await store.read("project"))!;
    expect(project.state).toEqual({ phase: "PLAN" });
    expect(project.profile).toMatchObject({ proposed: size, baseline: { profile: "S" }, chosen: "S" });

    const types = (await store.events()).map((e) => e.type);
    expect(types.filter((t) => t === "phase.changed")).toHaveLength(2);
    expect(types).toContain("baseline.computed");
    const stops = (await store.events()).filter((e) => e.type === "attention.stop").map((e) => e.payload);
    expect(stops).toEqual([
      { kind: "questions", questions: 2, activeMs: 60_000 },
      { kind: "questions", questions: 1, activeMs: 30_000 },
      { kind: "spec_confirm", questions: 1, activeMs: 5_000 },
    ]);
  });

  it("asks no follow-up when the first round has no questions", async () => {
    const runtime = new ScriptedRuntime([
      { role: "prompt-reader", returns: ok({ questions: [], assumptions: [], sizeProfile: size }) },
      { role: "prompt-reader", returns: specOut() },
      { role: "spec-analyst", returns: analystOut() },
    ]);
    const io = new ScriptedIO();
    expect((await startIntake(deps(runtime, io), input)).status).toBe("done");
    expect(io.asked).toEqual([]);
  });
});

describe("limits of the intake", () => {
  it("shows at most maxQuestionsPerStop questions and records the rest as assumptions", async () => {
    const config = parseConfig({ attention: { maxQuestionsPerStop: 2 } });
    const runtime = new ScriptedRuntime([
      { role: "prompt-reader", returns: questionsOut(draft("detail", "d"), draft("scope", "s"), draft("architecture", "a")) },
      { role: "prompt-reader", returns: noFollowups },
      { role: "prompt-reader", returns: specOut() },
      { role: "spec-analyst", returns: analystOut() },
    ]);
    const io = new ScriptedIO();
    await startIntake(deps(runtime, io, config), input);
    expect(io.asked[0]!.map((q) => q.question)).toEqual(["a", "s"]);
    expect((await store.read("questions"))!.assumptions).toContain("d Assumed: yes to d");
  });

  it("stops after three rounds of questions", async () => {
    const more = (n: number) => ok({ questions: [draft("scope", `follow-up ${n}`)], assumptions: [] });
    const runtime = new ScriptedRuntime([
      { role: "prompt-reader", returns: questionsOut(draft("scope", "first")) },
      { role: "prompt-reader", returns: more(2) },
      { role: "prompt-reader", returns: more(3) },
      { role: "prompt-reader", returns: specOut() },
      { role: "spec-analyst", returns: analystOut() },
    ]);
    const io = new ScriptedIO();
    expect((await startIntake(deps(runtime, io), input)).status).toBe("done");
    expect(io.asked).toHaveLength(3);
    runtime.assertDone();
  });

  it("revises the spec on request and gives up after three revisions", async () => {
    const runtime = new ScriptedRuntime([
      { role: "prompt-reader", returns: questionsOut() },
      { role: "prompt-reader", returns: specOut("v1") },
      { role: "prompt-reader", returns: specOut("v2") },
      { role: "prompt-reader", returns: specOut("v3") },
      { role: "prompt-reader", returns: specOut("v4") },
    ]);
    const io = new ScriptedIO(undefined, ["shorter", "even shorter", "add X", "and Y"]);
    const outcome = await startIntake(deps(runtime, io), input);
    expect(outcome).toMatchObject({ status: "awaiting_user", reason: "spec_revisions" });
    expect(io.specs).toEqual(["v1\n", "v2\n", "v3\n", "v4\n"]);
    expect(runtime.calls[2]!.prompt).toMatch(/<changes>\nshorter\n<\/changes>/);
    expect((await store.read("project"))!.state).toEqual({ phase: "AWAITING_USER", resumeTo: "INTAKE" });
  });

  it("retries a failed SPEC gate once with the errors, then stops", async () => {
    const bad = analystOut([requirement(1), requirement(1, "must", [])]);
    const runtime = new ScriptedRuntime([
      { role: "prompt-reader", returns: questionsOut() },
      { role: "prompt-reader", returns: specOut() },
      { role: "spec-analyst", returns: bad },
      { role: "spec-analyst", returns: bad },
    ]);
    const outcome = await startIntake(deps(runtime, new ScriptedIO()), input);
    expect(outcome).toMatchObject({ status: "awaiting_user", reason: "spec_gate", detail: expect.stringContaining("REQ-1 is used more than once") as unknown });
    expect(runtime.calls[3]!.prompt).toMatch(/failed the SPEC gate: REQ-1 is used more than once/);
    expect(await store.read("requirements")).toBeUndefined();
  });

  it("stops at intake.maxAgentRuns", async () => {
    const config = parseConfig({ intake: { maxAgentRuns: 2 } });
    const runtime = new ScriptedRuntime([
      { role: "prompt-reader", returns: questionsOut(draft("scope", "x")) },
      { role: "prompt-reader", returns: noFollowups },
    ]);
    expect(await startIntake(deps(runtime, new ScriptedIO(), config), input)).toMatchObject({ status: "awaiting_user", reason: "budget_exceeded" });
  });
});

describe("pausing and resuming", () => {
  it("a limit pauses the intake and /resume continues from the saved step in the same session", async () => {
    const first = new ScriptedRuntime([
      { role: "prompt-reader", returns: questionsOut(draft("scope", "x")) },
      { role: "prompt-reader", returns: fail("rate_limited", "You've hit your session limit", { resetsAt: "2026-11-28T20:00:00.000Z" }) },
    ]);
    const io = new ScriptedIO();
    expect(await startIntake(deps(first, io), input)).toEqual({ status: "paused_limit", resetsAt: "2026-11-28T20:00:00.000Z" });
    expect((await store.read("project"))!.state).toEqual({ phase: "PAUSED_LIMIT", resumeTo: "INTAKE" });
    const session = first.calls[0]!.sessionId;

    await store.close();
    store = await StateStore.open(dir);
    const second = new ScriptedRuntime(
      [
        { role: "prompt-reader", returns: noFollowups },
        { role: "prompt-reader", returns: specOut() },
        { role: "spec-analyst", returns: analystOut() },
      ],
      { knownSessions: [session] },
    );
    expect(await continueIntake(deps(second, io))).toEqual({ status: "done", profile: "S" });
    expect(second.calls[0]!.session).toEqual({ resume: session });
    expect(io.asked).toHaveLength(1);
  });

  it("an aborted run stops the intake (Ctrl-C)", async () => {
    const controller = new AbortController();
    controller.abort();
    const runtime = new ScriptedRuntime([]);
    expect(await startIntake(deps(runtime, new ScriptedIO(), defaultConfig(), { signal: controller.signal }), input)).toEqual({ status: "stopped" });
    expect((await store.read("project"))!.state).toEqual({ phase: "STOPPED", resumeTo: "INTAKE" });
  });

  it("refuses /intake after APPROVE", async () => {
    await startIntake(deps(new ScriptedRuntime([{ role: "prompt-reader", returns: questionsOut() }, { role: "prompt-reader", returns: specOut() }, { role: "spec-analyst", returns: analystOut() }]), new ScriptedIO()), input);
    const project = (await store.read("project"))!;
    await store.commit({ type: "test.build" }, [{ doc: "project", value: { ...project, state: { phase: "BUILD" } } }]);
    await expect(startIntake(deps(new ScriptedRuntime([]), new ScriptedIO()), input)).rejects.toThrow(/not possible after APPROVE/);
  });
});

describe("profile choice", () => {
  it("moves a proposal two steps from the baseline one step towards it", async () => {
    const runtime = new ScriptedRuntime([
      { role: "prompt-reader", returns: ok({ questions: [], assumptions: [], sizeProfile: { size: "L", rationale: "big" } }) },
      { role: "prompt-reader", returns: ok({ specMd: "spec", sizeProfile: { size: "L", rationale: "big" }, assumptions: [] }) },
      { role: "spec-analyst", returns: analystOut() },
    ]);
    await startIntake(deps(runtime, new ScriptedIO()), input);
    expect((await store.read("project"))!.profile).toMatchObject({ proposed: { size: "L" }, baseline: { profile: "S" }, chosen: "M" });
  });
});

describe("read-only intake roles", () => {
  it("a Prompt Reader that writes a file fails its attempt and the file is removed", async () => {
    await writeFile(join(dir, "notes.md"), "mine\n");
    const isolation = await createIsolation({ store, projectDir: dir, testPaths: [] });
    let wrote = false;
    const runtime = new ScriptedRuntime([
      { role: "prompt-reader", returns: questionsOut() },
      { role: "prompt-reader", returns: questionsOut() },
      { role: "prompt-reader", returns: specOut() },
      { role: "spec-analyst", returns: analystOut() },
    ]);
    const writing = {
      run: async <T,>(req: Parameters<ScriptedRuntime["run"]>[0] & { outputSchema: { parse: (v: unknown) => T } }) => {
        if (!wrote) {
          wrote = true;
          await writeFile(join(dir, "notes.md"), "overwritten by the agent\n");
        }
        return runtime.run(req);
      },
    };
    const outcome = await startIntake({ ...deps(runtime, new ScriptedIO()), runtime: writing as unknown as ScriptedRuntime, isolation }, input);
    expect(outcome.status).toBe("done");
    expect(await readFile(join(dir, "notes.md"), "utf8")).toBe("mine\n");
    expect((await store.events()).some((e) => e.type === "isolation.path_violation")).toBe(true);
  });
});

describe("/stop", () => {
  it("typed at a question stops the intake and /resume asks the same round again", async () => {
    const runtime = new ScriptedRuntime([{ role: "prompt-reader", returns: questionsOut(draft("scope", "x")) }]);
    const stopping: IntakeIO = {
      answer: () => Promise.reject(new UserStopRequest()),
      confirmSpec: () => Promise.reject(new Error("not reached")),
      notify: () => {},
    };
    expect(await startIntake(deps(runtime, stopping), input)).toEqual({ status: "stopped" });
    expect((await store.read("project"))!.state).toEqual({ phase: "STOPPED", resumeTo: "INTAKE" });

    const session = runtime.calls[0]!.sessionId;
    const io = new ScriptedIO();
    const next = new ScriptedRuntime(
      [
        { role: "prompt-reader", returns: noFollowups },
        { role: "prompt-reader", returns: specOut() },
        { role: "spec-analyst", returns: analystOut() },
      ],
      { knownSessions: [session] },
    );
    expect((await continueIntake(deps(next, io))).status).toBe("done");
    expect(io.asked[0]!.map((q) => q.question)).toEqual(["x"]);
  });

  it("at the prompt saves STOPPED with the phase to resume, and does nothing without a project", async () => {
    expect(await stopProject(store, defaultConfig())).toBeUndefined();
    await startIntake(deps(new ScriptedRuntime([{ role: "prompt-reader", returns: questionsOut() }, { role: "prompt-reader", returns: specOut() }, { role: "spec-analyst", returns: analystOut() }]), new ScriptedIO()), input);
    expect(await stopProject(store, defaultConfig())).toEqual({ phase: "STOPPED", resumeTo: "PLAN" });
    expect(await stopProject(store, defaultConfig())).toBeUndefined();
  });
});

describe("assumptions", () => {
  it("the spec step's list replaces the earlier ones and follow-ups add only new ones", async () => {
    const runtime = new ScriptedRuntime([
      { role: "prompt-reader", returns: ok({ questions: [draft("scope", "x")], assumptions: ["A", "B"], sizeProfile: size }) },
      { role: "prompt-reader", returns: ok({ questions: [], assumptions: ["B", "C"] }) },
      { role: "prompt-reader", returns: ok({ specMd: "spec", sizeProfile: size, assumptions: ["A", "C"] }) },
      { role: "spec-analyst", returns: analystOut() },
    ]);
    await startIntake(deps(runtime, new ScriptedIO()), input);
    expect(runtime.calls[2]!.prompt).toMatch(/"A",\s*"B",\s*"C"/);
    expect((await store.read("questions"))!.assumptions).toEqual(["A", "C"]);
  });
});
