// Path and command policy (SPEC ch. 12), shared by canUseTool, the PreToolUse hook and the
// post-run diff check. Ported from thin/lib/policy.mjs, with shell write-target detection added.
import { isAbsolute, posix, relative, resolve } from "node:path";
import type { RoleId } from "@forge/shared";
import { matchesAny, normalise } from "./glob.ts";

/** Paths only the Engine writes. */
export const ENGINE_ONLY = [".forge/**", ".git/**"];

/** Shell targets outside the project that are always allowed. */
const SAFE_OUTSIDE = ["/dev/null", "/dev/stdout", "/dev/stderr", "/dev/tty"];
const SCRATCH = "/tmp/";

export type WriteLimits = {
  /** Globs this run may write. Empty = read-only. */
  writable: readonly string[];
  /** Globs this run may never write, e.g. the test directories for everyone but the Test Author. */
  forbidden?: readonly string[];
};

/** The write limits of a role: test directories belong to the Test Author alone (SPEC ch. 6). */
export function limitsFor(role: RoleId, writablePaths: readonly string[], testPaths: readonly string[]): WriteLimits {
  return role === "test-author" ? { writable: writablePaths } : { writable: writablePaths, forbidden: testPaths };
}

/** Relative project path, or null when the path is outside the project. */
export function projectPath(project: string, filePath: string): string | null {
  const abs = isAbsolute(filePath) ? filePath : resolve(project, filePath);
  const rel = normalise(relative(project, abs));
  if (rel === "" || rel.startsWith("../") || rel === ".." || isAbsolute(rel)) return null;
  return rel;
}

/** null when `rel` may be written, otherwise the reason. */
export function writeViolation(rel: string | null, limits: WriteLimits): string | null {
  if (rel === null) return "outside the project directory";
  if (matchesAny(rel, ENGINE_ONLY)) return "engine-owned path (.forge/ or .git/)";
  if (matchesAny(rel, limits.forbidden ?? [])) return "read-only for this role";
  if (!matchesAny(rel, limits.writable)) return "not in the allowed paths for this work item";
  return null;
}

const BLOCKED_COMMANDS: readonly [RegExp, string][] = [
  [/\bgit\s+push\b/, "git push is not allowed"],
  [/\bgit\s+reset\s+--hard\b/, "git reset --hard is not allowed"],
  [
    /\bgit\s+(commit|checkout|switch|stash|rebase|clean|restore|merge|cherry-pick|revert|branch\s+-[dD])\b/,
    "the engine manages git; do not change commits, branches or the working tree with git",
  ],
];

type Segment = { words: string[]; raw: string };

