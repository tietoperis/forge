#!/usr/bin/env node
// Forge CLI (SPEC ch. 13). v0.1 M6: line-based CLI, INTAKE and SPEC, doctor.
import { text } from "node:stream/consumers";
import { join } from "node:path";
import { FORGE_VERSION } from "@forge/shared";
import { outcomeText, parseIntakeArgs, runIntake, runResume } from "./commands.ts";
import { forgeRoot, hasProject, openProject } from "./context.ts";
import { doctor, formatReport } from "./doctor.ts";
import { AnswersFileIO } from "./io.ts";
import { runRepl } from "./repl.ts";
import { budgetText, statusText } from "./reports.ts";

const [command, ...args] = process.argv.slice(2);
const projectDir = process.cwd();
const USAGE = `forge ${FORGE_VERSION}

usage:
  forge                                   interactive CLI (/help inside)
  forge intake <prompt.md> [--attach <file>]... [--answers-stdin --yes]
  forge resume [--answers-stdin --yes]
  forge status | budget | doctor [--json] | --version`;

async function nonInteractive(run: "intake" | "resume"): Promise<void> {
  const answersStdin = args.includes("--answers-stdin");
  if (!answersStdin) throw new Error(`forge ${run} without --answers-stdin is interactive; run \`forge\` and use /${run}`);
  const answersText = await text(process.stdin);
  const ctx = await openProject(projectDir);
  const controller = new AbortController();
  process.once("SIGINT", () => controller.abort());
  try {
    const io = new AnswersFileIO({ runtime: ctx.runtime, config: ctx.config, promptsDir: ctx.promptsDir, projectDir, answersText, log: (t) => void process.stdout.write(t) });
    const outcome = run === "intake" ? await runIntake(ctx, parseIntakeArgs(args), io, controller.signal) : await runResume(ctx, io, controller.signal);
    console.log(outcomeText(outcome));
    process.exitCode = outcome.status === "done" ? 0 : 3;
  } finally {
    await ctx.close();
  }
}

async function report(kind: "status" | "budget"): Promise<void> {
  if (!hasProject(projectDir)) {
    console.log("No Forge project in this folder. Start one with `forge` and /intake.");
    return;
  }
  const ctx = await openProject(projectDir);
  try {
    console.log(kind === "status" ? await statusText(ctx.store) : await budgetText(ctx.store, ctx.config));
  } finally {
    await ctx.close();
  }
}

try {
  switch (command) {
    case undefined: {
      const ctx = await openProject(projectDir);
      try {
        await runRepl(ctx, { input: process.stdin, output: process.stdout });
      } finally {
        await ctx.close();
      }
      break;
    }
    case "--version":
    case "version":
      console.log(`forge ${FORGE_VERSION}`);
      break;
    case "doctor": {
      const r = await doctor({ projectDir, globalConfig: join(forgeRoot, "forge.config.yaml") });
      console.log(args.includes("--json") ? JSON.stringify(r, null, 2) : formatReport(r));
      process.exitCode = r.ok ? 0 : 1;
      break;
    }
    case "intake":
    case "resume":
      await nonInteractive(command);
      break;
    case "status":
    case "budget":
      await report(command);
      break;
    case "help":
    case "--help":
      console.log(USAGE);
      break;
    default:
      console.error(USAGE);
      process.exitCode = 2;
  }
} catch (error) {
  console.error(`forge: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
