import type { z } from "zod";
import type { AgentFailureKind, ArtifactRef, RoleId, Usage } from "@forge/shared";

/** Checking roles always pass "new"; the Implementer resumes its group session (SPEC ch. 9). */
export type AgentSession = "new" | { resume: string };

/** One agent run (SPEC ch. 2). */
export type AgentRequest<T = unknown> = {
  role: RoleId;
  /** Exact model id, from configuration via MODEL_IDS. */
  model: string;
  /** Constitution + role file (SPEC ch. 16). */
  systemPrompt: string;
  promptVersion: string;
  /** Task message: the task, gate results, validation errors. */
  prompt: string;
  /** Project root or the work item's worktree. */
  cwd: string;
  /** Transcript name; generated when missing. */
  runId?: string;
  /** Task this run is about, for the log and for ScriptedRuntime matching. */
  taskId?: string;
  inputs: ArtifactRef[];
  session: AgentSession;
  /** Tools that exist for this run. */
  allowedTools: string[];
  /** Empty = read-only. Enforced by the tool policy (M5) and the diff check. */
  writablePaths: string[];
  /** The result is always validated against this schema. */
  outputSchema: z.ZodType<T>;
  limits: { maxTurns: number; maxTokens?: number };
  /** Aborts the run (Ctrl-C, /stop); the result is an `aborted` failure. */
  signal?: AbortSignal;
};

export type AgentSuccess<T> = {
  ok: true;
  output: T;
  usage: Usage;
  transcriptRef: string;
  sessionId: string;
  /** Share of the context window used by the last turn, 0–1. */
  contextUsed: number;
};

export type AgentFailure = {
  ok: false;
  failure: AgentFailureKind;
  detail: string;
  usage: Usage;
  sessionId?: string;
  transcriptRef?: string;
  /** ISO time when the limit resets; only for rate_limited. */
  resetsAt?: string;
};

export type AgentResult<T> = AgentSuccess<T> | AgentFailure;

export interface AgentRuntime {
  run<T>(request: AgentRequest<T>): Promise<AgentResult<T>>;
}

/** Writes transcripts and run events; the Engine wires it to the state package. */
export interface RunRecorder {
  transcript(runId: string, record: unknown): Promise<void>;
  event(type: string, payload: unknown): Promise<void>;
}

export const noopRecorder: RunRecorder = {
  transcript: () => Promise.resolve(),
  event: () => Promise.resolve(),
};
