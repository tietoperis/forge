// K4 tooling tests without model calls or Docker: pure helpers, and run.sh end to end
// against a stub `docker` on PATH (simulates claude -p, the thin version and scoring).
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  classifyThin, classifyTurn, endsWithQuestion, interfaceCheck, interfaceVerdict,
  matrixStatus, median, parseThinUsage, summarize, summaryMarkdown,
} from "../lib/k4.mjs";

const K4 = join(import.meta.dirname, "..");

test("question and limit detection", () => {
  assert.equal(endsWithQuestion("Done.\n\nShould I use SQLite or JSON files?"), true);
  assert.equal(endsWithQuestion("Is this ok?\n\nAll tests pass."), false);
  assert.equal(endsWithQuestion("Which port do you want?**"), true);
  assert.equal(endsWithQuestion(undefined), false);
  assert.equal(classifyTurn(undefined, "Error: usage limit reached"), "paused_limit");
  assert.equal(classifyTurn(undefined, "boom"), "error");
  assert.equal(classifyTurn({ is_error: true, result: "Claude AI usage limit reached" }), "paused_limit");
  assert.equal(classifyTurn({ is_error: true, subtype: "error_max_turns" }), "error");
  assert.equal(classifyTurn({ is_error: false, result: "ok" }), "done");
  assert.equal(classifyThin(0, "DONE"), "done");
  assert.equal(classifyThin(1, "DONE_WITH_OPEN_ISSUES"), "open_issues");
  assert.equal(classifyThin(3, "PAUSED_LIMIT"), "paused_limit");
  assert.equal(classifyThin(3, "STOPPED"), "stopped");
  assert.equal(classifyThin(3, "AWAITING_USER"), "stopped");
  assert.equal(classifyThin(null, "DONE_WITH_OPEN_ISSUES"), "open_issues");
  assert.equal(classifyThin(1, null), "error");
  assert.equal(classifyThin(137, "BUILD"), "error");
  assert.equal(classifyThin(0, "DONE_WITH_OPEN_ISSUES"), "error");
  assert.equal(classifyThin(3, "STOPPED", "Implementer T-3 failed: agent_error: success: You've hit your session limit · resets 10pm (UTC)"), "paused_limit");
  assert.equal(classifyThin(null, "STOPPED", "You've hit your session limit"), "paused_limit");
  assert.equal(classifyThin(3, "STOPPED", "Architect failed: invalid_output"), "stopped");
  assert.equal(classifyTurn(undefined, "You've hit your session limit · resets 10pm (UTC)"), "paused_limit");
});

test("interface check separates setup and start-up failures from functional ones", () => {
  const t = (n, failed, error) => Array.from({ length: n }, (_, i) => ({ status: i < failed ? "failed" : "passed", error: i < failed ? error : undefined }));
  assert.equal(interfaceCheck({ setup: [{ step: "npm install", ok: false }], tests: t(10, 10, "x") }).verdict, "interface_error");
  assert.equal(interfaceCheck({ setup: [], tests: [] }).verdict, "interface_error");
  assert.equal(interfaceCheck({ setup: [], tests: t(10, 10, "connect ECONNREFUSED 127.0.0.1:3000") }).verdict, "suspect");
  assert.equal(interfaceCheck({ setup: [], tests: t(10, 10, "expected 400, got 200") }).verdict, "ok");
  assert.equal(interfaceCheck({ setup: [], tests: t(10, 3, "ECONNREFUSED") }).verdict, "ok");
  assert.equal(interfaceVerdict({ interfaceCheck: { verdict: "suspect", manual: { verdict: "ok", note: "real bug" } } }), "ok");
});

const scored = (rate, extra = {}) => ({ scored: true, outcome: "done", score: { passRate: rate }, interfaceCheck: { verdict: "ok" }, ...extra });

