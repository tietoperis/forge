import type { Options, SDKMessage } from "@anthropic-ai/claude-agent-sdk";
import type { QueryFn } from "../src/index.ts";

/** Minimal SDK message shapes; the real types carry many optional fields tests do not need. */
export const msg = {
  init: (sessionId: string, apiKeySource = "oauth"): SDKMessage =>
    ({ type: "system", subtype: "init", session_id: sessionId, apiKeySource }) as unknown as SDKMessage,
  assistant: (sessionId: string, usage: Record<string, number> = { input_tokens: 1000 }, error?: string): SDKMessage =>
    ({
      type: "assistant",
      session_id: sessionId,
      parent_tool_use_id: null,
      message: { role: "assistant", content: [], usage },
      ...(error === undefined ? {} : { error }),
    }) as unknown as SDKMessage,
  rateLimit: (sessionId: string, status: string, resetsAt?: number): SDKMessage =>
    ({ type: "rate_limit_event", session_id: sessionId, rate_limit_info: { status, ...(resetsAt === undefined ? {} : { resetsAt }) } }) as unknown as SDKMessage,
  success: (sessionId: string, structured: unknown, extra: Record<string, unknown> = {}): SDKMessage =>
    ({
      type: "result",
      subtype: "success",
      session_id: sessionId,
      is_error: false,
      num_turns: 2,
      duration_ms: 1500,
      total_cost_usd: 0.01,
      result: "",
      structured_output: structured,
      modelUsage: {
        "claude-haiku-5-5": {
          inputTokens: 100, outputTokens: 20, cacheReadInputTokens: 300, cacheCreationInputTokens: 50,
          costUSD: 0.01, contextWindow: 10_000, webSearchRequests: 0, maxOutputTokens: 1000,
        },
      },
      ...extra,
    }) as unknown as SDKMessage,
  error: (sessionId: string, subtype: string, errors: string[] = [], extra: Record<string, unknown> = {}): SDKMessage =>
    ({
      type: "result", subtype, session_id: sessionId, is_error: true, num_turns: 1, duration_ms: 10,
      total_cost_usd: 0, modelUsage: {}, errors, ...extra,
    }) as unknown as SDKMessage,
};

export type FakeQuery = QueryFn & { calls: { prompt: string; options: Options }[] };

/** A query() replacement that plays one message sequence per call, in order. */
export function fakeQuery(...runs: (SDKMessage[] | Error)[]): FakeQuery {
  const calls: { prompt: string; options: Options }[] = [];
  const fn = (params: { prompt: string; options: Options }) => {
    calls.push(params);
    const run = runs.shift();
    if (run === undefined) throw new Error("fakeQuery: no more scripted runs");
    return (async function* () {
      await Promise.resolve();
      if (run instanceof Error) throw run;
      for (const message of run) yield message;
    })();
  };
  return Object.assign(fn, { calls });
}
