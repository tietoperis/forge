import { z } from "zod";

/** One line of the append-only event log .forge/log/events.jsonl (SPEC ch. 4). */
export const ForgeEventSchema = z.strictObject({
  seq: z.int().nonnegative(),
  ts: z.iso.datetime({ offset: true }),
  /** Dotted event type, e.g. "task.started" or "gate.failed". */
  type: z.string().regex(/^[a-z_]+(\.[a-z_]+)+$/, { message: 'expected a dotted type such as "task.started"' }),
  payload: z.unknown(),
});
export type ForgeEvent = z.infer<typeof ForgeEventSchema>;
