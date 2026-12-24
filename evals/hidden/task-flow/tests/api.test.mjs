// Hidden black-box acceptance tests for evals/specs/task-flow. Test names start with the REQ ids they check.
// One application and one database for the whole file; the database contains the seed data, so every
// test creates its own projects and compares statistics as differences.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import {
  startServer, client, makeProject, makeTask, expectStatus, isIsoUtc, uniq, tick,
  dashboard, project, task, tasksOf, ids, getJson,
} from "./helpers.mjs";

let server;
let call;
before(async () => {
  server = await startServer();
  call = client(server.base);
});
after(async () => {
  await server?.stop();
});

const near = (iso, ms = 120_000) => Math.abs(Date.parse(iso) - Date.now()) < ms;
const pct = (p) => Number(p.completionPercentage);

// ---------- operation ----------

test("REQ-23: GET /health answers 200 and GET / serves the user interface as HTML", async () => {
  expectStatus(await call("GET", "/health"), 200, "health");
  const r = await call("GET", "/");
  expectStatus(r, 200, "GET /");
  assert.match(r.headers.get("content-type") ?? "", /text\/html/);
  assert.match(r.text, /<html|<!doctype html/i);
});

// ---------- projects ----------

test("REQ-1: create, read, list, edit and delete a project", async () => {
  const name = `Alpha ${uniq()}`;
  const r = await call("POST", "/api/projects", { name, description: "First project" });
  expectStatus(r, 201, "create project");
  const p = r.json;
  assert.ok(p.id !== undefined && p.id !== null);
  assert.equal(p.name, name);
  assert.equal(p.description, "First project");
  assert.ok(isIsoUtc(p.createdAt) && isIsoUtc(p.updatedAt), "timestamps are ISO 8601 UTC");
  assert.ok(near(p.createdAt), "createdAt is the current time");
  assert.equal(p.taskCount, 0);
  assert.equal((await project(call, p)).name, name);
  const list = await getJson(call, "/api/projects");
  assert.ok(Array.isArray(list) && list.some((x) => x.id === p.id));
  const edited = await call("PATCH", `/api/projects/${p.id}`, { name: `${name} renamed`, description: "Changed" });
  expectStatus(edited, 200, "edit project");
  assert.equal(edited.json.name, `${name} renamed`);
  assert.equal(edited.json.description, "Changed");
  assert.equal((await project(call, p)).description, "Changed");
  expectStatus(await call("DELETE", `/api/projects/${p.id}`), 204, "delete project");
  expectStatus(await call("GET", `/api/projects/${p.id}`), 404, "get deleted project");
  assert.ok(!(await getJson(call, "/api/projects")).some((x) => x.id === p.id));
});

test("REQ-1: the project list shows the number of tasks of each project", async () => {
  const p = await makeProject(call);
  await makeTask(call, p);
  await makeTask(call, p);
  const listed = (await getJson(call, "/api/projects")).find((x) => x.id === p.id);
  assert.equal(listed.taskCount, 2);
});

test("REQ-2: project name is required and at most 100 characters", async () => {
  expectStatus(await call("POST", "/api/projects", { description: "no name" }), 400, "missing name");
  expectStatus(await call("POST", "/api/projects", { name: "" }), 400, "empty name");
  expectStatus(await call("POST", "/api/projects", { name: "   " }), 400, "blank name");
  const base = uniq();
  expectStatus(await call("POST", "/api/projects", { name: base + "x".repeat(101 - base.length) }), 400, "101 characters");
  expectStatus(await call("POST", "/api/projects", { name: base + "y".repeat(100 - base.length) }), 201, "100 characters");
  const p = await makeProject(call);
  expectStatus(await call("PATCH", `/api/projects/${p.id}`, { name: "  " }), 400, "rename to blank");
});

test("REQ-2: the description is optional", async () => {
  const r = await call("POST", "/api/projects", { name: `No description ${uniq()}` });
  expectStatus(r, 201, "project without description");
  assert.ok(r.json.description === "" || r.json.description === null, `description ${JSON.stringify(r.json.description)}`);
});

test("REQ-2: project names are trimmed before validation and storage", async () => {
  const core = `Trim ${uniq()}`;
  const r = await call("POST", "/api/projects", { name: `   ${core}  ` });
  expectStatus(r, 201, "padded name");
  assert.equal(r.json.name, core);
  assert.equal((await project(call, r.json)).name, core);
  const long = uniq();
  const hundred = long + "z".repeat(100 - long.length);
  expectStatus(await call("POST", "/api/projects", { name: `  ${hundred}  ` }), 201, "100 characters plus surrounding spaces");
});

