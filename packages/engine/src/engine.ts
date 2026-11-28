import {
  type ForgeConfig,
  type Profile,
  type SessionsFile,
  type Task,
  type WorkItem,
  type WorkPlan,
  PROFILES,
} from "@forge/shared";
import type { AgentFailure, AgentRequest, AgentResult, AgentRuntime, AgentSession } from "@forge/runtime";
import type { StateStore } from "@forge/state";
import { validateGraph } from "./graph.ts";
import type { Isolation } from "./isolation.ts";
import { effectiveConcurrency, graphStatus, schedule, VERSION_MAX_CONCURRENCY } from "./schedule.ts";

export type AttemptContext = {
  session: AgentSession;
  attempt: number;
  /** Why the previous attempt of this item failed. */
  previous?: { failure: string; detail: string };
};

/** Result of the checks after an agent run: diff check (M5) and gates (M7). */
export type ItemCheck = { ok: true } | { ok: false; failure: string; detail: string };

export type RunPlanDeps = {
  store: StateStore;
  runtime: AgentRuntime;
  config: ForgeConfig;
  profile: Profile;
  /** Builds the agent request of a work item (role prompts come in M6–M7). */
  requestFor: (item: WorkItem, ctx: AttemptContext) => AgentRequest<unknown> | Promise<AgentRequest<unknown>>;
  /** Runs after each successful agent run; a failed check counts as a failed attempt. */
  afterItem?: (item: WorkItem, result: AgentResult<unknown> & { ok: true }) => Promise<ItemCheck>;
  /** Permissions, checkpoint, diff check and log integrity around each agent run (SPEC ch. 12). */
  isolation?: Isolation;
  /** Runs work items without a role (final_verify) through the gates. */
  runEngineItem?: (item: WorkItem) => Promise<ItemCheck>;
  now?: () => Date;
  versionMaxConcurrency?: number;
};

export type RunOutcome =
  | { status: "done" }
  | { status: "paused_limit"; itemId: string; resetsAt?: string }
  | { status: "awaiting_user"; reason: "attempts_exhausted" | "aborted" | "stuck" | "isolation"; itemId?: string; detail: string }
  | { status: "budget_exceeded"; agentRuns: number; cap: number };

function withStatus(plan: WorkPlan, id: string, status: WorkItem["status"]): WorkPlan {
  return { ...plan, items: plan.items.map((item) => (item.id === id ? { ...item, status } : item)) };
}

/** Build agent-run cap: min(ceiling, base + perTask × tasks) (SPEC ch. 3). */
export function agentRunCap(config: ForgeConfig, taskCount: number): number {
  const { base, perTask, ceiling } = config.build.agentRuns;
  return Math.min(ceiling, base + perTask * taskCount);
}

const ATTEMPT_EVENT = "workitem.attempt_finished";

/**
 * Runs the stored work plan one item at a time (concurrency 1, SPEC ch. 9 and 18). Every state
 * change is an event first, then a write of workplan.json and sessions.json. Stops on a limit
 * (PAUSED_LIMIT), on exhausted attempts and on the agent-run cap; the caller moves the project
 * state accordingly.
 */
