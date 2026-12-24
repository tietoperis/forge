import { describe, expect, it } from "vitest";
import { AgentFailureKindSchema, UsageSchema, addUsage, emptyUsage, type Usage } from "../src/index.ts";

const usage = (model: string, input: number, cost: number): Usage => ({
  inputTokens: input, outputTokens: 1, cacheReadInputTokens: 2, cacheCreationInputTokens: 3, costUsd: cost,
  numTurns: 1, durationMs: 10,
  byModel: { [model]: { inputTokens: input, outputTokens: 1, cacheReadInputTokens: 2, cacheCreationInputTokens: 3, costUsd: cost } },
});

describe("Usage", () => {
  it("empty usage is valid", () => {
    expect(UsageSchema.parse(emptyUsage())).toEqual(emptyUsage());
  });

  it("adds totals and merges per-model usage", () => {
    const sum = addUsage(usage("claude-haiku-5-5", 10, 0.5), addUsage(usage("claude-haiku-5-5", 5, 0.25), usage("claude-opus-5-5", 1, 1)));
    expect(sum.inputTokens).toBe(16);
    expect(sum.numTurns).toBe(3);
    expect(sum.costUsd).toBeCloseTo(1.75);
    expect(sum.byModel["claude-haiku-5-5"]?.inputTokens).toBe(15);
    expect(sum.byModel["claude-opus-5-5"]?.inputTokens).toBe(1);
    expect(UsageSchema.safeParse(sum).success).toBe(true);
  });

  it("rejects negative tokens", () => {
    expect(UsageSchema.safeParse({ ...emptyUsage(), inputTokens: -1 }).success).toBe(false);
  });

  it("lists the agent failure kinds of SPEC ch. 2", () => {
    expect(AgentFailureKindSchema.options).toEqual(
      ["invalid_output", "rate_limited", "environment", "max_turns", "aborted", "agent_error"],
    );
  });
});
