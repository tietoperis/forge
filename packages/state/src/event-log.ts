import { open, readFile, truncate, type FileHandle } from "node:fs/promises";
import { ForgeEventSchema, type ForgeEvent } from "@forge/shared";
import { StateError } from "./errors.ts";
import { TrackedFile } from "./integrity.ts";

/** Bytes of a torn line kept in the `log.recovered` event. */
const RECOVERED_PREVIEW_BYTES = 1024;

export type NewEvent = { type: string; payload?: unknown };

export type EventLogOptions = {
  /** Clock for timestamps; injectable for tests. */
  now?: () => Date;
};

type Parsed = { events: ForgeEvent[]; torn?: Buffer };

function parseLog(path: string, content: Buffer): Parsed {
  let body = content;
  let torn: Buffer | undefined;
  const lastNewline = content.lastIndexOf(0x0a);
  if (content.length > 0 && lastNewline !== content.length - 1) {
    torn = content.subarray(lastNewline + 1);
    body = content.subarray(0, lastNewline + 1);
  }
  const lines = body.toString("utf8").split("\n");
  lines.pop(); // after the final newline
  const events = lines.map((line, index) => {
    let raw: unknown;
    try {
      raw = JSON.parse(line);
    } catch (error) {
      throw new StateError(path, `line ${index + 1} is not valid JSON`, { cause: error });
    }
    const result = ForgeEventSchema.safeParse(raw);
    if (!result.success) {
      throw new StateError(path, `line ${index + 1} is not a valid event: ${result.error.issues[0]?.message ?? ""}`);
    }
    if (result.data.seq !== index) {
      throw new StateError(path, `line ${index + 1} has seq ${result.data.seq}, expected ${index}`);
    }
    return result.data;
  });
  return torn === undefined ? { events } : { events, torn };
}

async function readIfExists(path: string): Promise<Buffer> {
  try {
    return await readFile(path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return Buffer.alloc(0);
    throw error;
  }
}

/**
 * The append-only event log .forge/log/events.jsonl (SPEC ch. 4). One JSON event per line,
 * seq from 0 without gaps. Appends are serialized and fsynced.
 */
export class EventLog {
  readonly path: string;
  private nextSeq: number;
  private readonly handle: FileHandle;
  private readonly now: () => Date;
  private queue: Promise<unknown> = Promise.resolve();
  private failure: unknown;
  /** What this process knows the file contains; see `verify`. */
  readonly tracked: TrackedFile;

  private constructor(path: string, nextSeq: number, handle: FileHandle, now: () => Date, tracked: TrackedFile) {
    this.path = path;
    this.nextSeq = nextSeq;
    this.handle = handle;
    this.now = now;
    this.tracked = tracked;
  }

  /**
   * Opens the log, creating it if missing. A torn last line (an append cut by a crash) is
   * truncated and recorded as a `log.recovered` event; a broken line elsewhere is an error.
   */
  static async open(path: string, options: EventLogOptions = {}): Promise<EventLog> {
    const content = await readIfExists(path);
    const { events, torn } = parseLog(path, content);
    const kept = torn === undefined ? content : content.subarray(0, content.length - torn.length);
    if (torn !== undefined) await truncate(path, kept.length);
    const handle = await open(path, "a");
    const log = new EventLog(path, events.length, handle, options.now ?? (() => new Date()), new TrackedFile(path, kept));
    if (torn !== undefined) {
      await log.append({
        type: "log.recovered",
        payload: {
          droppedBytes: torn.length,
          dropped: torn.subarray(0, RECOVERED_PREVIEW_BYTES).toString("utf8"),
        },
      });
    }
    return log;
  }

  /** Appends one event and returns it with its seq and timestamp. */
  append(event: NewEvent): Promise<ForgeEvent> {
    const task = this.queue.then(() => this.write(event));
    this.queue = task.catch(() => undefined);
    return task;
  }

  private async write(event: NewEvent): Promise<ForgeEvent> {
    if (this.failure !== undefined) {
      throw new StateError(this.path, "an earlier append failed; reopen the log", { cause: this.failure });
    }
    const result = ForgeEventSchema.safeParse({
      seq: this.nextSeq,
      ts: this.now().toISOString(),
      type: event.type,
      payload: event.payload ?? null,
    });
    if (!result.success) {
      throw new StateError(this.path, `invalid event: ${result.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}`);
    }
    const line = `${JSON.stringify(result.data)}\n`;
    try {
      await this.handle.write(line);
      this.tracked.update(line);
      await this.handle.sync();
    } catch (error) {
      // The file may now end in a torn line; only a reopen can recover it.
      this.failure = error;
      throw error;
    }
    this.nextSeq += 1;
    return result.data;
  }

  /** All events in the log, validated. Waits for pending appends. */
  async read(): Promise<ForgeEvent[]> {
    await this.queue;
    const { events, torn } = parseLog(this.path, await readIfExists(this.path));
    if (torn !== undefined) throw new StateError(this.path, "log ends in a torn line");
    return events;
  }

  async close(): Promise<void> {
    await this.queue;
    await this.handle.close();
  }
}
