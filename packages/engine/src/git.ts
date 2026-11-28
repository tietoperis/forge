import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";

const exec = promisify(execFile);

/**
 * Git as the Engine runs it: its own identity, no repository hooks, and any directory owner
 * accepted (the project is mounted from the host, SPEC ch. 12).
 */
async function git(dir: string, args: string[]): Promise<string> {
  const { stdout } = await exec(
    "git",
    ["-c", "safe.directory=*", "-c", "core.hooksPath=/dev/null", "-c", "user.name=Forge", "-c", "user.email=forge@localhost", "-c", "commit.gpgsign=false", ...args],
    { cwd: dir, maxBuffer: 64 * 1024 * 1024 },
  );
  return stdout;
}

/** Initialises a repository with a first commit if the project has none. */
export async function ensureRepo(dir: string): Promise<void> {
  if (existsSync(join(dir, ".git"))) return;
  await git(dir, ["init", "-q", "-b", "main"]);
  await checkpoint(dir, "forge: initial checkpoint");
}

/** Commits the whole working tree (except ignored files) and returns the commit id (SPEC ch. 12). */
export async function checkpoint(dir: string, message: string): Promise<string> {
  await git(dir, ["add", "-A"]);
  await git(dir, ["commit", "-q", "--allow-empty", "--no-verify", "-m", message]);
  return (await git(dir, ["rev-parse", "HEAD"])).trim();
}

/** Paths changed since the last commit, untracked files included; renames give both paths. */
export async function changedPaths(dir: string): Promise<string[]> {
  const out = await git(dir, ["status", "--porcelain=v1", "-z", "--untracked-files=all"]);
  const parts = out.split("\0").filter((p) => p.length > 0);
  const paths: string[] = [];
  for (let i = 0; i < parts.length; i++) {
    const entry = parts[i]!;
    paths.push(entry.slice(3));
    if (entry[0] === "R" || entry[0] === "C") paths.push(parts[++i]!);
  }
  return [...new Set(paths)].sort();
}

/** Restores tracked files to `commit` and removes untracked, non-ignored files. */
export async function restore(dir: string, commit: string): Promise<void> {
  await git(dir, ["reset", "-q", "--hard", commit]);
  await git(dir, ["clean", "-fdq"]);
}
