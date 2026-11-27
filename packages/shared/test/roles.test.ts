import { readdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { MODEL_ALIASES, MODEL_IDS, ROLE_IDS, ROLES, defaultConfig } from "../src/index.ts";

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");

describe("role catalog", () => {
  it("has an entry for every role id", () => {
    expect(Object.keys(ROLES).sort()).toEqual([...ROLE_IDS].sort());
  });

  it("uses the default models of SPEC ch. 6", () => {
    expect(ROLES.implementer.defaultModel).toBe("sonnet");
    expect(ROLES["test-author"].defaultModel).toBe("sonnet");
    expect(ROLES["spike-runner"].defaultModel).toBe("sonnet");
    expect(ROLES.explorer.defaultModel).toBe("haiku");
    expect(ROLES.reviewer.defaultModel).toBe("opus");
    expect(ROLES.pm.defaultModel).toBe("opus");
  });

  it("feeds the default model configuration", () => {
    const models = defaultConfig().models;
    for (const role of ROLE_IDS) expect(models[role]).toBe(ROLES[role].defaultModel);
  });

  it("marks the checking roles as fresh-context and the Implementer as continuing", () => {
    const fresh = ROLE_IDS.filter((r) => ROLES[r].freshContext).sort();
    expect(fresh).toEqual(["critic", "judge", "reviewer", "test-author", "ui-reviewer"]);
  });

  it("maps every model alias to an exact model id", () => {
    expect(Object.keys(MODEL_IDS).sort()).toEqual([...MODEL_ALIASES].sort());
    for (const alias of MODEL_ALIASES) expect(MODEL_IDS[alias]).toMatch(/^claude-/);
  });

  it("names every existing prompt file as a role", async () => {
    const files = await readdir(join(repoRoot, "prompts", "roles"));
    for (const file of files.filter((f) => f.endsWith(".md"))) {
      expect(ROLE_IDS).toContain(file.replace(/\.md$/, ""));
    }
  });
});
