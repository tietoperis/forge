import { mkdir, open, readFile, readdir } from "node:fs/promises";
import { dirname, join, relative } from "node:path";
import { parse as parseYaml, stringify as stringifyYaml } from "yaml";
import { z } from "zod";
import {
  CriteriaSchema,
  DeviationSchema,
  FindingSchema,
  IntakeFileSchema,
  ProjectFileSchema,
  RequirementSchema,
  SessionsFileSchema,
  TaskGraphFileSchema,
  WorkPlanSchema,
  type ForgeEvent,
} from "@forge/shared";
import { cleanupStaleTemp, writeFileAtomic } from "./atomic.ts";
import { StateError } from "./errors.ts";
import { EventLog, type NewEvent } from "./event-log.ts";
import { TrackedFile, listFiles } from "./integrity.ts";
import { assertRunId, forgePaths, type ForgePaths } from "./paths.ts";

/** Typed state documents and their schemas (SPEC ch. 4). */
const DOCS = {
  tasks: { path: (p: ForgePaths) => p.tasks, format: "json", schema: TaskGraphFileSchema },
  workplan: { path: (p: ForgePaths) => p.workplan, format: "json", schema: WorkPlanSchema },
  findings: { path: (p: ForgePaths) => p.findings, format: "json", schema: z.array(FindingSchema) },
  deviations: { path: (p: ForgePaths) => p.deviations, format: "json", schema: z.array(DeviationSchema) },
  requirements: { path: (p: ForgePaths) => p.requirements, format: "yaml", schema: z.array(RequirementSchema) },
  sessions: { path: (p: ForgePaths) => p.sessions, format: "json", schema: SessionsFileSchema },
  project: { path: (p: ForgePaths) => p.project, format: "json", schema: ProjectFileSchema },
  questions: { path: (p: ForgePaths) => p.questions, format: "json", schema: IntakeFileSchema },
  criteria: { path: (p: ForgePaths) => p.criteria, format: "yaml", schema: CriteriaSchema },
} as const;

export type DocName = keyof typeof DOCS;
export type StateDocs = { [K in DocName]: z.infer<(typeof DOCS)[K]["schema"]> };

const TEXTS = {
  snapshot: (p: ForgePaths) => p.snapshot,
  prompt: (p: ForgePaths) => p.prompt,
  spec: (p: ForgePaths) => p.spec,
  conventions: (p: ForgePaths) => p.conventions,
  plan: (p: ForgePaths) => p.plan,
} as const;
export type TextName = keyof typeof TEXTS;

/** One file change in a commit. */
export type StateWrite =
  | { [K in DocName]: { doc: K; value: StateDocs[K] } }[DocName]
  | { text: TextName; content: string }
  | { adr: number; content: string }
  /** A prompt attachment in .forge/intake/attachments/. */
  | { attachment: string; content: string };

const GITIGNORE = "log/\n";

