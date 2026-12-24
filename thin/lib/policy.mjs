// Path and command policy shared by the PreToolUse hook and the post-run diff check.
import { isAbsolute, posix, relative, resolve } from "node:path";
import { matchesAny, normalise } from "./glob.mjs";

export const ENGINE_ONLY = [".forge/**", ".git/**"];

const BLOCKED_COMMANDS = [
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
  return rmViolation(command);
}

const SCRATCH = "/tmp/";

/**
 * rm -rf is blocked unless every target is inside /tmp (scratch space outside the project).
 * Follows `cd` within the same command so that `cd /tmp && rm -rf x` is recognised.
 */
function rmViolation(command) {
  let cwd = null; // null = the project directory (or unknown)
  for (const segment of command.split(/&&|\|\||[;&|\n]+/)) {
    const words = segment.trim().split(/\s+/).filter(Boolean);
    if (words[0] === "cd") {
      const dir = words[1] ?? "~";
      cwd = isAbsolute(dir) ? posix.normalize(dir) : cwd ? posix.join(cwd, dir) : null;
      continue;
    }
    const at = words.findIndex((w) => w === "rm" || w.endsWith("/rm"));
    if (at < 0) continue;
    const args = words.slice(at + 1);
    const flags = args.filter((w) => w.startsWith("-"));
    const recursive = flags.some((f) => f === "--recursive" || (/^-[a-zA-Z]+$/.test(f) && /[rR]/.test(f)));
    const force = flags.some((f) => f === "--force" || (/^-[a-zA-Z]+$/.test(f) && f.includes("f")));
    if (!(recursive && force)) continue;
    const targets = args.filter((w) => !w.startsWith("-")).map((t) => t.replace(/^["']|["']$/g, ""));
    const inScratch = (t) => {
      if (t.includes("..") || t.includes("$") || t.includes("`")) return false;
      const abs = isAbsolute(t) ? posix.normalize(t) : cwd ? posix.join(cwd, t) : null;
      return abs !== null && abs.startsWith(SCRATCH) && abs.length > SCRATCH.length;
    };
    if (!targets.length || !targets.every(inScratch)) return "rm -rf is not allowed (except for paths inside /tmp)";
  }
  return null;
}
