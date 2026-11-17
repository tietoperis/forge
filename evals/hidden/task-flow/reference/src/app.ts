// Reference implementation of the task-flow spec (evals/specs/task-flow/spec.md).
// Hand-checked against the spec; used only to validate the hidden test suite.
// Runs on Node 24 type stripping: no build step and no npm dependencies.
import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { IncomingMessage, ServerResponse } from "node:http";

export const TIME_ZONE = "Europe/Helsinki";
export const MAX_NAME_LENGTH = 100;
export const MAX_TITLE_LENGTH = 150;
export const RECENT_LIMIT = 5;
export const STATUSES = ["todo", "in_progress", "done"] as const;
export const PRIORITIES = ["low", "medium", "high"] as const;

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

// ---------- dates ----------

/** Today's calendar date (YYYY-MM-DD) in the application time zone, independent of the server's TZ. */
export function todayIn(now: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

export function isCalendarDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}

type Row = Record<string, any>;

export function isOverdue(task: Row, today: string): boolean {
  return task.due_date !== null && task.due_date < today && task.status !== "done";
}

// ---------- database ----------

export function openDb(path: string, now: () => Date = () => new Date()): DatabaseSync {
  const db = new DatabaseSync(path);
  db.exec("PRAGMA busy_timeout = 5000");
  db.exec("PRAGMA foreign_keys = ON");
  db.exec(`
    CREATE TABLE IF NOT EXISTS projects (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      name_key TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS projects_name_key ON projects(name_key);
    CREATE TABLE IF NOT EXISTS tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      project_id INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      status TEXT NOT NULL,
      priority TEXT NOT NULL,
      due_date TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
  `);
  seed(db, now());
  return db;
}