test("REQ-3: project names are unique ignoring case and surrounding whitespace", async () => {
  const name = `Unique ${uniq()}`;
  expectStatus(await call("POST", "/api/projects", { name }), 201, "first");
  expectStatus(await call("POST", "/api/projects", { name }), 409, "exact duplicate");
  expectStatus(await call("POST", "/api/projects", { name: name.toUpperCase() }), 409, "duplicate in upper case");
  expectStatus(await call("POST", "/api/projects", { name: `  ${name.toLowerCase()} ` }), 409, "duplicate with spaces");
});

test("REQ-3: renaming a project to another project's name is refused with 409", async () => {
  const a = await makeProject(call);
  const b = await makeProject(call);
  expectStatus(await call("PATCH", `/api/projects/${b.id}`, { name: a.name.toLowerCase() }), 409, "rename to existing name");
  assert.notEqual((await project(call, b)).name.toLowerCase(), a.name.toLowerCase());
});

test("REQ-4: deleting a project deletes its tasks", async () => {
  const p = await makeProject(call);
  const other = await makeProject(call);
  const t1 = await makeTask(call, p);
  const t2 = await makeTask(call, p, { status: "done" });
  const kept = await makeTask(call, other);
  const before = await dashboard(call);
  expectStatus(await call("DELETE", `/api/projects/${p.id}`), 204, "delete project");
  expectStatus(await call("GET", `/api/tasks/${t1.id}`), 404, "task of deleted project");
  expectStatus(await call("GET", `/api/tasks/${t2.id}`), 404, "done task of deleted project");
  const all = await getJson(call, "/api/tasks");
  assert.ok(!all.some((t) => t.id === t1.id || t.id === t2.id), "tasks of the deleted project are still listed");
  assert.ok(all.some((t) => t.id === kept.id), "task of another project was removed");
  const after = await dashboard(call);
  assert.equal(after.taskCount, before.taskCount - 2);
  assert.equal(after.completedCount, before.completedCount - 1);
  assert.equal(after.projectCount, before.projectCount - 1);
});

// ---------- tasks ----------

test("REQ-5: create, read, list, edit and delete a task", async () => {
  const p = await makeProject(call);
  const r = await call("POST", "/api/tasks", { title: "Write report", description: "Quarterly", projectId: p.id, status: "in_progress", priority: "high", dueDate: "2031-05-20" });
  expectStatus(r, 201, "create task");
  const t = r.json;
  assert.equal(t.title, "Write report");
  assert.equal(t.description, "Quarterly");
  assert.equal(t.projectId, p.id);
  assert.equal(t.projectName, p.name);
  assert.equal(t.status, "in_progress");
  assert.equal(t.priority, "high");
  assert.equal(t.dueDate, "2031-05-20");
  assert.equal(t.overdue, false);
  assert.ok(isIsoUtc(t.createdAt) && isIsoUtc(t.updatedAt));
  assert.equal((await task(call, t)).title, "Write report");
  assert.ok((await getJson(call, "/api/tasks")).some((x) => x.id === t.id));
  const e = await call("PATCH", `/api/tasks/${t.id}`, { title: "Write final report", priority: "low" });
  expectStatus(e, 200, "edit task");
  assert.equal(e.json.title, "Write final report");
  assert.equal(e.json.priority, "low");
  assert.equal(e.json.status, "in_progress", "fields not in the PATCH body changed");
  assert.equal(e.json.dueDate, "2031-05-20", "fields not in the PATCH body changed");
  expectStatus(await call("DELETE", `/api/tasks/${t.id}`), 204, "delete task");
  expectStatus(await call("GET", `/api/tasks/${t.id}`), 404, "get deleted task");
});

test("REQ-5: task titles need not be unique", async () => {
  const p = await makeProject(call);
  await makeTask(call, p, { title: "Same title" });
  await makeTask(call, p, { title: "Same title" });
  assert.equal((await tasksOf(call, p)).length, 2);
});

