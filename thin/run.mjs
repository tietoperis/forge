#!/usr/bin/env node
// Forge v0.0 thin version: the deterministic order of phases.
//
//   node thin/run.mjs --project <dir> --prompt <prompt.md> [--attachments <dir>]
//                     [--answers-stdin] [--auto-approve] [--flags <flags.json>]
//
// INTAKE → SPEC → PLAN (+ critic) → APPROVE → acceptance tests (test-first) → BUILD (task loop,
// diff check, gates) → VERIFY → REVIEW ↔ IMPROVE → DONE (report).
// Only this script writes .forge/. Agents return structured results; the engine stores them.
import { appendFileSync, copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync, renameSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { dirname, join, resolve } from "node:path";
import { AgentRunner } from "./lib/agent.mjs";
import { loadRoles } from "./lib/roles.mjs";
import * as git from "./lib/git.mjs";
import { checkPaths } from "./lib/diffcheck.mjs";
import { runGates, formatFailures, TASK_GATES, VERIFY_GATES } from "./lib/gates.mjs";
import { writeReport } from "./lib/report.mjs";

const THIN = import.meta.dirname;
const FORGE_VERSION = "0.0.0-thin";

// ---------- arguments ----------
const argv = process.argv.slice(2);
const opt = (name) => (argv.includes(name) ? argv[argv.indexOf(name) + 1] : undefined);
const project = resolve(opt("--project") ?? process.cwd());
const promptFile = opt("--prompt");
const attachmentsDir = opt("--attachments");
const answersFromStdin = argv.includes("--answers-stdin");
const autoApprove = argv.includes("--auto-approve");
const flags = JSON.parse(readFileSync(opt("--flags") ?? join(THIN, "flags.json"), "utf8"));
const promptsDir = resolve(opt("--prompts") ?? join(THIN, "..", "prompts"));
if (!promptFile) throw new Error("--prompt is required");

// ---------- state (engine-owned, atomic writes) ----------
const F = (...p) => join(project, ".forge", ...p);
mkdirSync(F("log", "runs"), { recursive: true });
let seq = 0;
function event(type, payload = {}) {
  appendFileSync(F("log", "events.jsonl"), JSON.stringify({ seq: ++seq, ts: new Date().toISOString(), type, payload }) + "\n");
  const short = Object.entries(payload).filter(([, v]) => typeof v !== "object").map(([k, v]) => `${k}=${String(v).slice(0, 80)}`).join(" ");
  console.log(`[forge] ${type} ${short}`);
}
function save(rel, content) {
  const path = F(rel);
  mkdirSync(dirname(path), { recursive: true });
  const tmp = `${path}.tmp-${process.pid}`;
  writeFileSync(tmp, typeof content === "string" ? content : JSON.stringify(content, null, 2) + "\n");
  renameSync(tmp, path);
}
const state = { phase: "INIT", profile: null, findings: [], deviations: [], attention: { stops: 0, questions: 0, activeMs: 0 } };
const setPhase = (phase) => {
  event("phase", { from: state.phase, to: phase });
  state.phase = phase;
  save("state.json", { phase, forgeVersion: FORGE_VERSION, updatedAt: new Date().toISOString() });
};
let findingSeq = 0;
function addFinding(f) {
  const finding = { id: `F-${++findingSeq}`, status: "open", requirementIds: [], ...f };
  state.findings.push(finding);
  save("findings.json", state.findings);
  event("finding", { id: finding.id, mechanism: finding.mechanism, severity: finding.severity });
  return finding;
}

// ---------- setup ----------
const answersText = answersFromStdin ? readFileSync(0, "utf8") : null; // kept in memory only; never written to disk
if (!existsSync(join(project, ".git"))) git.init(project);
writeFileSync(join(project, ".gitignore"), [".forge/log/", "node_modules/", ".venv/", "venv/", "__pycache__/", ".pytest_cache/", "*.pyc", "*.db", "*.db-wal", "*.db-shm", ""].join("\n"));
mkdirSync(F("intake", "attachments"), { recursive: true });
copyFileSync(promptFile, F("intake", "prompt.md"));
const attachments = attachmentsDir && existsSync(attachmentsDir) ? readdirSync(attachmentsDir) : [];
for (const a of attachments) copyFileSync(join(attachmentsDir, a), F("intake", "attachments", a));

const { agents, versions, constitutionVersion } = loadRoles(promptsDir, [join(THIN, "agents")]);
save("log/agents.json", agents);
save("log/settings.json", {
  hooks: {
    PreToolUse: [{ matcher: "Write|Edit|MultiEdit|NotebookEdit|Bash", hooks: [{ type: "command", command: `node ${join(THIN, "hooks", "path-guard.mjs")}` }] }],
  },
});
const runner = new AgentRunner({
  project,
  agentsFile: F("log", "agents.json"),
  settingsFile: F("log", "settings.json"),
  schemasDir: join(THIN, "schemas"),
  maxRuns: flags.limits.maxAgentRuns,
  event,
});
/**
 * Every agent run: checkpoint the engine's own changes, run the role, then check the diff.
 * Changes outside the role's policy are rolled back and recorded (path_violation).
 */
async function agent(req, what, { stopOnFailure = true } = {}) {
  git.checkpointIfDirty(project, `forge: before ${req.label ?? req.role}`);
  const raw = await runner.run(req);
  const r = stopOnFailure ? await must(raw, what) : raw;
  const violations = checkPaths(project, req.policy);
  if (violations.length) {
    git.rollback(project);
    addFinding({ mechanism: "path_check", source: "path_check", severity: "high", taskId: req.taskId, role: req.role, description: `path_violation by ${req.role}: ${violations.map((v) => `${v.path} (${v.reason})`).join(", ")}`, status: "fixed" });
  }
  return { ...r, violations };
}
const turns = (role) => flags.limits.maxTurns[role] ?? 50;
const READ_ONLY = { writable: [] };
const meta = { forgeVersion: FORGE_VERSION, promptVersions: { constitution: constitutionVersion, ...versions }, flags: flags.mechanisms, limits: flags.limits, mode: answersText ? "eval" : "interactive", startedAt: new Date().toISOString() };
save("run.json", meta);
event("run.started", { project, mode: meta.mode });
const baseCommit = git.checkpoint(project, "forge: intake");

// Interactive mode needs a terminal; FORGE_INTERACTIVE_STDIN=1 allows a piped stdin (used by tests).
const interactive = !answersText && (process.stdin.isTTY || process.env.FORGE_INTERACTIVE_STDIN === "1");
const rl = interactive ? createInterface({ input: process.stdin, output: process.stdout }) : null;
async function askUser(text) {
  if (!rl) throw new Error("user input needed but no terminal is attached");
  const shown = Date.now();
  const answer = await rl.question(text);
  state.attention.activeMs += Math.min(Date.now() - shown, 10 * 60_000);
  return answer.trim();
}

async function must(result, what) {
  if (result.ok) return result;
  await stop(`${what} failed: ${result.failure}: ${result.detail}`, result.failure === "rate_limited" ? "PAUSED_LIMIT" : "STOPPED");
}

async function stop(reason, phase = "STOPPED") {
  event("run.stopped", { reason });
  setPhase(phase);
  finish(false, reason);
  process.exit(3);
}

function finish(ok, stopReason) {
  const report = writeReport({ project, state, meta: { ...meta, finishedAt: new Date().toISOString() }, usage: runner.usage, ok, stopReason, baseCommit, F });
  save("report.md", report);
  rl?.close();
}

// =============== INTAKE ===============
setPhase("INTAKE");
const q = await agent({
    role: "prompt-reader",
    label: "prompt-reader-questions",
    schema: "questions",
    session: "new",
    policy: READ_ONLY,
    maxTurns: turns("prompt-reader"),
    prompt: `Step 1: questions. The user's prompt is .forge/intake/prompt.md; attachments are in .forge/intake/attachments/ (${attachments.join(", ") || "none"}). Return your questions, assumptions and size profile.`,
  }, "Prompt Reader (questions)");
const questions = q.output.questions.slice(0, 7);
let answers = [];
if (questions.length) {
  state.attention.stops++;
  state.attention.questions += questions.length;
  if (answersText) {
    const a = await agent({
        role: "answerer",
        schema: "answers",
        session: "new",
        policy: READ_ONLY,
        maxTurns: turns("answerer"),
        prompt: `The user's answers file:\n\n<answers>\n${answersText}\n</answers>\n\nQuestions:\n${JSON.stringify(questions, null, 2)}`,
      }, "Answerer");
    answers = a.output.answers;
  } else {
    console.log("\nForge has questions. Answer each one, or press Enter to accept the suggested answer.\n");
    for (const item of questions) {
      const reply = await askUser(`[${item.impact}] ${item.question}\n  suggested: ${item.suggestedAnswer}\n> `);
      answers.push({ questionId: item.id, answer: reply === "" || reply.toLowerCase() === "ok" ? item.suggestedAnswer : reply, source: "user" });
    }
  }
}
save("intake/questions.json", { questions, answers, assumptions: q.output.assumptions, sizeProfile: q.output.sizeProfile });
event("intake.answered", { questions: questions.length, fromAnswersFile: answers.filter((a) => a.source === "answers.md").length });

let spec = await agent({
    role: "prompt-reader",
    label: "prompt-reader-spec",
    schema: "spec",
    session: { resume: q.sessionId },
    policy: READ_ONLY,
    maxTurns: turns("prompt-reader"),
    prompt: `Step 2: spec and requirements. The user's answers (a question without an answer takes your suggested answer):\n${JSON.stringify(answers, null, 2)}`,
  }, "Prompt Reader (spec)");
if (!autoApprove) {
  state.attention.stops++;
  console.log(`\n${spec.output.specMd}\n`);
  const reply = await askUser("Confirm the spec with 'ok', or describe what is wrong: ");
  if (reply && reply.toLowerCase() !== "ok") {
    spec = await agent({ role: "prompt-reader", label: "prompt-reader-spec-fix", schema: "spec", session: { resume: spec.sessionId }, policy: READ_ONLY, maxTurns: turns("prompt-reader"), prompt: `The user does not accept the spec yet: ${reply}\nReturn the corrected spec and requirements.` }, "Prompt Reader (spec correction)");
  }
}
state.profile = spec.output.sizeProfile;
save("spec.md", spec.output.specMd);
save("requirements.json", spec.output.requirements);
event("spec.confirmed", { requirements: spec.output.requirements.length, size: state.profile.size, approvedBy: autoApprove ? "auto" : "user" });
const requirements = spec.output.requirements;
const mustIds = requirements.filter((r) => r.priority === "must").map((r) => r.id);

// =============== PLAN ===============
setPhase("PLAN");
git.checkpoint(project, "forge: spec");
const architectPrompt = "Write the plan for the confirmed spec (.forge/spec.md, .forge/requirements.json, attachments in .forge/intake/attachments/).";
let plan = await agent({ role: "architect", schema: "plan", session: "new", policy: READ_ONLY, maxTurns: turns("architect"), prompt: architectPrompt }, "Architect");
const savePlan = (p) => {
  save("plan.json", p.output);
  save("plan.md", p.output.planMd);
  save("conventions.md", p.output.conventionsMd);
};
savePlan(plan);

if (flags.mechanisms.critic) {
  git.checkpoint(project, "forge: plan draft");
  const c = await agent({ role: "critic", schema: "critique", session: "new", policy: READ_ONLY, maxTurns: turns("critic"), prompt: "Review the plan in .forge/plan.md and .forge/plan.json against .forge/spec.md, .forge/requirements.json and the attachments." }, "Critic");
  save("critique.json", c.output);
  const critFindings = c.output.findings.map((f) =>
    addFinding({ mechanism: "critic", source: "critic", severity: f.severity, requirementIds: f.requirementIds, description: f.claim, suggestion: f.suggestion, criticId: f.id }),
  );
  if (critFindings.length) {
    plan = await agent({ role: "architect", label: "architect-revise", schema: "plan", session: { resume: plan.sessionId }, policy: READ_ONLY, maxTurns: turns("architect"), prompt: `A critic reviewed your plan. Update it once: accept each finding by changing the plan or reject it in rejectedFindings with a reason.\n${JSON.stringify(c.output, null, 2)}` }, "Architect (revision)");
    const rejected = new Map((plan.output.rejectedFindings ?? []).map((r) => [r.id, r.reason]));
    for (const f of critFindings) {
      f.status = rejected.has(f.criticId) ? "wont_fix" : "fixed";
      if (rejected.has(f.criticId)) f.resolution = rejected.get(f.criticId);
    }
    save("findings.json", state.findings);
    savePlan(plan);
  }
}

// Deterministic plan checks; one correction round.
function planProblems(p) {
  const problems = [];
  const covered = new Set(p.tasks.flatMap((t) => t.requirementIds));
  const missing = mustIds.filter((id) => !covered.has(id));
  if (missing.length) problems.push(`must requirements not covered by any task: ${missing.join(", ")}`);
  const ids = new Set(p.tasks.map((t) => t.id));
  for (const t of p.tasks) for (const d of t.dependsOn) if (!ids.has(d)) problems.push(`${t.id} depends on unknown task ${d}`);
  if (!p.gates.acceptance) problems.push("gates.acceptance is missing");
  return problems;
}
let problems = planProblems(plan.output);
if (problems.length) {
  event("plan.invalid", { problems: problems.join("; ") });
  plan = await agent({ role: "architect", label: "architect-fix", schema: "plan", session: { resume: plan.sessionId }, policy: READ_ONLY, maxTurns: turns("architect"), prompt: `The engine found problems in the plan. Fix them and return the complete plan:\n- ${problems.join("\n- ")}` }, "Architect (plan fix)");
  savePlan(plan);
  problems = planProblems(plan.output);
  if (problems.length) await stop(`plan still invalid: ${problems.join("; ")}`);
}
const P = plan.output;
const testDirs = P.testDirs.map((d) => d.replace(/\/?$/, "/"));

// =============== APPROVE ===============
setPhase("APPROVE");
const summary = [
  `What: ${spec.output.specMd.split("\n").find((l) => l.trim()) ?? ""}`,
  `Size profile: ${state.profile.size} (${state.profile.rationale})`,
  `Stack: ${P.stack}`,
  `Decisions: ${P.decisions.map((d) => `${d.topic}: ${d.choice}`).join("; ")}`,
  `Tasks: ${P.tasks.length} (${P.tasks.map((t) => t.id + " " + t.title).join("; ")})`,
  `Risks: ${P.risks.join("; ") || "none"}`,
  `Critic findings rejected: ${state.findings.filter((f) => f.mechanism === "critic" && f.status === "wont_fix").length}`,
].join("\n");
save("approve.md", `# APPROVE summary\n\n${summary}\n`);
if (autoApprove) {
  event("plan.approved", { by: "auto" });
} else {
  state.attention.stops++;
  for (let round = 0; ; round++) {
    console.log(`\n${summary}\n\nDetails: .forge/plan.md\n`);
    const reply = await askUser("Type /approve to start the build, or describe the change you want: ");
    if (reply === "/approve") break;
    if (round >= 2) await stop("plan not approved after 3 rounds");
    plan = await agent({ role: "architect", label: "architect-change", schema: "plan", session: { resume: plan.sessionId }, policy: READ_ONLY, maxTurns: turns("architect"), prompt: `The user requests a change before approving: ${reply}\nReturn the complete updated plan.` }, "Architect (change request)");
    savePlan(plan);
    Object.assign(P, plan.output);
  }
  event("plan.approved", { by: "user" });
}
git.checkpoint(project, "forge: plan approved");

// =============== ACCEPTANCE TESTS (test-first) ===============
let testsBy = null;
if (flags.mechanisms.testFirst) {
  setPhase("TESTS");
  const policy = { writable: testDirs.map((d) => `${d}**`) };
  const setup = runGates(project, P.gates, ["setup"]);
  event("gates", { phase: "TESTS", ok: setup.ok, gates: setup.results.map((r) => `${r.gate}:${r.ok ? "ok" : "fail"}`).join(" ") });
  let prompt = `Write the acceptance tests. Test directories (the only places you may write): ${testDirs.join(", ")}. Acceptance gate command: \`${P.gates.acceptance}\`. ${P.gates.setup ? `Dependencies are installed with \`${P.gates.setup}\`.` : ""}`;
  let session = "new";
  for (let attempt = 1; attempt <= 2; attempt++) {
    const t = await agent({ role: "test-author", schema: "tests", session, policy, maxTurns: turns("test-author"), prompt }, "Test Author");
    session = { resume: t.sessionId };
    testsBy = t.output;
    if (t.violations.length) {
      const violations = t.violations;
      prompt = `Your changes were rolled back because they touched paths outside the test directories: ${violations.map((v) => `${v.path} (${v.reason})`).join(", ")}. Write the tests again, only in ${testDirs.join(", ")}.`;
      continue;
    }
    const gate = runGates(project, P.gates, ["acceptance"]);
    if (gate.ok) {
      addFinding({ mechanism: "gate.test_first", source: "gate", severity: "high", description: "acceptance tests pass before any implementation exists", status: attempt === 2 ? "open" : "fixed" });
      prompt = `The acceptance gate passed before anything is implemented, so the tests do not test the requirements. Output:\n${gate.results[0]?.output}\nFix the tests.`;
      continue;
    }
    event("tests.fail_before_implementation", { exit: gate.results[0]?.code });
    break;
  }
  save("tests.json", testsBy);
  git.checkpoint(project, "forge: acceptance tests");
}
const testsCommit = git.head(project);

// =============== BUILD ===============
setPhase("BUILD");
const forbiddenForImplementer = testDirs.map((d) => `${d}**`);
const sessions = new Map(); // group -> session id
let lastImplementerSession = null;
const gatesList = (names) => names.filter((n) => P.gates[n]).map((n) => `${n}: \`${P.gates[n]}\``).join("\n");

