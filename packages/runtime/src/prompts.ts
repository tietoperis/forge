import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { RoleId } from "@forge/shared";

export type RolePrompt = { text: string; version: string };

function splitFrontmatter(path: string, content: string): { version: string; body: string } {
  const match = /^---\n([\s\S]*?)\n---\n?/.exec(content);
  if (match === null) throw new Error(`${path}: missing frontmatter`);
  const version = /^version:\s*(\S+)\s*$/m.exec(match[1]!)?.[1];
  if (version === undefined) throw new Error(`${path}: frontmatter has no version`);
  return { version, body: content.slice(match[0].length).trim() };
}

/**
 * The system prompt of a role: the constitution and the role file only (SPEC ch. 16).
 * The version names both files, e.g. "constitution@0.0.1+implementer@0.0.2".
 */
export async function loadRolePrompt(role: RoleId, promptsDir: string): Promise<RolePrompt> {
  const constitutionPath = join(promptsDir, "constitution.md");
  const rolePath = join(promptsDir, "roles", `${role}.md`);
  const constitution = splitFrontmatter(constitutionPath, await readFile(constitutionPath, "utf8"));
  const rolePrompt = splitFrontmatter(rolePath, await readFile(rolePath, "utf8"));
  return {
    text: `${constitution.body}\n\n${rolePrompt.body}\n`,
    version: `constitution@${constitution.version}+${role}@${rolePrompt.version}`,
  };
}

/** An eval-only prompt in prompts/eval/ (no constitution), e.g. the answerer (SPEC ch. 7). */
export async function loadEvalPrompt(name: string, promptsDir: string): Promise<RolePrompt> {
  const path = join(promptsDir, "eval", `${name}.md`);
  const { version, body } = splitFrontmatter(path, await readFile(path, "utf8"));
  return { text: `${body}\n`, version: `${name}@${version}` };
}
