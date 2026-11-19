# TaskFlow — Product Specification

## 1. Project Overview

Build a complete, functional web application called **TaskFlow**.

TaskFlow is a lightweight personal project and task management application that allows users to organize projects, manage tasks, track progress, and visualize their workload.

The goal is to build a polished and functional MVP, not just a static UI prototype.

The application must work end-to-end, with persistent data storage and functional user interactions.

## 2. Core Requirements

### 2.1 Dashboard

Create a dashboard displaying:

- Total number of projects.
- Total number of tasks.
- Number of completed tasks.
- Number of pending tasks.
- Number of overdue tasks.
- Recent tasks.
- Task distribution by status.
- Task distribution by priority.

Dashboard statistics must reflect actual stored data.

Provide useful empty states when no projects or tasks exist.

### 2.2 Project Management

Users must be able to create, view, edit, and delete projects.

Each project must contain:

- Unique identifier.
- Name.
- Description.
- Creation timestamp.
- Updated timestamp.

Requirements:

- Project names are required.
- Project names must be between 1 and 100 characters.
- Project descriptions are optional.
- Projects must persist after application restart.
- Deleting a project must handle its associated tasks consistently.
- Display the number of tasks belonging to each project.

### 2.3 Task Management

Users must be able to create, view, edit, and delete tasks.

Each task must contain:

- Unique identifier.
- Title.
- Description.
- Project association.
- Status.
- Priority.
- Due date (optional).
- Creation timestamp.
- Updated timestamp.

Task statuses:

- Todo
- In Progress
- Done

Task priorities:

- Low
- Medium
- High

Requirements:

- Task titles are required and must be between 1 and 150 characters.
- Task descriptions are optional.
- Every task must belong to a valid project.
- Every task must have a valid status and priority.
- Tasks must persist after application restart.
- Editing a task must update its updated timestamp.
- Deleting a task must update dashboard statistics.
- Users must be able to change task status directly from the task interface.

### 2.4 Kanban Board

Create a Kanban board with three columns:

- Todo
- In Progress
- Done

Display task cards in their corresponding columns.

Each task card should display:

- Task title.
- Project name.
- Priority.
- Due date, if available.

Users must be able to move tasks between columns.

Drag-and-drop interaction is preferred. If implementing drag-and-drop would introduce unnecessary complexity, provide an accessible alternative that allows users to change task status.

Status changes must persist.

### 2.5 Task Filtering and Search

Provide a task management view with:

- Search by task title.
- Filter by project.
- Filter by status.
- Filter by priority.
- Filter by due date.
- Sorting by creation date, due date, and priority.

Filters should be combinable.

Search and filtering should update the displayed tasks without requiring a full application reload.

Provide a way to clear active filters.

### 2.6 Task Details

Users must be able to inspect individual tasks and view all their information.

Users must be able to edit and delete tasks from the task detail interface.

Display overdue tasks clearly.

A task is overdue when its due date is before the current date and its status is not Done.

Tasks without due dates must never be considered overdue.

### 2.7 Project Details

Each project should have a dedicated detail view.

Display:

- Project name.
- Project description.
- Total task count.
- Completed task count.
- Remaining task count.
- Task completion percentage.
- Tasks associated with the project.

Allow users to create tasks directly from a project view.

### 2.8 Responsive User Interface

Build a modern, clean SaaS-style interface.

Design requirements:

- Clear visual hierarchy.
- Consistent spacing.
- Professional typography.
- Neutral background colors.
- Distinct status indicators.
- Clear priority indicators.
- Responsive layouts.
- Accessible forms and controls.

Required application views:

1. Dashboard
2. Projects
3. Project Details
4. Tasks
5. Kanban Board
6. Task Details

Use persistent navigation on desktop and an appropriate mobile navigation pattern.

Include:

- Loading states.
- Empty states.
- Error states.
- Success feedback.
- Form validation feedback.
- Confirmation dialogs for destructive actions.

All primary navigation elements and buttons must perform their advertised actions.

