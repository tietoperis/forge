import { z } from "zod";
import { IdSchema, RequirementIdSchema } from "./common.ts";

export const TASK_STATUSES = [
  "pending",
  "ready",
  "running",
  "blocked",
  "needs_update",
  "verifying",
  "done",
  "failed",
  "escalated",
  "cancelled",
] as const;
export const TaskStatusSchema = z.enum(TASK_STATUSES);
export type TaskStatus = z.infer<typeof TaskStatusSchema>;

/** A task in tasks.json (SPEC ch. 4 and 9). */
export const TaskSchema = z.strictObject({
  id: IdSchema,
  title: z.string().min(1),
  goal: z.string().min(1),
  requirementIds: z.array(RequirementIdSchema),
  dependsOn: z.array(IdSchema),
  allowedPaths: z.array(z.string().min(1)),
  group: z.string().min(1),
  interfacesTouched: z.array(z.string().min(1)),
  acceptance: z.array(z.string().min(1)),
  status: TaskStatusSchema,
  attempts: z.int().nonnegative(),
  planVersion: z.int().positive(),
});
export type Task = z.infer<typeof TaskSchema>;

/** The tasks.json file: the task graph and the plan's shared paths (SPEC ch. 4). */
export const TaskGraphFileSchema = z.strictObject({
  planVersion: z.int().positive(),
  sharedPaths: z.array(z.string().min(1)),
  tasks: z.array(TaskSchema),
});
export type TaskGraphFile = z.infer<typeof TaskGraphFileSchema>;
