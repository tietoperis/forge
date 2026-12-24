// Final report (SPEC chapter 13): requirements and their tests, gates, findings by mechanism
// ("what found what"), deviations, attention, usage and what was not verified.
import { existsSync, readFileSync } from "node:fs";

const read = (path, fallback) => (existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : fallback);
const cell = (s) => String(s ?? "").replace(/\|/g, "\\|").replace(/\n/g, " ").slice(0, 220);

export function writeReport({ state, meta, usage, ok, stopReason, F }) {
  const requirements = read(F("requirements.json"), []);
  const tests = read(F("tests.json"), { tests: [], untestable: [] });
  const plan = read(F("plan.json"), null);
  const out = [];
  out.push(`# Forge report`, "");
  out.push(`- **Result:** ${ok ? "DONE: gates green, no open critical/high findings" : `NOT DONE: ${stopReason}`}`);
  out.push(`- **Phase reached:** ${state.phase}`);
  out.push(`- **Size profile:** ${state.profile ? `${state.profile.size} (${state.profile.rationale})` : "not set"}`);
  out.push(`- **Mechanism flags:** ${Object.entries(meta.flags).map(([k, v]) => `${k}=${v}`).join(", ")}`);
  out.push(`- **Forge:** ${meta.forgeVersion}; prompts: ${Object.entries(meta.promptVersions).map(([k, v]) => `${k}@${v}`).join(", ")}`);
  out.push(`- **Mode:** ${meta.mode}; started ${meta.startedAt}, finished ${meta.finishedAt}`);
  if (plan) out.push(`- **Stack:** ${plan.stack}`);
  out.push("");

  out.push("## Requirements and acceptance tests", "", "| Requirement | Priority | Source | Tests |", "| --- | --- | --- | --- |");
  for (const r of requirements) {
    const covering = tests.tests.filter((t) => t.requirementIds.includes(r.id)).map((t) => t.name);
    const untestable = tests.untestable?.find((u) => u.requirementId === r.id);
    out.push(`| ${r.id}: ${cell(r.text)} | ${r.priority} | ${r.source} | ${covering.length ? cell(covering.join(", ")) : untestable ? `untestable: ${cell(untestable.reason)}` : "**none**"} |`);
  }
  out.push("");

  out.push("## Gates (last VERIFY)", "");
  if (state.lastVerify) {
    out.push("| Gate | Result |", "| --- | --- |");
    for (const g of state.lastVerify) out.push(`| ${g.gate} | ${g.ok ? "pass" : `FAIL (exit ${g.code})`} |`);
  } else out.push("VERIFY did not run.");
  out.push("");

  out.push("## What found what", "");
  if (state.findings.length) {
    out.push("| Finding | Mechanism | Severity | Status | Description |", "| --- | --- | --- | --- | --- |");
    for (const f of state.findings) out.push(`| ${f.id} | ${f.mechanism} | ${f.severity} | ${f.status} | ${cell(f.description)} |`);
    const byMechanism = {};
    for (const f of state.findings) byMechanism[f.mechanism] = (byMechanism[f.mechanism] ?? 0) + 1;
    out.push("", `By mechanism: ${Object.entries(byMechanism).map(([k, v]) => `${k} ${v}`).join(", ")}.`);
  } else out.push("No findings.");
  const silent = ["critic", "gate.test_first", "path_check", "reviewer"].filter((m) => !state.findings.some((f) => f.mechanism === m));
  out.push(`Mechanisms that found nothing: ${silent.join(", ") || "none"}.`, "");

  out.push("## Blocked actions (path guard hook)", "");
  const blocked = existsSync(F("log", "blocked.jsonl"))
    ? readFileSync(F("log", "blocked.jsonl"), "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l))
    : [];
  if (blocked.length) {
    out.push("| Role | Tool | Reason | Target |", "| --- | --- | --- | --- |");
    for (const b of blocked) out.push(`| ${b.role} | ${b.tool} | ${cell(b.reason)} | ${cell(b.target).slice(0, 120)} |`);
  } else out.push("None.");
  out.push("");

  out.push("## Deviations", "");
  out.push(state.deviations.length ? state.deviations.map((d) => `- ${d.id} (${d.taskId}, ${d.kind}${d.status ? `, ${d.status}` : ""}): ${d.observed}${d.proposal ? ` → ${d.proposal}` : ""}${d.resolution ? ` [${d.resolution.decidedBy}: ${d.resolution.verdict}${d.resolution.reason ? `: ${d.resolution.reason}` : ""}]` : ""}`).join("\n") : "None.", "");
  out.push(`Acceptance tests changed after they were written: ${state.testsChanged ?? 0}.`, "");

  out.push("## User attention", "");
  out.push(`Stops: ${state.attention.stops}; questions: ${state.attention.questions}; active answer time: ${Math.round(state.attention.activeMs / 1000)} s${meta.mode === "eval" ? " (eval mode: answers simulated, approvals automatic)" : ""}.`, "");

  out.push("## Usage", "", "| Run | Role | Model | Turns | Duration s | Output tokens |", "| --- | --- | --- | --- | --- | --- |");
  for (const u of usage) out.push(`| ${u.run} | ${u.label} | ${u.model ?? ""} | ${u.numTurns ?? ""} | ${Math.round(u.durationMs / 1000)} | ${u.outputTokens ?? ""} |`);
  const total = (k) => usage.reduce((a, u) => a + (u[k] ?? 0), 0);
  out.push("", `Total: ${usage.length} agent runs, ${Math.round(total("durationMs") / 60000)} min agent time, ${total("outputTokens")} output tokens.`, "");

  out.push("## Not verified", "");
  out.push("- Network is not isolated in v0.0; the agents could reach the internet.");
  out.push("- File permissions per role are not enforced in v0.0; path limits rely on the PreToolUse hook and the post-run diff check.");
  out.push("- Container configuration of the product (if any) was not built or run.", "");

  if (plan) {
    out.push("## How to run", "", "See `.forge/plan.md` for the interface. Gate commands:", "");
    for (const [k, v] of Object.entries(plan.gates)) if (v) out.push(`- ${k}: \`${v}\``);
    out.push("");
  }
  return out.join("\n");
}
