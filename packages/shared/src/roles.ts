import type { ModelAlias, RoleId } from "./schemas/common.ts";

export type RoleInfo = {
  /** Default model alias (SPEC ch. 6); overridden by `models.<role>` in configuration. */
  defaultModel: ModelAlias;
  /** Checking roles always start with an empty context (SPEC ch. 1, principle 7). */
  freshContext: boolean;
  /** Eval and smoke runs only; a work plan may never use it (SPEC ch. 7). */
  evalOnly?: true;
};

/** The role catalog. New roles are added here and as a prompt file, never at run time. */
export const ROLES: Readonly<Record<RoleId, RoleInfo>> = {
  pm: { defaultModel: "opus", freshContext: false },
  "prompt-reader": { defaultModel: "opus", freshContext: false },
  "spec-analyst": { defaultModel: "opus", freshContext: false },
  architect: { defaultModel: "opus", freshContext: false },
  "proposer-conventional": { defaultModel: "opus", freshContext: false },
  "proposer-unconventional": { defaultModel: "opus", freshContext: false },
  critic: { defaultModel: "opus", freshContext: true },
  judge: { defaultModel: "opus", freshContext: true },
  "spike-runner": { defaultModel: "sonnet", freshContext: false },
  "test-author": { defaultModel: "sonnet", freshContext: true },
  implementer: { defaultModel: "sonnet", freshContext: false },
  reviewer: { defaultModel: "opus", freshContext: true },
  "ui-reviewer": { defaultModel: "opus", freshContext: true },
  explorer: { defaultModel: "haiku", freshContext: false },
  answerer: { defaultModel: "sonnet", freshContext: false, evalOnly: true },
};

/** Exact model ids in one place, so a model upgrade is a one-line change (SPEC ch. 6). */
export const MODEL_IDS: Readonly<Record<ModelAlias, string>> = {
  opus: "claude-opus-5-5",
  sonnet: "claude-sonnet-5-5",
  haiku: "claude-haiku-5-5",
};
