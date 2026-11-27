import { readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { cleanupStaleTemp, isTempFile, writeFileAtomic } from "../src/index.ts";
import { runAndKill, tempDir } from "./helpers.ts";

let dir: string;
let cleanup: () => Promise<void>;
beforeEach(async () => ({ dir, cleanup } = await tempDir("atomic")));
afterEach(async () => cleanup());

describe("writeFileAtomic", () => {
  it("creates and replaces a file without leaving temporary files", async () => {
    const path = join(dir, "state.json");
    await writeFileAtomic(path, "one");
    await writeFileAtomic(path, "two");
    expect(await readFile(path, "utf8")).toBe("two");
    expect(await readdir(dir)).toEqual(["state.json"]);
  });

  it("keeps the old content when the write fails before the rename", async () => {
    const path = join(dir, "state.json");
    await writeFile(path, "old");
    const failure = writeFileAtomic(path, "new", {
      beforeRename: () => {
        throw new Error("simulated crash");
      },
    });
    await expect(failure).rejects.toThrow("simulated crash");
    expect(await readFile(path, "utf8")).toBe("old");
    expect(await readdir(dir)).toEqual(["state.json"]);
  });

  it("fails without touching anything when the directory is missing", async () => {
    await expect(writeFileAtomic(join(dir, "missing", "x.json"), "x")).rejects.toThrow(/ENOENT/);
    expect(await readdir(dir)).toEqual([]);
  });
});

describe("cleanupStaleTemp", () => {
  it("removes only temporary files, also in subdirectories", async () => {
    const path = join(dir, "state.json");
    let temp = "";
    await writeFile(path, "old");
    await writeFileAtomic(path, "new", {
      beforeRename: async (t) => {
        temp = t;
        // Simulate a crash: copy the finished temp file aside so it survives the cleanup in catch.
        await writeFile(`${t}.copy`, "new");
        throw new Error("crash");
      },
    }).catch(() => undefined);
    const stale = `${temp}.copy`;
    expect(isTempFile(join(stale).split("/").pop()!)).toBe(true);
    expect(await cleanupStaleTemp(dir)).toEqual([stale]);
    expect(await readdir(dir)).toEqual(["state.json"]);
    expect(await cleanupStaleTemp(join(dir, "nope"))).toEqual([]);
  });
});

describe("interrupted write (SIGKILL at a random point)", () => {
  it("always leaves either the complete old or the complete new content", async () => {
    const path = join(dir, "big.txt");
    const a = Buffer.alloc(1 << 20, "a");
    const b = Buffer.alloc(1 << 20, "b");
    await writeFile(path, a);
    let staleSeen = 0;
    for (let round = 0; round < 20; round++) {
      await runAndKill("atomic-writer.ts", [path], 1 + ((round * 7) % 25));
      const content = await readFile(path);
      expect(content.equals(a) || content.equals(b), `round ${round}: torn content`).toBe(true);
      staleSeen += (await cleanupStaleTemp(dir)).length;
      expect(await readdir(dir)).toEqual(["big.txt"]);
    }
    // Not asserted (timing dependent), but shows whether kills landed mid-write.
    console.info(`interrupted-write test: ${staleSeen}/20 kills left a temporary file`);
  }, 60_000);
});