test("REQ-6: task title is required and at most 150 characters", async () => {
  const p = await makeProject(call);
  expectStatus(await call("POST", "/api/tasks", { projectId: p.id }), 400, "missing title");
  expectStatus(await call("POST", "/api/tasks", { title: "", projectId: p.id }), 400, "empty title");
  expectStatus(await call("POST", "/api/tasks", { title: "t".repeat(151), projectId: p.id }), 400, "151 characters");
  expectStatus(await call("POST", "/api/tasks", { title: "t".repeat(150), projectId: p.id }), 201, "150 characters");
  const t = await makeTask(call, p);
  expectStatus(await call("PATCH", `/api/tasks/${t.id}`, { title: "" }), 400, "edit to empty title");
  expectStatus(await call("PATCH", `/api/tasks/${t.id}`, { title: "u".repeat(151) }), 400, "edit to 151 characters");
});

test("REQ-7: a task needs an existing project", async () => {
  const p = await makeProject(call);
  const unknown = typeof p.id === "number" ? 987654 : "987654";
  expectStatus(await call("POST", "/api/tasks", { title: "Orphan" }), 400, "missing projectId");
  expectStatus(await call("POST", "/api/tasks", { title: "Orphan", projectId: unknown }), 404, "unknown projectId");
  const t = await makeTask(call, p);
  expectStatus(await call("PATCH", `/api/tasks/${t.id}`, { projectId: unknown }), 404, "move to unknown project");
  assert.equal((await task(call, t)).projectId, p.id);
});

test("REQ-7 REQ-15: a task can be moved to another project and both task counts follow", async () => {
  const a = await makeProject(call);
  const b = await makeProject(call);
  const t = await makeTask(call, a, { status: "done" });
  await makeTask(call, a);
  const moved = await call("PATCH", `/api/tasks/${t.id}`, { projectId: b.id });
  expectStatus(moved, 200, "move task");
  assert.equal(moved.json.projectId, b.id);
  assert.equal(moved.json.projectName, b.name);
  const pa = await project(call, a);
  const pb = await project(call, b);
  assert.equal(pa.taskCount, 1);
  assert.equal(pa.completedCount, 0);
  assert.equal(pb.taskCount, 1);
  assert.equal(pb.completedCount, 1);
  assert.deepEqual(ids(await tasksOf(call, b)), [t.id]);
});

test("REQ-8: a new task defaults to status todo, priority medium and no due date", async () => {
  const p = await makeProject(call);
  const t = await makeTask(call, p);
  assert.equal(t.status, "todo");
  assert.equal(t.priority, "medium");
  assert.equal(t.dueDate, null);
});

test("REQ-8: unknown status and priority values are rejected", async () => {
  const p = await makeProject(call);
  expectStatus(await call("POST", "/api/tasks", { title: "T", projectId: p.id, status: "blocked" }), 400, "unknown status");
  expectStatus(await call("POST", "/api/tasks", { title: "T", projectId: p.id, priority: "urgent" }), 400, "unknown priority");
  const t = await makeTask(call, p);
  expectStatus(await call("PATCH", `/api/tasks/${t.id}`, { status: "archived" }), 400, "edit to unknown status");
  expectStatus(await call("PATCH", `/api/tasks/${t.id}`, { priority: "critical" }), 400, "edit to unknown priority");
  const got = await task(call, t);
  assert.equal(got.status, "todo");
  assert.equal(got.priority, "medium");
});

test("REQ-9: invalid due dates are rejected and null removes the due date", async () => {
  const p = await makeProject(call);
  expectStatus(await call("POST", "/api/tasks", { title: "T", projectId: p.id, dueDate: "2026-02-30" }), 400, "impossible date");
  expectStatus(await call("POST", "/api/tasks", { title: "T", projectId: p.id, dueDate: "17.11.2026" }), 400, "wrong format");
  const t = await makeTask(call, p, { dueDate: "2020-01-15" });
  assert.equal(t.dueDate, "2020-01-15", "past due dates are allowed");
  const cleared = await call("PATCH", `/api/tasks/${t.id}`, { dueDate: null });
  expectStatus(cleared, 200, "clear due date");
  assert.equal(cleared.json.dueDate, null);
  assert.equal((await task(call, t)).dueDate, null);
});

test("REQ-10: editing a task updates updatedAt but not createdAt", async () => {
  const p = await makeProject(call);
  const t = await makeTask(call, p);
  await tick();
  const r = await call("PATCH", `/api/tasks/${t.id}`, { status: "in_progress" });
  expectStatus(r, 200, "status change");
  assert.ok(Date.parse(r.json.updatedAt) > Date.parse(t.updatedAt), `updatedAt ${r.json.updatedAt} not after ${t.updatedAt}`);
  assert.equal(r.json.createdAt, t.createdAt);
  await tick();
  const r2 = await call("PATCH", `/api/tasks/${t.id}`, { description: "more detail" });
  assert.ok(Date.parse(r2.json.updatedAt) > Date.parse(r.json.updatedAt), "description edit did not update updatedAt");
  assert.equal((await task(call, t)).updatedAt, r2.json.updatedAt);
});

