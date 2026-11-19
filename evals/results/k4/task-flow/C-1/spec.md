We are building **TaskFlow**, a single-user, full-stack web app for personal project and task management. It has:
- a dashboard
- project CRUD with progress figures
- task CRUD with status, priority and due date
- a Kanban board
- a task list with search, filters and sorting
- project and task detail views

Data is stored in SQLite. One Node.js 24 process serves both the UI and a JSON API. The API follows the attached interface contract exactly.

We are **not** building authentication, multiple users, sharing, notifications, attachments, comments, subtasks, or a separate seed/setup command.

We **assume**:
- The repository is empty, so we choose the stack around Node.js 24 + SQLite.
- The application timezone is Europe/Helsinki.
- Ids are integers.
- Maximum lengths: project name 100, task title 150, description 2000.
- Invalid query parameters are rejected with 400.
- Seed data is inserted once per database.

## Size profile
**L**: a multi-view responsive UI, the HTTP API fixed by the contract, and a persistent SQLite database with one-time seeding.

## Start-up and runtime (contract)
- Setup: `npm install`, then `npm run build` (only if the script exists), then `npm start`.
- One process serves the UI and the API on one port.
- `PORT` defaults to 3000.
- `DATABASE_PATH` defaults to `./data/taskflow.db`. The file and schema are created if they are missing.
- `GET /health` returns 200 when the app is ready. `GET /` returns HTML.

## API (contract)
- `/api/projects`, `/api/tasks` and `/api/dashboard`, with JSON bodies.
- Responses have the shapes given in the contract.
- `PATCH` is partial. `dueDate: null` clears the due date.
- Errors use 400, 404 or 409 with an `error` field.

## Projects
- Names are trimmed and must be 1-100 characters.
- Names are unique, ignoring case and surrounding whitespace. A duplicate gives 409.
- The description is optional.
- Each project carries progress figures: taskCount, completedCount, remainingCount and completionPercentage.
- Deleting a project deletes its tasks in the same transaction. The UI asks for confirmation first and warns that the project's tasks will be deleted too.

## Tasks
- Titles are trimmed and must be 1-150 characters. They do not need to be unique.
- Every task belongs to an existing project.
- Status is todo, in_progress or done. Defaults: status todo, priority medium.
- The due date is optional, as YYYY-MM-DD.
- A task is overdue when its due date is strictly before today in Europe/Helsinki and its status is not done.
- Every edit updates updatedAt.

## Listing, filtering and sorting
- Search is a case-insensitive substring match on the title.
- Filters for project, status, priority and a due date range can be combined.
- Sort options: createdAt (newest first), dueDate (earliest first, no due date last) and priority (high, then medium, then low).
- With no sort given, the order is updatedAt, newest first.

## Dashboard
- Counts for projects, tasks, completed, pending (not done) and overdue.
- The 5 most recently updated tasks.
- Task counts by status and by priority.

## Seed data
- On first initialisation of a database: 3 or more projects and 12 or more tasks.
- The tasks mix statuses and priorities. At least 2 are incomplete with due dates in the past (relative to the start date), and some have no due date.
- Seeding never repeats, even after the user deletes data.

## UI
Views:
- Dashboard
- Projects
- Project Details (with a create-task action)
- Tasks (with filters and a clear-filters action)
- Kanban (drag-and-drop plus an accessible status control)
- Task Details (edit and delete)

General:
- Persistent navigation on desktop, a mobile navigation pattern on small screens.
- Loading, empty, error and success states.
- Validation feedback on the client.
- Confirmation dialogs before destructive actions.
- Status and priority indicators, and clear overdue highlighting.

## Quality
- An automated test suite runs with `npm test` against temporary databases. It creates its own data and does not depend on the seed data.
- A README covers setup and the architecture decisions.