// Path and command policy shared by the PreToolUse hook and the post-run diff check.
import { isAbsolute, relative, resolve } from "node:path";
import { matchesAny, normalise } from "./glob.mjs";

export const ENGINE_ONLY = [".forge/**", ".git/**"];

const BLOCKED_COMMANDS = [
  [/\brm\s+(-[a-zA-Z]*\s+)*-[a-zA-Z]*(r[a-zA-Z]*f|f[a-zA-Z]*r)/, "rm -rf is not allowed"],
  [/\bgit\s+push\b/, "git push is not allowed"],
  [/\bgit\s+reset\s+--hard\b/, "git reset --hard is not allowed"],
  [/\bgit\s+(commit|checkout|switch|stash|rebase|clean|restore|merge|cherry-pick|revert|branch\s+-[dD])\b/, "the engine manages git; do not change commits, branches or the working tree with git"],
];

/** Relative project path, or null when the path is outside the project. */
export function projectPath(project, filePath) {
  const abs = isAbsolute(filePath) ? filePath : resolve(project, filePath);
  const rel = normalise(relative(project, abs));
  if (rel === "" || rel.startsWith("../") || rel === ".." || isAbsolute(rel)) return null;
  return rel;
}

/**
 * Can `role` write `rel`? writable: globs the role may write; forbidden: globs it may never write.
 * Returns null when allowed, otherwise the reason.
 */
export function writeViolation(rel, { writable, forbidden = [] }) {
  if (rel === null) return "outside the project directory";
  if (matchesAny(rel, ENGINE_ONLY)) return "engine-owned path (.forge/ or .git/)";
  if (matchesAny(rel, forbidden)) return "read-only for this role";
  if (!matchesAny(rel, writable)) return "not in the allowed paths for this task";
  return null;
}

export function commandViolation(command) {
  for (const [re, reason] of BLOCKED_COMMANDS) if (re.test(command)) return reason;
  // rm with recursive and force given as separate or long flags
  for (const segment of command.split(/[;&|\n]+/)) {
    const words = segment.trim().split(/\s+/);
    const at = words.findIndex((w) => w === "rm" || w.endsWith("/rm"));
    if (at < 0) continue;
    const flags = words.slice(at + 1).filter((w) => w.startsWith("-"));
    const recursive = flags.some((f) => f === "--recursive" || (/^-[a-zA-Z]+$/.test(f) && /[rR]/.test(f)));
    const force = flags.some((f) => f === "--force" || (/^-[a-zA-Z]+$/.test(f) && f.includes("f")));
    if (recursive && force) return "rm -rf is not allowed";
  }
  return null;
}
