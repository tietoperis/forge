# TaskFlow: spec

We are building **TaskFlow**, a single-user web app for managing personal projects and tasks. It is one Node.js 24 process that serves both the UI and a JSON API (fixed by `interface.md`) and stores data in SQLite. It offers a dashboard, project CRUD with progress figures, task CRUD with search, filters and sorting, a Kanban board and detail views for projects and tasks. Seed data is loaded once.

We are **not** building authentication, multiple users, a manual card order inside Kanban columns, searching in descriptions, attachments, comments, notifications or a separate seed/setup command.

We **assume**:
- The repository is empty, so we choose the stack inside the contract (Node 24 + SQLite).
- Validation follows the stated rules (REQ-5, REQ-12, REQ-20).
- Overdue status and "today" are computed on the server in Europe/Helsinki.
- Seeding happens once per database file, tracked by a marker.

## Size profile
**L**: a UI with six views, an HTTP API fixed by the contract, and a persistent SQLite database with seed data and migrations.

## Start-up and API conventions
- `npm install`, then `npm run build` (if defined), then `npm start`. One port (`PORT`, default 3000).
- The database is at `DATABASE_PATH`. The file and schema are created when missing.
- `GET /health` returns 200. `GET /` returns HTML.
- JSON under `/api`. Errors are 400, 404 or 409 with an `error` field.

## Projects
- Names are trimmed, 1–100 characters, and unique ignoring case and surrounding whitespace. A duplicate name gives 409.
- Descriptions are optional (default "", max 2000 characters).
- Each project returns its task counts and an integer completion percentage.
- Deleting a project also deletes its tasks in one transaction. The UI asks for explicit confirmation and says the tasks will be deleted too.

## Tasks
- Titles are trimmed, 1–150 characters.
- Each task must reference an existing project; otherwise the API returns 404.
- Status: `todo`, `in_progress` or `done` (default `todo`). Priority: `low`, `medium` or `high` (default `medium`).
- `dueDate` is a real `YYYY-MM-DD` date or null.
- Overdue means: the due date is strictly before today's date in Europe/Helsinki, and the status is not done.
- Every successful edit sets `updatedAt`.

## Search, filter, sort
- Search is a case-insensitive substring match on titles only.
- Filters by project, status, priority and due-date range combine with AND.
- Sort options:
  - `createdAt`: newest first.
  - `dueDate`: earliest first, tasks without a due date last.
  - `priority`: high, then medium, then low.
  - default: `updatedAt`, newest first.
- The UI has a "clear filters" control and updates the list without a full page reload.

## Dashboard
- Counts: projects, tasks, completed, pending (status not done; overdue tasks count as pending) and overdue.
- Breakdown of tasks by status and by priority.
- Recent tasks: the 5 most recently updated.

## Seed data
- Inserted only once per database, when it has not been seeded before. It is never duplicated, and it is not re-inserted after the user deletes data.
- Contents: at least 3 projects and 12 tasks, covering every status and every priority, with at least 2 incomplete tasks that have past due dates and at least 1 task without a due date.

## UI
- Six views, each with its own URL: Dashboard, Projects, Project Details, Tasks, Kanban, Task Details.
- Persistent sidebar navigation on desktop and a mobile navigation pattern on small screens.
- Loading, empty, error and success states. Confirmation dialogs before destructive actions.
- Client-side validation follows the server rules.
- Distinct status and priority indicators, and a clear overdue marker. Responsive and accessible.
- Kanban supports drag-and-drop plus a keyboard-accessible status control.

## Quality
- `npm test` runs automated tests against a temporary database.
- Type checks and linting where the stack has them.
- A README covering setup, how to run the app and its tests, and the architecture decisions.