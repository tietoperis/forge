import { describe, expect, it } from "vitest";
import { z } from "zod";
import { SdkRuntime, agentEnv, allowListedTools, outputJsonSchema, type AgentRequest, type RunRecorder } from "../src/index.ts";
import { fakeQuery, msg } from "./fake-sdk.ts";

const Output = z.strictObject({ word: z.string() });

function request(overrides: Partial<AgentRequest<z.infer<typeof Output>>> = {}): AgentRequest<z.infer<typeof Output>> {
  return {
    role: "implementer",
    model: "claude-haiku-5-5",
    systemPrompt: "You are the implementer.",
    promptVersion: "constitution@0.0.1+implementer@0.0.2",
    prompt: "Do the task.",
    cwd: "/tmp/project",
    runId: "implementer-run-1",
    taskId: "T-01",
    inputs: [],
    session: "new",
    allowedTools: ["Read", "Edit"],
    writablePaths: ["src/"],
    outputSchema: Output,
    limits: { maxTurns: 7 },
    ...overrides,
  };
}

function memoryRecorder() {
  const transcripts: { runId: string; record: unknown }[] = [];
  const events: { type: string; payload: unknown }[] = [];
  const recorder: RunRecorder = {
    transcript: (runId, record) => (transcripts.push({ runId, record }), Promise.resolve()),
    event: (type, payload) => (events.push({ type, payload }), Promise.resolve()),
  };
  return { recorder, transcripts, events };
}

describe("SDK options", () => {
  it("maps the request onto query() options", async () => {
    const query = fakeQuery([msg.init("s-1"), msg.assistant("s-1"), msg.success("s-1", { word: "x" })]);
    const runtime = new SdkRuntime({ authMode: "subscription", queryFn: query, env: { PATH: "/bin" } });
    await runtime.run(request());
    const { prompt, options } = query.calls[0]!;
    expect(prompt).toBe("Do the task.");
    expect(options).toMatchObject({
      model: "claude-haiku-5-5",
      systemPrompt: "You are the implementer.",
      cwd: "/tmp/project",
      tools: ["Read", "Edit"],
      maxTurns: 7,
      settingSources: [],
      permissionMode: "default",
      env: { PATH: "/bin" },
    });
    expect(options.allowedTools).toBeUndefined();
    expect(options.resume).toBeUndefined();
    expect(options.outputFormat).toEqual({
      type: "json_schema",
      schema: expect.objectContaining({ type: "object", required: ["word"], additionalProperties: false }) as unknown,
    });
  });

  it("sends a draft-07 output schema without a $schema key (the CLI rejects draft 2020-12)", () => {
    const schema = outputJsonSchema(z.strictObject({ word: z.string(), n: z.int().optional() }));
    expect(schema).not.toHaveProperty("$schema");
    expect(schema).toEqual({
      type: "object",
      properties: { word: { type: "string" }, n: { type: "integer", minimum: Number.MIN_SAFE_INTEGER, maximum: Number.MAX_SAFE_INTEGER } },
      required: ["word"],
      additionalProperties: false,
    });
  });

  it("resumes the given session", async () => {
    const query = fakeQuery([msg.success("s-9", { word: "x" })]);
    await new SdkRuntime({ authMode: "subscription", queryFn: query }).run(request({ session: { resume: "s-9" } }));
    expect(query.calls[0]!.options.resume).toBe("s-9");
  });

  it("removes API credentials from the agent environment in subscription mode only", () => {
    const base = { ANTHROPIC_API_KEY: "k", ANTHROPIC_AUTH_TOKEN: "t", CLAUDE_CODE_OAUTH_TOKEN: "o", PATH: "/bin" };
    expect(agentEnv(base, "subscription")).toEqual({ CLAUDE_CODE_OAUTH_TOKEN: "o", PATH: "/bin" });
    expect(agentEnv(base, "api_key")).toEqual(base);
  });

  it("routes every tool call through the tool policy", async () => {
    const query = fakeQuery([msg.success("s-1", { word: "x" })]);
    const seen: string[] = [];
    const runtime = new SdkRuntime({
      authMode: "subscription",
      queryFn: query,
      toolPolicy: (name) => (seen.push(name), Promise.resolve({ behavior: "deny", message: "no" })),
    });
    await runtime.run(request());
    const decision = await query.calls[0]!.options.canUseTool!("Write", { file_path: "x" }, { signal: new AbortController().signal, toolUseID: "t1" } as never);
    expect(seen).toEqual(["Write"]);
    expect(decision).toEqual({ behavior: "deny", message: "no" });
  });

  it("the default policy allows listed tools and StructuredOutput only", async () => {
    const req = request() as AgentRequest<unknown>;
    expect(await allowListedTools("Read", {}, req)).toEqual({ behavior: "allow" });
    expect(await allowListedTools("StructuredOutput", {}, req)).toEqual({ behavior: "allow" });
    expect((await allowListedTools("Bash", {}, req)).behavior).toBe("deny");
  });
});

