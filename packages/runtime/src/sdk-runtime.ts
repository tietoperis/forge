import { spawn } from "node:child_process";
import {
  query as sdkQuery,
  type HookJSONOutput,
  type Options,
  type PermissionResult,
  type SDKMessage,
  type SpawnOptions,
  type SpawnedProcess,
} from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";
import { emptyUsage, type ModelUsage, type Usage } from "@forge/shared";
import { runWithValidation, type AgentBackend, type AttemptInput, type AttemptResult } from "./attempt.ts";
import { classifyFailure, type FailureSignals } from "./limits.ts";
import { noopRecorder, type AgentRequest, type AgentResult, type AgentRuntime, type RunRecorder } from "./types.ts";

/** The SDK's built-in tool that returns `outputFormat` results; always available. */
export const STRUCTURED_OUTPUT_TOOL = "StructuredOutput";

export type QueryFn = (params: { prompt: string; options: Options }) => AsyncIterable<SDKMessage>;

/** Decides one tool call; M5 adds the path limits here. */
export type ToolPolicy = (toolName: string, input: Record<string, unknown>, request: AgentRequest<unknown>) => Promise<PermissionResult>;

/** Default policy: allow the tools the request lists, deny everything else. */
export const allowListedTools: ToolPolicy = (toolName, _input, request) =>
  Promise.resolve(
    toolName === STRUCTURED_OUTPUT_TOOL || request.allowedTools.includes(toolName)
      ? { behavior: "allow" }
      : { behavior: "deny", message: `tool ${toolName} is not available to the ${request.role} role` },
  );

/**
 * Path and command limits of one tool call (SPEC ch. 12, layer 2): null when allowed, otherwise
 * the reason. Applied both in canUseTool and in a PreToolUse hook, which also sees tools that
 * need no permission.
 */
export type ToolGuard = (toolName: string, input: Record<string, unknown>, request: AgentRequest<unknown>) => string | null;

/** The unprivileged user the agent process runs as inside the container (SPEC ch. 12). */
export type AgentProcessUser = { name: string; uid: number; gid: number; home: string };

export type SdkRuntimeOptions = {
  authMode: "subscription" | "api_key";
  recorder?: RunRecorder;
  toolPolicy?: ToolPolicy;
  toolGuard?: ToolGuard;
  /** Runs Claude Code as this user; needs root (SETUID/SETGID) in the Engine process. */
  agentUser?: AgentProcessUser;
  /** Environment for the agent process; defaults to process.env. */
  env?: NodeJS.ProcessEnv;
  /** Replaces the SDK's query() in tests. */
  queryFn?: QueryFn;
  pathToClaudeCodeExecutable?: string;
};

/**
 * Environment for the agent process. In subscription mode an API key in the environment would
 * silently take precedence over the subscription, so it is removed (SPEC ch. 2 and 3).
 */
export function agentEnv(base: NodeJS.ProcessEnv, authMode: SdkRuntimeOptions["authMode"]): Record<string, string | undefined> {
  const env: Record<string, string | undefined> = { ...base };
  if (authMode === "subscription") {
    delete env.ANTHROPIC_API_KEY;
    delete env.ANTHROPIC_AUTH_TOKEN;
  }
  return env;
}

/**
 * JSON Schema for `outputFormat`. Draft-07 without a `$schema` key: the Claude Code CLI rejects
 * Zod's default draft-2020-12 reference (found by the M3 smoke run).
 */
export function outputJsonSchema(schema: z.ZodType): Record<string, unknown> {
  const { $schema: _omit, ...rest } = z.toJSONSchema(schema, { target: "draft-07" });
  return rest;
}

/**
 * Starts Claude Code as the agent user with a group-writable umask, so the files it creates stay
 * manageable by the Engine (SPEC ch. 12).
 */
export function spawnAsUser(user: AgentProcessUser) {
  return (options: SpawnOptions): SpawnedProcess => {
    const env = { ...options.env, HOME: user.home, USER: user.name, LOGNAME: user.name };
    const child = spawn("/bin/sh", ["-c", 'umask 002 && exec "$0" "$@"', options.command, ...options.args], {
      cwd: options.cwd,
      env,
      uid: user.uid,
      gid: user.gid,
      signal: options.signal,
      stdio: ["pipe", "pipe", "inherit"],
    });
    return child;
  };
}