test("REQ-10: editing a project updates its updatedAt", async () => {
  const p = await makeProject(call);
  await tick();
  const r = await call("PATCH", `/api/projects/${p.id}`, { description: "edited" });
  expectStatus(r, 200, "edit project");
  assert.ok(Date.parse(r.json.updatedAt) > Date.parse(p.updatedAt), `updatedAt ${r.json.updatedAt} not after ${p.updatedAt}`);
  assert.equal(r.json.createdAt, p.createdAt);
});

test("REQ-11: status changes move tasks between board columns in any direction and persist", async () => {
  const p = await makeProject(call);
  const t = await makeTask(call, p);
  for (const status of ["in_progress", "done", "todo", "done", "in_progress"]) {
    const r = await call("PATCH", `/api/tasks/${t.id}`, { status });
    expectStatus(r, 200, `move to ${status}`);
    assert.equal(r.json.status, status);
    assert.equal((await task(call, t)).status, status);
    assert.deepEqual(ids(await tasksOf(call, p, `&status=${status}`)), [t.id], `task not in the ${status} column`);
  }
});

// ---------- statistics ----------

test("REQ-13: dashboard counts follow creates, edits and deletes", async () => {
  const d0 = await dashboard(call);
  const p = await makeProject(call);
  const a = await makeTask(call, p, { priority: "high" });
  const b = await makeTask(call, p, { priority: "low", status: "in_progress" });
  const c = await makeTask(call, p, { status: "done" });
  const d1 = await dashboard(call);
  assert.equal(d1.projectCount - d0.projectCount, 1, "projectCount");
  assert.equal(d1.taskCount - d0.taskCount, 3, "taskCount");
  assert.equal(d1.completedCount - d0.completedCount, 1, "completedCount");
  assert.equal(d1.pendingCount - d0.pendingCount, 2, "pendingCount");
  assert.deepEqual(
    Object.fromEntries(["todo", "in_progress", "done"].map((s) => [s, d1.byStatus[s] - d0.byStatus[s]])),
    { todo: 1, in_progress: 1, done: 1 }, "byStatus");
  assert.deepEqual(
    Object.fromEntries(["low", "medium", "high"].map((s) => [s, d1.byPriority[s] - d0.byPriority[s]])),
    { low: 1, medium: 1, high: 1 }, "byPriority");

  await call("PATCH", `/api/tasks/${a.id}`, { status: "done" });
  await call("PATCH", `/api/tasks/${b.id}`, { priority: "high" });
  expectStatus(await call("DELETE", `/api/tasks/${c.id}`), 204, "delete task");
  const d2 = await dashboard(call);
  assert.equal(d2.taskCount - d0.taskCount, 2, "taskCount after delete");
  assert.equal(d2.completedCount - d0.completedCount, 1, "completedCount after edit and delete");
  assert.equal(d2.pendingCount - d0.pendingCount, 1, "pendingCount after edit and delete");
  assert.equal(d2.byStatus.done - d0.byStatus.done, 1, "done after edit and delete");
  assert.equal(d2.byStatus.todo - d0.byStatus.todo, 0, "todo after edit");
  assert.equal(d2.byPriority.high - d0.byPriority.high, 2, "high after edit");
  assert.equal(d2.byPriority.low - d0.byPriority.low, 0, "low after edit");
  for (const d of [d0, d1, d2]) {
    assert.equal(d.completedCount + d.pendingCount, d.taskCount, "completed + pending = total");
    assert.equal(d.byStatus.todo + d.byStatus.in_progress + d.byStatus.done, d.taskCount, "byStatus sums to total");
    assert.equal(d.byPriority.low + d.byPriority.medium + d.byPriority.high, d.taskCount, "byPriority sums to total");
  }
});

test("REQ-14: recent tasks are the most recently updated tasks, newest first", async () => {
  const p = await makeProject(call);
  const first = await makeTask(call, p);
  await tick();
  const second = await makeTask(call, p);
  await tick();
  let d = await dashboard(call);
  assert.ok(Array.isArray(d.recentTasks) && d.recentTasks.length >= 2 && d.recentTasks.length <= 5, `recentTasks has ${d.recentTasks?.length} items`);
  assert.deepEqual(ids(d.recentTasks.slice(0, 2)), [second.id, first.id]);
  await call("PATCH", `/api/tasks/${first.id}`, { priority: "high" });
  d = await dashboard(call);
  assert.deepEqual(ids(d.recentTasks.slice(0, 2)), [first.id, second.id], "an updated task did not move to the top");
});

