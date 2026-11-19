# Forge report

- **Result:** DONE: gates green, no open critical/high findings
- **Phase reached:** DONE
- **Size profile:** L (Full-stack app with a multi-view responsive UI, a JSON HTTP API fixed by the contract, and a persistent SQLite database with one-time seeding.)
- **Mechanism flags:** critic=true, testFirst=true, reviewer=true, sessionContinuity=true
- **Forge:** 0.0.1-thin; prompts: constitution@0.0.1, architect@0.0.1, critic@0.0.2, implementer@0.0.2, prompt-reader@0.0.3, reviewer@0.0.2, test-author@0.0.2, answerer@0.0.1
- **Mode:** eval; started 2026-11-19T09:07:48.043Z, finished 2026-11-19T09:22:47.001Z
- **Stack:** Node.js 24, zero dependencies: node:http server, node:sqlite (DatabaseSync), vanilla JS ES-module SPA with hash routing and plain CSS (no build step), node:test for tests.

## Requirements and acceptance tests

| Requirement | Priority | Source | Tests |
| --- | --- | --- | --- |
| REQ-1: The project root has a package.json. The app is prepared and started with `npm install`, then `npm run build` (only if a build script is defined), then `npm start`. `npm start` runs a single Node.js 24 process that serve | must | prompt | test_req_1_2_3_4_server_basics |
| REQ-2: The server listens on the PORT environment variable, defaulting to 3000. | must | prompt | test_req_2_default_port_3000_when_PORT_unset |
| REQ-3: The SQLite database file is taken from DATABASE_PATH (default ./data/taskflow.db). If the file, its parent directory or the schema does not exist, they are created on start. | must | prompt | test_req_1_2_3_4_server_basics, test_req_3_33_restart_keeps_data_and_creates_file |
| REQ-4: GET /health returns 200 once the app is ready. GET / returns the UI as an HTML page with Content-Type text/html. | must | prompt | test_req_1_2_3_4_server_basics |
| REQ-5: API paths start with /api. Request and response bodies are JSON with Content-Type application/json. A malformed JSON body returns 400. | must | prompt | test_req_5_6_json_and_errors |
| REQ-6: Every error response uses status 400 (invalid input), 404 (a resource referenced in the path or body does not exist) or 409 (conflict with the current state). The JSON body has an `error` field that is a string or an obj | must | prompt | test_req_5_6_json_and_errors |
| REQ-7: Ids are integers assigned by the application. A path id that does not exist or is not a well-formed id returns 404. | must | assumption | test_req_7_ids |
| REQ-8: createdAt and updatedAt are ISO 8601 UTC strings with milliseconds, for example 2026-11-17T08:00:00.000Z. Due dates are YYYY-MM-DD strings or null. | must | prompt | test_req_8_9_create_project_shape, test_req_17_create_task_defaults_and_shape |
| REQ-9: POST /api/projects with {name, description?} creates a project and returns 201 with the project object. A project object has exactly these fields: id, name, description, createdAt, updatedAt, taskCount, completedCount, r | must | prompt | test_req_8_9_create_project_shape |
| REQ-10: Project names are trimmed before validation and storage. The trimmed name must be a string of 1-100 characters, otherwise the request returns 400. Uniqueness is covered by REQ-11. | must | answer | test_req_10_name_validation |
| REQ-11: Project names are unique, ignoring case and leading/trailing whitespace. Creating a project, or renaming one, to a name that collides with another project returns 409. | must | answer | test_req_11_name_unique |
| REQ-12: Project and task descriptions are optional strings of at most 2000 characters. A non-string description or one longer than 2000 characters returns 400. | must | assumption | test_req_12_description_limits_project_and_task |
| REQ-13: GET /api/projects returns 200 with an array of all projects. GET /api/projects/{id} returns 200 with the project, or 404 if it does not exist. | must | prompt | test_req_13_14_get_list_patch_project |
| REQ-14: PATCH /api/projects/{id} updates only the fields sent (name, description), applies the same validation as on create, sets updatedAt to the current time and returns 200 with the project. An unknown id returns 404. | must | prompt | test_req_13_14_get_list_patch_project |
| REQ-15: DELETE /api/projects/{id} deletes the project and all of its tasks in one transaction and returns 204. No orphaned tasks remain. An unknown id returns 404. | must | answer | test_req_15_delete_project_cascades |
| REQ-16: Project progress is computed from the stored tasks. taskCount is the number of the project's tasks. completedCount is the number with status done. remainingCount = taskCount - completedCount. completionPercentage = round | must | prompt | test_req_16_completion_progress |
| REQ-17: POST /api/tasks with {title, projectId, description?, status?, priority?, dueDate?} creates a task and returns 201. A task object has exactly these fields: id, title, description, projectId, projectName, status, priority | must | prompt | test_req_17_create_task_defaults_and_shape |
| REQ-18: Task titles are trimmed before validation and storage. The trimmed title must be a string of 1-150 characters, otherwise the request returns 400. Titles do not need to be unique. | must | prompt | test_req_18_title_validation |
| REQ-19: Every task must reference an existing project. On POST, a missing or non-id projectId returns 400. On POST or PATCH, a well-formed projectId of a project that does not exist returns 404. PATCH may move a task to another  | must | answer | test_req_19_project_reference |
| REQ-20: status must be one of 'todo', 'in_progress', 'done', and priority one of 'low', 'medium', 'high'. Any other value returns 400. | must | prompt | test_req_20_status_priority_enums |
| REQ-21: dueDate must be null or a real calendar date in YYYY-MM-DD form; anything else returns 400. Dates in the past are allowed. | must | assumption | test_req_21_due_date_validation |
| REQ-22: GET /api/tasks/{id} returns 200 with the task, or 404 if it does not exist. | must | prompt | test_req_22_24_get_patch_delete_task |
| REQ-23: PATCH /api/tasks/{id} updates only the fields present (any subset of the POST fields), validates them as on POST, sets updatedAt to the current time (createdAt is unchanged) and returns 200. dueDate: null removes the due | must | prompt | test_req_22_24_get_patch_delete_task |
| REQ-24: DELETE /api/tasks/{id} deletes the task and returns 204. An unknown id returns 404. Dashboard and project statistics reflect the deletion immediately. | must | prompt | test_req_22_24_get_patch_delete_task |
| REQ-25: A task is overdue exactly when its dueDate is not null, its dueDate is strictly before today's calendar date in the Europe/Helsinki timezone, and its status is not 'done'. The `overdue` field and all overdue counts use t | must | answer | test_req_25_overdue_rule |
| REQ-26: GET /api/tasks returns 200 with an array of tasks. The optional query parameters search, projectId, status, priority, dueFrom, dueTo and sort are all applied together (AND). | must | prompt | test_req_26_27_28_filters |
| REQ-27: `search` keeps tasks whose title contains the trimmed search text as a substring, ignoring case. Descriptions are not searched. An empty or whitespace-only search applies no filter. | must | answer | test_req_26_27_28_filters |
| REQ-28: `dueFrom` and `dueTo` (YYYY-MM-DD, inclusive) keep tasks whose dueDate is on or after dueFrom and/or on or before dueTo. Either can be given alone. When either is given, tasks without a due date are excluded. If dueFrom  | must | prompt | test_req_26_27_28_filters |
| REQ-29: Sorting is controlled by `sort`. createdAt sorts newest first. dueDate sorts earliest first, with tasks without a due date last. priority sorts high, then medium, then low. Without sort, tasks are ordered by updatedAt, n | must | answer | test_req_29_sorting |
| REQ-30: Invalid query parameter values on GET /api/tasks return 400. This covers a status or priority outside the allowed values, a sort other than createdAt, dueDate or priority, a dueFrom or dueTo that is not a valid YYYY-MM-D | should | answer | test_req_30_invalid_query_params |
| REQ-31: GET /api/dashboard returns 200 with these fields, all computed from stored data: projectCount, taskCount, completedCount (done), pendingCount (todo + in_progress), overdueCount (per REQ-25), recentTasks, byStatus {todo,  | must | prompt | test_req_31_dashboard_deltas |
| REQ-32: recentTasks holds at most 5 full task objects, ordered by updatedAt descending, then createdAt descending, then id descending. | must | answer | test_req_32_recent_tasks |
| REQ-33: All projects and tasks are stored in the SQLite database and survive page refresh, navigation and restart of the server process. Browser memory or static mock data is never the primary store. | must | prompt | test_req_3_33_restart_keeps_data_and_creates_file |
| REQ-34: On start, if the database has never been seeded, the app inserts seed data once. The seed has at least 3 projects and at least 12 tasks, covering all statuses and all priorities. At least 2 tasks are not done and have du | must | answer | test_req_34_seed_once |
| REQ-35: The UI provides six working views: Dashboard, Projects, Project Details, Tasks, Kanban Board and Task Details. Desktop has persistent navigation and small screens have a mobile navigation pattern. Every primary navigatio | must | prompt | untestable: Browser UI views and responsive navigation need a browser; plan's gates provide no browser tooling. |
| REQ-36: The Dashboard view shows the counts from REQ-31, the recent tasks, and the distribution by status and by priority. It shows useful empty states when there are no projects or tasks. | must | prompt | untestable: Dashboard UI rendering/empty state needs a browser. |
| REQ-37: The Projects view lists projects with their task counts and supports create, edit and delete. Deleting requires an explicit confirmation dialog that states the project's tasks will also be deleted. | must | answer | untestable: Projects UI and confirmation dialog need a browser. |
| REQ-38: The Project Details view shows the name, description, total, completed and remaining counts, completion percentage, and the project's tasks. It lets the user create a task that is preassigned to this project. | must | prompt | untestable: Project Details UI needs a browser. |
| REQ-39: The Tasks view offers search by title, filters for project, status, priority and due date (a range, mapped to dueFrom/dueTo), and sorting by created date, due date and priority. Filters combine, the list updates without  | must | prompt | untestable: Tasks view filters UI need a browser. |
| REQ-40: The Kanban Board has Todo, In Progress and Done columns. Each card shows the title, project name, priority and due date (if set). Users can move tasks between columns by drag-and-drop and also by a keyboard-accessible co | must | prompt | untestable: Kanban drag-and-drop UI needs a browser (persistence of status via API is covered by REQ-33 restart test). |
| REQ-41: The Task Details view shows all task fields and lets the user edit and delete the task. Deleting requires confirmation. The Task Details view, the task list and the Kanban cards let users change status directly. | must | prompt | untestable: Task Details UI needs a browser. |
| REQ-42: Overdue tasks are visibly marked (e.g. a badge or colour) wherever tasks are shown. Status and priority have distinct visual indicators. | must | prompt | untestable: Overdue badges in UI need a browser (overdue field covered by REQ-25 test). |
| REQ-43: The UI shows loading states while fetching, empty states, error states on API failure, success feedback after mutations, and confirmation dialogs for destructive actions. | must | prompt | untestable: Loading/error/success UI states need a browser. |
| REQ-44: Forms validate on the client with the same rules as the server (required fields, max lengths, allowed values). They show inline feedback, use accessible labels, and display server-side errors such as the 409 duplicate na | must | prompt | untestable: Client-side form validation needs a browser. |
| REQ-45: The UI is responsive and SaaS-style: neutral backgrounds, consistent spacing, clear hierarchy, and accessible controls (keyboard operable, labelled). | should | prompt | untestable: Responsive/accessibility is a should-level UI property needing a browser. |
| REQ-46: An automated test suite runs with `npm test`. It uses temporary databases (never the default database file), creates and cleans up its own data, does not depend on the seed data, and is repeatable. It covers project CRUD | must | prompt | untestable: Meta requirement about the implementer's own test suite; not testable via the interface. |
| REQ-47: The repository includes a README with setup, start and test instructions, the environment variables, and an explanation of the architectural decisions. Schema creation, migration or initialisation logic is part of the co | must | prompt | untestable: README content and architectural explanation are documentation, not behaviour. |

## Gates (last VERIFY)

| Gate | Result |
| --- | --- |
| setup | pass |
| unit | pass |
| acceptance | pass |

## What found what

| Finding | Mechanism | Severity | Status | Description |
| --- | --- | --- | --- | --- |
| F-1 | critic | high | fixed | `nowIso(prev)` only guarantees a new timestamp is later than the same row's previous updatedAt. It does not guarantee it is later than timestamps issued for other rows. Take the REQ-32 acceptance case: create 6 tasks qui |
| F-2 | critic | medium | fixed | T-5 must make `npm test` pass twice in a row, and that run includes test/acceptance. But T-5's allowedPaths are only README.md, package.json and test/unit/**. If the acceptance suite or the second run exposes a defect in |
| F-3 | critic | low | fixed | The static file server is not given a MIME map. Browsers refuse to run `<script type="module">` files and module imports (including /shared/rules.js) unless they are served with a JavaScript Content-Type. If .js files co |
| F-4 | reviewer | low | open | An invalid PORT value crashes the server with a raw Node stack trace instead of a clear message. I ran `PORT=abc DATABASE_PATH=/tmp/.../b.db node src/server.js` and it printed a stack trace ending in `Node.js v24.22.3` a |
| F-5 | reviewer | low | open | A projectId that is present but malformed gets the message 'Project is required'. For example, PATCH /api/tasks/1 with {"projectId":"abc"} returned 400 {"error":"Project is required"}. The status code is correct, but the |
| F-6 | reviewer | low | open | test_req_2_default_port_3000_when_PORT_unset polls 127.0.0.1:3000/health without checking that the answer comes from the server it started. If another process already holds port 3000 and answers /health with 200, the spa |

By mechanism: critic 3, reviewer 3.
Mechanisms that found nothing: gate.test_first, path_check.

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
| 1 | prompt-reader-questions | claude-opus-5-5 | 5 | 43 | 3803 |
| 2 | answerer | claude-sonnet-5-5 | 2 | 6 | 741 |
| 3 | prompt-reader-spec | claude-opus-5-5 | 3 | 187 | 22911 |
| 4 | architect | claude-opus-5-5 | 5 | 130 | 14053 |
| 5 | critic | claude-opus-5-5 | 8 | 54 | 4916 |
| 6 | architect-revise | claude-opus-5-5 | 2 | 72 | 10094 |
| 7 | test-author | claude-sonnet-5-5 | 11 | 104 | 19073 |
| 8 | implementer-T-1-a1 | claude-sonnet-5-5 | 6 | 57 | 9493 |
| 9 | implementer-T-2-a1 | claude-sonnet-5-5 | 6 | 47 | 8526 |
| 10 | implementer-T-3-a1 | claude-sonnet-5-5 | 4 | 73 | 12803 |
| 11 | implementer-T-4-a1 | claude-sonnet-5-5 | 4 | 34 | 5797 |
| 12 | implementer-T-5-a1 | claude-sonnet-5-5 | 3 | 11 | 1332 |
| 13 | reviewer-0 | claude-opus-5-5 | 15 | 79 | 5131 |

Total: 13 agent runs, 15 min agent time, 118673 output tokens.

## Not verified

- Network is not isolated in v0.0; the agents could reach the internet.
- File permissions per role are not enforced in v0.0; path limits rely on the PreToolUse hook and the post-run diff check.
- Container configuration of the product (if any) was not built or run.

## How to run

See `.forge/plan.md` for the interface. Gate commands:

- setup: `npm install`
- unit: `node --test "test/unit/**/*.test.js"`
- acceptance: `node --test "test/acceptance/**/*.test.js"`
