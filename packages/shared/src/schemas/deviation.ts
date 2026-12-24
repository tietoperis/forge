import { z } from "zod";
import { IdSchema, RoleIdSchema } from "./common.ts";

export const DeviationKindSchema = z.enum(["minor", "interface", "data_model", "requirement", "test"]);
export type DeviationKind = z.infer<typeof DeviationKindSchema>;

/** An acceptance test the Implementer claims is wrong (SPEC ch. 10). */
export const DisputedTestSchema = z.strictObject({
  file: z.string().min(1),
  name: z.string().min(1),
  claim: z.string().min(1),
});

export const DeviationResolutionSchema = z.strictObject({
  decidedBy: RoleIdSchema,
  verdict: z.enum(["test_fixed", "test_correct", "test_wrong", "code_wrong", "moot"]).optional(),
  reason: z.string().min(1).optional(),
  adr: z.string().min(1).optional(),
  affectedTasks: z.array(IdSchema),
});

/** A deviation from the plan in deviations.json (SPEC ch. 4 and 10). */
export const DeviationSchema = z
  .strictObject({
    id: IdSchema,
    taskId: IdSchema,
    kind: DeviationKindSchema,
    observed: z.string().min(1),
    proposal: z.string().min(1).optional(),
    tests: z.array(DisputedTestSchema).optional(),
    resolution: DeviationResolutionSchema.optional(),
  })
  .refine((d) => d.kind !== "test" || (d.tests !== undefined && d.tests.length > 0), {
    message: 'a deviation of kind "test" must name the disputed tests',
    path: ["tests"],
  });
export type Deviation = z.infer<typeof DeviationSchema>;