async function readIfExists(path: string): Promise<string | undefined> {
  try {
    return await readFile(path, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    throw error;
  }
}

function issues(error: z.ZodError): string {
  return error.issues.map((i) => `${i.path.length > 0 ? i.path.join(".") : "(root)"}: ${i.message}`).join("; ");
}

/**
 * The only writer of .forge/ (SPEC ch. 4). Every state change goes through `commit`, which
 * appends the event first and then writes the files atomically.
 */
export class StateStore {
  readonly paths: ForgePaths;
  private readonly log: EventLog;
  /** Transcripts by path, for the log integrity check. */
  private readonly transcripts: Map<string, TrackedFile>;

  private constructor(paths: ForgePaths, log: EventLog, transcripts: Map<string, TrackedFile>) {
    this.paths = paths;
    this.log = log;
    this.transcripts = transcripts;
  }

  /**
   * Opens the project's state, creating .forge/ if needed. Removes temporary files of
   * interrupted writes and recovers a torn last line of the event log.
   */
  static async open(projectDir: string, options: { now?: () => Date } = {}): Promise<StateStore> {
    const paths = forgePaths(projectDir);
    await mkdir(paths.runsDir, { recursive: true });
    await cleanupStaleTemp(paths.root);
    if ((await readIfExists(paths.gitignore)) !== GITIGNORE) {
      await writeFileAtomic(paths.gitignore, GITIGNORE);
    }
    const log = await EventLog.open(paths.events, options.now === undefined ? {} : { now: options.now });
    const transcripts = new Map<string, TrackedFile>();
    for (const name of await listFiles(paths.runsDir)) {
      const path = join(paths.runsDir, name);
      transcripts.set(path, new TrackedFile(path, await readFile(path)));
    }
    return new StateStore(paths, log, transcripts);
  }

  /** Reads a typed document; undefined if it does not exist yet. */
  async read<K extends DocName>(name: K): Promise<StateDocs[K] | undefined> {
    const spec = DOCS[name];
    const path = spec.path(this.paths);
    const text = await readIfExists(path);
    if (text === undefined) return undefined;
    let raw: unknown;
    try {
      raw = spec.format === "json" ? JSON.parse(text) : parseYaml(text);
    } catch (error) {
      throw new StateError(path, `not valid ${spec.format.toUpperCase()}`, { cause: error });
    }
    const result = spec.schema.safeParse(raw);
    if (!result.success) throw new StateError(path, issues(result.error));
    return result.data as StateDocs[K];
  }

  /** Reads a text file (snapshot.md, spec.md, plan.md…); undefined if missing. */
  async readText(name: TextName): Promise<string | undefined> {
    return readIfExists(TEXTS[name](this.paths));
  }

  async readAttachment(name: string): Promise<string | undefined> {
    return readIfExists(this.paths.attachment(name));
  }

  /** Attachment file names, sorted. */
  async listAttachments(): Promise<string[]> {
    try {
      return (await readdir(this.paths.attachmentsDir)).sort();
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
      throw error;
    }
  }

  async readAdr(n: number): Promise<string | undefined> {
    return readIfExists(this.paths.adr(n));
  }

  /** ADR numbers present in .forge/decisions/, ascending. */
  async listAdrs(): Promise<number[]> {
    let names: string[];
    try {
      names = await readdir(this.paths.decisionsDir);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
      throw error;
    }
    return names
      .map((name) => /^ADR-(\d{3,})\.md$/.exec(name)?.[1])
      .filter((n): n is string => n !== undefined)
      .map(Number)
      .sort((a, b) => a - b);
  }

  private serialize(write: StateWrite): { path: string; data: string } {
    if ("doc" in write) {
      const spec = DOCS[write.doc];
      const path = spec.path(this.paths);
      const result = spec.schema.safeParse(write.value);
      if (!result.success) throw new StateError(path, `refusing to write invalid state: ${issues(result.error)}`);
      const data = spec.format === "json" ? `${JSON.stringify(result.data, null, 2)}\n` : stringifyYaml(result.data);
      return { path, data };
    }
    if ("text" in write) return { path: TEXTS[write.text](this.paths), data: write.content };
    if ("attachment" in write) return { path: this.paths.attachment(write.attachment), data: write.content };
    return { path: this.paths.adr(write.adr), data: write.content };
  }

  /**
   * Applies a state change: validates every write, appends the event, then writes the files
   * atomically in order. Nothing is written if validation fails. If a file write fails after
   * the event, the event stays in the log (rebuilding state from the log comes in v0.4).
   */
  async commit(event: NewEvent, writes: readonly StateWrite[] = []): Promise<ForgeEvent> {
    const prepared = writes.map((w) => this.serialize(w));
    const appended = await this.log.append(event);
    for (const { path, data } of prepared) {
      await mkdir(dirname(path), { recursive: true });
      await writeFileAtomic(path, data);
    }
    return appended;
  }

  /** Appends one record to an agent run's transcript .forge/log/runs/<runId>.jsonl (log only, not state). */
  async appendRunRecord(runId: string, record: unknown): Promise<void> {
    const path = this.paths.run(assertRunId(runId));
    const line = `${JSON.stringify(record)}\n`;
    let tracked = this.transcripts.get(path);
    if (tracked === undefined) {
      tracked = new TrackedFile(path);
      this.transcripts.set(path, tracked);
    }
    const handle = await open(path, "a");
    try {
      await handle.write(line);
      tracked.update(line);
      await handle.sync();
    } finally {
      await handle.close();
    }
  }

  /**
   * Checks that .forge/log/ holds exactly what this store wrote (SPEC ch. 12). The log is
   * outside git, so the diff check cannot see it. Returns the violations; empty when intact.
   */
  async verifyLogIntegrity(): Promise<string[]> {
    const violations: string[] = [];
    const tracked = [this.log.tracked, ...this.transcripts.values()];
    for (const file of tracked) {
      const problem = await file.verify();
      if (problem !== null) violations.push(`${relative(this.paths.root, file.path)}: ${problem}`);
    }
    const known = new Set(tracked.map((f) => relative(this.paths.logDir, f.path)));
    for (const name of await listFiles(this.paths.logDir)) {
      if (!known.has(name)) violations.push(`${relative(this.paths.root, join(this.paths.logDir, name))}: unexpected file`);
    }
    return violations;
  }

  /** All events, validated. */
  async events(): Promise<ForgeEvent[]> {
    return this.log.read();
  }

  async close(): Promise<void> {
    await this.log.close();
  }
}
