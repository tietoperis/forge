#!/usr/bin/env node
// K4 matrix state and the next runnable cells (reads evals/results/k4/*/*/meta.json).
//   node evals/k4/status.mjs
import { loadMetas, resultsRoot } from "./lib/load.mjs";
import { interfaceVerdict, matrixStatus } from "./lib/k4.mjs";

const metas = loadMetas(resultsRoot());
const cells = matrixStatus(metas);
const label = { complete: "valmis", todo: "ajamatta", blocked: "odottaa C:tä", paused_limit: "PAUSED_LIMIT → --retry", error: "virhe → --retry", done: "pisteyttämättä → --score-only", open_issues: "pisteyttämättä → --score-only", stopped: "pisteyttämättä → --score-only" };
console.log("| Speksi | Toisto | A | B | C |\n| --- | --- | --- | --- | --- |");
for (const spec of [...new Set(cells.map((c) => c.spec))]) {
  for (const rep of [1, 2, 3]) {
    const row = ["A", "B", "C"].map((b) => {
      const c = cells.find((x) => x.spec === spec && x.rep === rep && x.branch === b);
      if (c.state !== "complete") return label[c.state] ?? c.state;
      const m = metas[`${spec}/${b}-${rep}`];
      const iv = interfaceVerdict(m);
      return `${(c.passRate * 100).toFixed(1)} %${iv === "ok" ? "" : ` (${iv})`}${m.outcome === "stopped" ? " pysähtyi" : m.outcome === "open_issues" ? " avoimia" : ""}`;
    });
    console.log(`| ${spec} | ${rep} | ${row.join(" | ")} |`);
  }
}
const next = cells.filter((c) => c.state !== "complete" && c.state !== "blocked");
const done = cells.filter((c) => c.state === "complete").length;
console.log(`\n${done}/27 valmiina.`);
if (next.length) {
  console.log("Seuraavaksi ajettavissa (C ennen saman toiston B:tä; A on riippumaton):");
  for (const c of next) console.log(`  evals/k4/run.sh ${c.branch} ${c.spec} ${c.rep}${["paused_limit", "error"].includes(c.state) ? " --retry" : ""}${["done", "open_issues", "stopped"].includes(c.state) ? " --score-only" : ""}`);
}
