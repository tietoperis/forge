// Gate runner: runs the plan's gate commands from the project root (SPEC chapter 11).
import { spawnSync } from "node:child_process";

export const TASK_GATES = ["setup", "build", "typecheck", "lint", "unit"];
export const VERIFY_GATES = [...TASK_GATES, "acceptance"];

export function runGates(project, gates, names, { timeoutMs = 600_000 } = {}) {
  const results = [];
  for (const name of names) {
    const cmd = gates?.[name];
    if (!cmd) continue;
    const started = Date.now();
    const r = spawnSync("bash", ["-lc", cmd], {
      cwd: project,
      encoding: "utf8",
      timeout: timeoutMs,
      maxBuffer: 64 * 1024 * 1024,
      env: { ...process.env, CI: "1" },
    });
    const output = `${r.stdout ?? ""}${r.stderr ?? ""}`;
    results.push({
      gate: name,
      cmd,
      ok: r.status === 0,
      code: r.status,
      timedOut: r.error?.code === "ETIMEDOUT",
      durationMs: Date.now() - started,
      output: tail(output, 6000),
    });
    if (name === "setup" && r.status !== 0) break; // nothing else can run without setup
  }
  return { ok: results.every((r) => r.ok), results };
}

export const tail = (s, n) => (s.length > n ? `…(truncated)\n${s.slice(-n)}` : s);

export function formatFailures(run) {
  return run.results
    .filter((r) => !r.ok)
    .map((r) => `### gate ${r.gate} failed (exit ${r.code}${r.timedOut ? ", timed out" : ""})\n$ ${r.cmd}\n${r.output}`)
    .join("\n\n");
}