/** Splits a command at ;, &&, ||, | and newlines; quotes are stripped from words. */
function segments(command: string): Segment[] {
  return command
    .split(/&&|\|\||[;|\n]+/)
    .map((raw) => ({ raw, words: raw.trim().split(/\s+/).filter(Boolean).map((w) => w.replace(/^["']|["']$/g, "")) }))
    .filter((s) => s.words.length > 0);
}

function unresolvable(target: string): boolean {
  return target.includes("$") || target.includes("`") || target.includes("*") || target === "";
}

/**
 * Best-effort list of files a shell command writes: redirections, tee, cp/mv/install
 * destinations, touch, mkdir and rm targets. Unresolvable targets (variables, globs) are
 * skipped; the post-run diff check is the actual limit (SPEC ch. 12).
 */
export function shellWriteTargets(command: string): string[] {
  const targets: string[] = [];
  // Directory set by an earlier `cd` in the same command: absolute, project-relative or unknown.
  let cwd = "";
  const resolveTarget = (t: string) => (isAbsolute(t) || cwd === "" ? t : posix.join(cwd, t));
  for (const { raw, words } of segments(command)) {
    if (words[0] === "cd") {
      const dir = words[1] ?? "~";
      cwd = dir.startsWith("~") || unresolvable(dir) ? "$unknown" : isAbsolute(dir) ? posix.normalize(dir) : posix.join(cwd, dir);
      continue;
    }
    for (const match of raw.matchAll(/(?:^|[^<>&0-9])(?:[0-9]|&)?>>?\s*([^\s;&|<>]+)/g)) {
      const t = match[1]!.replace(/^["']|["']$/g, "");
      if (!t.startsWith("&")) targets.push(resolveTarget(t));
    }
    const cmdIndex = words.findIndex((w) => !/^[A-Za-z_][A-Za-z0-9_]*=/.test(w));
    if (cmdIndex === -1) continue;
    const cmd = words[cmdIndex]!.split("/").pop()!;
    const args: string[] = [];
    const rest = words.slice(cmdIndex + 1);
    for (let i = 0; i < rest.length; i++) {
      const w = rest[i]!;
      if (w === "<" || w === "<<" || w === ">" || w === ">>" || /^[0-9&]?>>?$/.test(w)) {
        i++; // the redirection's file, handled above or an input file
        continue;
      }
      if (w.startsWith("-") || /[<>]/.test(w)) continue;
      args.push(w);
    }
    if (cmd === "tee" || cmd === "touch" || cmd === "mkdir" || cmd === "rm" || cmd === "rmdir") targets.push(...args.map(resolveTarget));
    if ((cmd === "cp" || cmd === "mv" || cmd === "install" || cmd === "ln") && args.length >= 2) targets.push(resolveTarget(args.at(-1)!));
  }
  return [...new Set(targets.filter((t) => !unresolvable(t)))];
}

/**
 * rm -rf is blocked unless every target is inside /tmp. Follows `cd` within the same command so
 * that `cd /tmp && rm -rf x` is recognised.
 */
function rmViolation(command: string): string | null {
  let cwd: string | null = null;
  for (const { words } of segments(command)) {
    if (words[0] === "cd") {
      const dir = words[1] ?? "~";
      cwd = isAbsolute(dir) ? posix.normalize(dir) : cwd !== null ? posix.join(cwd, dir) : null;
      continue;
    }
    const at = words.findIndex((w) => w === "rm" || w.endsWith("/rm"));
    if (at < 0) continue;
    const args = words.slice(at + 1);
    const flags = args.filter((w) => w.startsWith("-"));
    const recursive = flags.some((f) => f === "--recursive" || (/^-[a-zA-Z]+$/.test(f) && /[rR]/.test(f)));
    const force = flags.some((f) => f === "--force" || (/^-[a-zA-Z]+$/.test(f) && f.includes("f")));
    if (!(recursive && force)) continue;
    const targets = args.filter((w) => !w.startsWith("-"));
    const inScratch = (t: string) => {
      if (t.includes("..") || t.includes("$") || t.includes("`")) return false;
      const abs = isAbsolute(t) ? posix.normalize(t) : cwd !== null ? posix.join(cwd, t) : null;
      return abs !== null && abs.startsWith(SCRATCH) && abs.length > SCRATCH.length;
    };
    if (targets.length === 0 || !targets.every(inScratch)) return "rm -rf is not allowed (except for paths inside /tmp)";
  }
  return null;
}

/** Blocked commands and shell writes to forbidden paths. null when allowed. */
export function commandViolation(command: string, project: string, limits: WriteLimits): string | null {
  for (const [re, reason] of BLOCKED_COMMANDS) if (re.test(command)) return reason;
  const rm = rmViolation(command);
  if (rm !== null) return rm;
  for (const target of shellWriteTargets(command)) {
    if (isAbsolute(target)) {
      const abs = posix.normalize(target);
      if (SAFE_OUTSIDE.includes(abs) || (abs.startsWith(SCRATCH) && abs.length > SCRATCH.length)) continue;
    }
    const reason = writeViolation(projectPath(project, target), limits);
    if (reason !== null) return `shell write to ${target}: ${reason}`;
  }
  return null;
}

/** The file path a file-writing tool writes, if any. */
export function toolWritePath(toolName: string, input: Record<string, unknown>): string | undefined {
  const key = toolName === "NotebookEdit" ? "notebook_path" : ["Write", "Edit", "MultiEdit"].includes(toolName) ? "file_path" : undefined;
  const value = key === undefined ? undefined : input[key];
  return typeof value === "string" ? value : undefined;
}

/** The tool-call check for canUseTool and the PreToolUse hook. null when allowed. */
export function toolViolation(toolName: string, input: Record<string, unknown>, project: string, limits: WriteLimits): string | null {
  if (toolName === "Bash") {
    const command = input.command;
    return typeof command === "string" ? commandViolation(command, project, limits) : null;
  }
  const path = toolWritePath(toolName, input);
  if (path === undefined) return null;
  const reason = writeViolation(projectPath(project, path), limits);
  return reason === null ? null : `${toolName} ${path}: ${reason}`;
}