describe("results", () => {
  it("returns validated output, usage, session and context use", async () => {
    const query = fakeQuery([
      msg.init("s-1"),
      msg.assistant("s-1", { input_tokens: 500, cache_read_input_tokens: 2000, cache_creation_input_tokens: 500 }),
      msg.success("s-1", { word: "tangerine" }),
    ]);
    const { recorder, transcripts, events } = memoryRecorder();
    const result = await new SdkRuntime({ authMode: "subscription", queryFn: query, recorder }).run(request());
    expect(result).toEqual({
      ok: true,
      output: { word: "tangerine" },
      sessionId: "s-1",
      contextUsed: 0.3,
      transcriptRef: ".forge/log/runs/implementer-run-1.jsonl",
      usage: {
        inputTokens: 100, outputTokens: 20, cacheReadInputTokens: 300, cacheCreationInputTokens: 50, costUsd: 0.01,
        numTurns: 2, durationMs: 1500,
        byModel: { "claude-haiku-5-5": { inputTokens: 100, outputTokens: 20, cacheReadInputTokens: 300, cacheCreationInputTokens: 50, costUsd: 0.01 } },
      },
    });
    expect(transcripts.map((t) => t.runId)).toEqual(Array(4).fill("implementer-run-1"));
    expect(events.map((e) => e.type)).toEqual(["agent.started", "agent.finished"]);
    expect(events[1]!.payload).toMatchObject({ ok: true, sessionId: "s-1", attempts: 1, taskId: "T-01" });
  });

  it("retries invalid output once in the same session with the validation errors", async () => {
    const query = fakeQuery(
      [msg.init("s-1"), msg.success("s-1", { wrd: "typo" })],
      [msg.success("s-1", { word: "fixed" })],
    );
    const result = await new SdkRuntime({ authMode: "subscription", queryFn: query }).run(request());
    expect(result.ok && result.output).toEqual({ word: "fixed" });
    expect(query.calls[1]!.options.resume).toBe("s-1");
    expect(query.calls[1]!.prompt).toMatch(/did not match the required output schema/);
    expect(query.calls[1]!.prompt).toMatch(/word/);
    expect(result.usage.numTurns).toBe(4);
  });

  it("fails with invalid_output after the retry also fails", async () => {
    const query = fakeQuery([msg.success("s-1", { wrd: 1 })], [msg.success("s-1", undefined)]);
    const result = await new SdkRuntime({ authMode: "subscription", queryFn: query }).run(request());
    expect(result).toMatchObject({ ok: false, failure: "invalid_output", sessionId: "s-1" });
  });

  it("classifies a limit hit mid-run from the rate_limit_event", async () => {
    const query = fakeQuery([
      msg.init("s-1"),
      msg.rateLimit("s-1", "rejected", 1764243600),
      msg.assistant("s-1", {}, "rate_limit"),
      msg.error("s-1", "error_during_execution", ["You've hit your session limit · resets 3pm"]),
    ]);
    const result = await new SdkRuntime({ authMode: "subscription", queryFn: query }).run(request());
    expect(result).toMatchObject({ ok: false, failure: "rate_limited", resetsAt: "2025-11-27T11:40:00.000Z", sessionId: "s-1" });
  });

  it("classifies a limit reported only as an is_error success result", async () => {
    const query = fakeQuery([
      msg.init("s-1"),
      msg.success("s-1", undefined, { is_error: true, result: "You've hit your session limit · resets 3pm" }),
    ]);
    const result = await new SdkRuntime({ authMode: "subscription", queryFn: query }).run(request());
    expect(result).toMatchObject({ ok: false, failure: "rate_limited" });
  });

  it("maps max turns", async () => {
    const query = fakeQuery([msg.init("s-1"), msg.error("s-1", "error_max_turns")]);
    expect(await new SdkRuntime({ authMode: "subscription", queryFn: query }).run(request())).toMatchObject({ ok: false, failure: "max_turns" });
  });

  it("treats a thrown spawn error as environment", async () => {
    const query = fakeQuery(new Error("spawn claude ENOENT"));
    const result = await new SdkRuntime({ authMode: "subscription", queryFn: query }).run(request());
    expect(result).toMatchObject({ ok: false, failure: "environment", detail: expect.stringContaining("ENOENT") as unknown });
    expect(result.usage.numTurns).toBe(0);
  });

  it("reports an ended stream without a result as agent_error", async () => {
    const query = fakeQuery([msg.init("s-1")]);
    expect(await new SdkRuntime({ authMode: "subscription", queryFn: query }).run(request())).toMatchObject({
      ok: false, failure: "agent_error", detail: "the SDK ended without a result", sessionId: "s-1",
    });
  });

  it("refuses to resume a session for a checking role", async () => {
    const runtime = new SdkRuntime({ authMode: "subscription", queryFn: fakeQuery() });
    await expect(runtime.run(request({ role: "reviewer", session: { resume: "s-1" } }))).rejects.toThrow(/fresh context/);
  });
});
