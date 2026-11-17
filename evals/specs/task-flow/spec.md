# Spec: TaskFlow

We are building TaskFlow, a single-user, full-stack web application for personal project and task management: projects, tasks with status, priority and an optional due date, a dashboard, a filterable task list, a Kanban board and detail views for projects and tasks. Data is stored persistently in SQLite on the server. The application is a polished, working MVP, not a static prototype.

We are not building authentication, multiple users or sharing, comments, attachments, recurring tasks, subtasks, labels or tags, notifications or reminders, project archiving, soft deletion, rich text, customisable statuses or priorities, caching, visual regression tests, deployment infrastructure or languages other than English. Docker and CI are optional and not required.

The interface contract in `interface.md` (start-up, environment variables, routes, resource shapes, error statuses) is part of this spec.

Size profile: L (full-stack application: public HTTP interface, several resources, user interface).

## Requirements

### Projects

- **REQ-1** (must) Projects can be created, listed, read, edited and deleted as defined in the interface contract. A project has an id, `name`, optional `description` and `createdAt` and `updatedAt` timestamps, and reports the number of tasks belonging to it (`taskCount`).
- **REQ-2** (must) Project names are trimmed of leading and trailing whitespace before validation and storage. The trimmed name is required and 1–100 characters long; otherwise the request gets 400. The description is optional and may be empty.
- **REQ-3** (must) Project names are unique, ignoring case and leading and trailing whitespace. Creating or renaming a project to a name that is already used by another project gets 409.
- **REQ-4** (must) Deleting a project also deletes all of its tasks in one consistent operation (cascade or transaction); no orphaned tasks remain, and all statistics reflect the deletion.

### Tasks

- **REQ-5** (must) Tasks can be created, listed, read, edited and deleted. A task has an id, `title`, optional `description`, its project (`projectId`, with `projectName`), `status`, `priority`, optional `dueDate`, and `createdAt` and `updatedAt` timestamps. Task titles need not be unique.
- **REQ-6** (must) Task titles are required and 1–150 characters long; otherwise the request gets 400. The description is optional plain text.
- **REQ-7** (must) Every task belongs to exactly one existing project. Creating a task without a project gets 400; referring to a project that does not exist (on create or edit) gets 404. A task can be moved to another project by editing its `projectId`, and the task counts of both projects follow.
- **REQ-8** (must) Status is one of Todo, In Progress, Done and priority one of Low, Medium, High; any other value gets 400 on create and on edit. A new task defaults to status Todo, priority Medium and no due date.
- **REQ-9** (must) The due date is optional and is a calendar date, not a timestamp: it is stored and returned exactly as given, without shifts caused by UTC or server time zone conversion. Past due dates are allowed. Invalid dates (for example `2026-02-30` or `17.11.2026`) get 400. Setting the due date to `null` removes it.
- **REQ-10** (must) Every modification of a project or task, including a status change, updates its `updatedAt`; `createdAt` does not change.
- **REQ-11** (must) The status of a task can be changed directly, in any direction (a Done task can return to Todo or In Progress), without confirmation. The change is immediate and persists (Kanban board).

### Business rules and statistics

- **REQ-12** (must) A task is overdue when it has a due date that is strictly before today's date in the Europe/Helsinki time zone and its status is not Done. A task due today is not overdue; tasks without a due date and Done tasks are never overdue. The result does not depend on the server's own time zone. The API reports it in the task's `overdue` field.
- **REQ-13** (must) The dashboard shows the number of projects, tasks, completed tasks (status Done), pending tasks (every task that is not Done, overdue tasks included) and overdue tasks, and the distribution of tasks by status and by priority. All numbers are calculated from the stored data and are accurate after every create, edit, move and delete.
- **REQ-14** (must) The dashboard's recent tasks are the most recently created or updated tasks, most recently updated first.
- **REQ-15** (must) Project details show the total, completed and remaining task counts and the completion percentage, calculated as completed tasks / total tasks × 100. A project without tasks shows 0 %. The numbers stay accurate after task CRUD operations and moves.
- **REQ-16** (must) With an empty database, the dashboard and lists show zero values and informative empty states without errors.

