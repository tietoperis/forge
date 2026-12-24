// Git operations owned by the engine: checkpoints, changed paths and rollback.
import { spawnSync } from "node:child_process";

const IDENTITY = ["-c", "user.name=forge", "-c", "user.email=forge@localhost", "-c", "commit.gpgsign=false"];

export function git(project, args, { allowFail = false } = {}) {
  const r = spawnSync("git", [...IDENTITY, ...args], { cwd: project, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0 && !allowFail) throw new Error(`git ${args.join(" ")} failed: ${r.stderr}`);
  return r.stdout;
}

export function init(project, gitignore) {
  git(project, ["init", "-q", "-b", "main"]);
  return gitignore;
}

/** Commit everything (including untracked, excluding ignored) and return the commit id. */
export function checkpoint(project, message) {
  git(project, ["add", "-A"]);
  git(project, ["commit", "-q", "--allow-empty", "--no-verify", "-m", message]);
  return head(project);
}

export const head = (project) => git(project, ["rev-parse", "HEAD"]).trim();

/** Commit only when something changed, so that the next diff check sees only the agent's changes. */
export function checkpointIfDirty(project, message) {
  return changedPaths(project).length ? checkpoint(project, message) : head(project);
}

/** Paths changed in the working tree relative to HEAD (tracked and untracked, not ignored). */
export function changedPaths(project) {
  const out = git(project, ["status", "--porcelain=v1", "-z", "-uall"]);
  const parts = out.split("\0").filter(Boolean);
  const paths = [];
  for (let i = 0; i < parts.length; i++) {
    const status = parts[i].slice(0, 2);
    paths.push(parts[i].slice(3));
    if (status[0] === "R" || status[0] === "C") paths.push(parts[++i]); // rename source
  }
  return [...new Set(paths)];
}

/** Restore the working tree to HEAD. Ignored files (dependencies, logs) are kept. */
export function rollback(project) {
  git(project, ["reset", "-q", "--hard", "HEAD"]);
  git(project, ["clean", "-q", "-fd"]);
}

export const diff = (project, from, to = "HEAD") => git(project, ["diff", from, to]);
export const diffStat = (project, from, to = "HEAD") => git(project, ["diff", "--stat", from, to]);
