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
import { agentRunBudget } from "./lib/budget.mjs";

const THIN = import.meta.dirname;
const FORGE_VERSION = "0.0.1-thin";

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
/**
 * Records a deviation. A `test` deviation (the implementer claims an acceptance test is wrong) also opens a
 * finding and waits for the test author's verdict in IMPROVE (SPEC chapter 10, "Testivirheväite").
 */
function recordDeviation(taskId, deviation) {
  const d = { id: `D-${state.deviations.length + 1}`, taskId, ...deviation };
  if (d.kind === "test") {
    d.status = "open";
    d.findingId = addFinding({ mechanism: "test_claim", source: "implementer", severity: "high", taskId, description: `implementer claims acceptance tests are wrong: ${d.observed}`.slice(0, 400), suggestion: d.proposal }).id;
  }
  state.deviations.push(d);
  save("deviations.json", state.deviations);
  event("deviation", { id: d.id, task: taskId, kind: d.kind });
  return d;
}
function resolveDeviation(d, status, resolution, findingStatus) {
  d.status = status;
  d.resolution = resolution;
  const f = state.findings.find((x) => x.id === d.findingId);
  if (f && findingStatus) {
    f.status = findingStatus;
    f.resolution = `${resolution.decidedBy}: ${resolution.verdict}: ${resolution.reason ?? ""}`.slice(0, 400);
  }
  save("deviations.json", state.deviations);
  save("findings.json", state.findings);
}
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
  maxRuns: agentRunBudget(flags.limits.agentRuns, 0), // raised from the task count after APPROVE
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
runner.maxRuns = agentRunBudget(flags.limits.agentRuns, P.tasks.length);
meta.agentRunBudget = runner.maxRuns;
save("run.json", meta);
event("budget.set", { maxAgentRuns: runner.maxRuns, tasks: P.tasks.length });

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
    if (r.output.deviation) recordDeviation(task.id, r.output.deviation);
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
// Who fixes a red VERIFY depends on the failure (SPEC chapters 10 and 11): an implementer's claim that an
// acceptance test is wrong goes to the test author (fresh context); a disagreement goes to the reviewer;
// everything else goes to the implementer. The reviewer runs at least once, also when the gates stay red.
const allWritable = [...new Set([...P.tasks.flatMap((t) => t.allowedPaths), ...P.sharedPaths])];
const improvePolicy = { writable: allWritable, forbidden: forbiddenForImplementer };
const testPolicy = { writable: testDirs.map((d) => `${d}**`) };
const claimsWith = (status) => state.deviations.filter((d) => d.kind === "test" && d.status === status);
const claimView = (d) => ({ id: d.id, taskId: d.taskId, observed: d.observed, proposal: d.proposal, tests: d.tests ?? [], testAuthor: d.testAuthorReason });
const gateSummary = (v) => v.results.map((g) => `${g.gate}:${g.ok ? "ok" : "fail"}`).join(" ");

async function improve(round, instruction, label) {
  const before = git.checkpointIfDirty(project, `forge: before improve ${round}`);
  const resume = flags.mechanisms.sessionContinuity ? lastImplementerSession : null;
  const r = await agent({ role: "implementer", label, schema: "implementation", session: resume ? { resume } : "new", policy: improvePolicy, maxTurns: turns("implementer"), prompt: `${instruction}\n\nYou may write: ${improvePolicy.writable.join(", ")}. Acceptance tests are read-only; if you believe one is wrong with respect to the requirements, report it as a deviation with kind \`test\`.\nGates:\n${gatesList(VERIFY_GATES)}` }, "Implementer (improve)");
  lastImplementerSession = r.sessionId;
  if (r.output.deviation) recordDeviation(`improve-${round}`, r.output.deviation);
  if (!r.violations.length) git.checkpoint(project, `forge: improve ${round}`);
  return before;
}

/** Test author with a fresh context; returns the agent result, or null when the run failed or was rolled back. */
async function testAuthorFix(round, label, prompt, reason) {
  const r = await agent({ role: "test-author", label, schema: "tests", session: "new", policy: testPolicy, maxTurns: turns("test-author"), prompt }, "Test Author (fix)", { stopOnFailure: false });
  if (!r.ok || r.violations.length) {
    event("tests.fix_failed", { round, reason, failure: r.ok ? "path_violation" : r.failure });
    return null;
  }
  const changed = git.changedPaths(project).filter((p) => testDirs.some((d) => p.startsWith(d)));
  git.checkpointIfDirty(project, `forge: acceptance tests fixed (round ${round}, ${reason})`);
  if (changed.length) {
    event("tests.changed", { round, by: "test-author", reason, files: changed.join(" ") });
    state.testsChanged = (state.testsChanged ?? 0) + 1;
  }
  return r;
}

