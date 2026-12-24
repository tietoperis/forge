import { z } from "zod";

/** What the deterministic baseline is computed from (SPEC ch. 9). */
export const BaselineFeaturesSchema = z.strictObject({
  mustRequirements: z.int().nonnegative(),
  components: z.int().nonnegative(),
  /** An HTTP or other network API (a CLI's commands are not one). */
  networkApi: z.boolean(),
  ui: z.boolean(),
  /** The application stores data between runs; reading input files is not persistent state. */
  persistentState: z.boolean(),
  externalIntegrations: z.int().nonnegative(),
});
export type BaselineFeatures = z.infer<typeof BaselineFeaturesSchema>;
