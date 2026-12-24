#!/usr/bin/env node
// Claude Code PreToolUse hook. Blocks writes outside the role's allowed paths and dangerous
// shell commands. Exit code 2 blocks the tool call and shows stderr to the agent.
//
// Environment (set by the engine for each agent run):
//   FORGE_PROJECT    project root
//   FORGE_ROLE       role name
//   FORGE_POLICY     JSON {"writable": [globs], "forbidden": [globs]}
import { appendFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { commandViolation, projectPath, writeViolation } from "../lib/policy.mjs";

const WRITE_TOOLS = new Set(["Write", "Edit", "MultiEdit", "NotebookEdit"]);

let raw = "";
process.stdin.on("data", (c) => (raw += c));
process.stdin.on("end", () => {
  const event = JSON.parse(raw || "{}");
  const project = process.env.FORGE_PROJECT ?? event.cwd ?? process.cwd();
  const policy = JSON.parse(process.env.FORGE_POLICY ?? '{"writable":[]}');
  const tool = event.tool_name;
  const input = event.tool_input ?? {};
  let reason = null;
  let target = null;

  if (WRITE_TOOLS.has(tool)) {
    target = input.file_path ?? input.notebook_path ?? "";
    const rel = projectPath(project, target);
    reason = writeViolation(rel, policy);
  } else if (tool === "Bash") {
    target = input.command ?? "";
    reason = commandViolation(target);
  }

  if (!reason) process.exit(0);

  try {
    mkdirSync(join(project, ".forge", "log"), { recursive: true });
    appendFileSync(
      join(project, ".forge", "log", "blocked.jsonl"),
      JSON.stringify({ ts: new Date().toISOString(), role: process.env.FORGE_ROLE, tool, target, reason }) + "\n",
    );
  } catch {}
  const allowed = (policy.writable ?? []).join(", ") || "(none)";
  process.stderr.write(
    `Forge policy blocked ${tool} on ${target}: ${reason}. ` +
      (WRITE_TOOLS.has(tool) ? `You may write only: ${allowed}. ` : "") +
      "Choose another way, or report the need in your result.\n",
  );
  process.exit(2);
});