type ResultMessage = Extract<SDKMessage, { type: "result" }>;

function usageFromResult(result: ResultMessage | undefined): Usage {
  if (result === undefined) return emptyUsage();
  const byModel: Record<string, ModelUsage> = {};
  for (const [model, u] of Object.entries(result.modelUsage)) {
    byModel[model] = {
      inputTokens: u.inputTokens,
      outputTokens: u.outputTokens,
      cacheReadInputTokens: u.cacheReadInputTokens,
      cacheCreationInputTokens: u.cacheCreationInputTokens,
      costUsd: u.costUSD,
    };
  }
  const models = Object.values(byModel);
  const sum = (key: keyof ModelUsage) => models.reduce((total, u) => total + u[key], 0);
  return {
    inputTokens: sum("inputTokens"),
    outputTokens: sum("outputTokens"),
    cacheReadInputTokens: sum("cacheReadInputTokens"),
    cacheCreationInputTokens: sum("cacheCreationInputTokens"),
    costUsd: result.total_cost_usd,
    numTurns: result.num_turns,
    durationMs: result.duration_ms,
    byModel,
  };
}

type TurnUsage = { input_tokens?: number | null; cache_read_input_tokens?: number | null; cache_creation_input_tokens?: number | null };

function contextUsed(lastTurn: TurnUsage | undefined, result: ResultMessage | undefined, model: string): number {
  const window = result?.modelUsage[model]?.contextWindow ?? Object.values(result?.modelUsage ?? {})[0]?.contextWindow;
  if (lastTurn === undefined || window === undefined || window <= 0) return 0;
  const used = (lastTurn.input_tokens ?? 0) + (lastTurn.cache_read_input_tokens ?? 0) + (lastTurn.cache_creation_input_tokens ?? 0);
  return Math.min(1, used / window);
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** AgentRuntime on the Claude Agent SDK (SPEC ch. 2). */
export class SdkRuntime implements AgentRuntime {
  private readonly options: SdkRuntimeOptions;
  private readonly recorder: RunRecorder;
  private readonly queryFn: QueryFn;
  private readonly toolPolicy: ToolPolicy;

  constructor(options: SdkRuntimeOptions) {
    this.options = options;
    this.recorder = options.recorder ?? noopRecorder;
    this.queryFn = options.queryFn ?? ((params) => sdkQuery(params));
    this.toolPolicy = options.toolPolicy ?? allowListedTools;
  }

  run<T>(request: AgentRequest<T>): Promise<AgentResult<T>> {
    return runWithValidation(this.backend, request, this.recorder);
  }

  /** The SDK options for one attempt; exported for tests. */
  sdkOptions(request: AgentRequest<unknown>, input: AttemptInput, abortController: AbortController): Options {
    const options: Options = {
      model: request.model,
      systemPrompt: request.systemPrompt,
      cwd: request.cwd,
      tools: [...request.allowedTools],
      maxTurns: request.limits.maxTurns,
      outputFormat: { type: "json_schema", schema: outputJsonSchema(request.outputSchema) },
      settingSources: [],
      permissionMode: "default",
      canUseTool: async (toolName, toolInput) => {
        const reason = await this.guard(toolName, toolInput, request, input.runId);
        return reason === null ? this.toolPolicy(toolName, toolInput, request) : { behavior: "deny", message: reason };
      },
      hooks: {
        PreToolUse: [
          {
            hooks: [
              async (hookInput): Promise<HookJSONOutput> => {
                if (hookInput.hook_event_name !== "PreToolUse") return {};
                const toolInput = (hookInput.tool_input ?? {}) as Record<string, unknown>;
                const reason = await this.guard(hookInput.tool_name, toolInput, request, input.runId);
                return reason === null
                  ? {}
                  : { hookSpecificOutput: { hookEventName: "PreToolUse", permissionDecision: "deny", permissionDecisionReason: reason } };
              },
            ],
          },
        ],
      },
      env: agentEnv(this.options.env ?? process.env, this.options.authMode),
      abortController,
    };
    if (this.options.agentUser !== undefined) options.spawnClaudeCodeProcess = spawnAsUser(this.options.agentUser);
    if (input.session !== "new") options.resume = input.session.resume;
    if (this.options.pathToClaudeCodeExecutable !== undefined) {
      options.pathToClaudeCodeExecutable = this.options.pathToClaudeCodeExecutable;
    }
    return options;
  }

  /** Applies the tool guard and logs every blocked call as an event (SPEC ch. 12). */
  private async guard(toolName: string, toolInput: Record<string, unknown>, request: AgentRequest<unknown>, runId: string): Promise<string | null> {
    const reason = this.options.toolGuard?.(toolName, toolInput, request) ?? null;
    if (reason !== null) {
      await this.recorder.event("tool.blocked", { runId, role: request.role, taskId: request.taskId ?? null, tool: toolName, reason });
    }
    return reason;
  }

  private readonly backend: AgentBackend = {
    attempt: async (request: AgentRequest<unknown>, input: AttemptInput): Promise<AttemptResult> => {
      const abortController = new AbortController();
      const onAbort = () => abortController.abort();
      if (request.signal?.aborted === true) abortController.abort();
      request.signal?.addEventListener("abort", onAbort, { once: true });
      const signals: FailureSignals = { texts: [] };
      let sessionId: string | undefined = input.session === "new" ? undefined : input.session.resume;
      let lastTurn: TurnUsage | undefined;
      let result: ResultMessage | undefined;
      let thrown: unknown;

      await this.recorder.transcript(input.runId, { type: "forge.attempt", attempt: input.attempt, prompt: input.prompt, session: input.session });
      try {
        for await (const message of this.queryFn({ prompt: input.prompt, options: this.sdkOptions(request, input, abortController) })) {
          await this.recorder.transcript(input.runId, message);
          if ("session_id" in message && typeof message.session_id === "string") sessionId = message.session_id;
          if (message.type === "rate_limit_event") {
            signals.limitEvent = { status: message.rate_limit_info.status, resetsAt: message.rate_limit_info.resetsAt };
          } else if (message.type === "assistant") {
            if (message.error !== undefined) signals.assistantError = message.error;
            if (message.parent_tool_use_id === null) lastTurn = message.message.usage;
          } else if (message.type === "result") {
            result = message;
          }
        }
      } catch (error) {
        thrown = error;
      } finally {
        request.signal?.removeEventListener("abort", onAbort);
      }
      if (thrown !== undefined) {
        const error = thrown;
        signals.texts = [...signals.texts, errorText(error)];
        await this.recorder.transcript(input.runId, { type: "forge.error", message: errorText(error) });
      }

      const usage = usageFromResult(result);
      if (result !== undefined && result.subtype === "success" && !result.is_error && thrown === undefined) {
        if (sessionId === undefined) {
          return { ok: false, failure: "agent_error", detail: "the SDK returned no session id", usage };
        }
        return { ok: true, raw: result.structured_output, usage, sessionId, contextUsed: contextUsed(lastTurn, result, request.model) };
      }

      if (result !== undefined) {
        signals.resultSubtype = result.subtype;
        signals.apiErrorStatus = "api_error_status" in result ? result.api_error_status : undefined;
        signals.texts = [...signals.texts, ...("errors" in result ? result.errors : []), ...("result" in result ? [result.result] : [])];
      }
      if (abortController.signal.aborted) {
        return { ok: false, failure: "aborted", detail: "the run was aborted", usage, ...(sessionId === undefined ? {} : { sessionId }) };
      }
      const { failure, resetsAt } = classifyFailure(signals);
      const detail =
        signals.texts.filter((t) => t.length > 0).join("; ").slice(0, 2000) ||
        (result === undefined ? "the SDK ended without a result" : `result ${result.subtype}`);
      return {
        ok: false,
        failure,
        detail,
        usage,
        ...(sessionId === undefined ? {} : { sessionId }),
        ...(resetsAt === undefined ? {} : { resetsAt }),
      };
    },
  };
}
