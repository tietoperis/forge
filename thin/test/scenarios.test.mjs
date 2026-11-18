// End-to-end scenarios for thin/run.mjs with the scripted claude stub (no model calls).
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const THIN = join(import.meta.dirname, "..");
const SECRET = "ANSWERS-FILE-MARKER-7f3a";

const questions = {
  sizeProfile: { size: "S", rationale: "one script" },
  questions: [
    { id: "Q1", category: "gap", impact: "scope", question: "Format?", suggestedAnswer: "text", rationale: "unclear" },
    { id: "Q2", category: "ambiguity", impact: "detail", question: "Errors?", suggestedAnswer: "exit 1", rationale: "unclear" },
  ],
  assumptions: [],
};
const spec = {
  specMd: "We are building a done-marker. We are not building anything else.",
  sizeProfile: { size: "S", rationale: "one file" },
  requirements: [
    { id: "REQ-1", text: "src/a.txt says done", kind: "functional", priority: "must", acceptance: ["file contains done"], source: "prompt" },
    { id: "REQ-2", text: "be nice", kind: "non_functional", priority: "could", acceptance: ["n/a"], source: "assumption" },
  ],
  assumptions: [],
};
const plan = (extra = {}) => ({
  planMd: "# Plan\nWrite src/a.txt.",
  conventionsMd: "# Conventions",
  stack: "bash",
  decisions: [{ topic: "format", choice: "text", rationale: "simple", rejected: ["json"] }],
  testDirs: ["tests"],
  sharedPaths: [],
  gates: { unit: "test -f src/a.txt", acceptance: "bash tests/acc.sh" },
  tasks: [{ id: "T-1", title: "marker", goal: "write marker", requirementIds: ["REQ-1"], dependsOn: [], allowedPaths: ["src/**"], group: "main", acceptance: ["done"] }],
  risks: [],
  ...extra,
});
const impl = (files) => ({ summary: "did it", filesChanged: files });