for (const task of P.tasks) {
  const policy = { writable: [...task.allowedPaths, ...P.sharedPaths], forbidden: forbiddenForImplementer };
  event("task.started", { task: task.id, title: task.title });
  let prompt =
    `Task ${task.id}: ${task.title}\n\n${JSON.stringify(task, null, 2)}\n\n` +
    `You may write: ${policy.writable.join(", ")}. Read-only acceptance tests: ${testDirs.join(", ")}.\n` +
    `Gates the engine runs after you:\n${gatesList(TASK_GATES)}\nThe acceptance gate (\`${P.gates.acceptance}\`) runs at the end of the build; run the parts this task covers yourself.`;
  let done = false;
  for (let attempt = 1; attempt <= flags.limits.maxAttempts; attempt++) {
    const before = git.checkpointIfDirty(project, `forge: before ${task.id} attempt ${attempt}`);
    const resume = flags.mechanisms.sessionContinuity ? sessions.get(task.group) : null;
    const r = await agent({ role: "implementer", label: `implementer-${task.id}-a${attempt}`, taskId: task.id, schema: "implementation", session: resume ? { resume } : "new", policy, maxTurns: turns("implementer"), prompt }, `Implementer ${task.id}`);
    sessions.set(task.group, r.sessionId);
    lastImplementerSession = r.sessionId;
    if (r.output.deviation) {
      state.deviations.push({ id: `D-${state.deviations.length + 1}`, taskId: task.id, ...r.output.deviation });
      save("deviations.json", state.deviations);
      event("deviation", { task: task.id, kind: r.output.deviation.kind });
    }
    if (r.violations.length) {
      const violations = r.violations;
      prompt = `Your changes for ${task.id} were rolled back to the checkpoint (path_violation). Forbidden changes: ${violations.map((v) => `${v.path}: ${v.reason}`).join("; ")}. Redo the task within your allowed paths: ${policy.writable.join(", ")}. If a change outside them is really needed, report it as a deviation.`;
      continue;
    }
    const gates = runGates(project, P.gates, TASK_GATES);
    event("gates", { task: task.id, attempt, ok: gates.ok, gates: gates.results.map((g) => `${g.gate}:${g.ok ? "ok" : "fail"}`).join(" ") });
    if (gates.ok) {
      git.checkpoint(project, `forge: ${task.id} done`);
      for (const f of state.findings.filter((f) => f.taskId === task.id && f.mechanism.startsWith("gate.") && f.status === "open")) f.status = "fixed";
      save("findings.json", state.findings);
      event("task.done", { task: task.id, attempts: attempt, before });
      done = true;
      break;
    }
    for (const g of gates.results.filter((g) => !g.ok)) {
      addFinding({ mechanism: `gate.${g.gate}`, source: "gate", severity: "high", taskId: task.id, description: `${g.gate} failed after ${task.id} attempt ${attempt}: ${g.output.split("\n").filter(Boolean).slice(-3).join(" | ").slice(0, 300)}` });
    }
    prompt = `The gates failed after your work on ${task.id}. Fix the cause on top of your previous attempt.\n\n${formatFailures(gates)}`;
  }
  if (!done) await stop(`${task.id} did not pass its gates in ${flags.limits.maxAttempts} attempts; waiting for the user`, "AWAITING_USER");
}

