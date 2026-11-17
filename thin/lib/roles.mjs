// Loads prompts/constitution.md and prompts/roles/*.md (SPEC chapter 16 format) and turns them
// into Claude Code agent definitions for `claude --agents`.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

export function parseFrontmatter(text) {
  const m = text.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!m) return { meta: {}, body: text };
  const meta = {};
  for (const line of m[1].split("\n")) {
    const kv = line.match(/^([A-Za-z_][\w-]*):\s*(.*)$/);
    if (kv) meta[kv[1]] = kv[2].trim();
  }
  return { meta, body: m[2].trim() };
}

/** Returns { agents: {name: definition}, versions: {name: version}, constitutionVersion } */
export function loadRoles(promptsDir, extraDirs = []) {
  const constitution = parseFrontmatter(readFileSync(join(promptsDir, "constitution.md"), "utf8"));
  const agents = {};
  const versions = {};
  for (const dir of [join(promptsDir, "roles"), ...extraDirs]) {
    for (const file of readdirSync(dir).filter((f) => f.endsWith(".md")).sort()) {
      const { meta, body } = parseFrontmatter(readFileSync(join(dir, file), "utf8"));
      if (!meta.name) continue;
      const tools = (meta.tools ?? "").split(",").map((t) => t.trim()).filter(Boolean);
      agents[meta.name] = {
        description: meta.description ?? meta.name,
        // The structured result is returned through the StructuredOutput tool, so every role needs it.
        tools: [...new Set([...tools, "StructuredOutput"])],
        model: meta.model ?? "sonnet",
        prompt: meta.constitution === "false" ? body : `${constitution.body}\n\n---\n\n${body}`,
      };
      versions[meta.name] = meta.version ?? "0";
    }
  }
  return { agents, versions, constitutionVersion: constitution.meta.version ?? "0" };
}
