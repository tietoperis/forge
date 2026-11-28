import type { Readable, Writable } from "node:stream";
import { FORGE_VERSION } from "@forge/shared";
import { outcomeText, parseIntakeArgs, runIntake, runResume } from "./commands.ts";
import type { ProjectContext } from "./context.ts";
import { TerminalIO } from "./io.ts";
import { LineReader } from "./lines.ts";
import { budgetText, statusText } from "./reports.ts";

const HELP = `Commands:
  /intake [prompt.md] [--attach <file>]...   start (or restart) Spec Intake
  /resume                                     continue from the saved step
  /status                                     phase, profile, intake, requirements
  /budget                                     usage, limits, authentication, your time
  /help, /quit
Ctrl-C stops a running agent. /plan, /approve and /build arrive in v0.1 M7.`;

/** The line-based CLI (SPEC ch. 13, v0.1–v0.5). */
export async function runRepl(ctx: ProjectContext, streams: { input: Readable; output: Writable }): Promise<void> {
  const reader = new LineReader(streams.input, streams.output);
  const write = (text: string) => void streams.output.write(text);
  const io = new TerminalIO((prompt) => reader.ask(prompt), write);
  let running: AbortController | undefined;
  reader.rl.on("SIGINT", () => {
    if (running !== undefined) {
      write("\nStopping the running agent…\n");
      running.abort();
    } else write("\n(use /quit to leave)\n");
  });
  write(`Forge ${FORGE_VERSION}. Type /help for commands.\n`);
  try {
    for (;;) {
      const next = await reader.ask("forge> ");
      if (next === null) break; // input closed
      const line = next.trim();
      if (line === "") continue;
      const [command, ...args] = line.split(/\s+/);
      try {
        switch (command) {
          case "/quit":
          case "/exit":
            return;
          case "/help":
            write(`${HELP}\n`);
            break;
          case "/status":
            write(`${await statusText(ctx.store)}\n`);
            break;
          case "/budget":
            write(`${await budgetText(ctx.store, ctx.config)}\n`);
            break;
          case "/intake":
          case "/resume": {
            running = new AbortController();
            const outcome =
              command === "/intake" ? await runIntake(ctx, parseIntakeArgs(args), io, running.signal) : await runResume(ctx, io, running.signal);
            write(`${outcomeText(outcome)}\n`);
            break;
          }
          default:
            write(command!.startsWith("/") ? `Unknown command ${command}. Type /help.\n` : "Free text goes to the PM from v0.6. Use a command; /help lists them.\n");
        }
      } catch (error) {
        write(`error: ${error instanceof Error ? error.message : String(error)}\n`);
      } finally {
        running = undefined;
      }
    }
  } finally {
    reader.close();
  }
}