export async function runPlan(deps: RunPlanDeps): Promise<RunOutcome> {
  const { store, runtime, config } = deps;
  const now = deps.now ?? (() => new Date());
  let plan = await store.read("workplan");
  if (plan === undefined) throw new Error("runPlan: .forge/workplan.json does not exist");
  const taskFile = await store.read("tasks");
  const tasks: Task[] = taskFile?.tasks ?? [];
  const sharedPaths = taskFile?.sharedPaths ?? [];
  let sessions: SessionsFile = (await store.read("sessions")) ?? {};
  validateGraph(plan);

  const cap = agentRunCap(config, tasks.length);
  let agentRuns = (await store.events()).filter((e) => e.type === ATTEMPT_EVENT).length;
  const concurrency = effectiveConcurrency({
    plan: plan.maxConcurrency,
    profile: PROFILES[deps.profile].maxConcurrency,
    config: config.orchestration.maxConcurrency,
    version: deps.versionMaxConcurrency ?? VERSION_MAX_CONCURRENCY,
  });

  // A run interrupted mid-item starts that item again; agent runs are idempotent (SPEC ch. 3).
  for (const item of plan.items.filter((i) => i.status === "running" || i.status === "ready")) {
    plan = withStatus(plan, item.id, "pending");
    await store.commit({ type: "workitem.requeued", payload: { itemId: item.id } }, [{ doc: "workplan", value: plan }]);
  }
  await store.commit({ type: "engine.run_started", payload: { concurrency, agentRunCap: cap, agentRuns } });

  const setStatus = async (item: WorkItem, status: WorkItem["status"], type: string, payload: Record<string, unknown> = {}) => {
    plan = withStatus(plan!, item.id, status);
    await store.commit({ type, payload: { itemId: item.id, ...payload } }, [{ doc: "workplan", value: plan }]);
  };

  for (;;) {
    const state = graphStatus(plan);
    if (state.status === "done") {
      await store.commit({ type: "engine.plan_done", payload: { agentRuns } });
      return { status: "done" };
    }
    const [item] = schedule(plan, [], { maxConcurrency: concurrency, sharedPaths, tasks });
    if (state.status === "stuck" || item === undefined) {
      const detail = state.status === "stuck" ? `failed: ${state.failed.join(", ")}; blocked: ${state.blocked.join(", ")}` : "no runnable work item";
      await store.commit({ type: "engine.stuck", payload: { detail } });
      return { status: "awaiting_user", reason: "stuck", detail };
    }

    if (item.role === undefined) {
      await setStatus(item, "running", "workitem.started", { kind: item.kind });
      const check = deps.runEngineItem === undefined ? ({ ok: true } as const) : await deps.runEngineItem(item);
      if (check.ok) {
        await setStatus(item, "done", "workitem.done");
        continue;
      }
      await setStatus(item, "failed", "workitem.failed", { failure: check.failure, detail: check.detail });
      return { status: "awaiting_user", reason: "attempts_exhausted", itemId: item.id, detail: check.detail };
    }

    const group = item.session === "new" || !config.mechanisms.sessionContinuity ? undefined : item.session.group;
    const known = group === undefined ? undefined : sessions[group]?.sessionId;
    let session: AgentSession = known === undefined ? "new" : { resume: known };
    let previous: AttemptContext["previous"];
    await setStatus(item, "running", "workitem.started", { kind: item.kind, role: item.role, session: session === "new" ? "new" : "resume" });

    let finished = false;
    for (let attempt = 1; attempt <= config.build.maxAttempts; attempt++) {
      if (agentRuns >= cap) {
        await setStatus(item, "pending", "budget.exceeded", { agentRuns, cap });
        return { status: "budget_exceeded", agentRuns, cap };
      }
      const ctx: AttemptContext = previous === undefined ? { session, attempt } : { session, attempt, previous };
      const request = await deps.requestFor(item, ctx);
      await deps.isolation?.beforeAttempt(item);
      const result = await runtime.run(request);
      agentRuns += 1;
      // The isolation checks run after every agent run, failed ones included (SPEC ch. 12).
      const isolated = deps.isolation === undefined ? ({ ok: true } as const) : await deps.isolation.afterAttempt(item);
      await store.commit({
        type: ATTEMPT_EVENT,
        payload: { itemId: item.id, attempt, ok: result.ok, failure: result.ok ? null : result.failure, sessionId: result.sessionId ?? null, usage: result.usage },
      });

      if (!isolated.ok && isolated.fatal === true) {
        await setStatus(item, "failed", "workitem.failed", { failure: isolated.failure, detail: isolated.detail });
        return { status: "awaiting_user", reason: "isolation", itemId: item.id, detail: isolated.detail };
      }

      if (!result.ok) {
        const failure: AgentFailure = result;
        if (failure.failure === "rate_limited") {
          await setStatus(item, "pending", "engine.limit_hit", { resetsAt: failure.resetsAt ?? null });
          return failure.resetsAt === undefined
            ? { status: "paused_limit", itemId: item.id }
            : { status: "paused_limit", itemId: item.id, resetsAt: failure.resetsAt };
        }
        if (failure.failure === "aborted") {
          await setStatus(item, "pending", "workitem.aborted");
          return { status: "awaiting_user", reason: "aborted", itemId: item.id, detail: failure.detail };
        }
        previous = isolated.ok ? { failure: failure.failure, detail: failure.detail } : { failure: isolated.failure, detail: isolated.detail };
      } else if (!isolated.ok) {
        // A path violation fails the attempt; the tree is already restored to the checkpoint.
        previous = { failure: isolated.failure, detail: isolated.detail };
      } else {
        if (group !== undefined) {
          sessions = { ...sessions, [group]: { sessionId: result.sessionId, role: item.role, updatedAt: now().toISOString() } };
          await store.commit({ type: "session.saved", payload: { group, sessionId: result.sessionId } }, [{ doc: "sessions", value: sessions }]);
        }
        const check = deps.afterItem === undefined ? ({ ok: true } as const) : await deps.afterItem(item, result);
        if (check.ok) {
          await setStatus(item, "done", "workitem.done", { attempts: attempt });
          finished = true;
          break;
        }
        previous = { failure: check.failure, detail: check.detail };
      }
      // The Implementer fixes on top of its previous attempt in the same session (SPEC ch. 9).
      const sessionId = result.sessionId;
      session = group !== undefined && sessionId !== undefined ? { resume: sessionId } : "new";
    }
    if (!finished) {
      await setStatus(item, "failed", "workitem.failed", { attempts: config.build.maxAttempts, ...previous });
      return { status: "awaiting_user", reason: "attempts_exhausted", itemId: item.id, detail: previous?.detail ?? "attempts exhausted" };
    }
  }
}
