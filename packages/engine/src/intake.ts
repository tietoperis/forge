import type { z } from "zod";
import {
  FORGE_VERSION,
  FollowupOutputSchema,
  MODEL_IDS,
  QuestionsOutputSchema,
  SpecAnalystOutputSchema,
  SpecOutputSchema,
  type Answer,
  type ForgeConfig,
  type IntakeFile,
  type ProjectFile,
  type Question,
  type QuestionDraft,
  type Requirement,
  type RoleId,
  type SizeProposal,
  type SpecAnalystOutput,
} from "@forge/shared";
import { loadRolePrompt, type AgentRuntime, type AgentSession, type AgentSuccess, type RolePrompt } from "@forge/runtime";
import type { StateStore, StateWrite } from "@forge/state";
import { chooseProfile, computeBaseline } from "./baseline.ts";
import type { Isolation } from "./isolation.ts";
import { transition, type TransitionEvent } from "./transition.ts";

/** How the user takes part in the intake: the CLI (interactive) or the eval user simulator. */
export interface IntakeIO {
  /** Answers to one round of questions; activeMs is the user's active time (SPEC ch. 3). */
  answer(questions: readonly Question[], round: number): Promise<{ answers: Answer[]; activeMs: number }>;
  /** The user confirms spec.md or asks for changes in free text. */
  confirmSpec(specMd: string, profile: SizeProposal): Promise<{ confirmed: true; activeMs: number } | { confirmed: false; changes: string; activeMs: number }>;
  notify(message: string): void;
}

export type IntakeDeps = {
  store: StateStore;
  runtime: AgentRuntime;
  config: ForgeConfig;
  projectDir: string;
  promptsDir: string;
  io: IntakeIO;
  isolation?: Isolation;
  signal?: AbortSignal;
  now?: () => Date;
};

export type IntakeOutcome =
  | { status: "done"; profile: string }
  | { status: "paused_limit"; resetsAt?: string }
  | { status: "stopped" }
  | { status: "awaiting_user"; reason: "attempts_exhausted" | "budget_exceeded" | "spec_gate" | "spec_revisions" | "isolation"; detail: string };

/** The roles of the intake read, never write (SPEC ch. 6). */
const READ_ONLY_TOOLS = ["Read", "Glob", "Grep"];
const MAX_ROUNDS = 3;
const MAX_REVISIONS = 3;
const MAX_ACTIVE_MS_PER_QUESTION = 10 * 60 * 1000;
const IMPACT_RANK = { architecture: 0, scope: 1, detail: 2 } as const;

/** Thrown by an IntakeIO when the user types /stop at a question or at the spec confirmation. */
export class UserStopRequest extends Error {
  override name = "UserStopRequest";
  constructor() {
    super("stopped by the user");
  }
}

class Stop extends Error {
  readonly outcome: Exclude<IntakeOutcome, { status: "done" }>;
  constructor(outcome: Exclude<IntakeOutcome, { status: "done" }>) {
    super(outcome.status);
    this.outcome = outcome;
  }
}

/**
 * At most `max` questions, ordered by impact; the rest become assumptions with their suggested
 * answers (SPEC ch. 7). The Engine numbers questions across rounds.
 */
export function limitQuestions(drafts: readonly QuestionDraft[], max: number, firstId: number): { questions: Question[]; assumptions: string[] } {
  const ordered = drafts.map((d, i) => ({ d, i })).sort((a, b) => IMPACT_RANK[a.d.impact] - IMPACT_RANK[b.d.impact] || a.i - b.i).map((x) => x.d);
  return {
    questions: ordered.slice(0, max).map((d, i) => ({ id: `Q${firstId + i}`, ...d })),
    assumptions: ordered.slice(max).map((d) => `${d.question} Assumed: ${d.suggestedAnswer}`),
  };
}