// =============== VERIFY ↔ REVIEW ↔ IMPROVE ===============
const allWritable = [...new Set([...P.tasks.flatMap((t) => t.allowedPaths), ...P.sharedPaths])];
const improvePolicy = { writable: allWritable, forbidden: forbiddenForImplementer };

async function improve(round, instruction, label) {
  const before = git.checkpointIfDirty(project, `forge: before improve ${round}`);
  const resume = flags.mechanisms.sessionContinuity ? lastImplementerSession : null;
  const r = await agent({ role: "implementer", label, schema: "implementation", session: resume ? { resume } : "new", policy: improvePolicy, maxTurns: turns("implementer"), prompt: `${instruction}\n\nYou may write: ${improvePolicy.writable.join(", ")}. Acceptance tests are read-only.\nGates:\n${gatesList(VERIFY_GATES)}` }, "Implementer (improve)");
  lastImplementerSession = r.sessionId;
  if (!r.violations.length) git.checkpoint(project, `forge: improve ${round}`);
  return before;
}

async function fixTests(round, items) {
  const policy = { writable: testDirs.map((d) => `${d}**`) };
  const r = await agent({ role: "test-author", label: `test-author-fix-${round}`, schema: "tests", session: "new", policy, maxTurns: turns("test-author"), prompt: `A reviewer found problems in the acceptance tests in ${testDirs.join(", ")}. Fix only the tests that are actually wrong with respect to .forge/requirements.json; do not weaken tests to match the implementation.\n${JSON.stringify(items, null, 2)}` }, "Test Author (fix)", { stopOnFailure: false });
  if (!r.ok || r.violations.length) return;
  {
    git.checkpoint(project, `forge: acceptance tests fixed (round ${round})`);
    event("tests.changed", { round, by: "test-author", reason: "reviewer" });
    state.testsChanged = (state.testsChanged ?? 0) + 1;
  }
}