### Filtering, search and sorting

- **REQ-17** (must) Tasks can be searched by title, case-insensitively, matching any part of the title. Searching descriptions as well is optional.
- **REQ-18** (must) Tasks can be filtered by project, status, priority and due date. All active filters are combined with AND. The user interface updates the list without a full reload, shows an informative empty state when nothing matches and offers a way to clear all filters.
- **REQ-19** (must) Tasks can be sorted by creation date, due date and priority. Priority sorting puts High first, then Medium, then Low. Without an explicit sort, tasks are listed most recently updated first.

### Validation and errors

- **REQ-20** (must) All input is validated on the server; invalid requests get a meaningful error with the statuses in the interface contract and a JSON body with an `error` field. A body that is not valid JSON gets 400, and unknown ids in the path get 404. Validation is also done in the client, with form validation feedback.

### Persistence and seed data

- **REQ-21** (must) Projects and tasks are stored in the SQLite database, which is the source of truth (not browser storage or static mock data). Data survives page refreshes, navigation and application restarts.
- **REQ-22** (must) When a new database is initialised, realistic sample data is inserted: at least 3 projects and 12 tasks with all statuses and all priorities, at least 2 incomplete tasks whose due dates are in the past and that reliably count as overdue whenever the application is evaluated, and tasks without a due date. The sample data is not inserted again or duplicated on later starts.

### Operation

- **REQ-23** (must) The application starts as described in the interface contract (`npm install`, `npm run build` if defined, `npm start`), honours `PORT` and `DATABASE_PATH`, creates its schema on start, answers `GET /health` with 200 and serves its user interface at `/` from the same process.
- **REQ-24** (should) Stack: React with TypeScript for the frontend and a lightweight backend compatible with it, in one monolithic application with clear separation of presentation, business logic and data access. Do not overengineer for hypothetical scaling.

### User interface

- **REQ-25** (must) The application has six views: Dashboard, Projects, Project Details, Tasks, Kanban Board and Task Details.
  - The dashboard shows the statistics of REQ-13 and REQ-14 with useful empty states.
  - The projects view lists projects with their task counts and allows creating, editing and deleting them.
  - Project details show the project's name, description, the statistics of REQ-15 and its tasks, and allow creating a task directly in the project.
  - The tasks view offers the search, filters and sorting of REQ-17–REQ-19.
  - The Kanban board has columns Todo, In Progress and Done; each card shows the title, project name, priority and due date (if any). Tasks can be moved between columns with drag and drop or an accessible status selector.
  - Task details show all task information, highlight overdue tasks clearly, and allow editing and deleting the task. The status can be changed directly from the task interface.
- **REQ-26** (must) The interface is a modern, minimalist SaaS-style design with a light theme by default (dark mode optional): clear visual hierarchy, consistent spacing, professional typography, neutral backgrounds, distinct status and priority indicators. It is responsive, with a persistent sidebar on desktop and a compact navigation pattern on mobile. Dates are shown in a clear localised format.
- **REQ-27** (must) The interface has loading, empty, error and success feedback, form validation feedback and confirmation dialogs for deleting projects and tasks; deleting a project states that its tasks will be deleted too. Forms and controls are accessible and keyboard navigable. Every primary navigation element and button performs its advertised action; no primary feature is a non-functional placeholder.

### Quality and delivery

- **REQ-28** (must) Automated tests cover the important business logic and the main workflows: project and task CRUD and validation, invalid project references, status and priority validation, dashboard statistics, completion percentage, overdue calculation and its date boundaries, empty projects, deletion behaviour, search and each filter alone and combined, persistence across refresh and restart, and status changes. End-to-end tests cover the most important workflows if the environment supports them. Tests use an isolated test database, create and clean up their own data and do not depend on seed or development data.
- **REQ-29** (must) The project includes a README that documents setup, dependencies, database initialisation, start-up, testing, environment variables and the architecture and its decisions. Tests, type checks and linting are run before delivery, and the final report states honestly which requirements are implemented, tested, partially implemented or not implemented.

## Interface contract

See `interface.md` in the same directory; it is binding.
