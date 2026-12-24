# TaskFlow — Specification

We are building **TaskFlow**, a single-user web app for personal project and task management. One Node.js 24 process serves both a responsive single-page UI and the JSON HTTP API fixed by `interface.md`. All data is stored in SQLite. Users can manage projects and tasks, filter, search and sort tasks, move tasks on a Kanban board, and see a dashboard computed from the stored data.

We are **not** building: authentication or user accounts, multi-user or sharing, notifications, attachments, comments, a separate seed or migration command, or a description search in the API.

We **assume**:
- Overdue status uses the calendar date in **Europe/Helsinki**.
- Completion percentage is rounded to the nearest integer.
- Description length is capped at 2000 characters.
- Invalid query parameter values return 400.
- Seed data is inserted once, when the database is first initialised.
- Ids are integers.

## Size profile
**L**: a multi-view responsive UI, a contract-fixed HTTP API and a persistent SQLite database with seeding.

## Start-up and conventions (binding contract)
- `npm install`, then `npm run build` if that script exists, then `npm start`.
- `PORT` defaults to 3000. `DATABASE_PATH` is the SQLite file; the app creates the file and schema if they are missing.
- `GET /health` returns 200. `GET /` and SPA deep links return HTML.
- `/api` speaks JSON. Errors are 400, 404 or 409 with a body `{"error": ...}`.
- Timestamps are ISO 8601 UTC. Due dates are `YYYY-MM-DD` or `null`.
- Statuses are `todo`, `in_progress`, `done`. Priorities are `low`, `medium`, `high`.

## Projects
- CRUD through `/api/projects`.
- The name is trimmed, then must be 1–100 characters.
- The description is optional, defaults to `""`, and may be at most 2000 characters.
- Each project response includes `taskCount`, `completedCount`, `remainingCount` and `completionPercentage`:
  - percentage = `round(completed / total × 100)`
  - a project with no tasks shows 0
- Deleting a project also deletes its tasks, in one transaction. The UI confirmation states that the project's tasks will be deleted.

## Tasks
- CRUD through `/api/tasks`.
- The title is trimmed, then must be 1–150 characters.
- `projectId` is required and must point to an existing project; an unknown id returns 404.
- Status defaults to `todo` and priority defaults to `medium`. Both are validated.
- `dueDate` must be a real calendar date or `null`.
- `PATCH` changes only the fields it is sent and refreshes `updatedAt`.
- A task is **overdue** when it has a due date, that date is strictly before today in Europe/Helsinki, and its status is not `done`.

## Filtering, search, sort
Query parameters for `GET /api/tasks`, combined with AND:
- `search`: case-insensitive substring match on the title only.
- `projectId`, `status`, `priority`: exact match.
- `dueFrom` / `dueTo`: inclusive range. Tasks without a due date are excluded when either is given.

Sort order:
- Default: `updatedAt`, newest first.
- `createdAt`: newest first.
- `dueDate`: earliest first, tasks without a due date last.
- `priority`: high → medium → low.

## Dashboard
- Counts: projects, tasks, completed, pending (= not done), overdue.
- `recentTasks`: the 5 tasks with the newest `updatedAt`.
- `byStatus` and `byPriority` always contain all three keys.

## UI
Views:
- Dashboard
- Projects
- Project Details (can create a task inside the project)
- Tasks (filters, search, sort, clear filters, inline status change)
- Kanban (native drag-and-drop plus an accessible status selector; status changes apply immediately, show feedback and need no confirmation)
- Task Details (edit, delete, clear overdue indicator)

Common behaviour:
- Persistent sidebar on desktop and a mobile navigation pattern.
- Loading, empty, error and success states.
- Confirmation dialogs for destructive actions.
- Client-side validation that matches the server rules.

## Seed data
- Inserted on the first initialisation of a database and recorded by a marker. Never inserted again, even if the user later deletes all data.
- Contents: ≥3 projects and ≥12 tasks, mixed statuses and priorities, ≥2 overdue incomplete tasks, and some tasks without a due date.
- Due dates are relative to the start date.
- Tests never depend on seed data.

## Quality
- `npm test` runs repeatable automated tests against temporary databases.
- The README covers setup, running, environment variables, tests and architectural decisions.
- Linting and type checks run where configured.