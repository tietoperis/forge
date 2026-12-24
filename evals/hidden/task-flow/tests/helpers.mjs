// Black-box helpers: start the implementation with `npm start` and talk to it over HTTP.
import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";

const IMPL = process.env.IMPL_DIR;
if (!IMPL) throw new Error("IMPL_DIR is not set");

let nextPort = 4600 + Math.floor(Math.random() * 400);

/** Calendar date (YYYY-MM-DD) of `now` in the given IANA time zone. */
export function dateIn(timeZone, now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export const helsinkiToday = () => dateIn("Europe/Helsinki");

export function addDays(date, days) {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/**
 * A server time zone whose current calendar date differs from Europe/Helsinki, so that an
 * implementation using the server's local date instead of Helsinki's is caught at any time of day.
 * Helsinki is UTC+2/+3: before 13:00 there, Pago Pago (UTC-11) is still on the previous day;
 * from 13:00 on, Kiritimati (UTC+14) is already on the next day.
 */
export function offsetTimeZone(now = new Date()) {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Helsinki", hour: "2-digit", hourCycle: "h23" }).format(now));
  const tz = hour < 13 ? "Pacific/Pago_Pago" : "Pacific/Kiritimati";
  assert.notEqual(dateIn(tz, now), dateIn("Europe/Helsinki", now), `test setup: ${tz} has the same date as Helsinki`);
  return tz;
}

/** Start the application; resolves once GET /health answers 200. */
export async function startServer({ dbPath, tz } = {}) {
  const port = nextPort++;
  const db = dbPath ?? join(mkdtempSync(join(tmpdir(), "taskflow-")), "taskflow.db");
  const child = spawn("npm", ["start"], {
    cwd: IMPL,
    env: { ...process.env, PORT: String(port), DATABASE_PATH: db, TZ: tz ?? offsetTimeZone() },
    detached: true,
    stdio: ["ignore", "pipe", "pipe"],
  });
  let log = "";
  child.stdout.on("data", (d) => (log += d));
  child.stderr.on("data", (d) => (log += d));
  const base = `http://127.0.0.1:${port}`;
  const deadline = Date.now() + 60_000;
  for (;;) {
    if (child.exitCode !== null) throw new Error(`application exited with ${child.exitCode}: ${log.slice(-1500)}`);
    try {
      const r = await fetch(`${base}/health`);
      if (r.status === 200) break;
    } catch {}
    if (Date.now() > deadline) {
      stop(child);
      throw new Error(`GET /health did not return 200 within 60 s: ${log.slice(-1500)}`);
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  return { base, db, child, stop: () => stop(child), log: () => log };
}

function stop(child) {
  try {
    process.kill(-child.pid, "SIGTERM");
  } catch {}
  return new Promise((resolve) => {
    if (child.exitCode !== null) return resolve();
    const t = setTimeout(() => {
      try {
        process.kill(-child.pid, "SIGKILL");
      } catch {}
      resolve();
    }, 3000);
    child.once("exit", () => {
      clearTimeout(t);
      resolve();
    });
  });
}

/** HTTP call. body: object (JSON-encoded), string (sent raw) or undefined. */
export function client(base) {
  return async function call(method, path, body) {
    const init = { method, headers: {} };
    if (body !== undefined) {
      init.headers["content-type"] = "application/json";
      init.body = typeof body === "string" ? body : JSON.stringify(body);
    }
    const res = await fetch(base + path, init);
    const text = await res.text();
    let json;
    try {
      json = text ? JSON.parse(text) : undefined;
    } catch {
      json = undefined;
    }
    return { status: res.status, json, text, headers: res.headers };
  };
}

let seq = 0;
export const uniq = () => `${Date.now().toString(36)}${(seq++).toString(36)}`;

/** Wait long enough that a timestamp with one-second resolution also changes. */
export const tick = () => new Promise((r) => setTimeout(r, 1100));

export const expectStatus = (r, status, what) => assert.equal(r.status, status, `${what}: expected ${status}, got ${r.status} ${r.text.slice(0, 300)}`);

export async function makeProject(call, extra = {}) {
  const r = await call("POST", "/api/projects", { name: `Project ${uniq()}`, ...extra });
  expectStatus(r, 201, "POST /api/projects");
  return r.json;
}

export async function makeTask(call, project, extra = {}) {
  const r = await call("POST", "/api/tasks", { title: `Task ${uniq()}`, projectId: project.id, ...extra });
  expectStatus(r, 201, "POST /api/tasks");
  return r.json;
}

export async function getJson(call, path) {
  const r = await call("GET", path);
  expectStatus(r, 200, `GET ${path}`);
  return r.json;
}

export const dashboard = (call) => getJson(call, "/api/dashboard");
export const project = (call, p) => getJson(call, `/api/projects/${encodeURIComponent(p.id)}`);
export const task = (call, t) => getJson(call, `/api/tasks/${encodeURIComponent(t.id)}`);
export const tasksOf = (call, p, query = "") => getJson(call, `/api/tasks?projectId=${encodeURIComponent(p.id)}${query}`);
export const ids = (list) => list.map((x) => x.id);

export const isIsoUtc = (s) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]00:?00)$/.test(s) && !Number.isNaN(Date.parse(s));
