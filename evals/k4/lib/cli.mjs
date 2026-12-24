#!/usr/bin/env node
// Small command-line helpers for evals/k4/run.sh (no model calls).
//
//   node cli.mjs turn <turn.jsonl> <turn.stderr>        → {"outcome","endsWithQuestion"}
//   node cli.mjs thin-outcome <exit-code> <work-dir>     → {"outcome","phase"}
//   node cli.mjs check-retry <result-dir>                → exit 0 if a retry is allowed
//   node cli.mjs b-input <results-root> <spec> <rep>     → path of C's spec.md, or exit 1
//   node cli.mjs meta <json-args-file>                   → writes <result-dir>/meta.json
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { SCORED_OUTCOMES, classifyThin, classifyTurn, endsWithQuestion, interfaceCheck, parseThinUsage } from "./k4.mjs";

const [cmd, ...args] = process.argv.slice(2);
const readJson = (p) => JSON.parse(readFileSync(p, "utf8"));
const readJsonl = (p) => (existsSync(p) ? readFileSync(p, "utf8") : "").split("\n").filter(Boolean).flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } });
const resultEvent = (p) => readJsonl(p).filter((e) => e.type === "result").at(-1);
const sha256 = (p) => createHash("sha256").update(readFileSync(p)).digest("hex");

function frontmatter(file) {
  const m = readFileSync(file, "utf8").match(/^---\n([\s\S]*?)\n---/);
  return Object.fromEntries((m?.[1] ?? "").split("\n").map((l) => l.match(/^(\w+):\s*(.*)$/)).filter(Boolean).map((x) => [x[1], x[2].trim()]));
}

switch (cmd) {
  case "turn": {
    const [jsonl, stderrFile] = args;
    const r = resultEvent(jsonl);
    const stderr = existsSync(stderrFile) ? readFileSync(stderrFile, "utf8") : "";
    console.log(JSON.stringify({ outcome: classifyTurn(r, stderr), endsWithQuestion: !r?.is_error && endsWithQuestion(r?.result) }));
    break;
  }
  case "thin-outcome": {
    const [code, work] = args;
    // code "-" = unknown (--score-only): classify from the state file alone
    const stateFile = join(work, ".forge", "state.json");
    const phase = existsSync(stateFile) ? readJson(stateFile).phase : null;
    const stopped = readJsonl(join(work, ".forge", "log", "events.jsonl")).filter((e) => e.type === "run.stopped").at(-1);
    console.log(JSON.stringify({ outcome: classifyThin(code === "-" ? null : Number(code), phase, stopped?.payload?.reason ?? ""), phase }));
    break;
  }
  case "check-retry": {
    const metaFile = join(args[0], "meta.json");
    if (existsSync(metaFile) && readJson(metaFile).scored) {
      console.error(`already complete (scored): ${metaFile}; a valid result is not rerun`);
      process.exit(1);
    }
    break;
  }
  case "b-input": {
    const [root, spec, rep] = args;
    const dir = join(root, spec, `C-${rep}`);
    const meta = existsSync(join(dir, "meta.json")) ? readJson(join(dir, "meta.json")) : null;
    if (!meta?.scored || !meta.cSpecAvailable) {
      console.error(`branch B needs a complete C-${rep} run of ${spec} with a spec.md (found: ${meta ? `outcome ${meta.outcome}, scored ${meta.scored}, spec ${meta.cSpecAvailable}` : "nothing"})`);
      process.exit(1);
    }
    console.log(join(dir, "spec.md"));
    break;
  }
  case "meta": {
    const a = readJson(args[0]);
    writeFileSync(join(a.resultDir, "meta.json"), JSON.stringify(buildMeta(a), null, 2) + "\n");
    break;
  }
  default:
    console.error(`unknown command: ${cmd}`);
    process.exit(2);
}

/** Everything CLAUDE.md asks to be stored with a result: Forge version, prompt versions, models and flags. */
function buildMeta(a) {
  const meta = {
    branch: a.branch, spec: a.spec, rep: Number(a.rep),
    outcome: a.outcome, scored: false,
    startedAt: a.startedAt, finishedAt: a.finishedAt, durationS: a.durationS,
    forge: { commit: a.forgeCommit, dirty: a.forgeDirty === "1" },
    ...(a.scoredWithCommit ? { scoredWith: { commit: a.scoredWithCommit, at: new Date().toISOString() } } : {}),
    ...(a.exitCode ? { exitCode: Number(a.exitCode) } : {}),
    claudeCode: a.claudeCodeVersion,
    paths: { work: a.work, log: a.logDir },
    input: Object.fromEntries((a.inputFiles ?? []).map((f) => [f, sha256(f)])),
  };
  if (a.branch === "C") {
    const forge = join(a.work, ".forge");
    const run = existsSync(join(forge, "run.json")) ? readJson(join(forge, "run.json")) : {};
    const report = existsSync(join(forge, "report.md")) ? readFileSync(join(forge, "report.md"), "utf8") : "";
    const usage = parseThinUsage(report);
    const policy = {};
    for (const f of readdirSync(join(a.repo, "prompts", "roles")).filter((x) => x.endsWith(".md"))) {
      const fm = frontmatter(join(a.repo, "prompts", "roles", f));
      policy[fm.name ?? f.replace(/\.md$/, "")] = fm.model;
    }
    Object.assign(meta, {
      forgeVersion: run.forgeVersion ?? null,
      promptVersions: run.promptVersions ?? null,
      modelPolicy: policy,
      models: usage.models,
      flags: run.flags ?? null,
      limits: run.limits ?? null,
      finalPhase: a.phase ?? null,
      usage: { agentRuns: usage.agentRuns, agentTimeS: usage.agentTimeS, outputTokens: usage.outputTokens },
      cSpecAvailable: existsSync(join(a.resultDir, "spec.md")),
    });
  } else {
    const turns = [];
    const models = new Set();
    for (let n = 1; existsSync(join(a.logDir, `turn-${n}.jsonl`)); n++) {
      const r = resultEvent(join(a.logDir, `turn-${n}.jsonl`));
      for (const m of Object.keys(r?.modelUsage ?? {})) models.add(m);
      turns.push({ turn: n, numTurns: r?.num_turns ?? null, isError: r?.is_error ?? null, subtype: r?.subtype ?? null, outputTokens: r?.usage?.output_tokens ?? null, costUsdEquivalent: r?.total_cost_usd ?? null });
    }
    Object.assign(meta, {
      forgeVersion: null, promptVersions: null, flags: null,
      modelArg: a.modelArg, models: [...models],
      turns,
      continuedWithNoAnswer: turns.length > 1,
      usage: { outputTokens: turns.reduce((s, t) => s + (t.outputTokens ?? 0), 0) },
    });
    if (a.cSpecSha256) meta.cSpec = { from: `C-${a.rep}`, sha256: a.cSpecSha256 };
  }
  if (a.scoreFile && existsSync(a.scoreFile) && SCORED_OUTCOMES.has(a.outcome)) {
    const score = readJson(a.scoreFile);
    meta.scored = true;
    meta.score = { passed: score.totals.passed, total: score.totals.total, passRate: score.totals.passRate, file: "score.json" };
    meta.interfaceCheck = interfaceCheck(score);
  }
  return meta;
}
