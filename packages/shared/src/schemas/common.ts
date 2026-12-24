import { z } from "zod";

/** Role catalog identifiers (SPEC ch. 4 and 6). Same names as the files in prompts/roles/; "answerer" is the eval-only user simulator (prompts/eval/). */
export const ROLE_IDS = [
  "pm",
  "prompt-reader",
  "spec-analyst",
  "architect",
  "proposer-conventional",
  "proposer-unconventional",
  "critic",
  "judge",
  "spike-runner",
  "test-author",
  "implementer",
  "reviewer",
  "ui-reviewer",
  "explorer",
  "answerer",
] as const;
export const RoleIdSchema = z.enum(ROLE_IDS);
export type RoleId = z.infer<typeof RoleIdSchema>;

/** Size profiles (SPEC ch. 5). Ordered from lightest to heaviest. */
export const PROFILE_IDS = ["S", "M", "L"] as const;
export const ProfileSchema = z.enum(PROFILE_IDS);
export type Profile = z.infer<typeof ProfileSchema>;

/** Model aliases used in configuration (SPEC ch. 6). */
export const MODEL_ALIASES = ["opus", "sonnet", "haiku"] as const;
export const ModelAliasSchema = z.enum(MODEL_ALIASES);
export type ModelAlias = z.infer<typeof ModelAliasSchema>;

/** Failure classes (SPEC ch. 10). */
export const FAILURE_KINDS = [
  "code_error",
  "flaky_test",
  "environment",
  "invalid_output",
  "path_violation",
  "rate_limited",
  "plan_defect",
  "stuck",
] as const;
export const FailureKindSchema = z.enum(FAILURE_KINDS);
export type FailureKind = z.infer<typeof FailureKindSchema>;

/** A reference to an artifact, relative to the project root (SPEC ch. 4). */
export const ArtifactRefSchema = z.strictObject({
  path: z.string().min(1),
  kind: z.string().min(1).optional(),
});
export type ArtifactRef = z.infer<typeof ArtifactRefSchema>;

export const IdSchema = z.string().min(1);

const REQUIREMENT_ID = /^REQ-[1-9]\d*$/;
/** Requirement id `REQ-<n>`, n a positive integer without leading zeros. */
export const RequirementIdSchema = z
  .templateLiteral(["REQ-", z.int()])
  .refine((id) => REQUIREMENT_ID.test(id), { message: "expected REQ-<positive integer>" });
export type RequirementId = z.infer<typeof RequirementIdSchema>;
