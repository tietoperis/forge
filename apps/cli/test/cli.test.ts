import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { PassThrough } from "node:stream";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ScriptedRuntime, ok } from "@forge/runtime";
import { parseIntakeArgs } from "../src/commands.ts";
import { openProject } from "../src/context.ts";
import { toAnswer } from "../src/io.ts";
import { runRepl } from "../src/repl.ts";

const question = { id: "Q1", category: "gap" as const, impact: "scope" as const, question: "Count digits?", suggestedAnswer: "No", rationale: "r" };

describe("answers typed by the user", () => {
  it.each([
    ["", "suggested", "No"],
    ["ok", "suggested", "No"],
    ["OK", "suggested", "No"],
    ["decide", "judgement", "Use your best judgement and state the assumption."],
    ["päätä", "judgement", "Use your best judgement and state the assumption."],
    ["Yes, digits count", "user", "Yes, digits count"],
  ])("%j → %s", (reply, source, answer) => {
    expect(toAnswer(question, reply)).toEqual({ questionId: "Q1", answer, source });
  });
});

describe("parseIntakeArgs", () => {
  it("reads the prompt, attachments and eval options", () => {
    expect(parseIntakeArgs(["p.md", "--attach", "interface.md", "--attach", "x.md", "--answers-stdin", "--yes"])).toEqual({
      promptFile: "p.md", attachments: ["interface.md", "x.md"], answersStdin: true, yes: true,
    });
    expect(parseIntakeArgs([]).promptFile).toBe("prompt.md");
  });
  it("rejects unknown options and answers without --yes", () => {
    expect(() => parseIntakeArgs(["--fast"])).toThrow(/unknown option/);
    expect(() => parseIntakeArgs(["--answers-stdin"])).toThrow(/needs --yes/);
    expect(() => parseIntakeArgs(["--attach"])).toThrow(/needs a file/);
  });
});

describe("/stop in the CLI", () => {
  it("typed at a question stops and saves the phase", async () => {
    const dir = await mkdtemp(join(tmpdir(), "forge-cli-stop-"));
    try {
      await writeFile(join(dir, "prompt.md"), "A word frequency CLI.\n");
      const { id: _id, ...draft } = question;
      const runtime = new ScriptedRuntime([{ role: "prompt-reader", returns: ok({ questions: [draft], assumptions: [], sizeProfile: { size: "S", rationale: "cli" } }) }]);
      const ctx = await openProject(dir, { runtime, isolation: null });
      const input = new PassThrough();
      const output = new PassThrough();
      let text = "";
      output.on("data", (c: Buffer) => (text += c.toString()));
      input.end(["/intake", "/stop", "/status", "/stop", "/quit", ""].join("\n"));
      await runRepl(ctx, { input, output });
      await ctx.close();
      expect(text).toMatch(/Stopped\. Continue with \/resume\./);
      expect(text).toMatch(/phase: STOPPED \(resumes INTAKE\)/);
      expect(text).toMatch(/Nothing to stop\./);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

describe("interactive session", () => {
  it("runs /intake with typed answers, then /status and /budget", async () => {
    const dir = await mkdtemp(join(tmpdir(), "forge-cli-"));
    try {
      await writeFile(join(dir, "prompt.md"), "A word frequency CLI.\n");
      const size = { size: "S", rationale: "one CLI" };
      const runtime = new ScriptedRuntime([
        { role: "prompt-reader", returns: ok({ questions: [{ ...question, id: undefined }].map(({ id: _id, ...q }) => q), assumptions: [], sizeProfile: size }) },
        { role: "prompt-reader", returns: ok({ questions: [], assumptions: [] }) },
        { role: "prompt-reader", returns: ok({ specMd: "We are building wordfreq.", sizeProfile: size, assumptions: [] }) },
        {
          role: "spec-analyst",
          returns: ok({
            requirements: [{ id: "REQ-1", text: "t", kind: "functional", priority: "must", acceptance: ["a"], source: "prompt" }],
            criteria: { constraints: [], dimensions: [] },
            scope: { components: 1, networkApi: false, ui: false, persistentState: false, externalIntegrations: 0, rationale: "cli" },
          }),
        },
      ]);
      const ctx = await openProject(dir, { runtime, isolation: null });
      const input = new PassThrough();
      const output = new PassThrough();
      let text = "";
      output.on("data", (c: Buffer) => (text += c.toString()));
      input.end(["/intake", "Digits are not words", "ok", "/status", "/budget", "hello", "/quit", ""].join("\n"));
      await runRepl(ctx, { input, output });
      await ctx.close();
      expect(text).toMatch(/Q1 \(1\/1, scope, gap\): Count digits\?/);
      expect(text).toMatch(/We are building wordfreq\./);
      expect(text).toMatch(/Intake and SPEC are done \(profile S\)/);
      expect(text).toMatch(/phase: PLAN/);
      expect(text).toMatch(/requirements: 1 \(1 must\)/);
      expect(text).toMatch(/your attention: 2 stop\(s\), 2 question\(s\)/);
      expect(text).toMatch(/Free text goes to the PM from v0\.6/);
      runtime.assertDone();
      expect(runtime.calls[2]!.prompt).toMatch(/"answer": "Digits are not words",\s*"source": "user"/);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
