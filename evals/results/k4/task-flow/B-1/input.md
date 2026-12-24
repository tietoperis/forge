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

---

# Interface contract: TaskFlow

This contract fixes only how the application is started and the shape of its HTTP API, so that it can be tested automatically. It does not decide behaviour beyond that. It takes precedence over the statement in the clarification answers that the exact API design is an implementation decision: the API below is binding, everything else about the architecture is still yours to choose.

## Project layout and start-up

- Node.js 24, SQLite. The frontend stack is your choice.
- The project root contains `package.json`. The application is prepared and started with:
  ```
  npm install
  npm run build   # only if package.json defines a "build" script
  npm start
  ```
- `npm start` runs one process that serves both the user interface and the API on the same port. There is no separate setup or seed command: everything the application needs to initialise, including any initial data, happens on `npm start`.
- Environment variables:
  - `PORT`: TCP port to listen on (default 3000).
  - `DATABASE_PATH`: path of the SQLite database file. The application creates the file and its schema on start if they do not exist.
- `GET /health` returns status 200 once the application is ready to accept requests.
- `GET /` returns the user interface as an HTML page (`Content-Type: text/html`).

## Conventions

- API paths start with `/api`. Request and response bodies are JSON (`Content-Type: application/json`).
- Resource ids are assigned by the application. They may be JSON numbers or strings; clients send them back exactly as received.
- Timestamps (`createdAt`, `updatedAt`) are ISO 8601 strings in UTC, for example `2026-11-17T08:00:00.000Z`.
- Due dates are calendar dates in the form `YYYY-MM-DD`, or `null` when the task has no due date.
- Status values: `"todo"`, `"in_progress"`, `"done"`. Priority values: `"low"`, `"medium"`, `"high"`.
- `PATCH` updates only the fields present in the body. Setting `dueDate` to `null` removes the due date.
- Errors use status `400` (invalid input), `404` (a resource in the path or body does not exist) or `409` (the request conflicts with the current state), with a JSON body that has an `error` field (a string or an object with a message).

## Resources

### Projects

| Method and path | Request body | Success response |
| --- | --- | --- |
| `POST /api/projects` | `{"name": string, "description"?: string}` | `201` project |
| `GET /api/projects` | | `200` array of projects |
| `GET /api/projects/{id}` | | `200` project |
| `PATCH /api/projects/{id}` | `{"name"?: string, "description"?: string}` | `200` project |
| `DELETE /api/projects/{id}` | | `204` |

Project: `{"id", "name", "description", "createdAt", "updatedAt", "taskCount", "completedCount", "remainingCount", "completionPercentage"}`.

- `description` is a string (empty when not given).
- `taskCount`, `completedCount` and `remainingCount` are integers; `completionPercentage` is a number from 0 to 100.

### Tasks

| Method and path | Request body | Success response |
| --- | --- | --- |
| `POST /api/tasks` | `{"title": string, "projectId": id, "description"?: string, "status"?: status, "priority"?: priority, "dueDate"?: date or null}` | `201` task |
| `GET /api/tasks` | | `200` array of tasks; query parameters below |
| `GET /api/tasks/{id}` | | `200` task |
| `PATCH /api/tasks/{id}` | any subset of the `POST` fields | `200` task |
| `DELETE /api/tasks/{id}` | | `204` |

Task: `{"id", "title", "description", "projectId", "projectName", "status", "priority", "dueDate", "overdue", "createdAt", "updatedAt"}`.

- `projectName` is the name of the task's project. `overdue` is a boolean.

Query parameters of `GET /api/tasks` (all optional; parameters that are given are all applied):

| Parameter | Meaning |
| --- | --- |
| `search` | Text to look for in task titles |
| `projectId` | Only tasks of this project |
| `status` | Only tasks with this status |
| `priority` | Only tasks with this priority |
| `dueFrom`, `dueTo` | Only tasks whose due date is on or after `dueFrom` and on or before `dueTo` (`YYYY-MM-DD`, inclusive). Tasks without a due date are excluded when either parameter is given |
| `sort` | `createdAt` (newest first), `dueDate` (earliest first, tasks without a due date last) or `priority` |

### Dashboard

| Method and path | Success response |
| --- | --- |
| `GET /api/dashboard` | `200` dashboard |

Dashboard:

```
{
  "projectCount": integer,
  "taskCount": integer,
  "completedCount": integer,
  "pendingCount": integer,
  "overdueCount": integer,
  "recentTasks": [task, ...],          // at most 5 tasks
  "byStatus": {"todo": integer, "in_progress": integer, "done": integer},
  "byPriority": {"low": integer, "medium": integer, "high": integer}
}
```
