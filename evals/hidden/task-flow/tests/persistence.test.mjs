// Hidden tests: sample data on a new database, data survives restarts on the same DATABASE_PATH,
// and an emptied database gives zero statistics.
import { test } from "node:test";
import assert from "node:assert/strict";
import { startServer, client, makeProject, makeTask, dashboard, project, task, getJson, helsinkiToday, expectStatus } from "./helpers.mjs";

test("REQ-21: projects, tasks and edits persist across restarts", async () => {
  const first = await startServer();
  let p, t, gone;
  try {
    const call = client(first.base);
    p = await makeProject(call, { description: "Kept" });
    t = await makeTask(call, p, { title: "Persistent task", priority: "high", dueDate: "2031-02-03" });
    gone = await makeTask(call, p);
    expectStatus(await call("PATCH", `/api/tasks/${t.id}`, { status: "done" }), 200, "status change");
    expectStatus(await call("DELETE", `/api/tasks/${gone.id}`), 204, "delete");
  } finally {
    await first.stop();
  }
  const second = await startServer({ dbPath: first.db });
  try {
    const call = client(second.base);
    const gotP = await project(call, p);
    assert.equal(gotP.name, p.name);
    assert.equal(gotP.description, "Kept");
    assert.equal(gotP.taskCount, 1);
    const gotT = await task(call, t);
    assert.equal(gotT.title, "Persistent task");
    assert.equal(gotT.status, "done", "status change did not persist");
    assert.equal(gotT.priority, "high");
    assert.equal(gotT.dueDate, "2031-02-03");
    expectStatus(await call("GET", `/api/tasks/${gone.id}`), 404, "deleted task after restart");
  } finally {
    await second.stop();
  }
});

test("REQ-22: a new database gets sample data, which is not duplicated on restart", async () => {
  const first = await startServer();
  let d1;
  try {
    const call = client(first.base);
    d1 = await dashboard(call);
    assert.ok(d1.projectCount >= 3, `projectCount ${d1.projectCount}`);
    assert.ok(d1.taskCount >= 12, `taskCount ${d1.taskCount}`);
    assert.ok(d1.overdueCount >= 2, `overdueCount ${d1.overdueCount}`);
    for (const s of ["todo", "in_progress", "done"]) assert.ok(d1.byStatus[s] > 0, `no seed task with status ${s}`);
    for (const pr of ["low", "medium", "high"]) assert.ok(d1.byPriority[pr] > 0, `no seed task with priority ${pr}`);
    const tasks = await getJson(call, "/api/tasks");
    assert.equal(tasks.length, d1.taskCount);
    assert.ok(tasks.some((t) => t.dueDate === null), "no seed task without a due date");
    const today = helsinkiToday();
    const overdue = tasks.filter((t) => t.overdue);
    assert.ok(overdue.length >= 2, "fewer than 2 overdue seed tasks");
    assert.ok(overdue.every((t) => t.status !== "done" && t.dueDate < today), "overdue seed tasks must be incomplete and past due");
    assert.equal((await getJson(call, "/api/projects")).length, d1.projectCount);
  } finally {
    await first.stop();
  }
  const second = await startServer({ dbPath: first.db });
  try {
    const d2 = await dashboard(client(second.base));
    assert.equal(d2.projectCount, d1.projectCount, "projects duplicated on restart");
    assert.equal(d2.taskCount, d1.taskCount, "tasks duplicated on restart");
  } finally {
    await second.stop();
  }
});

test("REQ-16: an emptied database gives zero statistics and empty lists", async () => {
  const server = await startServer();
  try {
    const call = client(server.base);
    // Delete tasks first so that this does not depend on cascading project deletion.
    for (const t of await getJson(call, "/api/tasks")) expectStatus(await call("DELETE", `/api/tasks/${t.id}`), 204, "delete task");
    for (const p of await getJson(call, "/api/projects")) expectStatus(await call("DELETE", `/api/projects/${p.id}`), 204, "delete project");
    const d = await dashboard(call);
    assert.deepEqual(
      { projectCount: d.projectCount, taskCount: d.taskCount, completedCount: d.completedCount, pendingCount: d.pendingCount, overdueCount: d.overdueCount },
      { projectCount: 0, taskCount: 0, completedCount: 0, pendingCount: 0, overdueCount: 0 },
    );
    assert.deepEqual(d.recentTasks, []);
    assert.deepEqual(d.byStatus, { todo: 0, in_progress: 0, done: 0 });
    assert.deepEqual(d.byPriority, { low: 0, medium: 0, high: 0 });
    assert.deepEqual(await getJson(call, "/api/tasks"), []);
    assert.deepEqual(await getJson(call, "/api/projects"), []);
    const html = await call("GET", "/");
    expectStatus(html, 200, "user interface with an empty database");
  } finally {
    await server.stop();
  }
});
