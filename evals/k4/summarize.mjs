#!/usr/bin/env node
// Median and range of the hidden-suite pass rate per branch and spec → evals/results/k4/summary.md.
//   node evals/k4/summarize.mjs [--stdout]
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { loadMetas, resultsRoot } from "./lib/load.mjs";
import { summarize, summaryMarkdown } from "./lib/k4.mjs";

const root = resultsRoot();
const md = summaryMarkdown(summarize(loadMetas(root)), new Date().toISOString());
if (process.argv.includes("--stdout")) console.log(md);
else { writeFileSync(join(root, "summary.md"), md); console.log(`wrote ${join(root, "summary.md")}`); }
