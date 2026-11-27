import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  ConfigError,
  defaultConfig,
  loadConfig,
  mergeConfig,
  parseConfig,
  parseConfigLayer,
} from "../src/index.ts";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "forge-config-"));
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

async function writeGlobal(text: string): Promise<string> {
  const path = join(dir, "forge.config.yaml");
  await writeFile(path, text);
  return path;
}

async function writeProject(text: string): Promise<string> {
  const project = join(dir, "project");
  await mkdir(join(project, ".forge"), { recursive: true });
  await writeFile(join(project, ".forge", "config.yaml"), text);
  return project;
}

async function configError(promise: Promise<unknown>): Promise<ConfigError> {
  const error: unknown = await promise.then(
    () => undefined,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(ConfigError);
  return error as ConfigError;
}

describe("defaults", () => {
  it("fill every key when no files exist", async () => {
    const config = await loadConfig({ globalPath: join(dir, "missing.yaml"), projectDir: join(dir, "nope") });
    expect(config).toEqual(defaultConfig());
    expect(config.auth.mode).toBe("subscription");
    expect(config.models.implementer).toBe("sonnet");
    expect(config.models.explorer).toBe("haiku");
    expect(config.orchestration.maxConcurrency).toBeUndefined();
    expect(config.plan.maxAgentRuns).toBe(15);
    expect(config.plan_hard.maxAgentRuns).toBe(40);
    expect(config.build).toEqual({
      agentRuns: { base: 20, perTask: 3, ceiling: 60 },
      maxImproveRounds: 3,
      maxAttempts: 3,
      sessionRotateAt: 0.6,
    });
    expect(config.attention.maxQuestionsPerStop).toBe(7);
  });

  it("are what the checked-in forge.config.yaml says", async () => {
    const config = await loadConfig({ globalPath: join(repoRoot, "forge.config.yaml") });
    expect(config).toEqual(defaultConfig());
  });
});

describe("layering", () => {
  it("global file overrides defaults", async () => {
    const globalPath = await writeGlobal("mechanisms:\n  critic: false\nbuild:\n  maxAttempts: 5\n");
    const config = await loadConfig({ globalPath });
    expect(config.mechanisms.critic).toBe(false);
    expect(config.mechanisms.reviewer).toBe(true);
    expect(config.build.maxAttempts).toBe(5);
    expect(config.build.maxImproveRounds).toBe(3);
  });

  it("project file overrides the global file key by key", async () => {
    const globalPath = await writeGlobal(
      "mechanisms:\n  critic: false\n  reviewer: false\nmodels:\n  implementer: opus\n",
    );
    const projectDir = await writeProject("mechanisms:\n  reviewer: true\norchestration:\n  maxConcurrency: 1\n");
    const config = await loadConfig({ globalPath, projectDir });
    expect(config.mechanisms.critic).toBe(false);
    expect(config.mechanisms.reviewer).toBe(true);
    expect(config.models.implementer).toBe("opus");
    expect(config.orchestration.maxConcurrency).toBe(1);
  });

  it("works with only a project file", async () => {
    const projectDir = await writeProject("auth:\n  mode: api_key\n");
    expect((await loadConfig({ projectDir })).auth.mode).toBe("api_key");
  });

  it("accepts an empty file", async () => {
    const globalPath = await writeGlobal("# nothing here\n");
    expect(await loadConfig({ globalPath })).toEqual(defaultConfig());
  });
});

describe("validation", () => {
  it("rejects a mistyped mechanism flag and names the file and key", async () => {
    const globalPath = await writeGlobal("mechanisms:\n  critc: false\n");
    const error = await configError(loadConfig({ globalPath }));
    expect(error.source).toBe(globalPath);
    expect(error.issues).toEqual(["mechanisms.critc: unknown key"]);
    expect(error.message).toContain(globalPath);
  });

  it("attributes an error to the project file, not the global one", async () => {
    const globalPath = await writeGlobal("mechanisms:\n  critic: false\n");
    const projectDir = await writeProject("build:\n  maxAttempts: zero\n");
    const error = await configError(loadConfig({ globalPath, projectDir }));
    expect(error.source).toBe(join(projectDir, ".forge", "config.yaml"));
    expect(error.issues[0]).toMatch(/^build\.maxAttempts: /);
  });

  it("rejects safety limits and APPROVE as flags", () => {
    expect(() => parseConfig({ mechanisms: { approve: false } })).toThrow(ConfigError);
    expect(() => parseConfig({ mechanisms: { pathCheck: false } })).toThrow(ConfigError);
  });

  it.each([
    [{ orchestration: { maxConcurrency: 0 } }, "orchestration.maxConcurrency"],
    [{ orchestration: { maxConcurrency: 1.5 } }, "orchestration.maxConcurrency"],
    [{ mechanisms: { critic: "no" } }, "mechanisms.critic"],
    [{ models: { implementer: "gpt" } }, "models.implementer"],
    [{ models: { "security-reviewer": "opus" } }, "models.security-reviewer"],
    [{ auth: { mode: "password" } }, "auth.mode"],
    [{ build: { sessionRotateAt: 1.5 } }, "build.sessionRotateAt"],
    [{ build: { agentRuns: { base: 30, ceiling: 20 } } }, "build.agentRuns.ceiling"],
  ])("rejects %j at %s", (raw, key) => {
    try {
      parseConfig(raw, "test.yaml");
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(ConfigError);
      expect((error as ConfigError).issues.join("\n")).toContain(key);
    }
  });

  it("rejects invalid YAML and names the file", async () => {
    const globalPath = await writeGlobal("mechanisms: [unclosed\n");
    const error = await configError(loadConfig({ globalPath }));
    expect(error.source).toBe(globalPath);
    expect(error.issues[0]).toMatch(/^not valid YAML/);
  });

  it("rejects a top-level list or scalar", () => {
    expect(() => parseConfigLayer("- a\n- b\n", "list.yaml")).toThrow(/expected a mapping/);
    expect(() => parseConfigLayer("42\n", "scalar.yaml")).toThrow(/expected a mapping/);
  });
});

describe("mergeConfig", () => {
  it("merges mappings deeply and replaces arrays and scalars", () => {
    const merged = mergeConfig(
      { a: { b: 1, c: [1, 2] }, d: "x" },
      { a: { c: [3] }, d: "y", e: true },
    );
    expect(merged).toEqual({ a: { b: 1, c: [3] }, d: "y", e: true });
  });

  it("does not mutate its inputs", () => {
    const base = { a: { b: 1 } };
    mergeConfig(base, { a: { b: 2 } });
    expect(base).toEqual({ a: { b: 1 } });
  });
});

describe("agent turn limits", () => {
  it("default to the 0.0.1-thin values and 30 for other roles", () => {
    const { maxTurns } = defaultConfig().agents;
    expect(maxTurns.implementer).toBe(120);
    expect(maxTurns["test-author"]).toBe(60);
    expect(maxTurns.reviewer).toBe(50);
    expect(maxTurns.architect).toBe(40);
    expect(maxTurns.pm).toBe(30);
  });

  it("can be overridden per role and reject unknown roles", () => {
    expect(parseConfig({ agents: { maxTurns: { implementer: 200 } } }).agents.maxTurns.implementer).toBe(200);
    expect(() => parseConfig({ agents: { maxTurns: { coder: 10 } } })).toThrow(/agents\.maxTurns\.coder: unknown key/);
  });
});

describe("baseline thresholds", () => {
  it("default to 25/40 must-requirements and 2/6 components", () => {
    expect(defaultConfig().orchestration.baseline).toEqual({ mustRequirements: { M: 25, L: 40 }, components: { M: 2, L: 6 } });
  });
  it("reject L not above M", () => {
    expect(() => parseConfig({ orchestration: { baseline: { components: { M: 3, L: 3 } } } })).toThrow(/orchestration\.baseline\.components\.L/);
  });
});