test("matrix status: B waits for the same repetition of C", () => {
  const cells = matrixStatus({
    "cli-bank/C-1": scored(0.9, { cSpecAvailable: true }),
    "cli-bank/C-2": { scored: false, outcome: "paused_limit", cSpecAvailable: true },
    "cli-bank/A-3": { scored: false, outcome: "error" },
  });
  const s = (spec, b, r) => cells.find((c) => c.spec === spec && c.branch === b && c.rep === r).state;
  assert.equal(cells.length, 27);
  assert.equal(s("cli-bank", "C", 1), "complete");
  assert.equal(s("cli-bank", "B", 1), "todo");
  assert.equal(s("cli-bank", "B", 2), "blocked");
  assert.equal(s("cli-bank", "C", 2), "paused_limit");
  assert.equal(s("cli-bank", "A", 3), "error");
  assert.equal(s("task-flow", "B", 1), "blocked");
});

test("summary: median, range, interface errors apart and the range rule", () => {
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([1, 2, 3, 4]), 2.5);
  assert.equal(median([]), null);
  const metas = {
    "cli-bank/A-1": scored(0.5), "cli-bank/A-2": scored(0.6), "cli-bank/A-3": scored(0, { interfaceCheck: { verdict: "interface_error" } }),
    "cli-bank/B-1": scored(0.8), "cli-bank/B-2": scored(0.82), "cli-bank/B-3": scored(0.84),
    "cli-bank/C-1": scored(0.9), "cli-bank/C-2": scored(0.85, { outcome: "stopped" }), "cli-bank/C-3": scored(0.86),
  };
  const { rows, comparisons } = summarize(metas);
  const a = rows.find((r) => r.spec === "cli-bank" && r.branch === "A");
  assert.deepEqual([a.n, a.median, a.interfaceErrors, a.functionalMedian], [3, 0.5, 1, 0.55]);
  assert.equal(rows.find((r) => r.spec === "cli-bank" && r.branch === "C").stopped, 1);
  const cb = comparisons.find((c) => c.spec === "cli-bank" && c.x === "B" && c.y === "C");
  assert.ok(Math.abs(cb.diff - 0.04) < 1e-9);
  assert.equal(cb.isResult, false); // 4 pp < C's own range 5 pp
  const ab = comparisons.find((c) => c.spec === "cli-bank" && c.x === "A" && c.y === "B");
  assert.equal(ab.isResult, false); // 32 pp < A's range 60 pp (the interface error widens it)
  assert.equal(comparisons.find((c) => c.spec === "task-flow").isResult, null);
  assert.match(summaryMarkdown({ rows, comparisons }, "now"), /\| cli-bank \| C vs\. B \| \+4\.0 pp \| 5\.0 pp \| ei \|/);
});

test("thin report usage table is parsed into models per role", () => {
  const md = "# r\n\n## Usage\n\n| Run | Role | Model | Turns | Duration s | Output tokens |\n| --- | --- | --- | --- | --- | --- |\n" +
    "| 1 | prompt-reader-questions | claude-opus-5-5 | 3 | 20 | 1000 |\n| 2 | implementer-T-1 | claude-sonnet-5-5 | 30 | 200 | 9000 |\n| 3 | test-author-fix-1 | claude-sonnet-5-5 | 5 | 30 | 500 |\n\nTotal: 3\n\n## Next\n";
  const u = parseThinUsage(md);
  assert.deepEqual(u.models, { "prompt-reader": ["claude-opus-5-5"], implementer: ["claude-sonnet-5-5"], "test-author": ["claude-sonnet-5-5"] });
  assert.deepEqual([u.agentRuns, u.agentTimeS, u.outputTokens], [3, 250, 10500]);
});

// ---------- run.sh end to end with a stub docker ----------

