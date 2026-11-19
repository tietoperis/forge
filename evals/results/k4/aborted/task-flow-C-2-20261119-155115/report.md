# Forge report

- **Result:** NOT DONE: Test Author failed: agent_error: success: You've hit your session limit · resets 1:50pm (UTC)
- **Phase reached:** STOPPED
- **Size profile:** L (A full-stack app with a multi-view responsive UI, a binding HTTP API and a persistent SQLite database.)
- **Mechanism flags:** critic=true, testFirst=true, reviewer=true, sessionContinuity=true
- **Forge:** 0.0.1-thin; prompts: constitution@0.0.1, architect@0.0.1, critic@0.0.2, implementer@0.0.2, prompt-reader@0.0.3, reviewer@0.0.2, test-author@0.0.2, answerer@0.0.1
- **Mode:** eval; started 2026-11-19T09:23:01.991Z, finished 2026-11-19T09:30:37.616Z
- **Stack:** Node.js 24 (ESM JavaScript, no build step): node:http server, node:sqlite (DatabaseSync, SQLite 3.54) for storage, vanilla JS SPA (ES modules, hash routing) served from public/. Tests: node:test + global fetch, spawning the real server against a temp DATABASE_PATH. Dev-only dependencies: typescript ~5.9 (tsc --checkJs type check), eslint ^10 + @eslint/js + globals (lint). No runtime dependencies.

## Requirements and acceptance tests

