import { z } from "zod";

/**
 * Mechanism flags (SPEC ch. 14). Every mechanism can be switched off for ablation.
 * Safety limits and APPROVE are deliberately not flags.
 */
export const MECHANISM_NAMES = [
  "critic",
  "testFirst",
  "reviewer",
  "skeletonCheck",
  "selfObservation",
  "sessionContinuity",
  "uiReview",
  "dynamicPlan",
] as const;
export type MechanismName = (typeof MECHANISM_NAMES)[number];

export const MechanismsSchema = z.strictObject({
  critic: z.boolean().default(true),
  testFirst: z.boolean().default(true),
  reviewer: z.boolean().default(true),
  skeletonCheck: z.boolean().default(true),
  selfObservation: z.boolean().default(true),
  sessionContinuity: z.boolean().default(true),
  uiReview: z.boolean().default(true),
  dynamicPlan: z.boolean().default(true),
});
export type MechanismFlags = z.infer<typeof MechanismsSchema>;

/** A copy of the flags for recording with run results (SPEC ch. 14). */
export function mechanismFlags(config: { mechanisms: MechanismFlags }): MechanismFlags {
  return { ...config.mechanisms };
}
