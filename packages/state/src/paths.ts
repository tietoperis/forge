import { join } from "node:path";

const RUN_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;

function positiveInt(value: number, what: string): number {
  if (!Number.isSafeInteger(value) || value < 1) throw new RangeError(`${what} must be a positive integer, got ${value}`);
  return value;
}

/** Validates a run id so it cannot escape .forge/log/runs/. */
export function assertRunId(runId: string): string {
  if (!RUN_ID.test(runId) || runId.includes("..")) throw new RangeError(`invalid run id: ${JSON.stringify(runId)}`);
  return runId;
}

/** The .forge/ layout of SPEC ch. 4. */
export function forgePaths(projectDir: string) {
  const root = join(projectDir, ".forge");
  const log = join(root, "log");
  return {
    root,
    gitignore: join(root, ".gitignore"),
    config: join(root, "config.yaml"),
    snapshot: join(root, "snapshot.md"),
    intakeDir: join(root, "intake"),
    prompt: join(root, "intake", "prompt.md"),
    questions: join(root, "intake", "questions.json"),
    spec: join(root, "spec.md"),
    requirements: join(root, "requirements.yaml"),
    criteria: join(root, "criteria.yaml"),
    conventions: join(root, "conventions.md"),
    plan: join(root, "plan.md"),
    decisionsDir: join(root, "decisions"),
    adr: (n: number) => join(root, "decisions", `ADR-${String(positiveInt(n, "ADR number")).padStart(3, "0")}.md`),
    arenaDir: join(root, "arena"),
    tasks: join(root, "tasks.json"),
    workplan: join(root, "workplan.json"),
    findings: join(root, "findings.json"),
    deviations: join(root, "deviations.json"),
    sessions: join(root, "sessions.json"),
    handoffsDir: join(root, "handoffs"),
    handoff: (n: number) => join(root, "handoffs", `${positiveInt(n, "handoff number")}.md`),
    logDir: log,
    events: join(log, "events.jsonl"),
    runsDir: join(log, "runs"),
    run: (runId: string) => join(log, "runs", `${assertRunId(runId)}.jsonl`),
    metrics: join(log, "metrics.json"),
  };
}
export type ForgePaths = ReturnType<typeof forgePaths>;
