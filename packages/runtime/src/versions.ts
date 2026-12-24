import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/** Versions of the Agent SDK and its bundled Claude Code, recorded with results (SPEC ch. 14). */
export function sdkVersions(): { agentSdk: string | null; claudeCode: string | null } {
  try {
    const sdkDir = dirname(fileURLToPath(import.meta.resolve("@anthropic-ai/claude-agent-sdk")));
    const pkg = JSON.parse(readFileSync(join(sdkDir, "package.json"), "utf8")) as { version: string };
    const manifest = JSON.parse(readFileSync(join(sdkDir, "manifest.json"), "utf8")) as { version: string };
    return { agentSdk: pkg.version, claudeCode: manifest.version };
  } catch {
    return { agentSdk: null, claudeCode: null };
  }
}
