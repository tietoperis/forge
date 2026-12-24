import { z } from "zod";
import { ProfileSchema } from "./common.ts";

/** Main-path phases of SPEC ch. 5. */
export const PHASES = ["INTAKE", "SPEC", "PLAN", "APPROVE", "SKELETON", "BUILD", "VERIFY", "REVIEW", "IMPROVE", "DONE"] as const;
export const PhaseSchema = z.enum(PHASES);
export type Phase = z.infer<typeof PhaseSchema>;

/** Special states reachable from any phase (SPEC ch. 5). */
export const SPECIAL_STATES = ["PAUSED", "PAUSED_LIMIT", "AWAITING_USER", "STOPPED"] as const;
export const SpecialStateSchema = z.enum(SPECIAL_STATES);
export type SpecialState = z.infer<typeof SpecialStateSchema>;

export const ProjectStateSchema = z.union([
  z.strictObject({ phase: PhaseSchema }),
  z.strictObject({ phase: SpecialStateSchema, resumeTo: PhaseSchema }),
]);
export type ProjectState = z.infer<typeof ProjectStateSchema>;

export const SizeProposalSchema = z.strictObject({ size: ProfileSchema, rationale: z.string().min(1) });
export type SizeProposal = z.infer<typeof SizeProposalSchema>;

/** .forge/project.json: the project state and the size profile choice (SPEC ch. 4, 5 and 7). */
export const ProjectFileSchema = z.strictObject({
  state: ProjectStateSchema,
  mode: z.literal("greenfield"),
  forgeVersion: z.string().min(1),
  createdAt: z.iso.datetime({ offset: true }),
  profile: z.strictObject({
    /** Prompt Reader's proposal (INTAKE). */
    proposed: SizeProposalSchema.optional(),
    /** The Engine's deterministic baseline (after SPEC). */
    baseline: z.strictObject({ profile: ProfileSchema, reasons: z.array(z.string()) }).optional(),
    chosen: ProfileSchema.optional(),
    chosenReason: z.string().optional(),
  }),
});
export type ProjectFile = z.infer<typeof ProjectFileSchema>;