### 2.9 Data Persistence

All projects and tasks must be stored persistently.

Data must survive:

- Page refreshes.
- Application restarts.
- Navigation between views.

Do not use browser memory or static mock data as the primary storage mechanism.

### 2.10 Seed Data

Provide realistic sample data for development and demonstration.

Include at least:

- 3 projects.
- 12 tasks.
- Tasks with different statuses.
- Tasks with different priorities.
- At least 2 overdue tasks.
- Tasks without due dates.

Seed data should only be inserted when appropriate, such as during initial database setup.

Avoid duplicating seed data on subsequent application startups.

## 3. Technical Requirements

Build a full-stack web application.

The application must include:

- Frontend.
- Backend application logic.
- Persistent database.
- Input validation.
- Error handling.
- Automated tests.

Inspect the existing repository before making implementation decisions.

If a project structure and technology stack already exist, follow their conventions.

If the repository is empty, choose a suitable modern stack.

Prefer maintainability and simplicity over unnecessary architectural complexity.

Do not replace working existing functionality without a good reason.

## 4. Data Integrity and Business Rules

- Project names cannot be empty.
- Task titles cannot be empty.
- Every task must reference an existing project.
- Task status must be one of the supported statuses.
- Task priority must be one of the supported priorities.
- Deleting a project must not leave orphaned tasks.
- Dashboard statistics must be calculated from actual data.
- Completed tasks must not count as overdue.
- Tasks without due dates must not count as overdue.
- Task counts and completion percentages must remain accurate after CRUD operations.
- Server-side validation must be implemented.
- Invalid requests must return meaningful errors.

## 5. Testing Requirements

Implement automated tests covering the most important functionality.

At minimum, test:

### Project Management
- Creating a project.
- Editing a project.
- Deleting a project.
- Rejecting invalid project names.

### Task Management
- Creating a task.
- Editing a task.
- Deleting a task.
- Rejecting invalid task titles.
- Rejecting invalid project associations.
- Validating status and priority values.

### Business Logic
- Dashboard statistics.
- Project completion percentage.
- Overdue task calculations.
- Completed tasks not being overdue.
- Tasks without due dates not being overdue.

### Filtering
- Searching by title.
- Filtering by project.
- Filtering by status.
- Filtering by priority.
- Combining multiple filters.

### Persistence
- Data survives page refresh.
- Data survives backend restart.

### Kanban
- Changing task status.
- Persisting status changes.

Tests must be repeatable and must not depend on production data.

## 6. Acceptance Criteria

The application is complete when:

1. Users can create, edit, view, and delete projects.
2. Users can create, edit, view, and delete tasks.
3. Tasks are associated with valid projects.
4. The Kanban board displays tasks in the correct columns.
5. Users can change task statuses.
6. Task search and filters work correctly.
7. Dashboard statistics reflect actual application data.
8. Project details show accurate progress.
9. Overdue tasks are identified correctly.
10. All data persists across application restarts.
11. The interface is responsive.
12. Input validation works on both client and server.
13. Automated tests cover the required functionality.
14. No primary feature is represented by a non-functional placeholder.
15. The application can be started using documented instructions.

## 7. Implementation Priorities

Implement in the following order:

1. Inspect repository and establish architecture.
2. Database schema and persistence.
3. Project management.
4. Task management.
5. Business logic and dashboard statistics.
6. Task filtering and search.
7. Kanban board.
8. Project and task detail views.
9. UI polish and responsive behavior.
10. Automated testing and documentation.

Do not sacrifice core functionality for visual polish.

## 8. Delivery Requirements

Provide:

- Complete working application.
- Database schema and migrations or initialization logic.
- Automated tests.
- Seed data.
- README with setup and execution instructions.
- Explanation of architectural decisions.

Before considering the implementation complete:

- Run the available automated tests.
- Run relevant type checks and linting.
- Verify the main user workflows.
- Fix discovered errors.
- Report any incomplete requirements honestly.

The expected outcome is a functional, maintainable TaskFlow MVP.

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
