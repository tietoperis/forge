import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { chmod, chown, lstat, readdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { RoleId } from "@forge/shared";
import { staticPrefix } from "./graph.ts";

/** The unprivileged user agents run as inside the container (SPEC ch. 12). */
export type AgentUser = { name: string; uid: number; gid: number; home: string };

/** Looks the agent user up in /etc/passwd; undefined outside the container. */
export function agentUserFromSystem(name = "agent", passwd = "/etc/passwd"): AgentUser | undefined {
  let text: string;
  try {
    text = readFileSync(passwd, "utf8");
  } catch {
    return undefined;
  }
  const line = text.split("\n").find((l) => l.startsWith(`${name}:`));
  if (line === undefined) return undefined;
  const [, , uid, gid, , home] = line.split(":");
  return { name, uid: Number(uid), gid: Number(gid), home: home ?? `/home/${name}` };
}

/** Changing owners needs root; outside the container the permission layer is skipped. */
export function canManagePermissions(user: AgentUser | undefined): user is AgentUser {
  return user !== undefined && process.getuid?.() === 0;
}

const ENGINE_DIRS = new Set([".git", ".forge"]);
const AGENT_OWNED = new Set(["node_modules", ".venv"]);

async function walk(path: string, visit: (path: string, isDir: boolean) => Promise<void>, skip: Set<string>): Promise<void> {
  const info = await lstat(path);
  if (info.isSymbolicLink()) return;
  await visit(path, info.isDirectory());
  if (!info.isDirectory()) return;
  for (const entry of await readdir(path)) {
    if (skip.has(entry)) continue;
    await walk(join(path, entry), visit, skip);
  }
}

/** Mode with group write added or removed, keeping the other bits. */
export function withGroupWrite(mode: number, isDir: boolean, groupWrite: boolean): number {
  const base = (mode & 0o7777 & ~0o022) | (isDir ? 0o2000 : 0);
  return groupWrite ? base | 0o060 : base;
}

/**
 * Project files: owned by root, group of the agents, group-writable; .forge/ and .git/ stay
 * root-only. Run at start and after every restore, because git writes restored files as root.
 */
export async function prepareProject(projectDir: string, user: AgentUser): Promise<void> {
  await walk(
    projectDir,
    async (path, isDir) => {
      await chown(path, 0, user.gid);
      await chmod(path, withGroupWrite((await lstat(path)).mode, isDir, true));
    },
    new Set([...ENGINE_DIRS, ...AGENT_OWNED]),
  );
  for (const dir of ENGINE_DIRS) {
    await walk(join(projectDir, dir), async (path, isDir) => {
      await chown(path, 0, 0);
      await chmod(path, withGroupWrite((await lstat(path)).mode, isDir, false));
    }, new Set()).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== "ENOENT") throw error;
    });
  }
}

/** Test directories are writable only for the Test Author (SPEC ch. 6 and 12). */
export async function applyRolePermissions(projectDir: string, role: RoleId, testPaths: readonly string[], user: AgentUser): Promise<void> {
  const writable = role === "test-author";
  for (const pattern of testPaths) {
    const prefix = staticPrefix(pattern);
    if (prefix.length === 0) continue;
    await walk(join(projectDir, ...prefix), async (path, isDir) => {
      await chown(path, 0, user.gid);
      await chmod(path, withGroupWrite((await lstat(path)).mode, isDir, writable));
    }, new Set()).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== "ENOENT") throw error;
    });
  }
}

export type PermissionProbe = "enforced" | "not_enforced" | "skipped";

/**
 * Whether the file system under `dir` enforces permissions: the agent user tries to append to
 * a root-owned read-only file. Docker Desktop's bind mounts on macOS do not enforce them (SPEC ch. 12).
 */
export async function probePermissions(dir: string, user: AgentUser | undefined): Promise<PermissionProbe> {
  if (!canManagePermissions(user)) return "skipped";
  const probe = join(dir, `.forge-permission-probe-${randomBytes(4).toString("hex")}`);
  await writeFile(probe, "probe\n", { mode: 0o644 });
  try {
    await chown(probe, 0, 0);
    await chmod(probe, 0o644);
    const result = spawnSync("/bin/sh", ["-c", 'echo x >> "$0"', probe], { uid: user.uid, gid: user.gid, stdio: "ignore" });
    return result.status === 0 ? "not_enforced" : "enforced";
  } finally {
    await rm(probe, { force: true });
  }
}
