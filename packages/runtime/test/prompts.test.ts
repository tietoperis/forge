import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { loadRolePrompt } from "../src/index.ts";

const promptsDir = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "prompts");

describe("loadRolePrompt", () => {
  it("joins the constitution and the role file without frontmatter", async () => {
    const prompt = await loadRolePrompt("implementer", promptsDir);
    expect(prompt.version).toMatch(/^constitution@\d+\.\d+\.\d+\+implementer@\d+\.\d+\.\d+$/);
    expect(prompt.text).toMatch(/^# Forge constitution/);
    expect(prompt.text).not.toMatch(/^---$/m);
    expect(prompt.text).not.toMatch(/^version:/m);
  });

  it("fails clearly for a role file without a version", async () => {
    const dir = await mkdtemp(join(tmpdir(), "forge-prompts-"));
    try {
      await mkdir(join(dir, "roles"));
      await writeFile(join(dir, "constitution.md"), "---\nversion: 1.0.0\n---\nC\n");
      await writeFile(join(dir, "roles", "critic.md"), "---\nname: critic\n---\nR\n");
      await expect(loadRolePrompt("critic", dir)).rejects.toThrow(/critic\.md: frontmatter has no version/);
      await expect(loadRolePrompt("judge", dir)).rejects.toThrow(/ENOENT/);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
