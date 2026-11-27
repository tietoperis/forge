import { z } from "zod";
import { RoleIdSchema } from "./common.ts";

/** .forge/sessions.json: the Implementer session of each task group (SPEC ch. 4 and 9). */
export const SessionsFileSchema = z.record(
  z.string().min(1),
  z.strictObject({
    sessionId: z.string().min(1),
    role: RoleIdSchema,
    updatedAt: z.iso.datetime({ offset: true }),
  }),
);
export type SessionsFile = z.infer<typeof SessionsFileSchema>;
