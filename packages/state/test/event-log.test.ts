import { appendFile, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { EventLog, StateError } from "../src/index.ts";
import { runAndKill, tempDir } from "./helpers.ts";

let dir: string;
let path: string;
let cleanup: () => Promise<void>;
beforeEach(async () => {
  ({ dir, cleanup } = await tempDir("events"));
  path = join(dir, "events.jsonl");
});
afterEach(async () => cleanup());

const fixed = () => new Date("2026-11-27T10:00:00.000Z");

describe("EventLog", () => {
  it("numbers events from 0 and writes one JSON line each", async () => {
    const log = await EventLog.open(path, { now: fixed });
    const first = await log.append({ type: "task.started", payload: { taskId: "T-01" } });
    const second = await log.append({ type: "task.done" });
    await log.close();
    expect(first).toEqual({ seq: 0, ts: "2026-11-27T10:00:00.000Z", type: "task.started", payload: { taskId: "T-01" } });
    expect(second.seq).toBe(1);
    expect(second.payload).toBeNull();
    const lines = (await readFile(path, "utf8")).split("\n");
    expect(lines).toHaveLength(3);
    expect(lines[2]).toBe("");
    expect(JSON.parse(lines[0]!)).toEqual(first);
  });

  it("continues seq after reopening", async () => {
    const log = await EventLog.open(path);
    await log.append({ type: "a.one" });
    await log.append({ type: "a.two" });
    await log.close();
    const reopened = await EventLog.open(path);
    expect((await reopened.append({ type: "a.three" })).seq).toBe(2);
    expect((await reopened.read()).map((e) => e.type)).toEqual(["a.one", "a.two", "a.three"]);
    await reopened.close();
  });

  it("keeps the order of concurrent appends", async () => {
    const log = await EventLog.open(path);
    const appended = await Promise.all(Array.from({ length: 50 }, (_, i) => log.append({ type: "t.x", payload: i })));
    expect(appended.map((e) => e.seq)).toEqual(appended.map((e) => e.payload));
    expect((await log.read()).map((e) => e.payload)).toEqual(Array.from({ length: 50 }, (_, i) => i));
    await log.close();
  });

  it("rejects an invalid event without using up a seq", async () => {
    const log = await EventLog.open(path);
    await expect(log.append({ type: "nodot" })).rejects.toThrow(StateError);
    expect((await log.append({ type: "ok.event" })).seq).toBe(0);
    await log.close();
  });

  it("treats a broken line in the middle as corruption", async () => {
    const log = await EventLog.open(path);
    await log.append({ type: "a.one" });
    await log.close();
    await appendFile(path, "{not json\n");
    await expect(EventLog.open(path)).rejects.toThrow(/line 2 is not valid JSON/);
  });

  it("rejects a gap in seq", async () => {
    await writeFile(path, `${JSON.stringify({ seq: 1, ts: "2026-11-27T10:00:00.000Z", type: "a.b", payload: null })}\n`);
    await expect(EventLog.open(path)).rejects.toThrow(/seq 1, expected 0/);
  });

  it("truncates a torn last line and records log.recovered", async () => {
    const log = await EventLog.open(path, { now: fixed });
    await log.append({ type: "a.one" });
    await log.close();
    await appendFile(path, '{"seq":1,"ts":"2026-11-27T10:0');
    const reopened = await EventLog.open(path, { now: fixed });
    const events = await reopened.read();
    expect(events.map((e) => e.type)).toEqual(["a.one", "log.recovered"]);
    expect(events[1]!.payload).toEqual({ droppedBytes: 30, dropped: '{"seq":1,"ts":"2026-11-27T10:0' });
    expect((await reopened.append({ type: "a.two" })).seq).toBe(2);
    await reopened.close();
  });

  it("keeps only the first kilobyte of a long torn line", async () => {
    await writeFile(path, "y".repeat(5000));
    const log = await EventLog.open(path);
    const [recovered] = await log.read();
    expect(recovered!.payload).toEqual({ droppedBytes: 5000, dropped: "y".repeat(1024) });
    await log.close();
  });
});

// SIGKILL cannot interrupt a write() already in the kernel, so killed appends rarely tear a line;
// torn lines (power loss, full disk) are covered by the deterministic tests above.
describe("interrupted append (SIGKILL at a random point)", () => {
  it("reopens to a valid log with contiguous seq", async () => {
    let recoveries = 0;
    for (let round = 0; round < 10; round++) {
      await runAndKill("event-appender.ts", [path], 2 + ((round * 5) % 20));
      const log = await EventLog.open(path);
      const events = await log.read();
      expect(events.map((e) => e.seq)).toEqual(events.map((_, i) => i));
      recoveries = events.filter((e) => e.type === "log.recovered").length;
      await log.close();
    }
    console.info(`interrupted-append test: ${recoveries}/10 kills left a torn line`);
  }, 60_000);
});
