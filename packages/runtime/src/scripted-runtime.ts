import { emptyUsage, type AgentFailureKind, type RoleId, type Usage } from "@forge/shared";
import { runWithValidation, type AgentBackend, type AttemptInput, type AttemptResult } from "./attempt.ts";
import { noopRecorder, type AgentRequest, type AgentResult, type AgentRuntime, type RunRecorder } from "./types.ts";

export type ScriptedReturn =
  | { kind: "ok"; output: unknown; usage: Usage; contextUsed: number }
  | { kind: "fail"; failure: AgentFailureKind; detail: string; usage: Usage; resetsAt?: string };

export type ScriptStep = {
  role: RoleId;
  /** Matches AgentRequest.taskId when given. */
  task?: string;
  returns: ScriptedReturn;
};

/** Scripted success. The output is still validated against the request's schema. */
export function ok(output: unknown, options: { usage?: Partial<Usage>; contextUsed?: number } = {}): ScriptedReturn {
  return { kind: "ok", output, usage: { ...emptyUsage(), numTurns: 1, ...options.usage }, contextUsed: options.contextUsed ?? 0.1 };
}

export function fail(
  failure: AgentFailureKind,
  detail = `scripted ${failure}`,
  options: { resetsAt?: string; usage?: Partial<Usage> } = {},
): ScriptedReturn {
  const base = { kind: "fail" as const, failure, detail, usage: { ...emptyUsage(), ...options.usage } };
  return options.resetsAt === undefined ? base : { ...base, resetsAt: options.resetsAt };
}

/** A request the script did not expect; it fails the test instead of returning a result. */
export class ScriptMismatchError extends Error {
  override name = "ScriptMismatchError";
}

export type ScriptedCall = {
  role: RoleId;
  taskId: string | undefined;
  prompt: string;
  session: AgentRequest["session"];
  sessionId: string;
  attempt: number;
};

/** AgentRuntime with pre-written answers, for Engine tests without model calls (SPEC ch. 15). */
export class ScriptedRuntime implements AgentRuntime {
  readonly calls: ScriptedCall[] = [];
  private readonly steps: ScriptStep[];
  private readonly sessions = new Set<string>();
  private readonly recorder: RunRecorder;
  private nextSession = 1;

  /** knownSessions: sessions that exist from before, e.g. a run before a restart. */
  constructor(steps: readonly ScriptStep[], options: { recorder?: RunRecorder; knownSessions?: readonly string[] } = {}) {
    this.steps = [...steps];
    this.recorder = options.recorder ?? noopRecorder;
    for (const id of options.knownSessions ?? []) this.sessions.add(id);
  }

  run<T>(request: AgentRequest<T>): Promise<AgentResult<T>> {
    return runWithValidation(this.backend, request, this.recorder);
  }

  /** Throws if the script has steps left. */
  assertDone(): void {
    if (this.steps.length > 0) {
      throw new ScriptMismatchError(`${this.steps.length} scripted step(s) not used, next: ${this.steps[0]!.role}`);
    }
  }

  private readonly backend: AgentBackend = {
    attempt: async (request: AgentRequest<unknown>, input: AttemptInput): Promise<AttemptResult> => {
      if (request.signal?.aborted === true) {
        return { ok: false, failure: "aborted", detail: "the run was aborted", usage: emptyUsage() };
      }
      const step = this.steps.shift();
      const what = `${request.role}${request.taskId === undefined ? "" : ` ${request.taskId}`} (attempt ${input.attempt})`;
      if (step === undefined) throw new ScriptMismatchError(`unexpected agent run: ${what}`);
      if (step.role !== request.role || (step.task !== undefined && step.task !== request.taskId)) {
        throw new ScriptMismatchError(`expected ${step.role}${step.task === undefined ? "" : ` ${step.task}`}, got ${what}`);
      }
      let sessionId: string;
      if (input.session === "new") {
        sessionId = `scripted-session-${this.nextSession++}`;
        this.sessions.add(sessionId);
      } else {
        sessionId = input.session.resume;
        if (!this.sessions.has(sessionId)) throw new ScriptMismatchError(`${what} resumes unknown session ${sessionId}`);
      }
      this.calls.push({ role: request.role, taskId: request.taskId, prompt: input.prompt, session: input.session, sessionId, attempt: input.attempt });
      await this.recorder.transcript(input.runId, { attempt: input.attempt, prompt: input.prompt, sessionId, returns: step.returns });

      const { returns } = step;
      if (returns.kind === "ok") {
        return { ok: true, raw: returns.output, usage: returns.usage, sessionId, contextUsed: returns.contextUsed };
      }
      const failure = { ok: false as const, failure: returns.failure, detail: returns.detail, usage: returns.usage, sessionId };
      return returns.resetsAt === undefined ? failure : { ...failure, resetsAt: returns.resetsAt };
    },
  };
}
