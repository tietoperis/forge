import { UsageSchema, type ForgeConfig, type Usage } from "@forge/shared";
import type { StateStore } from "@forge/state";

function stateText(state: { phase: string; resumeTo?: string }): string {
  return "resumeTo" in state && state.resumeTo !== undefined ? `${state.phase} (resumes ${state.resumeTo})` : state.phase;
}

/** `/status` (SPEC ch. 13): phase, profile, intake and requirements, latest events. */
export async function statusText(store: StateStore): Promise<string> {
  const project = await store.read("project");
  if (project === undefined) return "No intake yet. Start with /intake [prompt.md].";
  const intake = await store.read("questions");
  const requirements = await store.read("requirements");
  const events = await store.events();
  const p = project.profile;
  const asked = intake?.rounds.reduce((n, r) => n + r.questions.length, 0) ?? 0;
  return [
    `phase: ${stateText(project.state)}`,
    `profile: ${p.chosen ?? "-"}${p.baseline === undefined ? "" : ` (baseline ${p.baseline.profile}: ${p.baseline.reasons.join(", ")})`}${p.proposed === undefined ? "" : `, proposed ${p.proposed.size}`}`,
    `intake: ${intake?.rounds.length ?? 0} round(s), ${asked} question(s), ${intake?.assumptions.length ?? 0} assumption(s), spec ${intake?.specConfirmed ? "confirmed" : intake?.specWritten ? "written" : "not written"}`,
    `requirements: ${requirements === undefined ? "-" : `${requirements.length} (${requirements.filter((r) => r.priority === "must").length} must)`}`,
    `latest events: ${events.slice(-5).map((e) => e.type).join(", ")}`,
  ].join("\n");
}

const minutes = (ms: number) => `${(ms / 60000).toFixed(1)} min`;

/** `/budget` (SPEC ch. 3 and 13): use per role, limits, authentication, the user's attention. */
export async function budgetText(store: StateStore, config: ForgeConfig, env: NodeJS.ProcessEnv = process.env): Promise<string> {
  const events = await store.events();
  const byRole = new Map<string, { runs: number; usage: Usage[] }>();
  for (const e of events.filter((x) => x.type === "agent.finished")) {
    const payload = e.payload as { role: string; usage: unknown };
    const usage = UsageSchema.safeParse(payload.usage);
    const entry = byRole.get(payload.role) ?? { runs: 0, usage: [] };
    entry.runs += 1;
    if (usage.success) entry.usage.push(usage.data);
    byRole.set(payload.role, entry);
  }
  const lines = [`auth: ${config.auth.mode} (OAuth token ${env.CLAUDE_CODE_OAUTH_TOKEN ? "present" : "missing"})`];
  let total = 0;
  for (const [role, { runs, usage }] of [...byRole].sort()) {
    const sum = (k: "inputTokens" | "outputTokens" | "cacheReadInputTokens" | "cacheCreationInputTokens") => usage.reduce((n, u) => n + u[k], 0);
    const cost = usage.reduce((n, u) => n + u.costUsd, 0);
    total += cost;
    lines.push(`${role}: ${runs} run(s), ${sum("inputTokens") + sum("cacheReadInputTokens") + sum("cacheCreationInputTokens")} input / ${sum("outputTokens")} output tokens, ~$${cost.toFixed(4)}`);
  }
  const started = [...events].reverse().find((e) => e.type === "intake.started")?.seq ?? 0;
  const intakeRuns = events.filter((e) => e.type === "intake.agent_run" && e.seq > started).length;
  lines.push(`intake agent runs: ${intakeRuns} / ${config.intake.maxAgentRuns}`);
  lines.push(`estimated cost: ~$${total.toFixed(4)} (subscription: counts against usage limits, not billed)`);
  const limit = [...events].reverse().find((e) => e.type === "phase.changed" && (e.payload as { to?: { phase?: string } }).to?.phase === "PAUSED_LIMIT");
  lines.push(`usage limit: ${limit === undefined ? "not hit" : `hit at ${limit.ts}`}`);
  const stops = events.filter((e) => e.type === "attention.stop").map((e) => e.payload as { questions: number; activeMs: number });
  lines.push(`your attention: ${stops.length} stop(s), ${stops.reduce((n, s) => n + s.questions, 0)} question(s), ${minutes(stops.reduce((n, s) => n + s.activeMs, 0))} active`);
  return lines.join("\n");
}