let verify;
let reviewed = false;
for (let round = 0; ; round++) {
  setPhase("VERIFY");
  verify = runGates(project, P.gates, VERIFY_GATES);
  state.lastVerify = verify.results.map(({ gate, ok, code, durationMs }) => ({ gate, ok, code, durationMs }));
  save("verify.json", verify);
  event("gates", { phase: "VERIFY", round, ok: verify.ok, gates: verify.results.map((g) => `${g.gate}:${g.ok ? "ok" : "fail"}`).join(" ") });
  if (!verify.ok) {
    for (const g of verify.results.filter((g) => !g.ok)) addFinding({ mechanism: `gate.${g.gate}`, source: "gate", severity: "high", phase: "VERIFY", description: `${g.gate} failed in VERIFY round ${round}: ${g.output.split("\n").filter(Boolean).slice(-3).join(" | ").slice(0, 300)}` });
    if (round >= flags.limits.maxImproveRounds) break;
    setPhase("IMPROVE");
    await improve(round + 1, `VERIFY failed. Make the gates pass without editing the acceptance tests.\n\n${formatFailures(verify)}`, `implementer-improve-${round + 1}`);
    continue;
  }
  for (const f of state.findings.filter((f) => f.phase === "VERIFY" && f.status === "open")) f.status = "fixed";
  save("findings.json", state.findings);

  if (!flags.mechanisms.reviewer || reviewed) break;
  setPhase("REVIEW");
  const rv = await agent({ role: "reviewer", schema: "review", session: "new", policy: READ_ONLY, maxTurns: turns("reviewer"), prompt: `Review the implementation. The change to review is \`git diff ${baseCommit} HEAD\` (acceptance tests were committed at ${testsCommit}). Test directories: ${testDirs.join(", ")}. Gates:\n${gatesList(VERIFY_GATES)}` }, "Reviewer", { stopOnFailure: false });
  if (!rv.ok) {
    event("review.failed", { failure: rv.failure });
    break;
  }
  reviewed = true;
  save("review.json", rv.output);
  const added = rv.output.findings.map((f) => addFinding({ mechanism: "reviewer", source: "review", severity: f.severity, requirementIds: f.requirementIds, location: f.location, description: f.description, suggestion: f.suggestion, target: f.target }));
  const blocking = added.filter((f) => f.severity === "critical" || f.severity === "high" || (f.severity === "medium" && f.target === "code"));
  if (!blocking.length || round >= flags.limits.maxImproveRounds) break;
  setPhase("IMPROVE");
  const testItems = blocking.filter((f) => f.target === "test");
  const codeItems = blocking.filter((f) => f.target !== "test");
  if (testItems.length) await fixTests(round + 1, testItems);
  if (codeItems.length) await improve(round + 1, `A reviewer found these problems. Fix them.\n${JSON.stringify(codeItems, null, 2)}`, `implementer-review-fix-${round + 1}`);
  for (const f of blocking) f.status = "fixed_pending_verify";
  save("findings.json", state.findings);
}
// Review fixes are confirmed only by a green VERIFY afterwards.
for (const f of state.findings.filter((f) => f.status === "fixed_pending_verify")) f.status = verify.ok ? "fixed" : "open";
save("findings.json", state.findings);

const openBlocking = state.findings.filter((f) => f.status === "open" && (f.severity === "critical" || f.severity === "high"));
const ok = verify.ok && openBlocking.length === 0;
setPhase(ok ? "DONE" : "DONE_WITH_OPEN_ISSUES");
finish(ok, ok ? null : verify.ok ? `${openBlocking.length} open critical/high findings` : "VERIFY gates are not green");
event("run.finished", { ok });
process.exit(ok ? 0 : 1);
