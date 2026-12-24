import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadConfig, type ForgeConfig } from "@forge/shared";
import { SdkRuntime, storeRecorder, type AgentRuntime } from "@forge/runtime";
import { StateStore } from "@forge/state";
import { agentUserFromSystem, canManagePermissions, createIsolation, createToolGuard, type Isolation } from "@forge/engine";

export const forgeRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");

/** Everything a command needs for one project folder. */
export type ProjectContext = {
  projectDir: string;
  promptsDir: string;
  config: ForgeConfig;
  store: StateStore;
  runtime: AgentRuntime;
  /** Created on first use: it initialises git and sets file permissions. */
  isolation(): Promise<Isolation>;
  close(): Promise<void>;
};

export function hasProject(projectDir: string): boolean {
  return existsSync(join(projectDir, ".forge", "project.json"));
}

export async function openProject(projectDir: string, options: { runtime?: AgentRuntime; isolation?: Isolation | null } = {}): Promise<ProjectContext> {
  const config = await loadConfig({ globalPath: join(forgeRoot, "forge.config.yaml"), projectDir });
  const store = await StateStore.open(projectDir);
  const agent = agentUserFromSystem();
  const agentUser = canManagePermissions(agent) ? agent : undefined;
  const runtime =
    options.runtime ??
    new SdkRuntime({
      authMode: config.auth.mode,
      recorder: storeRecorder(store),
      toolGuard: createToolGuard([]),
      ...(agentUser === undefined ? {} : { agentUser }),
    });
  let isolation: Promise<Isolation> | undefined;
  return {
    projectDir,
    promptsDir: join(forgeRoot, "prompts"),
    config,
    store,
    runtime,
    isolation() {
      if (options.isolation === null) return Promise.resolve({ beforeAttempt: () => Promise.resolve(), afterAttempt: () => Promise.resolve({ ok: true as const }) });
      if (options.isolation !== undefined) return Promise.resolve(options.isolation);
      isolation ??= createIsolation({ store, projectDir, testPaths: [], agentUser });
      return isolation;
    },
    close: () => store.close(),
  };
}
