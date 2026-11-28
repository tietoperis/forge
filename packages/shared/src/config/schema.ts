import { z } from "zod";
import { ModelAliasSchema, ROLE_IDS, type RoleId } from "../schemas/common.ts";
import { ROLES } from "../roles.ts";
import { MechanismsSchema } from "./mechanisms.ts";

const modelShape = Object.fromEntries(
  ROLE_IDS.map((role) => [role, ModelAliasSchema.default(ROLES[role].defaultModel)]),
) as Record<RoleId, z.ZodDefault<typeof ModelAliasSchema>>;

const positiveInt = z.int().positive();

/** Default turn limits per role (from 0.0.1-thin, K4); roles not listed get 30. */
const DEFAULT_MAX_TURNS: Partial<Record<RoleId, number>> = {
  "prompt-reader": 30,
  architect: 40,
  critic: 30,
  "test-author": 60,
  implementer: 120,
  reviewer: 50,
  answerer: 5,
};
const maxTurnsShape = Object.fromEntries(
  ROLE_IDS.map((role) => [role, positiveInt.default(DEFAULT_MAX_TURNS[role] ?? 30)]),
) as Record<RoleId, z.ZodDefault<typeof positiveInt>>;

/**
 * forge.config.yaml and .forge/config.yaml (SPEC ch. 3, 6, 9 and 14). Every key has a default,
 * so a file only names what it overrides. Unknown keys are errors: a mistyped mechanism flag
 * must not silently invalidate an ablation run.
 */
export const ForgeConfigSchema = z.strictObject({
  auth: z
    .strictObject({
      mode: z.enum(["subscription", "api_key"]).default("subscription"),
    })
    .prefault({}),
  models: z.strictObject(modelShape).prefault({}),
  agents: z
    .strictObject({
      /** AgentRequest.limits.maxTurns per role (SPEC ch. 2). */
      maxTurns: z.strictObject(maxTurnsShape).prefault({}),
    })
    .prefault({}),
  mechanisms: MechanismsSchema.prefault({}),
  orchestration: z
    .strictObject({
      /** Lowers the profile's concurrency ceiling; unset = the profile's ceiling. */
      maxConcurrency: positiveInt.optional(),
      /** Thresholds of the deterministic baseline (SPEC ch. 9). */
      baseline: z
        .strictObject({
          mustRequirements: z
            .strictObject({ M: positiveInt.default(25), L: positiveInt.default(40) })
            .prefault({})
            .refine((t) => t.L > t.M, { message: "L must be greater than M", path: ["L"] }),
          components: z
            .strictObject({ M: positiveInt.default(2), L: positiveInt.default(6) })
            .prefault({})
            .refine((t) => t.L > t.M, { message: "L must be greater than M", path: ["L"] }),
        })
        .prefault({}),
    })
    .prefault({}),
  /** INTAKE and SPEC agent runs (SPEC ch. 3 and 7). */
  intake: z.strictObject({ maxAgentRuns: positiveInt.default(12) }).prefault({}),
  plan: z.strictObject({ maxAgentRuns: positiveInt.default(15) }).prefault({}),
  plan_hard: z.strictObject({ maxAgentRuns: positiveInt.default(40) }).prefault({}),
  build: z
    .strictObject({
      /** Build agent-run cap: min(ceiling, base + perTask × tasks) (SPEC ch. 3). */
      agentRuns: z
        .strictObject({
          base: positiveInt.default(20),
          perTask: z.int().nonnegative().default(3),
          ceiling: positiveInt.default(60),
        })
        .prefault({})
        .refine((runs) => runs.ceiling >= runs.base, {
          message: "ceiling must be at least base",
          path: ["ceiling"],
        }),
      maxImproveRounds: z.int().nonnegative().default(3),
      maxAttempts: positiveInt.default(3),
      /** Share of the context window after which the Implementer session rotates. */
      sessionRotateAt: z.number().gt(0).lte(1).default(0.6),
    })
    .prefault({}),
  attention: z.strictObject({ maxQuestionsPerStop: positiveInt.default(7) }).prefault({}),
});
export type ForgeConfig = z.infer<typeof ForgeConfigSchema>;
/** What a configuration file may contain (every key optional). */
export type ForgeConfigInput = z.input<typeof ForgeConfigSchema>;
