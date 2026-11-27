import { z } from "zod";

/** Why an agent run failed (SPEC ch. 2). Distinct from the gate failure classes of ch. 10. */
export const AGENT_FAILURE_KINDS = [
  "invalid_output",
  "rate_limited",
  "environment",
  "max_turns",
  "aborted",
  "agent_error",
] as const;
export const AgentFailureKindSchema = z.enum(AGENT_FAILURE_KINDS);
export type AgentFailureKind = z.infer<typeof AgentFailureKindSchema>;

const tokens = z.int().nonnegative();

export const ModelUsageSchema = z.strictObject({
  inputTokens: tokens,
  outputTokens: tokens,
  cacheReadInputTokens: tokens,
  cacheCreationInputTokens: tokens,
  costUsd: z.number().nonnegative(),
});
export type ModelUsage = z.infer<typeof ModelUsageSchema>;

/** Usage of one agent run, logged to the event log (SPEC ch. 3). Cost is an estimate. */
export const UsageSchema = z.strictObject({
  ...ModelUsageSchema.shape,
  numTurns: tokens,
  durationMs: z.number().nonnegative(),
  byModel: z.record(z.string().min(1), ModelUsageSchema),
});
export type Usage = z.infer<typeof UsageSchema>;

export function emptyUsage(): Usage {
  return {
    inputTokens: 0,
    outputTokens: 0,
    cacheReadInputTokens: 0,
    cacheCreationInputTokens: 0,
    costUsd: 0,
    numTurns: 0,
    durationMs: 0,
    byModel: {},
  };
}

function addModelUsage(a: ModelUsage, b: ModelUsage): ModelUsage {
  return {
    inputTokens: a.inputTokens + b.inputTokens,
    outputTokens: a.outputTokens + b.outputTokens,
    cacheReadInputTokens: a.cacheReadInputTokens + b.cacheReadInputTokens,
    cacheCreationInputTokens: a.cacheCreationInputTokens + b.cacheCreationInputTokens,
    costUsd: a.costUsd + b.costUsd,
  };
}

/** Sum of two usages, e.g. a run and its invalid-output retry. */
export function addUsage(a: Usage, b: Usage): Usage {
  const byModel: Record<string, ModelUsage> = { ...a.byModel };
  for (const [model, usage] of Object.entries(b.byModel)) {
    const current = byModel[model];
    byModel[model] = current === undefined ? usage : addModelUsage(current, usage);
  }
  return {
    ...addModelUsage(a, b),
    numTurns: a.numTurns + b.numTurns,
    durationMs: a.durationMs + b.durationMs,
    byModel,
  };
}