test("REQ-15: project details show counts and completion percentage", async () => {
  const p = await makeProject(call);
  const empty = await project(call, p);
  assert.equal(empty.taskCount, 0);
  assert.equal(empty.completedCount, 0);
  assert.equal(empty.remainingCount, 0);
  assert.equal(pct(empty), 0, "a project without tasks shows 0 %");
  const t1 = await makeTask(call, p, { status: "done" });
  await makeTask(call, p, { status: "in_progress" });
  await makeTask(call, p);
  let d = await project(call, p);
  assert.equal(d.taskCount, 3);
  assert.equal(d.completedCount, 1);
  assert.equal(d.remainingCount, 2);
  assert.ok(Math.abs(pct(d) - 100 / 3) < 0.5, `completionPercentage ${d.completionPercentage} for 1/3`);
  expectStatus(await call("DELETE", `/api/tasks/${t1.id}`), 204, "delete done task");
  d = await project(call, p);
  assert.equal(d.taskCount, 2);
  assert.equal(d.completedCount, 0);
  assert.equal(d.remainingCount, 2);
  assert.equal(pct(d), 0);
  for (const t of await tasksOf(call, p)) await call("PATCH", `/api/tasks/${t.id}`, { status: "done" });
  d = await project(call, p);
  assert.equal(pct(d), 100);
  assert.equal(d.remainingCount, 0);
});

// ---------- filtering, search and sorting ----------

test("REQ-17: title search is case-insensitive and matches part of the title", async () => {
  const p = await makeProject(call);
  const token = uniq();
  const a = await makeTask(call, p, { title: `Write ${token} report` });
  const b = await makeTask(call, p, { title: `write tests for ${token.toUpperCase()}` });
  await makeTask(call, p, { title: "Deploy" });
  const found = await getJson(call, `/api/tasks?search=${encodeURIComponent(token.toUpperCase())}`);
  assert.deepEqual(ids(found).sort(), [a.id, b.id].sort());
  const partial = await tasksOf(call, p, `&search=${encodeURIComponent("RITE")}`);
  assert.deepEqual(ids(partial).sort(), [a.id, b.id].sort());
});

test("REQ-18: filters by project, status and priority each work alone", async () => {
  const p = await makeProject(call);
  const other = await makeProject(call);
  const a = await makeTask(call, p, { status: "done", priority: "high" });
  const b = await makeTask(call, p, { status: "todo", priority: "low" });
  const c = await makeTask(call, other, { status: "done", priority: "low" });
  assert.deepEqual(ids(await tasksOf(call, p)).sort(), [a.id, b.id].sort(), "projectId");
  const done = await getJson(call, "/api/tasks?status=done");
  assert.ok(done.every((t) => t.status === "done") && done.some((t) => t.id === a.id) && done.some((t) => t.id === c.id), "status");
  const low = await getJson(call, "/api/tasks?priority=low");
  assert.ok(low.every((t) => t.priority === "low") && low.some((t) => t.id === b.id) && low.some((t) => t.id === c.id), "priority");
});

test("REQ-18: active filters are combined with AND", async () => {
  const p = await makeProject(call);
  const other = await makeProject(call);
  const token = uniq();
  const target = await makeTask(call, p, { title: `Fix ${token}`, status: "in_progress", priority: "high", dueDate: "2031-03-10" });
  await makeTask(call, p, { title: `Fix ${token}`, status: "in_progress", priority: "low", dueDate: "2031-03-10" });
  await makeTask(call, p, { title: `Fix ${token}`, status: "todo", priority: "high", dueDate: "2031-03-10" });
  await makeTask(call, p, { title: `Other ${uniq()}`, status: "in_progress", priority: "high", dueDate: "2031-03-10" });
  await makeTask(call, p, { title: `Fix ${token}`, status: "in_progress", priority: "high", dueDate: "2031-06-01" });
  await makeTask(call, other, { title: `Fix ${token}`, status: "in_progress", priority: "high", dueDate: "2031-03-10" });
  const q = `/api/tasks?projectId=${encodeURIComponent(p.id)}&status=in_progress&priority=high&search=${encodeURIComponent(token)}&dueFrom=2031-03-01&dueTo=2031-03-31`;
  assert.deepEqual(ids(await getJson(call, q)), [target.id]);
  const none = await getJson(call, `/api/tasks?projectId=${encodeURIComponent(other.id)}&status=done&search=${encodeURIComponent(token)}`);
  assert.deepEqual(none, [], "no match gives an empty list");
});