/** The SPEC-phase gate (SPEC ch. 5): unique ids and a testable acceptance condition each. */
export function specGateErrors(requirements: readonly Requirement[]): string[] {
  const errors: string[] = [];
  const seen = new Set<string>();
  for (const r of requirements) {
    if (seen.has(r.id)) errors.push(`${r.id} is used more than once`);
    seen.add(r.id);
    if (r.acceptance.length === 0) errors.push(`${r.id} has no acceptance condition`);
  }
  if (requirements.length === 0) errors.push("there are no requirements");
  return errors;
}

function emptyIntake(): IntakeFile {
  return { rounds: [], assumptions: [], deferredQuestions: [], followupsDone: false, specWritten: false, specConfirmed: false, revisions: 0 };
}

const json = (value: unknown) => JSON.stringify(value, null, 2);

/** Starts or restarts the intake with a new prompt (SPEC ch. 7, `/intake`). */
export async function startIntake(deps: IntakeDeps, input: { prompt: string; attachments: readonly { name: string; content: string }[] }): Promise<IntakeOutcome> {
  const { store } = deps;
  const now = deps.now ?? (() => new Date());
  const existing = await store.read("project");
  const phase = existing === undefined ? "INTAKE" : "resumeTo" in existing.state ? existing.state.resumeTo : existing.state.phase;
  if (!["INTAKE", "SPEC", "PLAN", "APPROVE"].includes(phase)) {
    throw new Error(`/intake is not possible after APPROVE (the project is in ${phase}); requirements are locked`);
  }
  const project: ProjectFile = {
    state: { phase: "INTAKE" },
    mode: "greenfield",
    forgeVersion: FORGE_VERSION,
    createdAt: existing?.createdAt ?? now().toISOString(),
    profile: {},
  };
  const writes: StateWrite[] = [
    { text: "prompt", content: input.prompt },
    ...input.attachments.map((a) => ({ attachment: a.name, content: a.content })),
    { doc: "questions", value: emptyIntake() },
    { doc: "project", value: project },
  ];
  await store.commit({ type: "intake.started", payload: { attachments: input.attachments.map((a) => a.name), restart: existing !== undefined } }, writes);
  return continueIntake(deps);
}

/**
 * `/stop` at the prompt (SPEC ch. 5 and 13): the project moves to STOPPED and keeps the phase
 * to resume. Returns the new state, or undefined when there is nothing to stop.
 */
export async function stopProject(store: StateStore, config: ForgeConfig): Promise<ProjectFile["state"] | undefined> {
  const project = await store.read("project");
  if (project === undefined || "resumeTo" in project.state || project.state.phase === "DONE") return undefined;
  const state = transition(project.state, { type: "user.stop" }, { profile: project.profile.chosen ?? "S", mechanisms: config.mechanisms });
  await store.commit({ type: "phase.changed", payload: { from: project.state, to: state, event: "user.stop" } }, [{ doc: "project", value: { ...project, state } }]);
  return state;
}

