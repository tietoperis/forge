import { readFile } from "node:fs/promises";
import { basename, resolve } from "node:path";
import { continueIntake, startIntake, type IntakeIO, type IntakeOutcome } from "@forge/engine";
import type { ProjectContext } from "./context.ts";

export type IntakeArgs = { promptFile: string; attachments: string[]; answersStdin: boolean; yes: boolean };

/** `intake <prompt.md> [--attach <file>]... [--answers-stdin] [--yes]` */
export function parseIntakeArgs(args: readonly string[]): IntakeArgs {
  const result: IntakeArgs = { promptFile: "prompt.md", attachments: [], answersStdin: false, yes: false };
  let promptSet = false;
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (a === "--attach") {
      const file = args[++i];
      if (file === undefined) throw new Error("--attach needs a file");
      result.attachments.push(file);
    } else if (a === "--answers-stdin") result.answersStdin = true;
    else if (a === "--yes") result.yes = true;
    else if (a.startsWith("--")) throw new Error(`unknown option ${a}`);
    else if (!promptSet) {
      result.promptFile = a;
      promptSet = true;
    } else throw new Error(`unexpected argument ${a}`);
  }
  if (result.answersStdin && !result.yes) throw new Error("--answers-stdin needs --yes (the spec is confirmed automatically)");
  return result;
}

export async function runIntake(ctx: ProjectContext, args: IntakeArgs, io: IntakeIO, signal?: AbortSignal): Promise<IntakeOutcome> {
  const prompt = await readFile(resolve(ctx.projectDir, args.promptFile), "utf8");
  const attachments = await Promise.all(args.attachments.map(async (f) => ({ name: basename(f), content: await readFile(resolve(ctx.projectDir, f), "utf8") })));
  const deps = { store: ctx.store, runtime: ctx.runtime, config: ctx.config, projectDir: ctx.projectDir, promptsDir: ctx.promptsDir, io, isolation: await ctx.isolation(), ...(signal === undefined ? {} : { signal }) };
  return startIntake(deps, { prompt, attachments });
}

export async function runResume(ctx: ProjectContext, io: IntakeIO, signal?: AbortSignal): Promise<IntakeOutcome> {
  const deps = { store: ctx.store, runtime: ctx.runtime, config: ctx.config, projectDir: ctx.projectDir, promptsDir: ctx.promptsDir, io, isolation: await ctx.isolation(), ...(signal === undefined ? {} : { signal }) };
  return continueIntake(deps);
}

export function outcomeText(outcome: IntakeOutcome): string {
  switch (outcome.status) {
    case "done":
      return `Intake and SPEC are done (profile ${outcome.profile}). Planning (/plan) arrives in v0.1 M7.`;
    case "paused_limit":
      return `Usage limit reached${outcome.resetsAt === undefined ? "" : `; it resets at ${outcome.resetsAt}`}. Continue with /resume.`;
    case "stopped":
      return "Stopped. Continue with /resume.";
    case "awaiting_user":
      return `Forge needs you (${outcome.reason}): ${outcome.detail}`;
  }
}
