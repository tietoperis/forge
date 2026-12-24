#!/usr/bin/env node
// Scripted stand-in for the `claude` CLI (the thin version's ScriptedRuntime).
// FORGE_STUB_SCENARIO: JSON file with an array of steps, consumed in order:
//   { "role": "implementer", "write": {"src/a.txt": "..."}, "output": {...},
//     "resume": true|false (expected), "result": {overrides for the result message} }
// FORGE_STUB_STATE: file holding the index of the next step. FORGE_STUB_LOG: calls are appended here.
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { randomUUID } from "node:crypto";

const args = process.argv.slice(2);
const arg = (n) => (args.includes(n) ? args[args.indexOf(n) + 1] : undefined);
const role = arg("--agent");
const resume = arg("--resume");
const steps = JSON.parse(readFileSync(process.env.FORGE_STUB_SCENARIO, "utf8"));
const statePath = process.env.FORGE_STUB_STATE;
const i = existsSync(statePath) ? Number(readFileSync(statePath, "utf8")) : 0;
writeFileSync(statePath, String(i + 1));
const step = steps[i];
const sessionId = resume ?? randomUUID();

appendFileSync(process.env.FORGE_STUB_LOG, JSON.stringify({ i, role, resume: resume ?? null, prompt: arg("-p"), policy: process.env.FORGE_POLICY }) + "\n");

const emit = (o) => process.stdout.write(JSON.stringify(o) + "\n");
emit({ type: "system", subtype: "init", session_id: sessionId, model: "stub", tools: [] });

if (!step) {
  emit({ type: "result", subtype: "error_during_execution", is_error: true, result: `stub: no step ${i}`, session_id: sessionId });
  process.exit(1);
}
if (step.role !== role) {
  emit({ type: "result", subtype: "error_during_execution", is_error: true, result: `stub: step ${i} expected role ${step.role}, got ${role}`, session_id: sessionId });
  process.exit(1);
}
if (step.resume !== undefined && step.resume !== Boolean(resume)) {
  emit({ type: "result", subtype: "error_during_execution", is_error: true, result: `stub: step ${i} expected resume=${step.resume}`, session_id: sessionId });
  process.exit(1);
}
for (const [path, content] of Object.entries(step.write ?? {})) {
  const abs = join(process.cwd(), path);
  mkdirSync(dirname(abs), { recursive: true });
  writeFileSync(abs, content);
}
emit({
  type: "result",
  subtype: "success",
  is_error: false,
  num_turns: 1,
  session_id: sessionId,
  usage: { input_tokens: 10, output_tokens: 20 },
  structured_output: step.output,
  ...step.result,
});
