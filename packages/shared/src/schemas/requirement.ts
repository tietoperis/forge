import { z } from "zod";
import { RequirementIdSchema } from "./common.ts";

/** A numbered requirement in requirements.yaml (SPEC ch. 4). */
export const RequirementSchema = z.strictObject({
  id: RequirementIdSchema,
  text: z.string().min(1),
  kind: z.enum(["functional", "non_functional", "constraint"]),
  priority: z.enum(["must", "should", "could"]),
  acceptance: z.array(z.string().min(1)),
  source: z.enum(["prompt", "answer", "assumption"]),
});
export type Requirement = z.infer<typeof RequirementSchema>;
