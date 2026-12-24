// Runs one role as a flat Claude Code agent (`claude -p --agent <role>`), with the path guard
// hook, a JSON Schema for the result, and a transcript in .forge/log/runs/.
//
// FORGE_CLAUDE_BIN replaces the `claude` executable (tests use a scripted stub).
import { spawn } from "node:child_process";
import { createWriteStream, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { validate } from "./schema.mjs";

export class AgentRunner {
  /**
   * @param {object} o
   * @param {string} o.project      project root (agent cwd)
   * @param {string} o.agentsFile   JSON file with agent definitions
   * @param {string} o.settingsFile Claude Code settings with the PreToolUse hook
   * @param {string} o.schemasDir   directory of <name>.json schemas
   * @param {number} o.maxRuns      budget: maximum agent runs
   * @param {(type: string, payload: object) => void} o.event
   */
  constructor(o) {
    Object.assign(this, o);
    this.runs = 0;
    this.usage = [];
    this.runsDir = join(o.project, ".forge", "log", "runs");
    mkdirSync(this.runsDir, { recursive: true });
  }

  /**
   * @param {object} req
   * @param {string} req.role
   * @param {string} req.prompt
   * @param {string} req.schema        schema file name without .json
   * @param {"new"|{resume: string}} req.session
   * @param {{writable: string[], forbidden?: string[]}} req.policy
   * @param {number} req.maxTurns
   * @param {string} [req.label]
   */
  async run(req) {
    if (this.runs >= this.maxRuns) {
      return { ok: false, failure: "budget_exceeded", detail: `agent run budget of ${this.maxRuns} exhausted` };
    }
    const schema = JSON.parse(readFileSync(join(this.schemasDir, `${req.schema}.json`), "utf8"));
    let result = await this.#once(req, req.prompt, req.session, schema);
    if (!result.ok && result.failure === "missing_output" && result.sessionId) {
      result = { ok: true, output: undefined, sessionId: result.sessionId }; // handled as invalid output below
    }
    if (result.ok) {
      const errors = result.output === undefined ? ["no structured output was returned"] : validate(schema, result.output);
      if (errors.length) {
        // invalid_output: one retry in the same session with the validation errors (SPEC chapter 6)
        this.event("agent.invalid_output", { role: req.role, errors });
        result = await this.#once(
          req,
          `Your structured output failed validation:\n${errors.join("\n")}\nReturn the complete result again, corrected.`,
          { resume: result.sessionId },
          schema,
        );
        if (!result.ok && result.failure === "missing_output") result = { ...result, failure: "invalid_output" };
        if (result.ok) {
          const again = validate(schema, result.output);
          if (again.length) result = { ...result, ok: false, failure: "invalid_output", detail: again.join("; ") };
        }
      }
    }
    return result;
  }

  async #once(req, prompt, session, schema) {
    this.runs++;
    const n = String(this.runs).padStart(2, "0");
    const label = req.label ?? req.role;
    const transcript = join(this.runsDir, `${n}-${label}.jsonl`);
    const args = [
      "-p", prompt,
      "--agents", this.agentsFile,
      "--agent", req.role,
      "--json-schema", JSON.stringify(schema),
      "--settings", this.settingsFile,
      "--dangerously-skip-permissions",
      "--max-turns", String(req.maxTurns),
      "--output-format", "stream-json",
      "--verbose",
    ];
    if (session !== "new") args.push("--resume", session.resume);
    this.event("agent.started", { run: this.runs, role: req.role, label, session: session === "new" ? "new" : "resume", transcript: `runs/${n}-${label}.jsonl` });

    const started = Date.now();
    const out = createWriteStream(transcript);
    const child = spawn(process.env.FORGE_CLAUDE_BIN ?? "claude", args, {
      cwd: this.project,
      stdio: ["ignore", "pipe", "pipe"],
      env: {
        ...process.env,
        FORGE_PROJECT: this.project,
        FORGE_ROLE: req.role,
        FORGE_POLICY: JSON.stringify(req.policy),
      },
    });
    let buffer = "";
    let final = null;
    let init = null;
    let stderr = "";
    child.stdout.on("data", (chunk) => {
      out.write(chunk);
      buffer += chunk;
      let i;
      while ((i = buffer.indexOf("\n")) >= 0) {
        const line = buffer.slice(0, i);
        buffer = buffer.slice(i + 1);
        try {
          const msg = JSON.parse(line);
          if (msg.type === "result") final = msg;
          if (msg.type === "system" && msg.subtype === "init") init = msg;
        } catch {}
      }
    });
    child.stderr.on("data", (d) => (stderr += d));
    const code = await new Promise((resolve) => child.on("close", resolve));
    out.end();

    const usage = {
      run: this.runs,
      role: req.role,
      label,
      model: init?.model,
      durationMs: Date.now() - started,
      numTurns: final?.num_turns,
      inputTokens: final?.usage?.input_tokens,
      outputTokens: final?.usage?.output_tokens,
      cacheReadTokens: final?.usage?.cache_read_input_tokens,
      cacheCreationTokens: final?.usage?.cache_creation_input_tokens,
      costUsdEquivalent: final?.total_cost_usd,
    };
    this.usage.push(usage);
    const sessionId = final?.session_id ?? init?.session_id;

    if (!final) {
      const detail = `no result from claude (exit ${code}): ${stderr.slice(-1500)}`;
      this.event("agent.failed", { role: req.role, failure: classify(detail), detail });
      return { ok: false, failure: classify(detail), detail, usage, sessionId };
    }
    if (final.is_error || final.subtype !== "success" || final.structured_output == null) {
      const detail = `${final.subtype}: ${String(final.result ?? "").slice(0, 1500)}`;
      const failure =
        final.subtype === "error_max_turns" ? "max_turns"
        : !final.is_error && final.subtype === "success" ? "missing_output"
        : classify(detail);
      this.event("agent.failed", { role: req.role, failure, detail });
      return { ok: false, failure, detail, usage, sessionId };
    }
    this.event("agent.finished", { role: req.role, label, durationMs: usage.durationMs, numTurns: usage.numTurns });
    return { ok: true, output: final.structured_output, sessionId, usage };
  }
}

function classify(detail) {
  if (/rate.?limit|usage limit|429|overloaded/i.test(detail)) return "rate_limited";
  return "agent_error";
}