const TEST_FIX_RULES = `Judge against .forge/requirements.json and the attachments in .forge/intake/attachments/, not against the implementation. Change a test only where the requirements prove it wrong; never weaken a test to match the implementation. For every expected value you keep or change, derive it from the requirement and the test's own input.`;

/** IMPROVE for implementer claims: the test author judges each claim. Upheld tests become disputes. */
async function judgeClaims(round, claims) {
  const r = await testAuthorFix(round, `test-author-claims-${round}`, `The implementer claims that these acceptance tests in ${testDirs.join(", ")} are wrong. ${TEST_FIX_RULES}\nFor each claim return an entry in \`claims\` with its id and a verdict: \`test_fixed\` if the test contradicted its requirements and you corrected it, or \`test_correct\` if the test matches the requirements (name the requirement and show how the expected value follows from it).\n\nClaims:\n${JSON.stringify(claims.map(claimView), null, 2)}\n\nAcceptance gate output:\n${formatFailures(verify)}`, "implementer claim");
  const verdicts = new Map((r?.output.claims ?? []).map((c) => [c.id, c]));
  for (const d of claims) {
    const v = verdicts.get(d.id);
    if (v?.verdict === "test_fixed") {
      resolveDeviation(d, "resolved", { decidedBy: "test-author", verdict: "test_fixed", reason: v.reason }, "fixed_pending_verify");
    } else {
      d.testAuthorReason = v?.reason ?? "no verdict from the test author";
      resolveDeviation(d, "disputed", { decidedBy: "test-author", verdict: "test_correct", reason: d.testAuthorReason });
      event("test_claim.disputed", { id: d.id });
    }
  }
}

async function review(round) {
  setPhase("REVIEW");
  const disputes = claimsWith("disputed");
  const parts = [
    `Review the implementation. The change to review is \`git diff ${baseCommit} HEAD\` (acceptance tests were committed at ${testsCommit}). Test directories: ${testDirs.join(", ")}. Gates:\n${gatesList(VERIFY_GATES)}`,
    `Acceptance tests changed after they were written: see \`git diff ${testsCommit} HEAD -- ${testDirs.join(" ")}\`. Check that no change weakened a test.`,
  ];
  if (!verify.ok) parts.push(`The VERIFY gates are red (${gateSummary(verify)}). Review the code as it is.`);
  if (disputes.length) parts.push(`The implementer and the test author disagree about these acceptance tests. Decide each one against the requirements: return an entry in \`disputes\` with its id and verdict \`test_wrong\` (the test contradicts the requirements) or \`code_wrong\` (the implementation must change), with the requirement and your evidence.\n${JSON.stringify(disputes.map(claimView), null, 2)}`);
  const rv = await agent({ role: "reviewer", label: `reviewer-${round}`, schema: "review", session: "new", policy: READ_ONLY, maxTurns: turns("reviewer"), prompt: parts.join("\n\n") }, "Reviewer", { stopOnFailure: false });
  if (!rv.ok) {
    event("review.failed", { failure: rv.failure });
    return null;
  }
  save("review.json", rv.output);
  const verdicts = new Map((rv.output.disputes ?? []).map((x) => [x.id, x]));
  for (const d of disputes) {
    const v = verdicts.get(d.id);
    if (v) {
      d.reviewerReason = v.reason;
      resolveDeviation(d, v.verdict === "test_wrong" ? "ruled_test_wrong" : "ruled_code_wrong", { decidedBy: "reviewer", verdict: v.verdict, reason: v.reason }, v.verdict === "code_wrong" ? "wont_fix" : undefined);
      event("test_claim.ruled", { id: d.id, verdict: v.verdict });
    }
  }
  const added = rv.output.findings.map((f) => addFinding({ mechanism: "reviewer", source: "review", severity: f.severity, requirementIds: f.requirementIds, location: f.location, description: f.description, suggestion: f.suggestion, target: f.target }));
  return added.filter((f) => f.severity === "critical" || f.severity === "high" || (f.severity === "medium" && f.target === "code"));
}

