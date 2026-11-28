import type { RoleId } from "@forge/shared";
import type { StateStore } from "@forge/state";
import type { AgentRequest } from "@forge/runtime";
import { changedPaths, checkpoint, ensureRepo, restore } from "./git.ts";
import { applyRolePermissions, canManagePermissions, prepareProject, probePermissions, type AgentUser, type PermissionProbe } from "./permissions.ts";
import { limitsFor, toolViolation, writeViolation } from "./policy/policy.ts";

/** Result of the checks around one agent run; `fatal` stops the run for the user. */
export type IsolationCheck = { ok: true } | { ok: false; failure: string; detail: string; fatal?: true };

/** What the checks need of an agent run: a work item, or an intake run. */
export type IsolatedRun = { id: string; role?: RoleId | undefined; writablePaths: readonly string[] };

export interface Isolation {
  beforeAttempt(item: IsolatedRun): Promise<void>;
  afterAttempt(item: IsolatedRun): Promise<IsolationCheck>;
}

export type IsolationOptions = {
  store: StateStore;
  projectDir: string;
  /** Acceptance test directories (globs). */
  testPaths: readonly string[];
  /** The agent user; without it (or without root) the permission layer is skipped. */
  agentUser?: AgentUser | undefined;
};

/** The tool-call check of SdkRuntime (canUseTool and PreToolUse), SPEC ch. 12 layer 2. */
export function createToolGuard(testPaths: readonly string[]) {
  return (toolName: string, input: Record<string, unknown>, request: AgentRequest<unknown>): string | null =>
    toolViolation(toolName, input, request.cwd, limitsFor(request.role, request.writablePaths, testPaths));
}

/**
 * Layers 1 and 3 of SPEC ch. 12 around each agent run: file permissions by role and a
 * checkpoint before the run; after it, the log integrity check and the diff check, which
 * restores the checkpoint on a violation.
 */
export async function createIsolation(options: IsolationOptions): Promise<Isolation & { permissions: PermissionProbe }> {
  const { store, projectDir, testPaths, agentUser } = options;
  await ensureRepo(projectDir);
  const manage = canManagePermissions(agentUser);
  if (manage) await prepareProject(projectDir, agentUser);
  const permissions = await probePermissions(projectDir, agentUser);
  await store.commit({ type: "isolation.checked", payload: { permissions, agentUser: agentUser?.name ?? null } });

  let base: string | undefined;
  return {
    permissions,
    async beforeAttempt(item) {
      if (manage && item.role !== undefined) await applyRolePermissions(projectDir, item.role, testPaths, agentUser);
      base = await checkpoint(projectDir, `forge: checkpoint before ${item.id}`);
    },
    async afterAttempt(item) {
      const tampered = await store.verifyLogIntegrity();
      if (tampered.length > 0) {
        await store.commit({ type: "isolation.log_tampered", payload: { itemId: item.id, violations: tampered } });
        return { ok: false, failure: "log_integrity", detail: `the event log or transcripts were changed outside the Engine: ${tampered.join("; ")}`, fatal: true };
      }
      if (item.role === undefined || base === undefined) return { ok: true };
      const limits = limitsFor(item.role, item.writablePaths, testPaths);
      const violations = (await changedPaths(projectDir))
        .map((path) => ({ path, reason: writeViolation(path, limits) }))
        .filter((v): v is { path: string; reason: string } => v.reason !== null);
      if (violations.length === 0) return { ok: true };
      await restore(projectDir, base);
      if (manage) await prepareProject(projectDir, agentUser);
      await store.commit({ type: "isolation.path_violation", payload: { itemId: item.id, violations, restoredTo: base } });
      const list = violations.map((v) => `${v.path} (${v.reason})`).join(", ");
      return {
        ok: false,
        failure: "path_violation",
        detail: `changes outside the allowed paths: ${list}. The working tree was restored to the checkpoint before this attempt. If the change was needed, report it as a deviation.`,
      };
    },
  };
}
