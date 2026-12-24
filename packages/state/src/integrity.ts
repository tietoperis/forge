import { createHash, type Hash } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import { join, relative } from "node:path";

/**
 * Running size and SHA-256 of a file the Engine alone appends to. Comparing it with the file
 * on disk shows whether anyone else wrote to it (SPEC ch. 12, log integrity).
 */
export class TrackedFile {
  readonly path: string;
  private size = 0;
  private readonly hash: Hash = createHash("sha256");

  constructor(path: string, initial: Buffer = Buffer.alloc(0)) {
    this.path = path;
    this.update(initial);
  }

  update(data: Buffer | string): void {
    const buffer = typeof data === "string" ? Buffer.from(data, "utf8") : data;
    this.size += buffer.length;
    this.hash.update(buffer);
  }

  /** null when the file matches what the Engine wrote, otherwise the reason. */
  async verify(): Promise<string | null> {
    let content: Buffer;
    try {
      content = await readFile(this.path);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return "deleted";
      throw error;
    }
    if (content.length !== this.size) return `size ${content.length}, expected ${this.size}`;
    const actual = createHash("sha256").update(content).digest("hex");
    return actual === this.hash.copy().digest("hex") ? null : "content changed";
  }
}

/** Files under `dir`, recursively, as paths relative to it. */
export async function listFiles(dir: string): Promise<string[]> {
  try {
    const entries = await readdir(dir, { withFileTypes: true, recursive: true });
    return entries.filter((e) => e.isFile()).map((e) => relative(dir, join(e.parentPath, e.name))).sort();
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
}
