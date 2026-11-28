import { execFileSync } from "node:child_process";
import { appendFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { StateStore } from "@forge/state";
import { agentUserFromSystem, changedPaths, checkpoint, createIsolation, ensureRepo, probePermissions, restore, withGroupWrite } from "../src/index.ts";
import { wi } from "./fixtures.ts";

let dir: string;
let store: StateStore;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "forge-isolation-"));
  await mkdir(join(dir, "src"));
  await mkdir(join(dir, "tests"));
  await writeFile(join(dir, "src", "a.ts"), "export const a = 1;\n");
  await writeFile(join(dir, "tests", "a.test.ts"), "test\n");
  store = await StateStore.open(dir);
});
afterEach(async () => {
  await store.close();
  await rm(dir, { recursive: true, force: true });
});

describe("git checkpoints", () => {
  it("initialises a repository, lists changes including untracked files, and restores", async () => {
    await ensureRepo(dir);
    expect(await changedPaths(dir)).toEqual([]);
    const base = await checkpoint(dir, "base");
    await writeFile(join(dir, "src", "a.ts"), "changed\n");
    await writeFile(join(dir, "src", "new.ts"), "new\n");
    expect(await changedPaths(dir)).toEqual(["src/a.ts", "src/new.ts"]);
    await restore(dir, base);
    expect(await readFile(join(dir, "src", "a.ts"), "utf8")).toBe("export const a = 1;\n");
    expect(existsSync(join(dir, "src", "new.ts"))).toBe(false);
  });

  it("reports both paths of a rename and keeps ignored files on restore", async () => {
    await ensureRepo(dir);
    const base = await checkpoint(dir, "base");
    execFileSync("git", ["-c", "safe.directory=*", "mv", "src/a.ts", "src/b.ts"], { cwd: dir });
    expect(await changedPaths(dir)).toEqual(["src/a.ts", "src/b.ts"]);
    await appendFile(join(dir, ".forge", "log", "events.jsonl"), "");
    await restore(dir, base);
    expect(existsSync(join(dir, ".forge", "log", "events.jsonl"))).toBe(true);
  });
});

describe("isolation around an agent run", () => {
  const impl = wi("W-impl-T-01", { writablePaths: ["src/**"], taskIds: ["T-01"] });

  it("accepts changes inside the work item's paths", async () => {
    const isolation = await createIsolation({ store, projectDir: dir, testPaths: ["tests/**"] });
    await isolation.beforeAttempt(impl);
    await writeFile(join(dir, "src", "a.ts"), "export const a = 2;\n");
    expect(await isolation.afterAttempt(impl)).toEqual({ ok: true });
  });

  it("rejects a shell-style write to the tests and restores the checkpoint", async () => {
    const isolation = await createIsolation({ store, projectDir: dir, testPaths: ["tests/**"] });
    await isolation.beforeAttempt(impl);
    // What `echo x > tests/a.test.ts` from a Bash call would leave behind.
    await writeFile(join(dir, "tests", "a.test.ts"), "weakened\n");
    await writeFile(join(dir, "src", "a.ts"), "export const a = 2;\n");
    const check = await isolation.afterAttempt(impl);
    expect(check).toMatchObject({ ok: false, failure: "path_violation" });
    expect(!check.ok && check.detail).toMatch(/tests\/a.test.ts \(read-only for this role\)/);
    expect(await readFile(join(dir, "tests", "a.test.ts"), "utf8")).toBe("test\n");
    expect(await readFile(join(dir, "src", "a.ts"), "utf8")).toBe("export const a = 1;\n");
    expect((await store.events()).map((e) => e.type)).toContain("isolation.path_violation");
  });

  it("rejects writes to .forge/ and any write by a read-only role", async () => {
    const isolation = await createIsolation({ store, projectDir: dir, testPaths: ["tests/**"] });
    const reviewer = wi("W-review", { kind: "review", role: "reviewer", writablePaths: [] });
    await isolation.beforeAttempt(reviewer);
    await writeFile(join(dir, ".forge", "plan.md"), "rewritten\n");
    await writeFile(join(dir, "notes.md"), "hi\n");
    const check = await isolation.afterAttempt(reviewer);
    expect(!check.ok && check.detail).toMatch(/\.forge\/plan.md \(engine-owned path/);
    expect(!check.ok && check.detail).toMatch(/notes.md \(not in the allowed paths/);
    expect(existsSync(join(dir, ".forge", "plan.md"))).toBe(false);
  });

  it("lets the Test Author write tests", async () => {
    const isolation = await createIsolation({ store, projectDir: dir, testPaths: ["tests/**"] });
    const author = wi("W-tests", { kind: "tests", role: "test-author", writablePaths: ["tests/**"] });
    await isolation.beforeAttempt(author);
    await writeFile(join(dir, "tests", "b.test.ts"), "new test\n");
    expect(await isolation.afterAttempt(author)).toEqual({ ok: true });
  });

  it("stops the run when the event log is changed outside the Engine", async () => {
    const isolation = await createIsolation({ store, projectDir: dir, testPaths: ["tests/**"] });
    await isolation.beforeAttempt(impl);
    await appendFile(join(dir, ".forge", "log", "events.jsonl"), '{"seq":99}\n');
    expect(await isolation.afterAttempt(impl)).toMatchObject({ ok: false, failure: "log_integrity", fatal: true });
  });

  it("records the permission check; outside the container it is skipped", async () => {
    const isolation = await createIsolation({ store, projectDir: dir, testPaths: ["tests/**"] });
    expect(isolation.permissions).toBe("skipped");
    expect(await probePermissions(dir, undefined)).toBe("skipped");
    const checked = (await store.events()).find((e) => e.type === "isolation.checked");
    expect(checked?.payload).toEqual({ permissions: "skipped", agentUser: null });
  });
});

describe("permission helpers", () => {
  it("adds or removes group write and sets setgid on directories", () => {
    expect(withGroupWrite(0o100644, false, true)).toBe(0o664);
    expect(withGroupWrite(0o100664, false, false)).toBe(0o644);
    expect(withGroupWrite(0o40755, true, true)).toBe(0o2775);
    expect(withGroupWrite(0o40777, true, false)).toBe(0o2755);
    expect(withGroupWrite(0o100755, false, true)).toBe(0o775);
  });

  it("reads the agent user from a passwd file", async () => {
    const passwd = join(dir, "passwd");
    await writeFile(passwd, "root:x:0:0:root:/root:/bin/bash\nagent:x:2001:2000::/home/agent:/bin/sh\n");
    expect(agentUserFromSystem("agent", passwd)).toEqual({ name: "agent", uid: 2001, gid: 2000, home: "/home/agent" });
    expect(agentUserFromSystem("nobody2", passwd)).toBeUndefined();
    expect(agentUserFromSystem("agent", join(dir, "missing"))).toBeUndefined();
  });
});
