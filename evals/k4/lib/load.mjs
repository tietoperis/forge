// Load every meta.json under the K4 results root, keyed "spec/branch-rep".
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { SPECS } from "./k4.mjs";

export function loadMetas(root) {
  const metas = {};
  for (const spec of SPECS) {
    const dir = join(root, spec);
    if (!existsSync(dir)) continue;
    for (const cell of readdirSync(dir)) {
      const f = join(dir, cell, "meta.json");
      if (/^[ABC]-[123]$/.test(cell) && existsSync(f)) metas[`${spec}/${cell}`] = JSON.parse(readFileSync(f, "utf8"));
    }
  }
  return metas;
}

export function resultsRoot() {
  return process.env.K4_RESULTS ?? join(import.meta.dirname, "..", "..", "results", "k4");
}
