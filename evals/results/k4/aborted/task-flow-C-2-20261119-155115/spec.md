We are building **TaskFlow**, a single-user, full-stack web app for managing personal projects and tasks. It provides:
- a dashboard
- project and task CRUD
- task search, filters and sorting
- a Kanban board
- project and task detail views

All data is stored in SQLite, and one Node.js 24 process serves both the UI and the JSON API on the same port. We are not building authentication, multiple users, sharing, notifications, attachments or comments, and there is no separate seed or setup command. We assume:
- the application time zone is Europe/Helsinki;
- deleting a project cascades to its tasks;
- validation errors return 400, missing resources return 404 and duplicate project names return 409.

## Size profile
**L**: a responsive UI with six views, a binding HTTP API and a persistent SQLite database.

## Start-up and environment (binding contract)
- Start with `npm install`, then `npm run build` if a build script exists, then `npm start`.
- `PORT` defaults to 3000. `DATABASE_PATH` is the SQLite file; it and its schema are created if missing.
- `GET /health` returns 200 when the app is ready. `GET /` returns the HTML UI.
- Seed data is inserted once, the first time a database is initialised, and never again. Optionally, `SEED=false` skips seeding.

## Projects
- Names are trimmed and must be 1–100 characters long.
- Names are unique, ignoring case and surrounding whitespace. A duplicate name returns 409.
- Descriptions are optional, default to `""` and may be up to 2000 characters.
- Each project response includes derived counts: `taskCount`, `completedCount`, `remainingCount` and `completionPercentage`. The percentage is rounded to an integer and is 0 when the project has no tasks.
- Deleting a project deletes its tasks in the same transaction. The UI confirmation warns that the project's tasks will also be deleted.

## Tasks
- Titles are trimmed and must be 1–150 characters long. Descriptions are optional, default to `""` and may be up to 2000 characters.
- `projectId` is required and must refer to an existing project (404 otherwise).
- Status is `todo`, `in_progress` or `done` (default `todo`). Priority is `low`, `medium` or `high` (default `medium`).
- `dueDate` is a valid `YYYY-MM-DD` date or `null`.
- PATCH changes only the fields that are sent and always sets `updatedAt`.
- A task is `overdue` when its `dueDate` is not null, is strictly before today's date in Europe/Helsinki, and its status is not `done`.

## Listing, filtering and sorting
- `GET /api/tasks` accepts `search`, `projectId`, `status`, `priority`, `dueFrom`, `dueTo` and `sort`. All given parameters are combined with AND.
- Search is a case-insensitive substring match on the title.
- Sorting:
  - no `sort`: newest `updatedAt` first;
  - `createdAt`: newest first;
  - `dueDate`: earliest first, tasks without a due date last;
  - `priority`: high, then medium, then low.
- Invalid enum, date or sort values return 400. A `projectId` that does not exist returns an empty list.

## Dashboard
- Shows counts for projects, tasks, completed tasks, pending tasks (not done) and overdue tasks.
- Shows up to 5 recent tasks, ordered by `updatedAt` descending.
- Shows the task distribution by status and by priority.
- All values are computed from the database on every request.

## UI
- Six views: Dashboard, Projects, Project Details, Tasks, Kanban, Task Details.
- Persistent sidebar on desktop and a mobile navigation pattern on small screens.
- The Kanban board supports drag-and-drop and also offers a status select on each card.
- The UI includes:
  - client-side validation that mirrors the server rules;
  - loading, empty and error states;
  - success feedback;
  - confirmation dialogs for destructive actions;
  - clear status, priority and overdue indicators.

## Quality and delivery
- Automated tests run against an isolated test database. They create their own data and do not depend on seed data.
- The tests cover the areas listed in the prompt, including persistence across a backend restart.
- The README covers setup, running, testing and the architecture decisions.