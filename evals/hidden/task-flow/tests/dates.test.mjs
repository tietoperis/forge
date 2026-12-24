// Hidden tests for calendar dates and overdue calculation (Europe/Helsinki).
// The application runs with a server time zone whose current date differs from Helsinki's
// (see offsetTimeZone in helpers.mjs), so using the server's local date instead of Helsinki's fails.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { startServer, client, makeProject, makeTask, dashboard, task, tasksOf, helsinkiToday, addDays, expectStatus } from "./helpers.mjs";

let server;
let call;
before(async () => {
  server = await startServer();
  call = client(server.base);
});
after(async () => {
  await server?.stop();
});

test("REQ-12: overdue means due before today in Helsinki and not done", async () => {
  const today = helsinkiToday();
  const p = await makeProject(call);
  const yesterday = await makeTask(call, p, { dueDate: addDays(today, -1) });
  const dueToday = await makeTask(call, p, { dueDate: today });
  const tomorrow = await makeTask(call, p, { dueDate: addDays(today, 1) });
  const longAgo = await makeTask(call, p, { dueDate: addDays(today, -400), status: "in_progress" });
  const noDate = await makeTask(call, p);
  const doneLate = await makeTask(call, p, { dueDate: addDays(today, -1), status: "done" });
  const got = async (t) => (await task(call, t)).overdue;
  assert.equal(await got(yesterday), true, "due yesterday");
  assert.equal(await got(longAgo), true, "due long ago, in progress");
  assert.equal(await got(dueToday), false, "due today is not overdue");
  assert.equal(await got(tomorrow), false, "due tomorrow");
  assert.equal(await got(noDate), false, "no due date is never overdue");
  assert.equal(await got(doneLate), false, "done tasks are never overdue");
  const listed = Object.fromEntries((await tasksOf(call, p)).map((t) => [t.id, t.overdue]));
  assert.equal(listed[yesterday.id], true, "list: due yesterday");
  assert.equal(listed[dueToday.id], false, "list: due today");
});

test("REQ-12 REQ-13: overdue and pending counts on the dashboard", async () => {
  const today = helsinkiToday();
  const d0 = await dashboard(call);
  const p = await makeProject(call);
  const late = await makeTask(call, p, { dueDate: addDays(today, -2) });
  await makeTask(call, p, { dueDate: today });
  await makeTask(call, p, { dueDate: addDays(today, -2), status: "done" });
  await makeTask(call, p);
  const d1 = await dashboard(call);
  assert.equal(d1.overdueCount - d0.overdueCount, 1, "overdueCount");
  assert.equal(d1.pendingCount - d0.pendingCount, 3, "pending includes overdue tasks");
  assert.equal(d1.completedCount - d0.completedCount, 1, "completedCount");

  expectStatus(await call("PATCH", `/api/tasks/${late.id}`, { status: "done" }), 200, "complete the late task");
  const d2 = await dashboard(call);
  assert.equal(d2.overdueCount - d0.overdueCount, 0, "completing an overdue task removes it from overdue");
  assert.equal((await task(call, late)).overdue, false);

  expectStatus(await call("PATCH", `/api/tasks/${late.id}`, { status: "todo" }), 200, "reopen the late task");
  const d3 = await dashboard(call);
  assert.equal(d3.overdueCount - d0.overdueCount, 1, "a reopened late task is overdue again");
  assert.equal((await task(call, late)).overdue, true);
});

test("REQ-9: due dates are calendar dates and are returned exactly as given", async () => {
  // A server time zone west of UTC shifts dates that are parsed as UTC midnight and formatted locally.
  const west = await startServer({ tz: "Pacific/Pago_Pago" });
  try {
    const c = client(west.base);
    const p = await makeProject(c);
    for (const date of ["2031-01-01", "2030-12-31", "2032-02-29", "2031-07-15"]) {
      const t = await makeTask(c, p, { dueDate: date });
      assert.equal(t.dueDate, date, "create response");
      assert.equal((await task(c, t)).dueDate, date, "read back");
      const moved = await c("PATCH", `/api/tasks/${t.id}`, { dueDate: "2031-03-01" });
      assert.equal(moved.json.dueDate, "2031-03-01", "edit response");
    }
    const inRange = await tasksOf(c, p, "&dueFrom=2031-03-01&dueTo=2031-03-01");
    assert.equal(inRange.length, 4, "due date filter on a calendar date");
  } finally {
    await west.stop();
  }
});