/** Continues INTAKE and SPEC from the saved step (SPEC ch. 5 and 7, `/resume`). */
export async function continueIntake(deps: IntakeDeps): Promise<IntakeOutcome> {
  const { store, config, io } = deps;
  const prompts = new Map<RoleId, RolePrompt>();
  let project = await store.read("project");
  if (project === undefined) throw new Error("no intake has been started; use /intake");
  const ctx = { profile: project.profile.chosen ?? "S", mechanisms: config.mechanisms } as const;

  const move = async (event: TransitionEvent, extra: StateWrite[] = [], payload: Record<string, unknown> = {}) => {
    const from = project!.state;
    project = { ...project!, state: transition(from, event, ctx) };
    await store.commit({ type: "phase.changed", payload: { from, to: project.state, event: event.type, ...payload } }, [...extra, { doc: "project", value: project }]);
  };

  if ("resumeTo" in project.state) await move({ type: "user.resume" });
  // The budget counts the runs since the latest /intake (SPEC ch. 3).
  const events = await store.events();
  const startedAt = [...events].reverse().find((e) => e.type === "intake.started")?.seq ?? 0;
  let agentRuns = events.filter((e) => e.type === "intake.agent_run" && e.seq > startedAt).length;

  async function run<T>(role: RoleId, step: string, prompt: string, schema: z.ZodType<T>, session: AgentSession): Promise<AgentSuccess<T>> {
    let previous: string | undefined;
    for (let attempt = 1; attempt <= config.build.maxAttempts; attempt++) {
      if (agentRuns >= config.intake.maxAgentRuns) {
        throw new Stop({ status: "awaiting_user", reason: "budget_exceeded", detail: `intake.maxAgentRuns (${config.intake.maxAgentRuns}) reached` });
      }
      let rolePrompt = prompts.get(role);
      if (rolePrompt === undefined) {
        rolePrompt = await loadRolePrompt(role, deps.promptsDir);
        prompts.set(role, rolePrompt);
      }
      const runId = `${role}-${step}-${Date.now().toString(36)}`;
      const isolated = { id: runId, role, writablePaths: [] };
      await deps.isolation?.beforeAttempt(isolated);
      const result = await deps.runtime.run({
        role,
        model: MODEL_IDS[config.models[role]],
        systemPrompt: rolePrompt.text,
        promptVersion: rolePrompt.version,
        prompt: previous === undefined ? prompt : `${prompt}\n\nYour previous attempt failed: ${previous}`,
        cwd: deps.projectDir,
        runId,
        inputs: [],
        session,
        allowedTools: READ_ONLY_TOOLS,
        writablePaths: [],
        outputSchema: schema,
        limits: { maxTurns: config.agents.maxTurns[role] },
        ...(deps.signal === undefined ? {} : { signal: deps.signal }),
      });
      agentRuns += 1;
      const check = deps.isolation === undefined ? ({ ok: true } as const) : await deps.isolation.afterAttempt(isolated);
      await store.commit({ type: "intake.agent_run", payload: { role, step, attempt, ok: result.ok, failure: result.ok ? null : result.failure, usage: result.usage } });
      if (!check.ok && check.fatal === true) throw new Stop({ status: "awaiting_user", reason: "isolation", detail: check.detail });
      if (!result.ok) {
        if (result.failure === "rate_limited") throw new Stop(result.resetsAt === undefined ? { status: "paused_limit" } : { status: "paused_limit", resetsAt: result.resetsAt });
        if (result.failure === "aborted") throw new Stop({ status: "stopped" });
        previous = result.detail;
        if (result.sessionId !== undefined && session !== "new") session = { resume: result.sessionId };
        continue;
      }
      if (!check.ok) {
        previous = check.detail;
        session = { resume: result.sessionId };
        continue;
      }
      return result;
    }
    throw new Stop({ status: "awaiting_user", reason: "attempts_exhausted", detail: `${role} (${step}) failed ${config.build.maxAttempts} times: ${previous ?? ""}` });
  }

  const attention = async (kind: string, questions: number, activeMs: number) => {
    const capped = Math.min(activeMs, Math.max(1, questions) * MAX_ACTIVE_MS_PER_QUESTION);
    await store.commit({ type: "attention.stop", payload: { kind, questions, activeMs: capped } });
  };

  try {
    while (project.state.phase === "INTAKE") {
      let intake = (await store.read("questions")) ?? emptyIntake();
      const save = async (type: string, payload: unknown, extra: StateWrite[] = []) => {
        await store.commit({ type, payload }, [...extra, { doc: "questions", value: intake }]);
      };
      const session: AgentSession = intake.sessionId === undefined ? "new" : { resume: intake.sessionId };
      const attachments = await store.listAttachments();
      const attachmentNote = attachments.length === 0 ? "none" : attachments.map((a) => `.forge/intake/attachments/${a}`).join(", ");
      const nextId = intake.rounds.reduce((n, r) => n + r.questions.length, 0) + 1;
      const last = intake.rounds.at(-1);

      if (intake.rounds.length === 0) {
        const r = await run("prompt-reader", "questions", `Step 1: questions. The user's prompt is .forge/intake/prompt.md. Attachments: ${attachmentNote}. Return your questions, assumptions and size profile.`, QuestionsOutputSchema, session);
        const limited = limitQuestions(r.output.questions, config.attention.maxQuestionsPerStop, nextId);
        intake = {
          ...intake,
          sessionId: r.sessionId,
          rounds: [{ round: 1, questions: limited.questions, answers: limited.questions.length === 0 ? [] : null }],
          assumptions: [...new Set([...r.output.assumptions, ...limited.assumptions])],
          deferredQuestions: limited.assumptions,
          proposedProfile: r.output.sizeProfile,
          followupsDone: limited.questions.length === 0,
        };
        await save("intake.questions", { round: 1, questions: limited.questions.length, convertedToAssumptions: limited.assumptions.length });
      } else if (last !== undefined && last.answers === null) {
        io.notify(`Forge has ${last.questions.length} question(s) (round ${last.round}).`);
        const { answers, activeMs } = await io.answer(last.questions, last.round);
        intake = { ...intake, rounds: intake.rounds.map((r) => (r === last ? { ...r, answers } : r)) };
        await save("intake.answered", { round: last.round, answers: answers.length, sources: answers.map((a) => a.source) });
        await attention("questions", last.questions.length, activeMs);
      } else if (!intake.followupsDone && intake.rounds.length < MAX_ROUNDS) {
        const answered = intake.rounds.flatMap((r) => r.questions.map((q) => ({ id: q.id, question: q.question, answer: r.answers?.find((a) => a.questionId === q.id)?.answer ?? q.suggestedAnswer })));
        const r = await run("prompt-reader", "followup", `Follow-up check (round ${intake.rounds.length + 1} of at most ${MAX_ROUNDS}). The user's answers so far:\n${json(answered)}\nReturn new questions only if an answer raises one with architecture or scope impact; otherwise return an empty list. Return only assumptions you have not recorded before.`, FollowupOutputSchema, session);
        const limited = limitQuestions(r.output.questions, config.attention.maxQuestionsPerStop, nextId);
        const round = intake.rounds.length + 1;
        intake = {
          ...intake,
          sessionId: r.sessionId,
          rounds: limited.questions.length === 0 ? intake.rounds : [...intake.rounds, { round, questions: limited.questions, answers: null }],
          // A follow-up returns only new assumptions.
          assumptions: [...new Set([...intake.assumptions, ...r.output.assumptions, ...limited.assumptions])],
          deferredQuestions: [...intake.deferredQuestions, ...limited.assumptions],
          followupsDone: limited.questions.length === 0,
        };
        await save("intake.followup", { round, questions: limited.questions.length });
      } else if (!intake.specWritten) {
        const answers = intake.rounds.flatMap((r) => r.answers ?? []);
        const r = await run("prompt-reader", "spec", `Step 2: write spec.md. The user's answers (a question without an answer takes your suggested answer):\n${json(answers)}\nAssumptions recorded so far (return the complete, final list in \`assumptions\`; it replaces this one):\n${json(intake.assumptions)}`, SpecOutputSchema, session);
        // The spec step returns the complete, final list of assumptions; it replaces the earlier ones.
        intake = { ...intake, sessionId: r.sessionId, specWritten: true, proposedProfile: r.output.sizeProfile, assumptions: [...new Set([...r.output.assumptions, ...intake.deferredQuestions])] };
        await save("intake.spec_written", { size: r.output.sizeProfile.size }, [{ text: "spec", content: r.output.specMd.endsWith("\n") ? r.output.specMd : `${r.output.specMd}\n` }]);
      } else if (!intake.specConfirmed) {
        const spec = (await store.readText("spec")) ?? "";
        const decision = await io.confirmSpec(spec, intake.proposedProfile ?? { size: "S", rationale: "not given" });
        await attention("spec_confirm", 1, decision.activeMs);
        if (decision.confirmed) {
          intake = { ...intake, specConfirmed: true };
          await save("spec.confirmed", { revisions: intake.revisions });
          continue;
        }
        if (intake.revisions >= MAX_REVISIONS) {
          throw new Stop({ status: "awaiting_user", reason: "spec_revisions", detail: `spec.md was revised ${MAX_REVISIONS} times; edit the prompt and run /intake again` });
        }
        const r = await run("prompt-reader", "revise", `The user asks for changes to spec.md:\n<changes>\n${decision.changes}\n</changes>\nReturn the complete revised spec and the complete, final list of assumptions.`, SpecOutputSchema, session);
        intake = { ...intake, sessionId: r.sessionId, revisions: intake.revisions + 1, proposedProfile: r.output.sizeProfile, assumptions: [...new Set([...r.output.assumptions, ...intake.deferredQuestions])] };
        await save("intake.spec_revised", { revision: intake.revisions }, [{ text: "spec", content: r.output.specMd.endsWith("\n") ? r.output.specMd : `${r.output.specMd}\n` }]);
      } else {
        await move({ type: "intake.confirmed" }, [], {});
        project = { ...project, profile: { ...project.profile, ...(intake.proposedProfile === undefined ? {} : { proposed: intake.proposedProfile }) } };
        await store.commit({ type: "profile.proposed", payload: intake.proposedProfile ?? null }, [{ doc: "project", value: project }]);
      }
    }

    if (project.state.phase === "SPEC") {
      let output: SpecAnalystOutput | undefined;
      let errors: string[] = [];
      for (let gateAttempt = 1; gateAttempt <= 2 && output === undefined; gateAttempt++) {
        const r = await run(
          "spec-analyst",
          "requirements",
          `Write the requirements, criteria and scope for the confirmed spec .forge/spec.md (the prompt is .forge/intake/prompt.md; attachments are in .forge/intake/attachments/; intake answers and assumptions are in .forge/intake/questions.json).${errors.length === 0 ? "" : `\nYour previous result failed the SPEC gate: ${errors.join("; ")}`}`,
          SpecAnalystOutputSchema,
          "new",
        );
        errors = specGateErrors(r.output.requirements);
        await store.commit({ type: errors.length === 0 ? "spec.gate_passed" : "spec.gate_failed", payload: { errors } });
        if (errors.length === 0) output = r.output;
      }
      if (output === undefined) throw new Stop({ status: "awaiting_user", reason: "spec_gate", detail: errors.join("; ") });

      const must = output.requirements.filter((r) => r.priority === "must").length;
      const { rationale: _rationale, ...scope } = output.scope;
      const baseline = computeBaseline({ mustRequirements: must, ...scope }, config.orchestration.baseline);
      const proposed = project.profile.proposed?.size ?? baseline.profile;
      const chosen = chooseProfile(proposed, baseline.profile);
      project = { ...project, profile: { ...project.profile, baseline, chosen: chosen.profile, chosenReason: chosen.reason } };
      await store.commit({ type: "baseline.computed", payload: { features: { mustRequirements: must, ...scope }, ...baseline, chosen } }, [
        { doc: "requirements", value: output.requirements },
        { doc: "criteria", value: output.criteria },
        { doc: "project", value: project },
      ]);
      await move({ type: "spec.done" });
      io.notify(`SPEC done: ${output.requirements.length} requirements (${must} must). Profile ${chosen.profile} (baseline ${baseline.profile}). Next: /plan (v0.1 M7).`);
    }
    return { status: "done", profile: project.profile.chosen ?? "S" };
  } catch (error) {
    const stop = error instanceof UserStopRequest ? new Stop({ status: "stopped" }) : error;
    if (!(stop instanceof Stop)) throw error;
    const { outcome } = stop;
    const event: TransitionEvent =
      outcome.status === "paused_limit" ? { type: "limit.hit" } : outcome.status === "stopped" ? { type: "user.stop" } : { type: "escalated" };
    await move(event, [], { outcome });
    return outcome;
  }
}
