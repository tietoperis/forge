import { test } from "node:test";
import assert from "node:assert/strict";
import { addDays, isCalendarDate, isOverdue, todayIn } from "../src/app.ts";

test("today is computed in Europe/Helsinki", () => {
  assert.equal(todayIn(new Date("2026-11-16T22:30:00Z")), "2026-11-17");
  assert.equal(todayIn(new Date("2026-11-16T21:30:00Z")), "2026-11-16");
});

test("calendar dates are validated and shifted without time zones", () => {
  assert.ok(isCalendarDate("2024-02-29"));
  assert.ok(!isCalendarDate("2026-02-30"));
  assert.ok(!isCalendarDate("17.11.2026"));
  assert.equal(addDays("2026-03-01", -1), "2026-02-28");
});

test("overdue boundaries", () => {
  const today = "2026-11-17";
  assert.ok(isOverdue({ due_date: "2026-11-16", status: "todo" }, today));
  assert.ok(!isOverdue({ due_date: "2026-11-17", status: "todo" }, today));
  assert.ok(!isOverdue({ due_date: "2026-11-16", status: "done" }, today));
  assert.ok(!isOverdue({ due_date: null, status: "todo" }, today));
});
