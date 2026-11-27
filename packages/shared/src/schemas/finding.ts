import { z } from "zod";
import { IdSchema, RequirementIdSchema } from "./common.ts";

export const SeveritySchema = z.enum(["critical", "high", "medium", "low"]);
export type Severity = z.infer<typeof SeveritySchema>;

/** A review or gate finding in findings.json (SPEC ch. 4). */
export const FindingSchema = z.strictObject({
  id: IdSchema,
  severity: SeveritySchema,
  source: z.enum(["gate", "review", "ui_review", "red_team", "path_check", "skeleton_check", "user"]),
  /** Identifier of the mechanism that found it, e.g. "gate.acceptance" or "reviewer" (SPEC ch. 14). */
  mechanism: z.string().min(1),
  requirementIds: z.array(RequirementIdSchema),
  location: z.string().min(1).optional(),
  description: z.string().min(1),
  fingerprint: z.string().min(1),
  status: z.enum(["open", "fixed", "wont_fix", "escalated"]),
});
export type Finding = z.infer<typeof FindingSchema>;
