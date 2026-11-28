#!/usr/bin/env node
// Forge CLI. M5 has `--version` and `doctor`; the line-based CLI comes in M6 (SPEC ch. 13).
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { FORGE_VERSION } from "@forge/shared";
import { doctor, formatReport } from "./doctor.ts";

const forgeRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const [command, ...args] = process.argv.slice(2);

switch (command) {
  case "--version":
  case "version":
    console.log(`forge ${FORGE_VERSION}`);
    break;
  case "doctor": {
    const report = await doctor({ projectDir: process.cwd(), globalConfig: join(forgeRoot, "forge.config.yaml") });
    console.log(args.includes("--json") ? JSON.stringify(report, null, 2) : formatReport(report));
    process.exitCode = report.ok ? 0 : 1;
    break;
  }
  default:
    console.log(`forge ${FORGE_VERSION}\n\nusage: forge doctor [--json] | forge --version\n\nThe interactive CLI arrives in v0.1 M6.`);
    process.exitCode = command === undefined || command === "help" || command === "--help" ? 0 : 2;
}