test("REQ-18: the due date filter is an inclusive range and excludes tasks without a due date", async () => {
  const p = await makeProject(call);
  const before = await makeTask(call, p, { dueDate: "2031-03-31" });
  const start = await makeTask(call, p, { dueDate: "2031-04-01" });
  const mid = await makeTask(call, p, { dueDate: "2031-04-15" });
  const end = await makeTask(call, p, { dueDate: "2031-04-30" });
  await makeTask(call, p, { dueDate: "2031-05-01" });
  await makeTask(call, p);
  assert.deepEqual(ids(await tasksOf(call, p, "&dueFrom=2031-04-01&dueTo=2031-04-30")).sort(), [start.id, mid.id, end.id].sort(), "range");
  assert.deepEqual(ids(await tasksOf(call, p, "&dueTo=2031-04-01")).sort(), [before.id, start.id].sort(), "only dueTo");
  assert.equal((await tasksOf(call, p, "&dueFrom=2031-04-30")).length, 2, "only dueFrom");
});

test("REQ-19: sorting by priority puts high first, then medium, then low", async () => {
  const p = await makeProject(call);
  const low = await makeTask(call, p, { priority: "low" });
  const high = await makeTask(call, p, { priority: "high" });
  const medium = await makeTask(call, p, { priority: "medium" });
  assert.deepEqual(ids(await tasksOf(call, p, "&sort=priority")), [high.id, medium.id, low.id]);
});

test("REQ-19: sorting by due date and by creation date", async () => {
  const p = await makeProject(call);
  const late = await makeTask(call, p, { dueDate: "2031-09-01" });
  await tick();
  const none = await makeTask(call, p);
  await tick();
  const early = await makeTask(call, p, { dueDate: "2031-01-01" });
  assert.deepEqual(ids(await tasksOf(call, p, "&sort=dueDate")), [early.id, late.id, none.id], "dueDate: earliest first, no due date last");
  assert.deepEqual(ids(await tasksOf(call, p, "&sort=createdAt")), [early.id, none.id, late.id], "createdAt: newest first");
});

test("REQ-19: without a sort parameter, tasks are listed most recently updated first", async () => {
  const p = await makeProject(call);
  const a = await makeTask(call, p);
  await tick();
  const b = await makeTask(call, p);
  await tick();
  const c = await makeTask(call, p);
  await tick();
  await call("PATCH", `/api/tasks/${a.id}`, { status: "in_progress" });
  assert.deepEqual(ids(await tasksOf(call, p)), [a.id, c.id, b.id]);
});

// ---------- validation and errors ----------

test("REQ-20: unknown ids give 404", async () => {
  expectStatus(await call("GET", "/api/projects/987654"), 404, "get project");
  expectStatus(await call("PATCH", "/api/projects/987654", { name: `X ${uniq()}` }), 404, "edit project");
  expectStatus(await call("DELETE", "/api/projects/987654"), 404, "delete project");
  expectStatus(await call("GET", "/api/tasks/987654"), 404, "get task");
  expectStatus(await call("PATCH", "/api/tasks/987654", { title: "X" }), 404, "edit task");
  expectStatus(await call("DELETE", "/api/tasks/987654"), 404, "delete task");
});

test("REQ-20: a body that is not valid JSON is 400", async () => {
  expectStatus(await call("POST", "/api/projects", "{not json"), 400, "malformed project body");
  expectStatus(await call("POST", "/api/tasks", "{not json"), 400, "malformed task body");
});

test("REQ-20: error responses have a JSON body with an error field", async () => {
  const p = await makeProject(call);
  const responses = [
    await call("POST", "/api/tasks", { title: "", projectId: p.id }),
    await call("GET", "/api/tasks/987654"),
    await call("POST", "/api/projects", { name: p.name }),
  ];
  assert.deepEqual(responses.map((r) => r.status), [400, 404, 409]);
  for (const r of responses) {
    assert.ok(r.json && typeof r.json === "object" && "error" in r.json, `no error field in ${r.status} body: ${r.text.slice(0, 200)}`);
  }
});