const STUB = `#!/usr/bin/env node
// Stub docker for evals/k4 tests. Behaviour is chosen with STUB_* environment variables.
const fs = require("node:fs"), path = require("node:path");
const args = process.argv.slice(2);
const log = process.env.STUB_LOG; if (log) fs.appendFileSync(log, JSON.stringify(args) + "\\n");
if (args[0] === "info") process.exit(0);
const mount = (target) => { for (let i = 0; i < args.length; i++) if (args[i] === "-v" && args[i + 1].split(":")[1] === target) return args[i + 1].split(":")[0]; };
if (args.includes("--version")) { console.log("9.9.9 (Claude Code stub)"); process.exit(0); }
if (args.includes("/hidden/lib/score.mjs")) {
  const out = path.join(mount("/out"), path.basename(args[args.indexOf("--out") + 1]));
  const n = 10, passed = Number(process.env.STUB_PASSED ?? 8);
  fs.writeFileSync(out, JSON.stringify({ setup: [], totals: { passed, failed: n - passed, total: n, passRate: passed / n }, perRequirement: {},
    tests: Array.from({ length: n }, (_, i) => ({ name: "REQ-1: t" + i, status: i < passed ? "passed" : "failed", error: i < passed ? undefined : "expected 1" })) }));
  process.exit(0);
}
if (args.includes("/forge/thin/run.mjs")) {
  const forge = path.join(mount("/work"), ".forge"); fs.mkdirSync(forge, { recursive: true });
  const phase = process.env.STUB_THIN_PHASE ?? "DONE";
  fs.readFileSync(0, "utf8");
  fs.writeFileSync(path.join(forge, "state.json"), JSON.stringify({ phase }));
  if (process.env.STUB_THIN_SPEC !== "0") fs.writeFileSync(path.join(forge, "spec.md"), "# Spec from C intake\\n");
  fs.writeFileSync(path.join(forge, "run.json"), JSON.stringify({ forgeVersion: "0.0.0-thin", promptVersions: { constitution: "0.0.1" }, flags: { critic: true } }));
  fs.writeFileSync(path.join(forge, "report.md"), "## Usage\\n\\n| 1 | implementer-T-1 | claude-sonnet-5-5 | 3 | 60 | 700 |\\n");
  process.exit(phase === "DONE" ? 0 : phase === "DONE_WITH_OPEN_ISSUES" ? 1 : 3);
}
const p = args.indexOf("-p");
if (p >= 0) {
  const resumed = args.includes("--resume");
  const mode = process.env.STUB_CLAUDE ?? "done";
  if (mode === "limit") { console.log(JSON.stringify({ type: "result", is_error: true, result: "Claude AI usage limit reached" })); process.exit(1); }
  console.log(JSON.stringify({ type: "system", subtype: "init", session_id: "s-1" }));
  const text = mode === "question" && !resumed ? "Built it.\\n\\nShould I also add a README?" : "All done.";
  console.log(JSON.stringify({ type: "result", is_error: false, num_turns: 4, result: text, usage: { output_tokens: 123 }, modelUsage: { "claude-opus-5-5": {} } }));
  process.exit(0);
}
console.error("stub docker: unexpected " + args.join(" ")); process.exit(9);
`;

function sandbox() {
  const dir = mkdtempSync(join(tmpdir(), "k4-test-"));
  mkdirSync(join(dir, "bin"));
  writeFileSync(join(dir, "bin", "docker"), STUB);
  chmodSync(join(dir, "bin", "docker"), 0o755);
  writeFileSync(join(dir, "token"), "stub-token");
  const run = (args, env = {}) => {
    const r = spawnSync("bash", [join(K4, "run.sh"), ...args], {
      encoding: "utf8",
      env: { ...process.env, PATH: `${join(dir, "bin")}:${process.env.PATH}`, K4_RESULTS: join(dir, "results"), K4_RUNS: join(dir, "runs"), FORGE_TOKEN_FILE: join(dir, "token"), K4_ALLOW_DIRTY: "1", STUB_LOG: join(dir, "docker.log"), ...env },
    });
    return { code: r.status, out: r.stdout + r.stderr };
  };
  const meta = (spec, cell) => JSON.parse(readFileSync(join(dir, "results", spec, cell, "meta.json"), "utf8"));
  const dockerCalls = () => (existsSync(join(dir, "docker.log")) ? readFileSync(join(dir, "docker.log"), "utf8").trim().split("\n").map((l) => JSON.parse(l)) : []);
  return { dir, run, meta, dockerCalls };
}

