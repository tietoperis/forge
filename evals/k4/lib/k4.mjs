// Pure helpers for the K4 comparison: run classification, interface-error check and summaries.
// No I/O here so that everything can be tested without model calls.

export const BRANCHES = ["A", "B", "C"];
export const SPECS = ["cli-bank", "library-api", "task-flow"];
export const REPS = [1, 2, 3];

/** Fixed follow-up for branches A and B when a run ends with a question (used at most once). */
export const NO_ANSWER_REPLY = "There is no one to answer; make your own decisions and complete the work.";

const LIMIT_RE = /rate.?limit|usage limit|session limit|weekly limit|hit your .*limit|limit reached|429|overloaded/i;

/** True when an error text looks like a subscription or rate limit (same rule as thin/lib/agent.mjs). */
export function isLimitError(text) {
  return LIMIT_RE.test(text ?? "");
}

/** True when the last paragraph of the final message ends with a question mark. */
export function endsWithQuestion(text) {
  const paragraphs = (text ?? "").trim().split(/\n\s*\n/);
  const last = (paragraphs.at(-1) ?? "").replace(/[*_`>\s]+$/g, "").trim();
  return last.endsWith("?");
}

/**
 * Classify the outcome of one plain Claude Code turn from its stream-json `result` event
 * (undefined when the stream had none) and stderr.
 */
export function classifyTurn(result, stderr = "") {
  if (!result) return isLimitError(stderr) ? "paused_limit" : "error";
  if (result.is_error) return isLimitError(`${result.result ?? ""} ${result.subtype ?? ""} ${stderr}`) ? "paused_limit" : "error";
  return "done";
}

/**
 * Outcome of a thin-version run from the final phase in .forge/state.json (thin/run.mjs):
 * DONE (exit 0), DONE_WITH_OPEN_ISSUES (exit 1: acceptance or review still failing after the
 * IMPROVE rounds), STOPPED and AWAITING_USER (exit 3: a step failed or a task ran out of
 * attempts) and PAUSED_LIMIT (exit 3). The exit code is only checked for consistency, so that
 * --score-only can classify a finished run from its state file alone (exitCode null).
 * A STOPPED run whose stop reason is a subscription limit is "paused_limit": thin 0.0.1 only
 * recognises some limit messages (thin/lib/agent.mjs), so the reason is checked here as well.
 */
export function classifyThin(exitCode, phase, stopReason = "") {
  if (phase === "STOPPED" && isLimitError(stopReason) && (exitCode === null || exitCode === undefined || exitCode === 3)) return "paused_limit";
  const expected = { DONE: [0, "done"], DONE_WITH_OPEN_ISSUES: [1, "open_issues"], STOPPED: [3, "stopped"], AWAITING_USER: [3, "stopped"], PAUSED_LIMIT: [3, "paused_limit"] }[phase];
  if (!expected) return "error";
  if (exitCode !== null && exitCode !== undefined && exitCode !== expected[0]) return "error";
  return expected[1];
}

/** Outcomes that are valid results and are scored; the others are rerun with --retry. */
export const SCORED_OUTCOMES = new Set(["done", "open_issues", "stopped"]);

const START_FAILURE_RE = /ECONNREFUSED|ENOENT|EADDRINUSE|did not become ready|timed? ?out waiting|not found|cannot find module|exited with code|spawn|socket hang up|No such file/i;

/**
 * Interface-error check (SPEC chapter 14). "interface_error": a setup step failed.
 * "suspect": at least 90 % of the tests failed and most failures share a start-up or
 * connection error; this needs a manual verdict. Otherwise "ok".
 */
export function interfaceCheck(score) {
  const failedSetup = (score.setup ?? []).filter((s) => !s.ok);
  if (failedSetup.length) return { verdict: "interface_error", reason: `setup failed: ${failedSetup.map((s) => s.step).join(", ")}` };
  const tests = score.tests ?? [];
  const failed = tests.filter((t) => t.status !== "passed");
  if (!tests.length) return { verdict: "interface_error", reason: "no tests ran" };
  if (failed.length / tests.length < 0.9) return { verdict: "ok", reason: `${failed.length}/${tests.length} tests failed` };
  const startFailures = failed.filter((t) => START_FAILURE_RE.test(t.error ?? ""));
  if (startFailures.length / failed.length >= 0.5) {
    return { verdict: "suspect", reason: `${failed.length}/${tests.length} tests failed, ${startFailures.length} with a start-up or connection error; check manually` };
  }
  return { verdict: "ok", reason: `${failed.length}/${tests.length} tests failed without a common start-up error` };
}

/** The effective interface verdict: a manual verdict in meta.json overrides the automatic one. */
export function interfaceVerdict(meta) {
  return meta.interfaceCheck?.manual?.verdict ?? meta.interfaceCheck?.verdict ?? "ok";
}

export function median(xs) {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export function range(xs) {
  return xs.length ? { min: Math.min(...xs), max: Math.max(...xs) } : null;
}

/**
 * State of every cell of the matrix from the meta.json files found (keyed "spec/branch-rep").
 * A cell is "complete" when it has a scored result; "paused_limit"/"error" need --retry;
 * B is "blocked" until the same repetition of C has produced its spec.md.
 */
export function matrixStatus(metas) {
  const cells = [];
  for (const spec of SPECS) for (const rep of REPS) for (const branch of BRANCHES) {
    const meta = metas[`${spec}/${branch}-${rep}`];
    let state;
    if (meta?.scored) state = "complete";
    else if (meta) state = meta.outcome;
    else if (branch === "B" && !(metas[`${spec}/C-${rep}`]?.scored && metas[`${spec}/C-${rep}`]?.cSpecAvailable)) state = "blocked";
    else state = "todo";
    cells.push({ spec, branch, rep, state, passRate: meta?.score?.passRate ?? null });
  }
  return cells;
}

/**
 * Per spec and branch: median and range of the pass rate over all scored runs (interface
 * errors count with their score, usually 0) and over functional runs only (interface errors
 * excluded). Also whether each difference (B vs A, C vs B) exceeds both branches' ranges.
 */
export function summarize(metas) {
  const rows = [];
  for (const spec of SPECS) for (const branch of BRANCHES) {
    const runs = REPS.map((rep) => metas[`${spec}/${branch}-${rep}`]).filter((m) => m?.scored);
    const all = runs.map((m) => m.score.passRate);
    const functional = runs.filter((m) => interfaceVerdict(m) === "ok").map((m) => m.score.passRate);
    rows.push({
      spec, branch, n: runs.length,
      median: median(all), range: range(all),
      interfaceErrors: runs.length - functional.length,
      functionalMedian: median(functional), functionalRange: range(functional),
      stopped: runs.filter((m) => m.outcome === "stopped").length,
      openIssues: runs.filter((m) => m.outcome === "open_issues").length,
    });
  }
  const comparisons = [];
  for (const spec of SPECS) for (const [x, y] of [["A", "B"], ["B", "C"], ["A", "C"]]) {
    const rx = rows.find((r) => r.spec === spec && r.branch === x);
    const ry = rows.find((r) => r.spec === spec && r.branch === y);
    if (rx.median === null || ry.median === null) { comparisons.push({ spec, x, y, diff: null, isResult: null }); continue; }
    const diff = ry.median - rx.median;
    const spread = Math.max(rx.range.max - rx.range.min, ry.range.max - ry.range.min);
    comparisons.push({ spec, x, y, diff, spread, isResult: Math.abs(diff) > spread });
  }
  return { rows, comparisons };
}

const pct = (v) => (v === null || v === undefined ? "–" : `${(v * 100).toFixed(1)} %`);
const rng = (r) => (r ? `${pct(r.min)}–${pct(r.max)}` : "–");

export function summaryMarkdown({ rows, comparisons }, generatedAt) {
  const out = [
    "# K4: yhteenveto", "",
    `Generoitu ${generatedAt} komennolla \`node evals/k4/summarize.mjs\`. Mittari: piilotetun sarjan läpäisyaste (\`totals.passRate\`).`, "",
    "## Haaroittain ja speksikohtaisesti", "",
    "| Speksi | Haara | Ajoja | Mediaani | Vaihteluväli | Rajapintavirheitä | Mediaani ilman rajapintavirheitä | Vaihteluväli ilman | C: avoimia löydöksiä / pysähtyi |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- |",
  ];
  for (const r of rows) {
    out.push(`| ${r.spec} | ${r.branch} | ${r.n} | ${pct(r.median)} | ${rng(r.range)} | ${r.interfaceErrors} | ${pct(r.functionalMedian)} | ${rng(r.functionalRange)} | ${r.branch === "C" ? `${r.openIssues} / ${r.stopped}` : "–"} |`);
  }
  out.push("", "## Erot", "", "Ero on tulos vain, jos se on suurempi kuin kummankin haaran oma vaihteluväli (CLAUDE.md, eval-säännöt).", "",
    "| Speksi | Vertailu | Mediaanien ero | Suurempi vaihteluväli | Tulos? |", "| --- | --- | --- | --- | --- |");
  for (const c of comparisons) {
    const d = c.diff === null ? "–" : `${c.diff >= 0 ? "+" : ""}${(c.diff * 100).toFixed(1)} pp`;
    const s = c.diff === null ? "–" : `${(c.spread * 100).toFixed(1)} pp`;
    const verdict = c.isResult === null ? "ei dataa" : c.isResult ? "kyllä" : "ei";
    out.push(`| ${c.spec} | ${c.y} vs. ${c.x} | ${d} | ${s} | ${verdict} |`);
  }
  out.push("");
  return out.join("\n");
}

const THIN_ROLES = ["prompt-reader", "answerer", "architect", "critic", "test-author", "implementer", "reviewer"];

/** Parse the usage table of a thin-version report.md: models per role and totals. */
export function parseThinUsage(reportMd) {
  const rows = [];
  let inTable = false;
  for (const line of (reportMd ?? "").split("\n")) {
    if (line.startsWith("## Usage")) { inTable = true; continue; }
    if (inTable && line.startsWith("## ")) break;
    const m = inTable && line.match(/^\|\s*(\d+)\s*\|\s*([^|]*)\|\s*([^|]*)\|\s*([^|]*)\|\s*([^|]*)\|\s*([^|]*)\|$/);
    if (m) rows.push({ label: m[2].trim(), model: m[3].trim(), durationS: Number(m[5]) || 0, outputTokens: Number(m[6]) || 0 });
  }
  const models = {};
  for (const r of rows) {
    const role = THIN_ROLES.find((x) => r.label.startsWith(x)) ?? r.label;
    if (r.model) (models[role] ??= new Set()).add(r.model);
  }
  return {
    agentRuns: rows.length,
    agentTimeS: rows.reduce((a, r) => a + r.durationS, 0),
    outputTokens: rows.reduce((a, r) => a + r.outputTokens, 0),
    models: Object.fromEntries(Object.entries(models).map(([k, v]) => [k, [...v]])),
  };
}
