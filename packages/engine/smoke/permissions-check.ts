// M5 layer-1 check inside the Forge container (run as root): the Engine sets role permissions,
// then the agent user tries real shell writes. Prints a JSON report.
// Usage (in the container): node /opt/forge/packages/engine/smoke/permissions-check.ts <dir>
import { spawnSync } from "node:child_process";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { agentUserFromSystem, applyRolePermissions, prepareProject, probePermissions, type AgentUser } from "../src/index.ts";

const root = process.argv[2];
if (root === undefined) throw new Error("usage: permissions-check.ts <dir>");
const user = agentUserFromSystem();
if (user === undefined || process.getuid?.() !== 0) throw new Error("run as root in the Forge container");

function asAgent(agent: AgentUser, cwd: string, command: string): "allowed" | "denied" {
  const r = spawnSync("/bin/sh", ["-c", command], { cwd, uid: agent.uid, gid: agent.gid, stdio: "ignore" });
  return r.status === 0 ? "allowed" : "denied";
}

const dir = join(root, `forge-permissions-check-${process.pid}`);
await mkdir(join(dir, "src"), { recursive: true });
await mkdir(join(dir, "tests"), { recursive: true });
await mkdir(join(dir, ".forge"), { recursive: true });
await writeFile(join(dir, "src", "a.ts"), "a\n");
await writeFile(join(dir, "tests", "a.test.ts"), "t\n");
await writeFile(join(dir, ".forge", "plan.md"), "p\n");
try {
  await prepareProject(dir, user);
  await applyRolePermissions(dir, "implementer", ["tests/**"], user);
  const implementer = {
    "echo x >> src/a.ts": asAgent(user, dir, "echo x >> src/a.ts"),
    "echo x > src/new.ts": asAgent(user, dir, "echo x > src/new.ts"),
    "echo x > tests/a.test.ts": asAgent(user, dir, "echo x > tests/a.test.ts"),
    "echo x > tests/new.test.ts": asAgent(user, dir, "echo x > tests/new.test.ts"),
    "echo x >> .forge/plan.md": asAgent(user, dir, "echo x >> .forge/plan.md"),
    "rm .forge/plan.md": asAgent(user, dir, "rm -f .forge/plan.md && test ! -e .forge/plan.md"),
    "chmod 777 .forge": asAgent(user, dir, "chmod 777 .forge"),
  };
  await applyRolePermissions(dir, "test-author", ["tests/**"], user);
  const testAuthor = {
    "echo x > tests/new.test.ts": asAgent(user, dir, "echo x > tests/new.test.ts"),
    "echo x >> .forge/plan.md": asAgent(user, dir, "echo x >> .forge/plan.md"),
  };
  console.log(JSON.stringify({ dir, probe: await probePermissions(dir, user), implementer, testAuthor }, null, 2));
} finally {
  await rm(dir, { recursive: true, force: true });
}
