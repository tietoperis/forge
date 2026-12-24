#!/usr/bin/env node
// Dependency-free checks for the thin version (v0.0 has no ESLint; v0.1 brings `pnpm lint`):
// syntax (node --check), unused named or default imports, tabs and trailing whitespace.
//   node thin/lint.mjs        exit 1 when any issue is found
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const root = import.meta.dirname;

function files(dir) {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return name === "node_modules" ? [] : files(p);
    return name.endsWith(".mjs") ? [p] : [];
  });
}

export function lintSource(src) {
  const issues = [];
  src.split("\n").forEach((line, i) => {
    if (/\t/.test(line)) issues.push(`${i + 1}: tab character`);
    if (/[ \t]+$/.test(line)) issues.push(`${i + 1}: trailing whitespace`);
  });
  const importRe = /^import\s+(?:(\w+)\s*,?\s*)?(?:\{([^}]*)\}|\*\s+as\s+(\w+))?\s*from\s*["'][^"']+["'];?$/gm;
  let m;
  while ((m = importRe.exec(src))) {
    const names = [m[1], m[3], ...(m[2] ?? "").split(",").map((n) => n.trim().split(/\s+as\s+/).pop())].filter(Boolean);
    const rest = src.slice(0, m.index) + src.slice(m.index + m[0].length);
    for (const name of names) {
      if (!new RegExp(`\\b${name}\\b`).test(rest)) issues.push(`unused import "${name}"`);
    }
  }
  return issues;
}

export function lintAll() {
  const out = [];
  for (const file of files(root)) {
    const rel = relative(root, file);
    const check = spawnSync(process.execPath, ["--check", file], { encoding: "utf8" });
    if (check.status !== 0) out.push(`${rel}: syntax error\n${check.stderr}`);
    for (const issue of lintSource(readFileSync(file, "utf8"))) out.push(`${rel}: ${issue}`);
  }
  return out;
}

if (process.argv[1] === import.meta.filename) {
  const issues = lintAll();
  for (const i of issues) console.log(i);
  console.log(issues.length ? `${issues.length} issue(s)` : "lint ok");
  process.exit(issues.length ? 1 : 0);
}
