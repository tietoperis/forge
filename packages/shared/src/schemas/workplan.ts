import { z } from "zod";
import { ArtifactRefSchema, IdSchema, ProfileSchema, RoleIdSchema } from "./common.ts";
import { ROLES } from "../roles.ts";

export const WORK_ITEM_KINDS = [
  "plan",
  "critique",
  "conventions",
  "skeleton",
  "tests",
  "implement",
  "review",
  "ui_review",
  "spike",
  "final_verify",
] as const;
export const WorkItemKindSchema = z.enum(WORK_ITEM_KINDS);
export type WorkItemKind = z.infer<typeof WorkItemKindSchema>;

export const WORK_ITEM_STATUSES = [
  "pending",
  "ready",
  "running",
  "merging",
  "needs_update",
  "done",
  "failed",
  "cancelled",
] as const;
export const WorkItemStatusSchema = z.enum(WORK_ITEM_STATUSES);
export type WorkItemStatus = z.infer<typeof WorkItemStatusSchema>;

export const WorkItemSessionSchema = z.union([
  z.literal("new"),
  z.strictObject({ group: z.string().min(1) }),
]);
export type WorkItemSession = z.infer<typeof WorkItemSessionSchema>;

/**
 * A node of the work graph (SPEC ch. 9). Only invariants that hold for a single item
 * are checked here; graph-level validation (cycles, floors, ceilings) belongs to the Engine.
 */
export const WorkItemSchema = z
  .strictObject({
    id: IdSchema,
    kind: WorkItemKindSchema,
    role: RoleIdSchema,
    dependsOn: z.array(IdSchema),
    taskIds: z.array(IdSchema),
    inputs: z.array(ArtifactRefSchema),
    /** Empty = read-only. */
    writablePaths: z.array(z.string().min(1)),
    session: WorkItemSessionSchema,
    status: WorkItemStatusSchema,
  })
  .refine((item) => !ROLES[item.role].freshContext || item.session === "new", {
    message: 'checking roles always start with a fresh context (session "new")',
    path: ["session"],
  });
export type WorkItem = z.infer<typeof WorkItemSchema>;

/** The work plan in workplan.json (SPEC ch. 9). */
export const WorkPlanSchema = z.strictObject({
  version: z.int().positive(),
  baselineProfile: ProfileSchema,
  profile: ProfileSchema,
  rationale: z.string().min(1),
  maxConcurrency: z.int().positive(),
  items: z.array(WorkItemSchema),
});
export type WorkPlan = z.infer<typeof WorkPlanSchema>;