let verify;
let reviewed = false;
for (let round = 0; ; round++) {
  setPhase("VERIFY");
  verify = runGates(project, P.gates, VERIFY_GATES);
  state.lastVerify = verify.results.map(({ gate, ok, code, durationMs }) => ({ gate, ok, code, durationMs }));
  save("verify.json", verify);
  event("gates", { phase: "VERIFY", round, ok: verify.ok, gates: gateSummary(verify) });
  if (verify.ok) {
    for (const f of state.findings.filter((f) => f.phase === "VERIFY" && f.status === "open")) f.status = "fixed";
    for (const d of [...claimsWith("open"), ...claimsWith("disputed")]) resolveDeviation(d, "resolved", { decidedBy: "engine", verdict: "moot", reason: "the acceptance tests pass" }, "wont_fix");
    save("findings.json", state.findings);
  } else {
    for (const g of verify.results.filter((g) => !g.ok)) addFinding({ mechanism: `gate.${g.gate}`, source: "gate", severity: "high", phase: "VERIFY", description: `${g.gate} failed in VERIFY round ${round}: ${g.output.split("\n").filter(Boolean).slice(-3).join(" | ").slice(0, 300)}` });
  }
  const final = round >= flags.limits.maxImproveRounds;

  // REVIEW once: when VERIFY is green, when a dispute needs a judge, or at the last round whatever the gates say.
  let blocking = [];
  if (flags.mechanisms.reviewer && !reviewed && (verify.ok || final || claimsWith("disputed").length)) {
    const b = await review(round);
    if (b) {
      reviewed = true;
      blocking = b;
    }
  }
  if (final) break;
  const testRulings = claimsWith("ruled_test_wrong");
  const codeRulings = claimsWith("ruled_code_wrong");
  if (verify.ok && !blocking.length) break;

  setPhase("IMPROVE");
  const claims = claimsWith("open");
  if (!verify.ok && claims.length && flags.mechanisms.testFirst) {
    await judgeClaims(round + 1, claims);
    // The same round continues with the implementer only if the gates are still red for reasons nobody disputes.
    const after = runGates(project, P.gates, VERIFY_GATES);
    event("gates", { phase: "IMPROVE", round: round + 1, ok: after.ok, gates: gateSummary(after) });
    if (!after.ok && !claimsWith("disputed").length) await improve(round + 1, `VERIFY is still red after the test author answered your claims. Make the gates pass without editing the acceptance tests.\n\n${formatFailures(after)}`, `implementer-improve-${round + 1}`);
    continue;
  }

  const testItems = [...blocking.filter((f) => f.target === "test"), ...testRulings.map((d) => ({ ...claimView(d), ruling: "the reviewer ruled the test wrong", reviewer: d.reviewerReason }))];
  const codeItems = blocking.filter((f) => f.target !== "test");
  let current = verify;
  if (testItems.length) {
    const r = await testAuthorFix(round + 1, `test-author-fix-${round + 1}`, `A reviewer found problems in the acceptance tests in ${testDirs.join(", ")}. ${TEST_FIX_RULES} Where the reviewer ruled a test wrong, correct it according to the ruling.\n${JSON.stringify(testItems, null, 2)}`, "reviewer");
    for (const d of testRulings) if (r) resolveDeviation(d, "resolved", d.resolution, "fixed_pending_verify");
    if (!verify.ok) {
      // The implementer gets a red VERIFY only if it is still red after the test fix.
      current = runGates(project, P.gates, VERIFY_GATES);
      event("gates", { phase: "IMPROVE", round: round + 1, ok: current.ok, gates: gateSummary(current) });
    }
  }
  const upheld = claimsWith("disputed");
  const instruction = [];
  if (!current.ok) instruction.push(`VERIFY failed. Make the gates pass without editing the acceptance tests.\n\n${formatFailures(current)}`);
  if (codeItems.length) instruction.push(`A reviewer found these problems. Fix them.\n${JSON.stringify(codeItems, null, 2)}`);
  if (codeRulings.length) instruction.push(`The reviewer ruled that these acceptance tests are correct and the implementation must change:\n${JSON.stringify(codeRulings.map((d) => ({ id: d.id, tests: d.tests ?? [], reviewer: d.reviewerReason })), null, 2)}`);
  if (upheld.length) instruction.push(`The test author upheld these acceptance tests against your claim; treat them as correct unless you can show which requirement they contradict:\n${JSON.stringify(upheld.map(claimView), null, 2)}`);
  if (instruction.length && (!current.ok || codeItems.length || codeRulings.length)) await improve(round + 1, instruction.join("\n\n"), codeItems.length ? `implementer-review-fix-${round + 1}` : `implementer-improve-${round + 1}`);
  for (const d of codeRulings) d.status = "resolved";
  for (const f of blocking) f.status = "fixed_pending_verify";
  save("deviations.json", state.deviations);
  save("findings.json", state.findings);
}
// Fixes are confirmed only by a green VERIFY afterwards.
for (const f of state.findings.filter((f) => f.status === "fixed_pending_verify")) f.status = verify.ok ? "fixed" : "open";
save("findings.json", state.findings);

const openBlocking = state.findings.filter((f) => f.status === "open" && (f.severity === "critical" || f.severity === "high"));
const ok = verify.ok && openBlocking.length === 0;
setPhase(ok ? "DONE" : "DONE_WITH_OPEN_ISSUES");
finish(ok, ok ? null : verify.ok ? `${openBlocking.length} open critical/high findings` : "VERIFY gates are not green");
event("run.finished", { ok });
process.exit(ok ? 0 : 1);
