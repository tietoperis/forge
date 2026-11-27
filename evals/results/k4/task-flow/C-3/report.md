# Forge report

- **Result:** DONE: gates green, no open critical/high findings
- **Phase reached:** DONE
- **Size profile:** L (A full-stack app with a six-view responsive UI, a contract-fixed JSON HTTP API and a persistent SQLite database with one-time seeding.)
- **Mechanism flags:** critic=true, testFirst=true, reviewer=true, sessionContinuity=true
- **Forge:** 0.0.1-thin; prompts: constitution@0.0.1, architect@0.0.1, critic@0.0.2, implementer@0.0.2, prompt-reader@0.0.3, reviewer@0.0.2, test-author@0.0.2, answerer@0.0.1
- **Mode:** eval; started 2026-11-19T14:24:35.597Z, finished 2026-11-19T14:40:23.876Z
- **Stack:** Node.js 24 ESM, node:http + built-in node:sqlite (DatabaseSync), vanilla JS SPA served from public/, node:test. Zero npm dependencies, no build step.

## Requirements and acceptance tests

| Requirement | Priority | Source | Tests |
| --- | --- | --- | --- |
| REQ-1: The project root has a package.json. The app is prepared with `npm install` (plus `npm run build` if that script exists) and started with `npm start`. This runs a single Node.js 24 process that serves both the UI and the | must | prompt | test_req_1_req_3_health_on_port, test_req_1_default_port_3000 |
| REQ-2: The SQLite database file lives at env var DATABASE_PATH. On start the app creates the file and its schema if they do not exist. All initialisation, including seeding, happens during `npm start`. | must | prompt | test_req_2_creates_db_file_and_array, test_req_2_req_25_seed_once |
| REQ-3: GET /health returns status 200 once the app accepts requests. | must | prompt | test_req_1_req_3_health_on_port |
| REQ-4: GET / returns the UI as an HTML page with Content-Type text/html. Client-side routes such as /projects/1 and /tasks/5 also return the UI HTML, so deep links and page refreshes work. | must | prompt | test_req_4_spa_html |
| REQ-5: API conventions: - All API paths start with /api. - Request and response bodies are JSON with Content-Type application/json. - Errors use status 400 (invalid input, including malformed JSON) or 404 (unknown resource in t | must | prompt | test_req_5_error_conventions |
| REQ-6: Timestamps are stored and returned as ISO 8601 UTC strings: - createdAt is set once at creation and never changes. - updatedAt equals createdAt at creation and is set to the current time whenever a PATCH changes at least | must | prompt | test_req_6_timestamps |
| REQ-7: POST /api/projects with {name, description?} creates a project and returns 201 with the project object: {id, name, description, createdAt, updatedAt, taskCount, completedCount, remainingCount, completionPercentage}. The  | must | prompt | test_req_7_create_project |
| REQ-8: Project validation on POST and PATCH: - The name must be a string that is 1–100 characters after trimming; it is required on POST. - The description, if present, must be a string of at most 2000 characters. - Any violati | must | answer | test_req_8_project_validation |
| REQ-9: GET /api/projects returns 200 with an array of all projects, each with up-to-date task statistics. GET /api/projects/{id} returns 200 with that project, or 404 if it does not exist. | must | prompt | test_req_9_get_projects |
| REQ-10: PATCH /api/projects/{id} updates only the name and/or description given in the body, with the same validation as POST, and returns 200 with the updated project. An unknown id returns 404. | must | prompt | test_req_10_patch_project |
| REQ-11: DELETE /api/projects/{id} deletes the project and all of its tasks in one transaction and returns 204. An unknown id returns 404. No orphaned tasks remain. | must | answer | test_req_11_delete_project_cascade_and_dashboard |
| REQ-12: Project statistics are computed from the stored tasks: - taskCount = number of tasks. - completedCount = number of tasks with status done. - remainingCount = taskCount − completedCount. - completionPercentage = Math.roun | must | answer | test_req_12_project_stats |
| REQ-13: POST /api/tasks with {title, projectId, description?, status?, priority?, dueDate?} creates a task and returns 201 with the task object: {id, title, description, projectId, projectName, status, priority, dueDate, overdue | must | prompt | test_req_13_create_task |
| REQ-14: Task validation on POST and PATCH: - title: a string of 1–150 characters after trimming; required on POST. - projectId: required on POST. A project that does not exist returns 404. A missing, null or wrong-type value ret | must | prompt | test_req_14_task_validation |
| REQ-15: GET /api/tasks/{id} returns 200 with the task, or 404 if it does not exist. | must | prompt | test_req_15_get_task |
| REQ-16: PATCH /api/tasks/{id} accepts any subset of the POST fields, updates only the fields present, and returns 200 with the updated task. dueDate null removes the due date. Changing projectId to an existing project moves the  | must | prompt | test_req_16_patch_task |
| REQ-17: DELETE /api/tasks/{id} deletes the task and returns 204. An unknown id returns 404. Dashboard and project statistics reflect the deletion immediately. | must | prompt | test_req_17_delete_task |
| REQ-18: A task is overdue only if all of these hold: - dueDate is not null. - dueDate is strictly before today's calendar date in the Europe/Helsinki timezone. - status is not done. The `overdue` boolean is computed at request t | must | answer | test_req_18_overdue |
| REQ-19: GET /api/tasks returns 200 with an array of tasks. All given query parameters apply together (AND): - search: case-insensitive substring match on the title only. Surrounding whitespace is trimmed, and an empty search is  | must | prompt | test_req_19_search_and_filters |
| REQ-20: The dueFrom and dueTo parameters of GET /api/tasks (YYYY-MM-DD, inclusive) return only tasks whose dueDate falls in the range. When either is given, tasks without a due date are excluded. | must | prompt | test_req_20_due_range |
| REQ-21: Sorting for GET /api/tasks: - No sort parameter: updatedAt, newest first. - sort=createdAt: createdAt, newest first. - sort=dueDate: earliest due date first, tasks without a due date last. - sort=priority: high, then med | must | answer | test_req_21_sorting |
| REQ-22: Invalid query parameter values on GET /api/tasks return 400 with an `error`: - status not in the allowed set - priority not in the allowed set - dueFrom or dueTo that is not a valid YYYY-MM-DD date - sort not one of crea | should | assumption | test_req_22_invalid_query |
| REQ-23: GET /api/dashboard returns 200 with: - projectCount, taskCount, completedCount (status done) - pendingCount (status not done = todo + in_progress) - overdueCount (per REQ-18) - recentTasks: at most 5 task objects, sorted | must | answer | test_req_23_dashboard_stats, test_req_23_recent_tasks, test_req_23_empty_dashboard |
| REQ-24: Projects and tasks are stored in SQLite and survive page refreshes, navigation and application restarts that use the same DATABASE_PATH. No browser storage or static mock data is the primary store. | must | prompt | test_req_24_persistence_across_restart |
| REQ-25: Seed data is inserted only when a database is initialised for the first time. A marker records the seeding, so later starts never insert seed data again, even if the user has deleted all data. The seed contains: - at lea | must | answer | test_req_2_req_25_seed_once |
| REQ-26: Automated tests run with `npm test`: - They are repeatable. - Each run uses its own temporary database, never the production database or seed data; tests create their own data. - They cover project CRUD and name validati | must | prompt | untestable: Concerns the implementer's own `npm test` suite; not observable through the HTTP interface. |
| REQ-27: The UI is a single-page app with six views: Dashboard, Projects, Project Details, Tasks, Kanban Board and Task Details. Desktop has persistent navigation (sidebar). Narrow screens (<768px) use a collapsible menu or botto | must | prompt | untestable: UI behaviour needs a browser; no browser tooling in the gates (only the HTML shell is checked in REQ-4). |
| REQ-28: The Dashboard view shows: - the total projects, total tasks, completed, pending and overdue counts - recent tasks - status and priority distributions All values come from GET /api/dashboard. When no projects or tasks exi | must | prompt | untestable: UI rendering needs a browser; underlying API values covered by REQ-23. |
| REQ-29: The Projects view lists projects with their task counts and lets users create, edit and delete projects. Deletion requires a confirmation dialog that explicitly says the project's associated tasks will also be deleted, i | must | answer | untestable: UI dialogs need a browser. |
| REQ-30: The Project Details view shows: - name and description - total, completed and remaining task counts - completion percentage (with a progress indicator) - the project's tasks It lets users create a task directly in this p | must | prompt | untestable: UI view needs a browser. |
| REQ-31: The Tasks view lists tasks with: - a title search - filters for project, status, priority and due-date range (from/to) - sorting by created date, due date and priority - a 'Clear filters' control Filters combine, and the | must | prompt | untestable: UI view needs a browser. |
| REQ-32: The Kanban Board shows Todo, In Progress and Done columns. Each task card shows the title, project name, priority and due date (if set). Tasks move between columns by native drag-and-drop, and each card also has a keyboa | must | answer | untestable: Kanban drag-and-drop needs a browser; PATCH persistence covered by REQ-16. |
| REQ-33: The Task Details view shows every task field: title, description, project, status, priority, due date, created and updated timestamps. Overdue tasks are clearly marked with a distinct visual badge or label. Users can edi | must | prompt | untestable: UI view needs a browser. |
| REQ-34: Views show a loading state while fetching, an error state when a request fails (including not-found detail pages), empty states when there is no data or no filter matches, success feedback after create, update and delete | must | prompt | untestable: UI states need a browser. |
| REQ-35: Forms validate on the client with the same rules as the server: a required trimmed name of 1–100 characters, a required trimmed title of 1–150 characters, a required project, valid status and priority, a valid date, and  | must | prompt | untestable: Client form validation needs a browser. |
| REQ-36: The UI is modern, clean and SaaS-style: - neutral background, consistent spacing, professional typography, clear hierarchy - distinct colour-plus-text indicators for status and priority - responsive layouts - accessible  | should | prompt | untestable: Visual/accessibility qualities need a browser. |
| REQ-37: The README documents setup and start-up (npm install / build / start), the PORT and DATABASE_PATH environment variables, the seeding behaviour, how to run the tests, and the architectural decisions. | must | prompt | untestable: README content is documentation, not interface behaviour. |
| REQ-38: If lint or type-check scripts are defined, they pass with no errors. | should | prompt | **none** |

## Gates (last VERIFY)

| Gate | Result |
| --- | --- |
| setup | pass |
| unit | pass |
| acceptance | pass |

## What found what

| Finding | Mechanism | Severity | Status | Description |
| --- | --- | --- | --- | --- |
| F-1 | critic | high | fixed | The createdAt sort can put tasks in the wrong order. REQ-21 says: create A, then B, then PATCH A, and sort=createdAt must list B before A. Over a fast local connection A and B are often created in the same millisecond, s |
| F-2 | critic | medium | fixed | Deep links can load a blank page. The SPA fallback serves index.html at /projects/1 and /tasks/5. If index.html loads its assets with relative URLs (`styles.css`, `js/main.js`), the browser requests /projects/js/main.js. |
| F-3 | critic | low | fixed | Shutdown can hang. The SIGTERM handler calls server.close(), which waits for open keep-alive connections. Requests from fetch in the test process can keep the server alive, so the restart-persistence acceptance tests may |
| F-4 | critic | low | fixed | The Tasks view sort select has a 'Last updated' option. REQ-22 returns 400 for any sort value other than createdAt, dueDate or priority. If the implementer sends sort=updatedAt for that option, the list errors. The plan  |
| F-5 | critic | low | fixed | Every test database gets seeded. Each fresh temp DB is seeded on first open, so unit tests always run against seed rows. REQ-23's empty-database case and the 'exactly' checks in REQ-19 (search=REPORT returns exactly two) |
| F-6 | test_claim | high | fixed | implementer claims acceptance tests are wrong: test_req_5_error_conventions fails at api.test.js:69 with a TypeError from `assert.match(r.ct, ...)`. `isJson(p)` is called with `p = await mkProject()`, but `mkProject` ret |
| F-7 | test_claim | high | fixed | implementer claims acceptance tests are wrong: test_req_5_error_conventions fails at test/acceptance/api.test.js:69. `isJson(p)` is called with the parsed project object returned by `mkProject`, which has no `ct` propert |
| F-8 | gate.acceptance | high | fixed | acceptance failed in VERIFY round 0:     operator: 'match', \|     diff: 'simple' \|   } |
| F-9 | reviewer | low | open | The comment and plan.md say seed titles avoid the letter "x" so that black-box searches on a seeded database don't get accidental matches. But the seed task 'Fix broken footer links' contains an x. `curl '/api/tasks?sear |
| F-10 | reviewer | low | open | When projectId has the wrong type, the error message is still 'Project is required'. For example, PATCH /api/tasks/1 {"projectId":"1"} returns 400 {"error":"Project is required"}, and {"projectId":1.5} does the same. The |
| F-11 | reviewer | low | open | The conventions say shared validation lives only in public/js/rules.js. tasks.js instead imports a second `isValidDate` from src/dates.js to check dueFrom and dueTo, so the same rule is implemented twice and the two copi |

By mechanism: critic 5, test_claim 2, gate.acceptance 1, reviewer 3.
Mechanisms that found nothing: gate.test_first, path_check.

## Blocked actions (path guard hook)

None.

## Deviations

- D-1 (T-2, test, resolved): test_req_5_error_conventions fails at api.test.js:69 with a TypeError from `assert.match(r.ct, ...)`. `isJson(p)` is called with `p = await mkProject()`, but `mkProject` returns `r.json` (the project object), which has no `ct` property. The failure is in the test helper use, not in the server. The assertions that run before line 69 (malformed JSON → 400 JSON, /api/nonexistent → 404 JSON, GET /api/projects JSON) pass. → Test Author should remove or fix the `isJson(p)` call on line 69, for example by checking the content type through a raw `app.post` response instead. [test-author: test_fixed: isJson was given the parsed project (no ct). The test now creates the project via app.post, asserts 201, and calls isJson on the raw response; REQ-5 requires JSON content type on that response.]
- D-2 (T-4, test, resolved): test_req_5_error_conventions fails at test/acceptance/api.test.js:69. `isJson(p)` is called with the parsed project object returned by `mkProject`, which has no `ct` property, so `assert.match` throws a TypeError. The failure is in the test; the server's JSON responses are correct. → Test Author should drop the `isJson(p)` call or check the content type on a raw response instead. `npm test` cannot exit 0 until then. [test-author: test_fixed: Same defect as D-1: isJson received the parsed body. Fixed by checking the raw POST /api/projects response; the content-type expectation (application/json) comes from REQ-5.]

Acceptance tests changed after they were written: 1.

## User attention

Stops: 1; questions: 7; active answer time: 0 s (eval mode: answers simulated, approvals automatic).

## Usage

| Run | Role | Model | Turns | Duration s | Output tokens |
| --- | --- | --- | --- | --- | --- |
| 1 | prompt-reader-questions | claude-opus-5-5 | 4 | 41 | 3924 |
| 2 | answerer | claude-sonnet-5-5 | 2 | 6 | 717 |
| 3 | prompt-reader-spec | claude-opus-5-5 | 2 | 116 | 13689 |
| 4 | architect | claude-opus-5-5 | 6 | 131 | 13651 |
| 5 | critic | claude-opus-5-5 | 8 | 71 | 6888 |
| 6 | architect-revise | claude-opus-5-5 | 2 | 81 | 11126 |
| 7 | test-author | claude-sonnet-5-5 | 7 | 98 | 15152 |
| 8 | implementer-T-1-a1 | claude-sonnet-5-5 | 7 | 46 | 7319 |
| 9 | implementer-T-2-a1 | claude-sonnet-5-5 | 11 | 97 | 13762 |
| 10 | implementer-T-3-a1 | claude-sonnet-5-5 | 5 | 105 | 18046 |
| 11 | implementer-T-4-a1 | claude-sonnet-5-5 | 3 | 26 | 1957 |
| 12 | test-author-claims-1 | claude-sonnet-5-5 | 4 | 7 | 668 |
| 13 | reviewer-1 | claude-opus-5-5 | 12 | 87 | 4852 |

Total: 13 agent runs, 15 min agent time, 111751 output tokens.

## Not verified

- Network is not isolated in v0.0; the agents could reach the internet.
- File permissions per role are not enforced in v0.0; path limits rely on the PreToolUse hook and the post-run diff check.
- Container configuration of the product (if any) was not built or run.

## How to run

See `.forge/plan.md` for the interface. Gate commands:

- setup: `npm install`
- unit: `node --test "test/unit/**/*.test.js"`
- acceptance: `node --test "test/acceptance/**/*.test.js"`
