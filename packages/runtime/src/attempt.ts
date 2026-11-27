import { randomBytes } from "node:crypto";
import { z } from "zod";
import { ROLES, addUsage, type Usage } from "@forge/shared";
import type { AgentFailure, AgentRequest, AgentResult, AgentSession, RunRecorder } from "./types.ts";

/** One call to the model: the raw output before schema validation. */
export type AttemptSuccess = {
  ok: true;
  raw: unknown;
  usage: Usage;
  sessionId: string;
  contextUsed: number;
};
export type AttemptResult = AttemptSuccess | Omit<AgentFailure, "transcriptRef">;

export type AttemptInput = { prompt: string; session: AgentSession; runId: string; attempt: number };

/** What SdkRuntime and ScriptedRuntime implement; validation and retry are shared. */
export interface AgentBackend {
  attempt(request: AgentRequest<unknown>, input: AttemptInput): Promise<AttemptResult>;
}

export function transcriptRef(runId: string): string {
  return `.forge/log/runs/${runId}.jsonl`;
}

function newRunId(request: AgentRequest<unknown>): string {
  return `${request.role}-${Date.now().toString(36)}-${randomBytes(3).toString("hex")}`;
}

function retryPrompt(issues: string): string {
  return [
    "Your previous result did not match the required output schema.",
    `Validation errors: ${issues}`,
    "Return the complete result again so that it matches the schema exactly.",
  ].join("\n");
}

/**
 * Runs a request: one attempt, schema validation and, if the output is invalid, one retry in
 * the same session with the validation errors (SPEC ch. 2 and 6).
 */
export async function runWithValidation<T>(
  backend: AgentBackend,
  request: AgentRequest<T>,
  recorder: RunRecorder,
): Promise<AgentResult<T>> {
  if (ROLES[request.role].freshContext && request.session !== "new") {
    throw new Error(`role ${request.role} always starts with a fresh context; it cannot resume a session`);
  }
  const runId = request.runId ?? newRunId(request);
  const ref = transcriptRef(runId);
  await recorder.event("agent.started", {
    runId,
    role: request.role,
    model: request.model,
    promptVersion: request.promptVersion,
    taskId: request.taskId ?? null,
    session: request.session === "new" ? "new" : "resume",
  });

  const finish = async (result: AgentResult<T>, attempts: number): Promise<AgentResult<T>> => {
    await recorder.event("agent.finished", {
      runId,
      role: request.role,
      taskId: request.taskId ?? null,
      ok: result.ok,
      failure: result.ok ? null : result.failure,
      sessionId: result.sessionId ?? null,
      attempts,
      usage: result.usage,
    });
    return result;
  };

  const first = await backend.attempt(request, { prompt: request.prompt, session: request.session, runId, attempt: 1 });
  if (!first.ok) return finish({ ...first, transcriptRef: ref }, 1);
  const parsed = request.outputSchema.safeParse(first.raw);
  if (parsed.success) {
    return finish({ ok: true, output: parsed.data, usage: first.usage, transcriptRef: ref, sessionId: first.sessionId, contextUsed: first.contextUsed }, 1);
  }

  const issues = z.prettifyError(parsed.error);
  const second = await backend.attempt(request, {
    prompt: retryPrompt(issues),
    session: { resume: first.sessionId },
    runId,
    attempt: 2,
  });
  if (!second.ok) {
    return finish({ ...second, usage: addUsage(first.usage, second.usage), transcriptRef: ref, sessionId: second.sessionId ?? first.sessionId }, 2);
  }
  const usage = addUsage(first.usage, second.usage);
  const reparsed = request.outputSchema.safeParse(second.raw);
  if (reparsed.success) {
    return finish({ ok: true, output: reparsed.data, usage, transcriptRef: ref, sessionId: second.sessionId, contextUsed: second.contextUsed }, 2);
  }
  return finish(
    {
      ok: false,
      failure: "invalid_output",
      detail: `output did not match the schema after one retry: ${z.prettifyError(reparsed.error)}`,
      usage,
      sessionId: second.sessionId,
      transcriptRef: ref,
    },
    2,
  );
}