function runScenario(steps, { flags } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "thin-scenario-"));
  const project = join(dir, "work");
  const scenario = join(dir, "scenario.json");
  writeFileSync(scenario, JSON.stringify(steps));
  writeFileSync(join(dir, "prompt.md"), "Make a done marker.");
  const extra = [];
  if (flags) {
    writeFileSync(join(dir, "flags.json"), JSON.stringify(flags));
    extra.push("--flags", join(dir, "flags.json"));
  }
  const r = spawnSync("node", [join(THIN, "run.mjs"), "--project", project, "--prompt", join(dir, "prompt.md"), "--answers-stdin", "--auto-approve", ...extra], {
    input: `# answers\nFormat is text. ${SECRET}\n`,
    encoding: "utf8",
    env: { ...process.env, FORGE_CLAUDE_BIN: join(THIN, "test", "stub-claude.mjs"), FORGE_STUB_SCENARIO: scenario, FORGE_STUB_STATE: join(dir, "stub-state"), FORGE_STUB_LOG: join(dir, "stub-log.jsonl") },
    timeout: 60_000,
  });
  const calls = existsSync(join(dir, "stub-log.jsonl")) ? readFileSync(join(dir, "stub-log.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l)) : [];
  const read = (p) => readFileSync(join(project, p), "utf8");
  const events = existsSync(join(project, ".forge/log/events.jsonl")) ? readFileSync(join(project, ".forge/log/events.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l)) : [];
  return { ...r, project, calls, read, events, consumed: Number(readFileSync(join(dir, "stub-state"), "utf8")), total: steps.length };
}

test("happy path with critic, path violation rollback, VERIFY failure, improve and review", () => {
  const r = runScenario([
    { role: "prompt-reader", resume: false, output: questions },
    { role: "answerer", resume: false, output: { answers: [{ questionId: "Q1", answer: "text", source: "answers.md" }, { questionId: "Q2", answer: "Use your best judgement and state the assumption.", source: "judgement" }] } },
    { role: "prompt-reader", resume: true, output: spec },
    { role: "architect", resume: false, output: plan() },
    { role: "critic", resume: false, output: { strengths: "ok", findings: [{ id: "C1", severity: "medium", requirementIds: ["REQ-1"], claim: "no error case", suggestion: "add one" }, { id: "C2", severity: "low", requirementIds: [], claim: "naming", suggestion: "rename" }] } },
    { role: "architect", resume: true, output: plan({ rejectedFindings: [{ id: "C2", reason: "taste" }] }) },
    { role: "test-author", resume: false, write: { "tests/acc.sh": "grep -q done src/a.txt\n" }, output: { tests: [{ file: "tests/acc.sh", name: "req_1_done", requirementIds: ["REQ-1"] }], untestable: [], notes: "" } },
    // attempt 1: edits the acceptance test through "any tool" -> diff check rolls back
    { role: "implementer", resume: false, write: { "src/a.txt": "done", "tests/acc.sh": "true\n" }, output: impl(["src/a.txt", "tests/acc.sh"]) },
    // attempt 2: same session, unit gate passes, acceptance will fail in VERIFY
    { role: "implementer", resume: true, write: { "src/a.txt": "wip" }, output: impl(["src/a.txt"]) },
    // VERIFY failed -> improve in the same session
    { role: "implementer", resume: true, write: { "src/a.txt": "done" }, output: impl(["src/a.txt"]) },
    { role: "reviewer", resume: false, output: { summary: "fine", findings: [{ id: "R1", severity: "low", target: "code", requirementIds: ["REQ-1"], location: "src/a.txt:1", description: "no newline", suggestion: "add one" }] } },
  ]);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.equal(r.consumed, r.total, "all scripted steps were used");
  assert.equal(r.read("src/a.txt"), "done");
  assert.equal(r.read("tests/acc.sh"), "grep -q done src/a.txt\n", "acceptance test was restored after the path violation");

  const findings = JSON.parse(r.read(".forge/findings.json"));
  const by = (m) => findings.filter((f) => f.mechanism === m);
  assert.equal(by("critic").length, 2);
  assert.deepEqual(by("critic").map((f) => f.status), ["fixed", "wont_fix"]);
  assert.equal(by("path_check").length, 1);
  assert.match(by("path_check")[0].description, /tests\/acc\.sh/);
  assert.equal(by("gate.acceptance").length, 1);
  assert.equal(by("gate.acceptance")[0].status, "fixed");
  assert.equal(by("reviewer").length, 1);

  const report = r.read(".forge/report.md");
  assert.match(report, /Result:\*\* DONE/);
  assert.match(report, /## What found what/);
  assert.match(report, /## Blocked actions \(path guard hook\)\n\nNone\./);
  for (const m of ["critic", "path_check", "gate.acceptance", "reviewer"]) assert.match(report, new RegExp(`\\| ${m.replace(".", "\\.")} \\|`));
  assert.match(report, /REQ-1: src\/a.txt says done \| must \| prompt \| req_1_done/);

  // the implementer policy forbids the test directory; the test author may write only there
  const implCall = r.calls.find((c) => c.role === "implementer");
  assert.deepEqual(JSON.parse(implCall.policy), { writable: ["src/**"], forbidden: ["tests/**"] });
  assert.deepEqual(JSON.parse(r.calls.find((c) => c.role === "test-author").policy), { writable: ["tests/**"] });
  // the answers file reaches only the answerer, and never the disk
  assert.ok(r.calls.find((c) => c.role === "answerer").prompt.includes(SECRET));
  assert.ok(!r.calls.filter((c) => c.role !== "answerer").some((c) => c.prompt.includes(SECRET)));
  const grep = spawnSync("grep", ["-r", "-l", SECRET, r.project], { encoding: "utf8" });
  assert.equal(grep.stdout.trim(), "", `answers leaked into: ${grep.stdout}`);
  // engine checkpoints exist
  const log = spawnSync("git", ["log", "--format=%s"], { cwd: r.project, encoding: "utf8" }).stdout;
  assert.match(log, /forge: T-1 done/);
  assert.match(log, /forge: acceptance tests/);
});

test("acceptance tests that pass before implementation are sent back to the test author", () => {
  const r = runScenario([
    { role: "prompt-reader", output: { ...questions, questions: [] } },
    { role: "prompt-reader", resume: true, output: spec },
    { role: "architect", output: plan() },
    { role: "critic", output: { strengths: "ok", findings: [] } },
    { role: "test-author", write: { "tests/acc.sh": "true\n" }, output: { tests: [{ file: "tests/acc.sh", name: "req_1", requirementIds: ["REQ-1"] }], untestable: [], notes: "" } },
    { role: "test-author", resume: true, write: { "tests/acc.sh": "grep -q done src/a.txt\n" }, output: { tests: [{ file: "tests/acc.sh", name: "req_1", requirementIds: ["REQ-1"] }], untestable: [], notes: "" } },
    { role: "implementer", write: { "src/a.txt": "done" }, output: impl(["src/a.txt"]) },
    { role: "reviewer", output: { summary: "fine", findings: [] } },
  ]);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.equal(r.consumed, r.total);
  const f = JSON.parse(r.read(".forge/findings.json"));
  assert.deepEqual(f.map((x) => [x.mechanism, x.status]), [["gate.test_first", "fixed"]]);
});

test("a task that never passes its gates stops after maxAttempts in one session", () => {
  const steps = [
    { role: "prompt-reader", output: { ...questions, questions: [] } },
    { role: "prompt-reader", resume: true, output: spec },
    { role: "architect", output: plan({ gates: { unit: "test -f src/never", acceptance: "bash tests/acc.sh" } }) },
    { role: "critic", output: { strengths: "ok", findings: [] } },
    { role: "test-author", write: { "tests/acc.sh": "exit 1\n" }, output: { tests: [{ file: "tests/acc.sh", name: "req_1", requirementIds: ["REQ-1"] }], untestable: [], notes: "" } },
    { role: "implementer", resume: false, write: { "src/a.txt": "1" }, output: impl(["src/a.txt"]) },
    { role: "implementer", resume: true, write: { "src/a.txt": "2" }, output: impl(["src/a.txt"]) },
    { role: "implementer", resume: true, write: { "src/a.txt": "3" }, output: impl(["src/a.txt"]) },
  ];
  const r = runScenario(steps);
  assert.equal(r.status, 3, r.stdout + r.stderr);
  assert.equal(r.consumed, r.total);
  const state = JSON.parse(r.read(".forge/state.json"));
  assert.equal(state.phase, "AWAITING_USER");
  assert.match(r.read(".forge/report.md"), /NOT DONE: T-1 did not pass its gates in 3 attempts/);
  const unitFindings = JSON.parse(r.read(".forge/findings.json")).filter((f) => f.mechanism === "gate.unit");
  assert.equal(unitFindings.length, 3);
});

test("a role whose output never matches the schema stops the run as invalid_output", () => {
  const r = runScenario([
    { role: "prompt-reader", output: { wrong: true } },
    { role: "prompt-reader", resume: true, output: { still: "wrong" } },
  ]);
  assert.equal(r.status, 3);
  assert.match(r.read(".forge/report.md"), /invalid_output/);
});

test("interactive mode: questions, spec correction and a plan change request before /approve", async () => {
  const { spawn } = await import("node:child_process");
  const dir = mkdtempSync(join(tmpdir(), "thin-interactive-"));
  const steps = [
    { role: "prompt-reader", output: questions },
    { role: "prompt-reader", resume: true, output: spec },
    { role: "prompt-reader", resume: true, output: { ...spec, specMd: "We are building a done-marker with a newline." } },
    { role: "architect", output: plan() },
    { role: "critic", output: { strengths: "ok", findings: [] } },
    { role: "architect", resume: true, output: plan({ stack: "bash, no python" }) },
    { role: "test-author", write: { "tests/acc.sh": "grep -q done src/a.txt\n" }, output: { tests: [{ file: "tests/acc.sh", name: "req_1", requirementIds: ["REQ-1"] }], untestable: [], notes: "" } },
    { role: "implementer", write: { "src/a.txt": "done\n" }, output: impl(["src/a.txt"]) },
    { role: "reviewer", output: { summary: "fine", findings: [] } },
  ];
  writeFileSync(join(dir, "scenario.json"), JSON.stringify(steps));
  writeFileSync(join(dir, "prompt.md"), "Make a done marker.");
  const child = spawn("node", [join(THIN, "run.mjs"), "--project", join(dir, "work"), "--prompt", join(dir, "prompt.md")], {
    env: { ...process.env, FORGE_INTERACTIVE_STDIN: "1", FORGE_CLAUDE_BIN: join(THIN, "test", "stub-claude.mjs"), FORGE_STUB_SCENARIO: join(dir, "scenario.json"), FORGE_STUB_STATE: join(dir, "stub-state"), FORGE_STUB_LOG: join(dir, "stub-log.jsonl") },
  });
  // Reply to each prompt only once it is shown, as a user would.
  const replies = [
    [/Format\?[\s\S]*> $/, ""], // accept the suggested answer
    [/Errors\?[\s\S]*> $/, "exit 2 on bad input"],
    [/Confirm the spec[^\n]*$/, "add a trailing newline"],
    [/Type \/approve[^\n]*$/, "use bash only"],
    [/Type \/approve[^\n]*$/, "/approve"],
  ];
  let out = "";
  let pending = out.length;
  child.stdout.on("data", (d) => {
    out += d;
    const fresh = out.slice(pending);
    if (replies.length && replies[0][0].test(fresh)) {
      pending = out.length;
      child.stdin.write(`${replies.shift()[1]}\n`);
    }
  });
  let err = "";
  child.stderr.on("data", (d) => (err += d));
  const code = await new Promise((resolve) => child.on("close", resolve));
  assert.equal(code, 0, out + err);
  assert.equal(replies.length, 0, "every prompt was shown");
  const project = join(dir, "work");
  const q = JSON.parse(readFileSync(join(project, ".forge/intake/questions.json"), "utf8"));
  assert.deepEqual(q.answers.map((a) => [a.questionId, a.answer, a.source]), [["Q1", "text", "user"], ["Q2", "exit 2 on bad input", "user"]]);
  assert.equal(readFileSync(join(project, ".forge/spec.md"), "utf8"), "We are building a done-marker with a newline.");
  const calls = readFileSync(join(dir, "stub-log.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
  assert.match(calls[2].prompt, /does not accept the spec yet: add a trailing newline/);
  assert.match(calls[5].prompt, /requests a change before approving: use bash only/);
  assert.ok(!calls.some((c) => c.role === "answerer"), "no simulated answers in interactive mode");
  const events = readFileSync(join(project, ".forge/log/events.jsonl"), "utf8");
  assert.match(events, /"plan.approved","payload":\{"by":"user"\}/);
  assert.match(readFileSync(join(project, ".forge/report.md"), "utf8"), /Stops: 3; questions: 2/);
});

// ---------- IMPROVE routing (K4 part 1: an implementer's claim that a test is wrong) ----------
const intro = [
  { role: "prompt-reader", output: { ...questions, questions: [] } },
  { role: "prompt-reader", resume: true, output: spec },
  { role: "architect", output: plan() },
  { role: "critic", output: { strengths: "ok", findings: [] } },
];
const wrongTest = "grep -qx 'done!' src/a.txt\n"; // contradicts REQ-1 ("src/a.txt says done")
const rightTest = "grep -qx done src/a.txt\n";
const tests = (output = {}) => ({ tests: [{ file: "tests/acc.sh", name: "req_1_done", requirementIds: ["REQ-1"] }], untestable: [], notes: "", ...output });
const testClaim = { kind: "test", observed: "tests/acc.sh expects 'done!' but REQ-1 says the file says done", proposal: "expect done", tests: [{ file: "tests/acc.sh", name: "req_1_done", claim: "REQ-1 gives done" }] };
const roles = (r) => r.calls.map((c) => c.role);
const deviations = (r) => JSON.parse(r.read(".forge/deviations.json"));
const findingsOf = (r, m) => JSON.parse(r.read(".forge/findings.json")).filter((f) => f.mechanism === m);

test("a test claim from the implementer goes to a fresh test author, then VERIFY and the reviewer", () => {
  const r = runScenario([
    ...intro,
    { role: "test-author", write: { "tests/acc.sh": wrongTest }, output: tests() },
    { role: "implementer", write: { "src/a.txt": "done\n" }, output: { ...impl(["src/a.txt"]), deviation: testClaim } },
    // IMPROVE 1: the claim goes to the test author with a fresh context, not to the implementer
    { role: "test-author", resume: false, write: { "tests/acc.sh": rightTest }, output: tests({ claims: [{ id: "D-1", verdict: "test_fixed", reason: "REQ-1: the file says done" }] }) },
    { role: "reviewer", resume: false, output: { summary: "fine", findings: [] } },
  ]);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.equal(r.consumed, r.total);
  assert.deepEqual(roles(r).slice(4), ["test-author", "implementer", "test-author", "reviewer"]);
  const fix = r.calls[6];
  assert.match(fix.prompt, /claims that these acceptance tests/);
  assert.match(fix.prompt, /expects 'done!'/);
  assert.match(fix.prompt, /never weaken a test/);
  assert.deepEqual(JSON.parse(fix.policy), { writable: ["tests/**"] });
  assert.match(r.calls[7].prompt, /git diff [0-9a-f]+ HEAD -- tests\//, "the reviewer sees the test changes");
  const [d] = deviations(r);
  assert.equal(d.status, "resolved");
  assert.deepEqual(d.resolution, { decidedBy: "test-author", verdict: "test_fixed", reason: "REQ-1: the file says done" });
  assert.deepEqual(findingsOf(r, "test_claim").map((f) => f.status), ["fixed"]);
  assert.ok(r.events.some((e) => e.type === "tests.changed" && e.payload.reason === "implementer claim"));
  assert.match(r.read(".forge/report.md"), /Acceptance tests changed after they were written: 1\./);
});

test("a test claim the test author rejects is judged by the reviewer, and its ruling is applied", () => {
  const r = runScenario([
    ...intro,
    { role: "test-author", write: { "tests/acc.sh": wrongTest }, output: tests() },
    { role: "implementer", write: { "src/a.txt": "done\n" }, output: { ...impl(["src/a.txt"]), deviation: testClaim } },
    // IMPROVE 1: the test author upholds the test; the gates stay red, so the dispute waits for the reviewer
    { role: "test-author", resume: false, output: tests({ claims: [{ id: "D-1", verdict: "test_correct", reason: "REQ-1 wants an exclamation mark" }] }) },
    // VERIFY 1 is red with a dispute: the reviewer runs as the judge
    { role: "reviewer", resume: false, output: { summary: "dispute", findings: [], disputes: [{ id: "D-1", verdict: "test_wrong", reason: "REQ-1 text is 'says done'" }] } },
    // IMPROVE 2: the ruling goes to a fresh test author; the gates turn green, so no implementer run
    { role: "test-author", resume: false, write: { "tests/acc.sh": rightTest }, output: tests() },
  ]);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.equal(r.consumed, r.total);
  assert.deepEqual(roles(r).slice(4), ["test-author", "implementer", "test-author", "reviewer", "test-author"]);
  assert.match(r.calls[7].prompt, /The VERIFY gates are red/);
  assert.match(r.calls[7].prompt, /disagree about these acceptance tests[\s\S]*REQ-1 wants an exclamation mark/);
  assert.match(r.calls[8].prompt, /ruled the test wrong[\s\S]*REQ-1 text is 'says done'/);
  const [d] = deviations(r);
  assert.equal(d.status, "resolved");
  assert.equal(d.resolution.decidedBy, "reviewer");
  assert.equal(d.resolution.verdict, "test_wrong");
  assert.deepEqual(findingsOf(r, "test_claim").map((f) => f.status), ["fixed"]);
  assert.ok(r.events.some((e) => e.type === "test_claim.ruled" && e.payload.verdict === "test_wrong"));
});

test("the reviewer runs once at the last round even when the acceptance tests stay red", () => {
  const r = runScenario([
    ...intro,
    { role: "test-author", write: { "tests/acc.sh": rightTest }, output: tests() },
    { role: "implementer", write: { "src/a.txt": "wip" }, output: impl(["src/a.txt"]) },
    { role: "implementer", resume: true, write: { "src/a.txt": "still wip" }, output: impl(["src/a.txt"]) },
    { role: "implementer", resume: true, write: { "src/a.txt": "wip again" }, output: impl(["src/a.txt"]) },
    { role: "reviewer", resume: false, output: { summary: "REQ-1 is not met", findings: [{ id: "R1", severity: "critical", target: "code", requirementIds: ["REQ-1"], location: "src/a.txt:1", description: "says wip", suggestion: "write done" }] } },
  ]);
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.equal(r.consumed, r.total);
  assert.equal(JSON.parse(r.read(".forge/state.json")).phase, "DONE_WITH_OPEN_ISSUES");
  assert.deepEqual(roles(r).slice(-4), ["implementer", "implementer", "implementer", "reviewer"]);
  assert.match(r.calls.at(-1).prompt, /The VERIFY gates are red/);
  assert.deepEqual(findingsOf(r, "reviewer").map((f) => f.status), ["open"]);
  assert.match(r.read(".forge/report.md"), /\| reviewer \|/);
});

test("a test claim made during IMPROVE is recorded; an unresolved dispute stays open", () => {
  const r = runScenario([
    ...intro,
    { role: "test-author", write: { "tests/acc.sh": wrongTest }, output: tests() },
    { role: "implementer", write: { "src/a.txt": "wip" }, output: impl(["src/a.txt"]) },
    // IMPROVE 1 (VERIFY failure, no claim yet): the implementer fixes the code and now claims the test is wrong
    { role: "implementer", resume: true, write: { "src/a.txt": "done\n" }, output: { ...impl(["src/a.txt"]), deviation: testClaim } },
    // IMPROVE 2: the claim goes to the test author, who upholds the test
    { role: "test-author", resume: false, output: tests({ claims: [{ id: "D-1", verdict: "test_correct", reason: "matches REQ-1" }] }) },
    // last round: the reviewer is asked to judge but gives no verdict
    { role: "reviewer", resume: false, output: { summary: "no verdict", findings: [] } },
  ]);
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.equal(r.consumed, r.total);
  const [d] = deviations(r);
  assert.equal(d.taskId, "improve-1");
  assert.equal(d.status, "disputed");
  assert.deepEqual(findingsOf(r, "test_claim").map((f) => f.status), ["open"]);
  assert.match(r.calls.at(-1).prompt, /disagree about these acceptance tests/);
  assert.match(r.read(".forge/report.md"), /NOT DONE/);
});

test("the agent run budget grows with the planned task count and still stops the run", () => {
  const twoTasks = plan({ tasks: [
    { id: "T-1", title: "marker", goal: "write marker", requirementIds: ["REQ-1"], dependsOn: [], allowedPaths: ["src/**"], group: "main", acceptance: ["done"] },
    { id: "T-2", title: "newline", goal: "add newline", requirementIds: ["REQ-1"], dependsOn: ["T-1"], allowedPaths: ["src/**"], group: "main", acceptance: ["done"] },
  ] });
  const flags = JSON.parse(readFileSync(join(THIN, "flags.json"), "utf8"));
  flags.limits.agentRuns = { base: 4, perTask: 1, ceiling: 10 };
  const r = runScenario([
    { role: "prompt-reader", output: { ...questions, questions: [] } },
    { role: "prompt-reader", resume: true, output: spec },
    { role: "architect", output: twoTasks },
    { role: "critic", output: { strengths: "ok", findings: [] } },
    // run 5 and 6 fit only because the budget was raised to 4 + 1 × 2 after APPROVE
    { role: "test-author", write: { "tests/acc.sh": rightTest }, output: tests() },
    { role: "implementer", write: { "src/a.txt": "done\n" }, output: impl(["src/a.txt"]) },
    { role: "implementer", resume: true, output: impl([]) },
  ], { flags });
  assert.equal(r.status, 3, r.stdout + r.stderr);
  assert.equal(r.calls.length, 6, "the seventh run was refused by the budget");
  assert.ok(r.events.some((e) => e.type === "budget.set" && e.payload.maxAgentRuns === 6 && e.payload.tasks === 2));
  assert.equal(JSON.parse(r.read(".forge/run.json")).agentRunBudget, 6);
  assert.equal(JSON.parse(r.read(".forge/state.json")).phase, "STOPPED");
  assert.match(r.read(".forge/report.md"), /budget_exceeded/);
});
