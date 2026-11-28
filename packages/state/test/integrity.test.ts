import { appendFile, mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { StateStore, forgePaths } from "../src/index.ts";
import { tempDir } from "./helpers.ts";

let dir: string;
let cleanup: () => Promise<void>;
let store: StateStore;
beforeEach(async () => {
  ({ dir, cleanup } = await tempDir("integrity"));
  store = await StateStore.open(dir);
  await store.commit({ type: "a.one" });
  await store.appendRunRecord("run-1", { n: 1 });
});
afterEach(async () => {
  await store.close();
  await cleanup();
});

describe("log integrity", () => {
  it("is intact after the store's own writes", async () => {
    await store.commit({ type: "a.two" });
    await store.appendRunRecord("run-1", { n: 2 });
    await store.appendRunRecord("run-2", { n: 1 });
    expect(await store.verifyLogIntegrity()).toEqual([]);
  });

  it("detects an event appended by someone else", async () => {
    await appendFile(forgePaths(dir).events, `${JSON.stringify({ seq: 1, ts: "2026-11-28T10:00:00.000Z", type: "fake.event", payload: null })}\n`);
    expect(await store.verifyLogIntegrity()).toEqual([expect.stringMatching(/^log\/events\.jsonl: size \d+, expected \d+$/)]);
  });

  it("detects a rewritten transcript of the same size", async () => {
    const path = forgePaths(dir).run("run-1");
    await writeFile(path, '{"n":9}\n');
    expect(await store.verifyLogIntegrity()).toEqual(["log/runs/run-1.jsonl: content changed"]);
  });

  it("detects a deleted log and an unexpected file", async () => {
    await writeFile(forgePaths(dir).events, "");
    await mkdir(join(forgePaths(dir).logDir, "x"), { recursive: true });
    await writeFile(join(forgePaths(dir).logDir, "x", "planted.txt"), "hi");
    const violations = await store.verifyLogIntegrity();
    expect(violations).toContain("log/events.jsonl: size 0, expected " + violations[0]!.split("expected ")[1]);
    expect(violations).toContain("log/x/planted.txt: unexpected file");
  });

  it("tracks files that existed before the store was opened", async () => {
    await store.close();
    store = await StateStore.open(dir);
    expect(await store.verifyLogIntegrity()).toEqual([]);
    await appendFile(forgePaths(dir).run("run-1"), "tampered\n");
    expect(await store.verifyLogIntegrity()).toEqual([expect.stringMatching(/^log\/runs\/run-1\.jsonl: size/)]);
  });
});