/** Inserts sample data once, when the database is first initialised. */
function seed(db: DatabaseSync, now: Date) {
  if (db.prepare("SELECT 1 FROM meta WHERE key = 'seeded'").get()) return;
  const today = todayIn(now);
  const ts = now.toISOString();
  const projects: [string, string][] = [
    ["Website Redesign", "New marketing site with a refreshed visual identity."],
    ["Mobile App", "First release of the companion app for iOS and Android."],
    ["Personal", ""],
  ];
  // [project index, title, status, priority, due date offset in days or null]
  const tasks: [number, string, string, string, number | null][] = [
    [0, "Collect content from stakeholders", "done", "medium", -20],
    [0, "Design homepage wireframes", "in_progress", "high", 3],
    [0, "Write copy for the pricing page", "todo", "medium", -30],
    [0, "Set up analytics", "todo", "low", null],
    [0, "Accessibility audit", "todo", "high", 14],
    [1, "Define MVP feature list", "done", "high", -40],
    [1, "Implement login screen", "in_progress", "medium", 7],
    [1, "Fix crash on startup", "todo", "high", -365],
    [1, "Prepare app store screenshots", "todo", "low", null],
    [2, "Renew passport", "todo", "medium", 30],
    [2, "Read 'Designing Data-Intensive Applications'", "in_progress", "low", null],
    [2, "Plan summer holiday", "done", "low", null],
  ];
  db.exec("BEGIN IMMEDIATE");
  try {
    const ids = projects.map(([name, description]) =>
      Number(db.prepare("INSERT INTO projects (name, name_key, description, created_at, updated_at) VALUES (?, ?, ?, ?, ?)")
        .run(name, nameKey(name), description, ts, ts).lastInsertRowid));
    for (const [p, title, status, priority, offset] of tasks) {
      db.prepare("INSERT INTO tasks (title, description, project_id, status, priority, due_date, created_at, updated_at) VALUES (?, '', ?, ?, ?, ?, ?, ?)")
        .run(title, ids[p], status, priority, offset === null ? null : addDays(today, offset), ts, ts);
    }
    db.prepare("INSERT INTO meta (key, value) VALUES ('seeded', ?)").run(ts);
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}

// ---------- validation ----------

const nameKey = (name: string) => name.trim().toLowerCase();

function projectName(v: unknown): string {
  if (typeof v !== "string") throw new HttpError(400, "name is required and must be a string");
  const name = v.trim();
  if (name.length < 1 || name.length > MAX_NAME_LENGTH) throw new HttpError(400, `name must be 1-${MAX_NAME_LENGTH} characters`);
  return name;
}

function taskTitle(v: unknown): string {
  if (typeof v !== "string") throw new HttpError(400, "title is required and must be a string");
  if (v.trim().length < 1 || v.length > MAX_TITLE_LENGTH) throw new HttpError(400, `title must be 1-${MAX_TITLE_LENGTH} characters`);
  return v;
}

function description(v: unknown): string {
  if (v === undefined || v === null) return "";
  if (typeof v !== "string") throw new HttpError(400, "description must be a string");
  return v;
}

function enumValue<T extends string>(v: unknown, values: readonly T[], field: string): T {
  if (typeof v !== "string" || !values.includes(v as T)) throw new HttpError(400, `${field} must be one of ${values.join(", ")}`);
  return v as T;
}

function dueDate(v: unknown): string | null {
  if (v === null) return null;
  if (typeof v !== "string" || !isCalendarDate(v)) throw new HttpError(400, "dueDate must be a date in the form YYYY-MM-DD or null");
  return v;
}

const pathId = (s: string): number => {
  if (!/^[1-9]\d*$/.test(s)) throw new HttpError(404, "not found");
  return Number(s);
};

function requireObject(body: unknown): Record<string, unknown> {
  if (typeof body !== "object" || body === null || Array.isArray(body)) throw new HttpError(400, "body must be a JSON object");
  return body as Record<string, unknown>;
}

// ---------- handlers ----------

export function createHandler(db: DatabaseSync, now: () => Date = () => new Date(), publicDir?: string) {
  const one = (sql: string, ...args: any[]) => db.prepare(sql).get(...args) as Row | undefined;
  const all = (sql: string, ...args: any[]) => db.prepare(sql).all(...args) as Row[];
  const run = (sql: string, ...args: any[]) => db.prepare(sql).run(...args);
  const tx = <T>(fn: () => T): T => {
    db.exec("BEGIN IMMEDIATE");
    try {
      const out = fn();
      db.exec("COMMIT");
      return out;
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  };

  const PROJECT_SQL = `
    SELECT p.*,
      (SELECT COUNT(*) FROM tasks t WHERE t.project_id = p.id) AS total,
      (SELECT COUNT(*) FROM tasks t WHERE t.project_id = p.id AND t.status = 'done') AS completed
    FROM projects p`;
  const projectOut = (r: Row) => ({
    id: r.id,
    name: r.name,
    description: r.description,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    taskCount: r.total,
    completedCount: r.completed,
    remainingCount: r.total - r.completed,
    completionPercentage: r.total === 0 ? 0 : (r.completed / r.total) * 100,
  });
  const project = (id: number) => {
    const r = one(`${PROJECT_SQL} WHERE p.id = ?`, id);
    if (!r) throw new HttpError(404, `project ${id} not found`);
    return r;
  };
  const projectRef = (v: unknown): number => {
    if (typeof v !== "number" || !Number.isInteger(v) || v <= 0 || !one("SELECT 1 FROM projects WHERE id = ?", v)) {
      if (typeof v !== "number" && typeof v !== "string") throw new HttpError(400, "projectId is required");
      throw new HttpError(404, `project ${v} not found`);
    }
    return v;
  };
  const assertNameFree = (name: string, exceptId: number | null) => {
    const r = one("SELECT id FROM projects WHERE name_key = ?", nameKey(name));
    if (r && r.id !== exceptId) throw new HttpError(409, `a project named "${name}" already exists`);
  };

  const TASK_SQL = "SELECT t.*, p.name AS project_name FROM tasks t LEFT JOIN projects p ON p.id = t.project_id";
  const taskOut = (r: Row, today: string) => ({
    id: r.id,
    title: r.title,
    description: r.description,
    projectId: r.project_id,
    projectName: r.project_name ?? null,
    status: r.status,
    priority: r.priority,
    dueDate: r.due_date ?? null,
    overdue: isOverdue(r, today),
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  });
  const task = (id: number) => {
    const r = one(`${TASK_SQL} WHERE t.id = ?`, id);
    if (!r) throw new HttpError(404, `task ${id} not found`);
    return r;
  };

  const SORTS: Record<string, string> = {
    createdAt: "t.created_at DESC, t.id DESC",
    dueDate: "t.due_date IS NULL, t.due_date ASC, t.id ASC",
    priority: "CASE t.priority WHEN 'high' THEN 0 WHEN 'medium' THEN 1 ELSE 2 END, t.updated_at DESC, t.id DESC",
  };
  const DEFAULT_ORDER = "t.updated_at DESC, t.id DESC";

  const listTasks = (q: URLSearchParams) => {
    const where: string[] = [];
    const args: any[] = [];
    const search = q.get("search");
    if (search !== null && search !== "") {
      where.push("instr(lower(t.title), lower(?)) > 0");
      args.push(search);
    }
    const pid = q.get("projectId");
    if (pid !== null && pid !== "") {
      if (!/^[1-9]\d*$/.test(pid)) throw new HttpError(400, "projectId must be an id");
      where.push("t.project_id = ?");
      args.push(Number(pid));
    }
    const status = q.get("status");
    if (status !== null && status !== "") {
      where.push("t.status = ?");
      args.push(enumValue(status, STATUSES, "status"));
    }
    const priority = q.get("priority");
    if (priority !== null && priority !== "") {
      where.push("t.priority = ?");
      args.push(enumValue(priority, PRIORITIES, "priority"));
    }
    const from = q.get("dueFrom");
    if (from !== null && from !== "") {
      if (!isCalendarDate(from)) throw new HttpError(400, "dueFrom must be YYYY-MM-DD");
      where.push("t.due_date IS NOT NULL AND t.due_date >= ?");
      args.push(from);
    }
    const to = q.get("dueTo");
    if (to !== null && to !== "") {
      if (!isCalendarDate(to)) throw new HttpError(400, "dueTo must be YYYY-MM-DD");
      where.push("t.due_date IS NOT NULL AND t.due_date <= ?");
      args.push(to);
    }
    const sort = q.get("sort");
    if (sort !== null && sort !== "" && !SORTS[sort]) throw new HttpError(400, `sort must be one of ${Object.keys(SORTS).join(", ")}`);
    const order = sort ? SORTS[sort] : DEFAULT_ORDER;
    const filter = where.length ? `WHERE ${where.map((w) => `(${w})`).join(" AND ")}` : "";
    return all(`${TASK_SQL} ${filter} ORDER BY ${order}`, ...args);
  };

  const dashboard = (today: string) => {
    const tasks = all(TASK_SQL);
    const count = (f: (t: Row) => boolean) => tasks.filter(f).length;
    return {
      projectCount: (one("SELECT COUNT(*) AS n FROM projects") as Row).n,
      taskCount: tasks.length,
      completedCount: count((t) => t.status === "done"),
      pendingCount: count((t) => t.status !== "done"),
      overdueCount: count((t) => isOverdue(t, today)),
      recentTasks: all(`${TASK_SQL} ORDER BY t.updated_at DESC, t.id DESC LIMIT ?`, RECENT_LIMIT).map((t) => taskOut(t, today)),
      byStatus: Object.fromEntries(STATUSES.map((s) => [s, count((t) => t.status === s)])),
      byPriority: Object.fromEntries(PRIORITIES.map((p) => [p, count((t) => t.priority === p)])),
    };
  };

  type Result = { status: number; body?: unknown; html?: string };

  const route = (method: string, parts: string[], query: URLSearchParams, body: any): Result => {
    const today = todayIn(now());
    const ts = now().toISOString();
    if (method === "GET" && parts.length === 1 && parts[0] === "health") return { status: 200, body: { status: "ok" } };
    if (method === "GET" && (parts.length === 0 || (parts.length === 1 && parts[0] === "index.html"))) {
      return { status: 200, html: readFileSync(join(publicDir ?? join(import.meta.dirname, "..", "public"), "index.html"), "utf8") };
    }
    if (parts[0] !== "api") throw new HttpError(404, "route not found");
    const [, res, id] = parts;
    const n = parts.length;

    if (res === "dashboard" && n === 2 && method === "GET") return { status: 200, body: dashboard(today) };

    if (res === "projects") {
      if (n === 2 && method === "POST") {
        const b = requireObject(body);
        const name = projectName(b.name);
        const desc = description(b.description);
        return tx(() => {
          assertNameFree(name, null);
          const info = run("INSERT INTO projects (name, name_key, description, created_at, updated_at) VALUES (?, ?, ?, ?, ?)", name, nameKey(name), desc, ts, ts);
          return { status: 201, body: projectOut(project(Number(info.lastInsertRowid))) };
        });
      }
      if (n === 2 && method === "GET") return { status: 200, body: all(`${PROJECT_SQL} ORDER BY p.name COLLATE NOCASE, p.id`).map(projectOut) };
      if (n === 3 && method === "GET") return { status: 200, body: projectOut(project(pathId(id))) };
      if (n === 3 && method === "PATCH") {
        const p = project(pathId(id));
        const b = requireObject(body);
        const name = b.name === undefined ? p.name : projectName(b.name);
        const desc = b.description === undefined ? p.description : description(b.description);
        return tx(() => {
          assertNameFree(name, p.id);
          run("UPDATE projects SET name = ?, name_key = ?, description = ?, updated_at = ? WHERE id = ?", name, nameKey(name), desc, ts, p.id);
          return { status: 200, body: projectOut(project(p.id)) };
        });
      }
      if (n === 3 && method === "DELETE") {
        return tx(() => {
          const p = project(pathId(id));
          run("DELETE FROM projects WHERE id = ?", p.id);
          return { status: 204 };
        });
      }
    }

    if (res === "tasks") {
      if (n === 2 && method === "POST") {
        const b = requireObject(body);
        const title = taskTitle(b.title);
        const desc = description(b.description);
        const status = b.status === undefined ? "todo" : enumValue(b.status, STATUSES, "status");
        const priority = b.priority === undefined ? "medium" : enumValue(b.priority, PRIORITIES, "priority");
        const due = b.dueDate === undefined ? null : dueDate(b.dueDate);
        const projectId = projectRef(b.projectId);
        const info = run(
          "INSERT INTO tasks (title, description, project_id, status, priority, due_date, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
          title, desc, projectId, status, priority, due, ts, ts,
        );
        return { status: 201, body: taskOut(task(Number(info.lastInsertRowid)), today) };
      }
      if (n === 2 && method === "GET") return { status: 200, body: listTasks(query).map((t) => taskOut(t, today)) };
      if (n === 3 && method === "GET") return { status: 200, body: taskOut(task(pathId(id)), today) };
      if (n === 3 && method === "PATCH") {
        const t = task(pathId(id));
        const b = requireObject(body);
        const next = {
          title: b.title === undefined ? t.title : taskTitle(b.title),
          description: b.description === undefined ? t.description : description(b.description),
          status: b.status === undefined ? t.status : enumValue(b.status, STATUSES, "status"),
          priority: b.priority === undefined ? t.priority : enumValue(b.priority, PRIORITIES, "priority"),
          due: b.dueDate === undefined ? t.due_date : dueDate(b.dueDate),
          projectId: b.projectId === undefined ? t.project_id : projectRef(b.projectId),
        };
        run(
          "UPDATE tasks SET title = ?, description = ?, status = ?, priority = ?, due_date = ?, project_id = ?, updated_at = ? WHERE id = ?",
          next.title, next.description, next.status, next.priority, next.due, next.projectId, ts, t.id,
        );
        return { status: 200, body: taskOut(task(t.id), today) };
      }
      if (n === 3 && method === "DELETE") {
        const t = task(pathId(id));
        run("DELETE FROM tasks WHERE id = ?", t.id);
        return { status: 204 };
      }
    }
    throw new HttpError(404, "route not found");
  };

  return async (req: IncomingMessage, res: ServerResponse) => {
    const send = (status: number, body?: unknown) => {
      if (body === undefined) res.writeHead(status).end();
      else res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body));
    };
    try {
      const url = new URL(req.url ?? "/", "http://localhost");
      const parts = url.pathname.split("/").filter(Boolean);
      let body: unknown = undefined;
      if (req.method === "POST" || req.method === "PATCH") {
        const chunks: Buffer[] = [];
        let size = 0;
        for await (const c of req) {
          size += c.length;
          if (size > 100_000) throw new HttpError(413, "body too large");
          chunks.push(c as Buffer);
        }
        const text = Buffer.concat(chunks).toString("utf8");
        if (text.trim() !== "") {
          try {
            body = JSON.parse(text);
          } catch {
            throw new HttpError(400, "body is not valid JSON");
          }
        }
      }
      const r = route(req.method ?? "GET", parts, url.searchParams, body);
      if (r.html !== undefined) res.writeHead(r.status, { "content-type": "text/html; charset=utf-8" }).end(r.html);
      else send(r.status, r.body);
    } catch (e) {
      if (e instanceof HttpError) send(e.status, { error: e.message });
      else {
        console.error(e);
        send(500, { error: "internal server error" });
      }
    }
  };
}