test("run.sh: C then B on the same repetition, A with one follow-up, hidden suite only in scoring", () => {
  const s = sandbox();
  assert.match(s.run(["B", "cli-bank", "1"]).out, /branch B needs a complete C-1 run/);

  const c = s.run(["C", "cli-bank", "1"]);
  assert.equal(c.code, 0, c.out);
  const mc = s.meta("cli-bank", "C-1");
  assert.equal(mc.outcome, "done");
  assert.equal(mc.scored, true);
  assert.equal(mc.score.passRate, 0.8);
  assert.equal(mc.cSpecAvailable, true);
  assert.equal(mc.claudeCode, "9.9.9 (Claude Code stub)");
  assert.deepEqual(mc.models, { implementer: ["claude-sonnet-5-5"] });
  assert.equal(mc.modelPolicy.implementer, "sonnet");
  assert.deepEqual(mc.flags, { critic: true });
  assert.match(mc.forge.commit, /^[0-9a-f]{40}$/);

  const b = s.run(["B", "cli-bank", "1"]);
  assert.equal(b.code, 0, b.out);
  const input = readFileSync(join(s.dir, "results", "cli-bank", "B-1", "input.md"), "utf8");
  assert.match(input, /^# Spec from C intake\n\n---\n\n# Interface contract/);
  const mb = s.meta("cli-bank", "B-1");
  assert.equal(mb.cSpec.from, "C-1");
  assert.deepEqual(mb.models, ["claude-opus-5-5"]);
  assert.equal(mb.continuedWithNoAnswer, false);

  const a = s.run(["A", "cli-bank", "1"], { STUB_CLAUDE: "question" });
  assert.equal(a.code, 0, a.out);
  const ma = s.meta("cli-bank", "A-1");
  assert.equal(ma.continuedWithNoAnswer, true);
  assert.equal(ma.turns.length, 2);
  assert.equal(ma.usage.outputTokens, 246);
  assert.match(readFileSync(join(s.dir, "results", "cli-bank", "A-1", "input.md"), "utf8"), /^Build a command-line tool[\s\S]*\S\n\n---\n\n# Interface contract/);

  for (const call of s.dockerCalls()) {
    const hidden = call.some((x) => x.includes("evals/hidden"));
    assert.equal(hidden, call.includes("/hidden/lib/score.mjs"), `hidden suite mounted outside scoring: ${call.join(" ")}`);
    if (call.includes("-p")) {
      assert.ok(call.includes("--model") && call[call.indexOf("--model") + 1] === "opus");
      assert.equal(call.filter((x) => x === "-v").length, 2);
    }
  }
  assert.match(s.run(["A", "cli-bank", "1", "--retry"]).out, /already complete/);
});

test("run.sh: PAUSED_LIMIT exits 3, is not scored and is rerun with --retry", () => {
  const s = sandbox();
  const r = s.run(["A", "library-api", "2"], { STUB_CLAUDE: "limit" });
  assert.equal(r.code, 3, r.out);
  assert.equal(s.meta("library-api", "A-2").scored, false);
  assert.equal(s.meta("library-api", "A-2").outcome, "paused_limit");
  assert.match(s.run(["A", "library-api", "2"]).out, /use --retry/);
  const again = s.run(["A", "library-api", "2", "--retry"]);
  assert.equal(again.code, 0, again.out);
  assert.equal(s.meta("library-api", "A-2").scored, true);
  assert.equal(readdirSync(join(s.dir, "results", "aborted")).length, 1);
  assert.equal(readdirSync(join(s.dir, "runs", "library-api")).filter((d) => d.startsWith("A-2.aborted-")).length, 1);

  const c = s.run(["C", "task-flow", "3"], { STUB_THIN_PHASE: "PAUSED_LIMIT" });
  assert.equal(c.code, 3, c.out);
  assert.match(s.run(["B", "task-flow", "3"]).out, /branch B needs a complete C-3 run/);
});

test("run.sh: a stopped C run is scored; without spec.md B stays blocked", () => {
  const s = sandbox();
  const c = s.run(["C", "library-api", "1"], { STUB_THIN_PHASE: "STOPPED", STUB_THIN_SPEC: "0", STUB_PASSED: "0" });
  assert.equal(c.code, 0, c.out);
  const m = s.meta("library-api", "C-1");
  assert.deepEqual([m.outcome, m.scored, m.score.passRate, m.cSpecAvailable, m.finalPhase], ["stopped", true, 0, false, "STOPPED"]);
  assert.match(s.run(["B", "library-api", "1"]).out, /spec false/);
});

test("run.sh: C with open issues is scored and feeds B; an old error verdict is fixed by --score-only", () => {
  const s = sandbox();
  const c = s.run(["C", "cli-bank", "2"], { STUB_THIN_PHASE: "DONE_WITH_OPEN_ISSUES" });
  assert.equal(c.code, 0, c.out);
  const m = s.meta("cli-bank", "C-2");
  assert.deepEqual([m.outcome, m.scored, m.exitCode, m.finalPhase, m.cSpecAvailable], ["open_issues", true, 1, "DONE_WITH_OPEN_ISSUES", true]);
  assert.equal(s.run(["B", "cli-bank", "2"]).code, 0);

  // A run classified as "error" by an older classifier: --score-only reclassifies it from state.json
  // and keeps the run's own commit.
  const file = join(s.dir, "results", "cli-bank", "C-2", "meta.json");
  writeFileSync(file, JSON.stringify({ ...m, outcome: "error", scored: false, score: undefined, exitCode: undefined, forge: { commit: "0".repeat(40), dirty: false } }));
  const r = s.run(["C", "cli-bank", "2", "--score-only"]);
  assert.equal(r.code, 0, r.out);
  const fixed = s.meta("cli-bank", "C-2");
  assert.deepEqual([fixed.outcome, fixed.scored, fixed.forge.commit], ["open_issues", true, "0".repeat(40)]);
  assert.match(fixed.scoredWith.commit, /^[0-9a-f]{40}$/);

  const a = s.run(["C", "cli-bank", "3"], { STUB_THIN_PHASE: "AWAITING_USER" });
  assert.equal(a.code, 0, a.out);
  assert.equal(s.meta("cli-bank", "C-3").outcome, "stopped");
});

test("run.sh: --dry-run makes no docker calls and writes nothing", () => {
  const s = sandbox();
  const r = s.run(["B", "task-flow", "2", "--dry-run"]);
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /not available yet/);
  assert.match(s.run(["C", "task-flow", "2", "--dry-run"]).out, /answers\.md/);
  assert.equal(s.dockerCalls().length, 0);
  assert.equal(existsSync(join(s.dir, "results")), false);
});

test("run.sh: --score-only rescores and keeps the original timing", () => {
  const s = sandbox();
  assert.equal(s.run(["A", "cli-bank", "2"]).code, 0);
  const before = s.meta("cli-bank", "A-2");
  const r = s.run(["A", "cli-bank", "2", "--score-only"], { STUB_PASSED: "10" });
  assert.equal(r.code, 0, r.out);
  const after = s.meta("cli-bank", "A-2");
  assert.equal(after.score.passRate, 1);
  assert.equal(after.finishedAt, before.finishedAt);
  assert.equal(after.durationS, before.durationS);
});
