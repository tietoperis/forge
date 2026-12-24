import { createInterface, type Interface } from "node:readline";
import type { Readable, Writable } from "node:stream";

/**
 * Reads input line by line into a queue, so no line is lost while the CLI is busy (an agent
 * runs, or input is piped in faster than it is asked for).
 */
export class LineReader {
  readonly rl: Interface;
  private readonly queue: string[] = [];
  private waiting: ((line: string | null) => void) | undefined;
  private closed = false;
  private readonly output: Writable;

  constructor(input: Readable, output: Writable) {
    this.output = output;
    this.rl = createInterface({ input, output, terminal: (output as { isTTY?: boolean }).isTTY === true });
    this.rl.on("line", (line) => {
      if (this.waiting !== undefined) {
        const resolve = this.waiting;
        this.waiting = undefined;
        resolve(line);
      } else this.queue.push(line);
    });
    this.rl.on("close", () => {
      this.closed = true;
      this.waiting?.(null);
      this.waiting = undefined;
    });
  }

  /** Writes the prompt and returns the next line, or null when the input has ended. */
  ask(prompt: string): Promise<string | null> {
    this.output.write(prompt);
    const next = this.queue.shift();
    if (next !== undefined) return Promise.resolve(next);
    if (this.closed) return Promise.resolve(null);
    return new Promise((resolve) => (this.waiting = resolve));
  }

  close(): void {
    this.rl.close();
  }
}
