import { PROFILE_IDS, type Profile } from "./schemas/common.ts";
import type { WorkItemKind } from "./schemas/workplan.ts";

export type ProfileDefinition = {
  /** Work item kinds the plan must contain (the floor, SPEC ch. 9). */
  requiredKinds: readonly WorkItemKind[];
  /** Ceiling for concurrently running work items. */
  maxConcurrency: number;
  /** SKELETON phase and the user's skeleton check (SPEC ch. 5). */
  skeleton: boolean;
  spikesAllowed: boolean;
};

const S_KINDS = ["plan", "tests", "implement", "final_verify", "review"] as const satisfies readonly WorkItemKind[];
const M_KINDS = [...S_KINDS, "critique", "conventions", "skeleton"] as const satisfies readonly WorkItemKind[];
const L_KINDS = [...M_KINDS, "ui_review"] as const satisfies readonly WorkItemKind[];

/** Deterministic floors and ceilings per size profile (SPEC ch. 5 and 9). */
export const PROFILES: Readonly<Record<Profile, ProfileDefinition>> = {
  S: { requiredKinds: S_KINDS, maxConcurrency: 2, skeleton: false, spikesAllowed: false },
  M: { requiredKinds: M_KINDS, maxConcurrency: 3, skeleton: true, spikesAllowed: false },
  L: { requiredKinds: L_KINDS, maxConcurrency: 4, skeleton: true, spikesAllowed: true },
};

/** Number of steps between two profiles; the PM may choose at most one step from the baseline. */
export function profileSteps(a: Profile, b: Profile): number {
  return Math.abs(PROFILE_IDS.indexOf(a) - PROFILE_IDS.indexOf(b));
}
