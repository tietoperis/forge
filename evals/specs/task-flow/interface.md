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
