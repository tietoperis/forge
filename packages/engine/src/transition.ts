import type { MechanismFlags, Profile, WorkPlan } from "@forge/shared";
import { PROFILES } from "@forge/shared";

/** Main-path phases of SPEC ch. 5. */
export const PHASES = ["INTAKE", "SPEC", "PLAN", "APPROVE", "SKELETON", "BUILD", "VERIFY", "REVIEW", "IMPROVE", "DONE"] as const;
export type Phase = (typeof PHASES)[number];

/** Special states reachable from any phase (SPEC ch. 5). */
export const SPECIAL_STATES = ["PAUSED", "PAUSED_LIMIT", "AWAITING_USER", "STOPPED"] as const;
export type SpecialState = (typeof SPECIAL_STATES)[number];

export type ProjectState =
  | { phase: Phase }
  | { phase: SpecialState; resumeTo: Phase };

export type TransitionEvent =
  | { type: "intake.confirmed" }
  | { type: "spec.done" }
  | { type: "plan.done" }
  | { type: "user.approved" }
  | { type: "user.changes_requested" }
  | { type: "skeleton.built" }
  | { type: "user.continue" }
  | { type: "build.done" }
  | { type: "verify.passed" }
  /** roundsLeft: IMPROVE rounds remain (build.maxImproveRounds). */
  | { type: "verify.failed"; roundsLeft: boolean }
  /** blocking: open critical or high findings. */
  | { type: "review.done"; blocking: boolean; roundsLeft: boolean }
  | { type: "improve.done" }
  | { type: "user.pause" }
  | { type: "limit.hit" }
  | { type: "escalated" }
  | { type: "user.stop" }
  | { type: "user.resume" }
  | { type: "limit.reset" };

export type TransitionContext = { profile: Profile; mechanisms: MechanismFlags };

export class TransitionError extends Error {
  override name = "TransitionError";
}

function isSpecial(state: ProjectState): state is { phase: SpecialState; resumeTo: Phase } {
  return (SPECIAL_STATES as readonly string[]).includes(state.phase);
}

function illegal(state: ProjectState, event: TransitionEvent): never {
  throw new TransitionError(`event ${event.type} is not allowed in ${state.phase}`);
}

/** After VERIFY or a finished review: REVIEW when the reviewer is on, else DONE. */
function toReviewOrDone(ctx: TransitionContext): Phase {
  return ctx.mechanisms.reviewer ? "REVIEW" : "DONE";
}

/**
 * The project state machine (SPEC ch. 5) as a pure function. The size profile and the mechanism
 * flags decide which phases are skipped. APPROVE cannot be skipped.
 */
export function transition(state: ProjectState, event: TransitionEvent, ctx: TransitionContext): ProjectState {
  if (isSpecial(state)) {
    switch (event.type) {
      case "user.resume":
        return { phase: state.resumeTo };
      case "limit.reset":
        if (state.phase === "PAUSED_LIMIT") return { phase: state.resumeTo };
        return illegal(state, event);
      case "user.stop":
        return { phase: "STOPPED", resumeTo: state.resumeTo };
      case "limit.hit":
        return { phase: "PAUSED_LIMIT", resumeTo: state.resumeTo };
      default:
        return illegal(state, event);
    }
  }
  const phase = state.phase;
  if (phase !== "DONE") {
    switch (event.type) {
      case "user.pause":
        return { phase: "PAUSED", resumeTo: phase };
      case "limit.hit":
        return { phase: "PAUSED_LIMIT", resumeTo: phase };
      case "escalated":
        return { phase: "AWAITING_USER", resumeTo: phase };
      case "user.stop":
        return { phase: "STOPPED", resumeTo: phase };
      default:
        break;
    }
  }
  switch (`${phase}:${event.type}`) {
    case "INTAKE:intake.confirmed":
      return { phase: "SPEC" };
    case "SPEC:spec.done":
      return { phase: "PLAN" };
    case "PLAN:plan.done":
      return { phase: "APPROVE" };
    case "APPROVE:user.approved":
      return { phase: PROFILES[ctx.profile].skeleton ? "SKELETON" : "BUILD" };
    case "APPROVE:user.changes_requested":
    case "SKELETON:user.changes_requested":
      return { phase: "PLAN" };
    case "SKELETON:skeleton.built":
      // The skeleton check stops for the user unless it is switched off.
      return { phase: ctx.mechanisms.skeletonCheck ? "SKELETON" : "BUILD" };
    case "SKELETON:user.continue":
      return { phase: "BUILD" };
    case "BUILD:build.done":
      return { phase: "VERIFY" };
    case "VERIFY:verify.passed":
      return { phase: toReviewOrDone(ctx) };
    case "VERIFY:verify.failed":
      return { phase: (event as { roundsLeft: boolean }).roundsLeft ? "IMPROVE" : toReviewOrDone(ctx) };
    case "REVIEW:review.done": {
      const { blocking, roundsLeft } = event as { blocking: boolean; roundsLeft: boolean };
      return { phase: blocking && roundsLeft ? "IMPROVE" : "DONE" };
    }
    case "IMPROVE:improve.done":
      return { phase: "VERIFY" };
    default:
      return illegal(state, event);
  }
}

const UNFINISHED = new Set(["pending", "ready", "running", "merging", "needs_update", "failed"]);

/**
 * The phase after APPROVE, derived from the work graph (SPEC ch. 5): the earliest stage that
 * still has unfinished work.
 */
export function phaseOf(plan: WorkPlan): Phase {
  const open = (kinds: readonly string[]) => plan.items.some((i) => kinds.includes(i.kind) && UNFINISHED.has(i.status));
  if (open(["conventions", "skeleton"])) return "SKELETON";
  if (open(["tests", "implement", "spike"])) return "BUILD";
  if (open(["final_verify"])) return "VERIFY";
  if (open(["review", "ui_review"])) return "REVIEW";
  return "DONE";
}