| Requirement | Priority | Source | Tests |
| --- | --- | --- | --- |
| REQ-1: The project root has a package.json. After `npm install` (and `npm run build` if a build script is defined), `npm start` runs one Node.js 24 process that serves both the UI and the API on one port. | must | prompt | **none** |
| REQ-2: The app listens on the port given in the PORT environment variable, or 3000 if PORT is not set. | must | prompt | **none** |
| REQ-3: The app uses the SQLite file given in DATABASE_PATH. On start it creates the file and the schema if they do not exist. | must | prompt | **none** |
| REQ-4: GET /health returns status 200 once the app is ready to accept requests. | must | prompt | **none** |
| REQ-5: GET / returns the UI as an HTML page with Content-Type text/html. | must | prompt | **none** |
| REQ-6: API paths start with /api. Request and response bodies are JSON. Ids are assigned by the server, and timestamps are ISO 8601 UTC strings (e.g. 2026-11-17T08:00:00.000Z). | must | prompt | **none** |
| REQ-7: Errors use status 400 for invalid input, 404 when a resource in the path or body does not exist, and 409 for conflicts with the current state. The JSON body has an `error` field of the form {"message": string, "details"? | must | prompt | **none** |
| REQ-8: POST /api/projects with {name, description?} creates a project and returns 201. The response has id, name, description, createdAt, updatedAt, taskCount, completedCount, remainingCount and completionPercentage. | must | prompt | **none** |
| REQ-9: The server trims project names before validating and storing them. After trimming, a name must be a string of 1–100 characters; otherwise the request gets 400. | must | answer | **none** |
| REQ-10: Project names are unique, ignoring case and surrounding whitespace. Creating a project, or renaming one, to a name that another project already uses returns 409. | must | answer | **none** |
| REQ-11: Project descriptions are optional strings of at most 2000 characters after trimming. They are stored as "" when not given. A value that is not a string, or that is too long, returns 400. | must | assumption | **none** |
| REQ-12: GET /api/projects returns 200 with an array of all projects, newest createdAt first. GET /api/projects/{id} returns the project, or 404 if it does not exist. | must | prompt | **none** |
| REQ-13: PATCH /api/projects/{id} updates only the fields sent (name and description, with the same validation as on create), sets updatedAt to the current time, and returns 200 with the project. An unknown id returns 404. | must | prompt | **none** |
| REQ-14: DELETE /api/projects/{id} deletes the project and all its tasks in one transaction and returns 204. An unknown id returns 404. | must | answer | **none** |
| REQ-15: The project counts are computed from the current tasks. taskCount is all tasks; completedCount is tasks with status done; remainingCount = taskCount − completedCount; completionPercentage = round(100 × completedCount / t | must | answer | **none** |
| REQ-16: POST /api/tasks with {title, projectId, description?, status?, priority?, dueDate?} creates a task and returns 201. The response has id, title, description, projectId, projectName, status, priority, dueDate, overdue, cre | must | prompt | **none** |
| REQ-17: The server trims task titles. After trimming, a title must be a string of 1–150 characters; otherwise the request gets 400. Task descriptions follow the same rules as project descriptions (optional, at most 2000 characte | must | prompt | **none** |
| REQ-18: Every task must belong to an existing project. A missing projectId, or one that is not a number or string, returns 400. A projectId that does not exist, on POST or PATCH, returns 404. | must | prompt | **none** |
| REQ-19: status must be one of todo, in_progress or done. priority must be one of low, medium or high. Any other value returns 400. | must | prompt | **none** |
| REQ-20: dueDate must be null or a real calendar date in YYYY-MM-DD format; anything else returns 400. Setting dueDate to null in a PATCH removes the due date. | must | prompt | **none** |
| REQ-21: GET /api/tasks/{id} returns 200 with the task, or 404 if it does not exist. PATCH /api/tasks/{id} updates only the fields sent (same validation as POST), always sets updatedAt to the current time, never changes createdAt | must | prompt | **none** |
| REQ-22: The server computes `overdue` for each request. A task is overdue exactly when dueDate is not null, dueDate is strictly before today's date in Europe/Helsinki, and status is not done. | must | answer | **none** |
| REQ-23: GET /api/tasks returns all tasks, filtered by any query parameters given, which are combined with AND. search is a case-insensitive substring match on the title, with % and _ matched literally. projectId, status and prio | must | prompt | **none** |
| REQ-24: The list order of GET /api/tasks is set by sort: - not given: updatedAt newest first; - createdAt: newest first; - dueDate: earliest first, with tasks without a due date last; - priority: high, then medium, then low. Tie | must | answer | **none** |
| REQ-25: Invalid query parameters on GET /api/tasks return 400. This covers status or priority outside the enums, dueFrom or dueTo that are not valid YYYY-MM-DD dates, and an unknown sort. Parameters with an empty string are igno | should | assumption | **none** |
| REQ-26: GET /api/dashboard returns 200 with these fields, all computed from the database on every request: - projectCount, taskCount, completedCount (done), pendingCount (not done) and overdueCount (as defined in REQ-22); - rece | must | answer | **none** |
| REQ-27: Data persists in the SQLite file. It survives page refreshes, navigation and process restarts that use the same DATABASE_PATH. | must | prompt | **none** |
| REQ-28: On first initialisation of a database, the app inserts seed data and records that seeding has happened. It never seeds that database again, even if the user later deletes all data. The seed contains at least 3 projects a | must | answer | **none** |
| REQ-29: Setting the environment variable SEED=false skips seeding, so the app starts with an empty database. | could | assumption | **none** |
| REQ-30: The UI provides six working views: Dashboard, Projects, Project Details, Tasks, Kanban Board and Task Details. Navigation is a persistent sidebar on desktop and a mobile pattern (e.g. a menu toggle or bottom bar) on narr | must | prompt | **none** |
| REQ-31: The dashboard view shows: - the five counts; - the recent tasks; - status and priority distributions. When there are no projects or tasks, it shows empty states with an action to create one. | must | prompt | **none** |
| REQ-32: The Projects view lists projects with their task counts and lets the user create, edit and delete them. The delete confirmation says that the project's tasks will also be deleted, and the user must confirm explicitly. | must | answer | **none** |
| REQ-33: The Project Details view shows: - name and description; - total, completed and remaining task counts; - completion percentage; - the project's tasks. The user can create a task there, with the project preselected. | must | prompt | **none** |
| REQ-34: The Tasks view offers a title search, filters for project, status, priority and due-date range (from/to), and sorting by created date, due date and priority. Filters combine, and the list updates without a full page relo | must | prompt | **none** |
| REQ-35: The Kanban board shows Todo, In Progress and Done columns, with each task in the column for its status. A card shows title, project name, priority and due date (if any). Users can move tasks by drag-and-drop and also wit | must | prompt | **none** |
| REQ-36: The Task Details view shows every task field, including project, status, priority, due date, created and updated timestamps, and a clear overdue indicator. The user can edit and delete the task there; deletion requires c | must | prompt | **none** |
| REQ-37: Forms validate on the client with the same rules as the server (required fields, trimmed lengths 1–100 for names and 1–150 for titles, descriptions ≤ 2000, valid enums and dates). They show the error message next to the  | must | prompt | **none** |
| REQ-38: The UI shows loading states while data loads, error states when a request fails, success feedback after create, update and delete, and confirmation dialogs before destructive actions. | must | prompt | **none** |
| REQ-39: The interface is a clean, SaaS-style responsive design. It has a neutral background, consistent spacing and typography, visually distinct status and priority indicators, and accessible controls (labels, keyboard operabil | should | prompt | **none** |
| REQ-40: Automated tests (run with `npm test`) cover the scenarios listed in prompt section 5: - project CRUD and invalid names; - task CRUD, invalid titles, invalid projects, and status and priority validation; - dashboard stati | must | prompt | **none** |
| REQ-41: Tests are repeatable and isolated. They use their own temporary database, create and clean up their own data, and do not depend on seed data or production data. | must | answer | **none** |
| REQ-42: The overdue calculation can be tested with a controllable 'today'. Tests can inject the current time or date, so the results do not depend on when the tests run. | should | assumption | **none** |
| REQ-43: A README documents prerequisites, install, build, start, environment variables (PORT, DATABASE_PATH, SEED), how to run tests, type checks and lint, the seeding behaviour, and the architecture decisions. Type-check and li | must | prompt | **none** |

## Gates (last VERIFY)

VERIFY did not run.

## What found what

| Finding | Mechanism | Severity | Status | Description |
| --- | --- | --- | --- | --- |
| F-1 | critic | high | fixed | T-2 owns REQ-5. Its acceptance criteria require `GET /` to return text/html, and app.js serves `public/index.html`. But T-2's allowedPaths do not include `public/**`, so T-2 cannot create index.html. `GET /` would return |
| F-2 | critic | medium | fixed | tsconfig includes all of `tests` (and so `tests/acceptance`), and `eslint .` lints `tests/acceptance` too. The Test Author writes that directory, and no implementer task may edit it. If those files trigger checkJs errors |
| F-3 | critic | low | wont_fix | WAL mode creates `taskflow.db-wal` and `taskflow.db-shm` next to the database. The plan relies on the existing `*.db` ignore pattern, which does not match these files. After running `npm start` with the default `./data`  |

By mechanism: critic 3.
Mechanisms that found nothing: gate.test_first, path_check, reviewer.

## Blocked actions (path guard hook)

None.

## Deviations

None.

Acceptance tests changed after they were written: 0.

## User attention

Stops: 1; questions: 7; active answer time: 0 s (eval mode: answers simulated, approvals automatic).

## Usage

| Run | Role | Model | Turns | Duration s | Output tokens |
| --- | --- | --- | --- | --- | --- |
| 1 | prompt-reader-questions | claude-opus-5-5 | 4 | 42 | 3671 |
| 2 | answerer | claude-sonnet-5-5 | 2 | 6 | 715 |
| 3 | prompt-reader-spec | claude-opus-5-5 | 2 | 107 | 12538 |
| 4 | architect | claude-opus-5-5 | 6 | 153 | 15740 |
| 5 | critic | claude-opus-5-5 | 8 | 66 | 6198 |
| 6 | architect-revise | claude-opus-5-5 | 2 | 80 | 11476 |
| 7 | test-author | claude-sonnet-5-5 | 1 | 2 | 0 |

Total: 7 agent runs, 8 min agent time, 50338 output tokens.

## Not verified

- Network is not isolated in v0.0; the agents could reach the internet.
- File permissions per role are not enforced in v0.0; path limits rely on the PreToolUse hook and the post-run diff check.
- Container configuration of the product (if any) was not built or run.

## How to run

See `.forge/plan.md` for the interface. Gate commands:

- setup: `npm install`
- typecheck: `npm run typecheck`
- lint: `npm run lint`
- unit: `node --test "tests/unit/**/*.test.js"`
- acceptance: `node --test "tests/acceptance/**/*.test.js"`
