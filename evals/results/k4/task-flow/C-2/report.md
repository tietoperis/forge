# Forge report

- **Result:** DONE: gates green, no open critical/high findings
- **Phase reached:** DONE
- **Size profile:** L (The work covers a UI with six views, an HTTP API fixed by the contract, and a persistent SQLite database with schema initialisation and seed data.)
- **Mechanism flags:** critic=true, testFirst=true, reviewer=true, sessionContinuity=true
- **Forge:** 0.0.1-thin; prompts: constitution@0.0.1, architect@0.0.1, critic@0.0.2, implementer@0.0.2, prompt-reader@0.0.3, reviewer@0.0.2, test-author@0.0.2, answerer@0.0.1
- **Mode:** eval; started 2026-11-19T13:51:16.208Z, finished 2026-11-19T14:24:19.632Z
- **Stack:** Node.js 24 (ESM JavaScript with JSDoc), node:http, built-in node:sqlite, vanilla JS SPA served statically, node:test; dev-only: typescript (checkJs), eslint, @eslint/js, globals, @types/node

## Requirements and acceptance tests

| Requirement | Priority | Source | Tests |
| --- | --- | --- | --- |
| REQ-1: The project root has a package.json. After `npm install` (and `npm run build` if that script is defined), `npm start` runs a single process that serves the UI and the API on the port given by PORT (default 3000). It uses | must | prompt | test_req_1_creates_db_file_and_schema, test_req_1_default_port_3000_and_no_setup, test_req_1_custom_port_env |
| REQ-2: GET /health returns 200 once the app is ready. GET / returns the UI as an HTML page with Content-Type text/html. | must | prompt | test_req_2_health_and_html_root, test_req_25_spa_routes_serve_html_shell |
| REQ-3: All API paths start with /api and use JSON request and response bodies. Errors use status 400 (invalid input), 404 (a resource in the path or body does not exist) or 409 (conflict with the current state), with a JSON bod | must | prompt | test_req_3_error_shapes |
| REQ-4: Timestamps (createdAt, updatedAt) are ISO 8601 UTC strings. Due dates are `YYYY-MM-DD` strings or null. Ids are assigned by the app and are accepted back exactly as returned. | must | prompt | test_req_4_5_create_project_shape_and_trim, test_req_11_create_task_defaults |
| REQ-5: POST /api/projects creates a project and returns 201. The name is required and must be a string; it is trimmed and must be 1–100 characters after trimming. The description is optional, must be a string, defaults to "" an | must | prompt | test_req_4_5_create_project_shape_and_trim, test_req_5_project_validation |
| REQ-6: Project names are unique when compared case-insensitively after trimming. Creating a project, or renaming one, to a name another project already has returns 409. | must | answer | test_req_6_unique_names |
| REQ-7: GET /api/projects returns 200 with an array of all projects, newest createdAt first. GET /api/projects/{id} returns 200 with the project, or 404 if it does not exist. | must | prompt | test_req_7_list_order_and_fields |
| REQ-8: PATCH /api/projects/{id} updates only the fields present (name, description), applies the same validation as POST, sets updatedAt to the current time, keeps createdAt, and returns 200 with the project. An unknown id retu | must | prompt | test_req_8_patch_project |
| REQ-9: DELETE /api/projects/{id} deletes the project and all its tasks in a single transaction and returns 204. An unknown id returns 404. | must | answer | test_req_9_delete_project_cascades |
| REQ-10: Each project response includes taskCount, completedCount (status done), remainingCount (taskCount − completedCount), and completionPercentage = round(completedCount / taskCount × 100) as an integer, or 0 when there are n | must | prompt | test_req_10_completion_stats |
| REQ-11: POST /api/tasks creates a task and returns 201. Defaults: description "", status "todo", priority "medium", dueDate null. The task response has the fields id, title, description, projectId, projectName, status, priority, | must | prompt | test_req_11_create_task_defaults |
| REQ-12: Task input validation, on both POST and PATCH. The title is required on POST; it must be a string, is trimmed, and must be 1–150 characters. The description is an optional string of at most 2000 characters. Status must b | must | prompt | test_req_12_task_validation, test_req_12_14_patch_validation |
| REQ-13: GET /api/tasks/{id} returns 200 with the task, or 404 if it does not exist. | must | prompt | test_req_13_get_task |
| REQ-14: PATCH /api/tasks/{id} updates only the fields present (any subset of the POST fields), sets updatedAt to the current time, keeps createdAt, and returns 200. Setting dueDate to null removes the due date. Changing projectI | must | prompt | test_req_12_14_patch_validation, test_req_14_patch_task |
| REQ-15: DELETE /api/tasks/{id} deletes the task and returns 204. An unknown id returns 404. Dashboard and project statistics reflect the deletion straight away. | must | prompt | test_req_15_delete_task_and_stats |
| REQ-16: A task is overdue exactly when it has a due date, the due date is strictly before today's calendar date in the Europe/Helsinki time zone, and its status is not done. The server computes this and returns it as the boolean | must | answer | test_req_16_overdue_rules |
| REQ-17: GET /api/tasks accepts the optional query parameters search, projectId, status and priority. All given parameters apply together (AND). search is a case-insensitive substring match on the task title only, and an empty se | must | prompt | test_req_17_filters |
| REQ-18: GET /api/tasks accepts dueFrom and dueTo (YYYY-MM-DD, inclusive). They return only tasks whose due date is on or after dueFrom and on or before dueTo. When either is given, tasks without a due date are excluded. | must | prompt | test_req_18_due_range |
| REQ-19: GET /api/tasks accepts sort. createdAt sorts newest first. dueDate sorts earliest first, with tasks without a due date last. priority sorts high, then medium, then low. Without sort, tasks are ordered by updatedAt, newes | must | answer | test_req_19_sorting |
| REQ-20: Invalid query values on GET /api/tasks return 400: a status or priority outside the allowed values, a sort other than createdAt, dueDate or priority, or a dueFrom or dueTo that is not a real YYYY-MM-DD date. | should | assumption | test_req_20_invalid_query |
| REQ-21: GET /api/dashboard returns 200 with projectCount, taskCount, completedCount (status done), pendingCount (status not done, overdue included), overdueCount (per REQ-16), recentTasks (at most 5 tasks, newest updatedAt first | must | prompt | test_req_21_dashboard |
| REQ-22: All projects and tasks are stored in the SQLite database at DATABASE_PATH and survive page refreshes, navigation and app restarts. Browser memory or static mock data is not the primary store. | must | prompt | test_req_22_24_seed_once_and_persistence |
| REQ-23: Seed data contains at least 3 projects and at least 12 tasks. It includes tasks of every status and every priority, at least 2 tasks that are not done and have due dates before the seeding date (so they are overdue), and | must | prompt | test_req_22_24_seed_once_and_persistence |
| REQ-24: Seed data is inserted only once per database, when the database has not been seeded before, and this is tracked persistently. Restarts never duplicate it, and it is not re-inserted after the user deletes projects or task | must | answer | test_req_22_24_seed_once_and_persistence |
| REQ-25: The UI has six views, each reachable by its own URL and still shown after a browser reload: Dashboard, Projects, Project Details, Tasks, Kanban Board and Task Details. Navigation is persistent on desktop and uses a mobil | must | prompt | test_req_25_spa_routes_serve_html_shell, test_req_25_html_has_viewport_meta_and_referenced_assets_load |
| REQ-26: The Dashboard view shows the project, task, completed, pending and overdue counts, the recent tasks (linking to their details), and the task distribution by status and by priority, all from GET /api/dashboard. Useful emp | must | prompt | untestable: No browser tooling in the gates. Dashboard UI behaviour can't be tested; only the API values it displays are tested. |
| REQ-27: The Projects view lists the projects with their task counts and lets users create, edit and delete them. Deleting requires explicit confirmation in a dialog that says the project's tasks (with their number) will also be  | must | answer | untestable: No browser tooling in the gates. Projects view UI behaviour can't be tested. |
| REQ-28: The Project Details view shows the project's name, description, total, completed and remaining task counts, completion percentage and its tasks. It lets users edit or delete the project and create a task directly with th | must | prompt | untestable: No browser tooling in the gates. Project Details UI behaviour can't be tested. |
| REQ-29: The Tasks view lists tasks and offers: title search, filters by project, status, priority and due-date range (from/to), and sorting by creation date, due date and priority (default: recently updated). Controls combine. A | must | prompt | untestable: No browser tooling in the gates. Tasks view UI behaviour can't be tested. |
| REQ-30: The Task Details view shows every field of a task (title, description, project with a link, status, priority, due date, overdue marker, created and updated timestamps) and lets users edit the task, change its status and  | must | prompt | untestable: No browser tooling in the gates. Task Details UI behaviour can't be tested. |
| REQ-31: The Kanban Board view has three columns (Todo, In Progress, Done) containing the tasks of each status. Each card shows the title, project name, priority and the due date if there is one. Users can move cards between colu | must | prompt | untestable: No browser tooling in the gates. Kanban drag-and-drop and rollback can't be tested; the PATCH status persistence it relies on is covered by REQ-14. |
| REQ-32: Forms validate on the client with the same rules as the server (required fields, name ≤100, title ≤150, description ≤2000, valid date) and show messages inline next to the fields. Server validation errors (400, 404, 409) | must | prompt | untestable: No browser tooling in the gates. Client-side inline validation can't be tested; only the server-side validation is tested. |
| REQ-33: The UI shows loading states while data loads, empty states when lists are empty, error states when requests fail, and success feedback (e.g. a toast) after create, update and delete. Every destructive action needs confir | must | prompt | untestable: No browser tooling in the gates. Loading, empty and error states and confirmation dialogs can't be tested. |
| REQ-34: The interface is a clean SaaS-style design: clear hierarchy, consistent spacing, professional typography, neutral background. It has distinct status and priority indicators that do not rely on colour alone, and responsiv | should | prompt | test_req_25_html_has_viewport_meta_and_referenced_assets_load |
| REQ-35: Automated tests run with `npm test` against a temporary database (never production data) and are repeatable. They cover: - Project create, edit and delete, and rejection of invalid names. - Task create, edit and delete,  | must | prompt | untestable: This is a meta-requirement about `npm test` itself, so it is not covered by an acceptance test. |
| REQ-36: The repository includes a README with setup, run and test instructions, the environment variables (PORT, DATABASE_PATH and its default), and an explanation of the architecture decisions. Schema initialisation and migrati | must | prompt | untestable: The README content can't be tested through the interface. |
| REQ-37: Type checking and linting scripts exist for the chosen stack and pass. | should | prompt | untestable: The lint and typecheck gates are separate from the acceptance gate. |

## Gates (last VERIFY)

| Gate | Result |
| --- | --- |
| setup | pass |
| typecheck | pass |
| lint | pass |
| unit | pass |
| acceptance | pass |

## What found what

| Finding | Mechanism | Severity | Status | Description |
| --- | --- | --- | --- | --- |
| F-1 | critic | medium | fixed | Timestamps only have millisecond resolution, and ties are broken by id DESC. Take the REQ-19 example "With no sort, after a PATCH to an older task, that task comes first": a test creates A, then B, then PATCHes A straigh |
| F-2 | critic | medium | fixed | T-4 must make lint and typecheck pass for browser code in public/, but T-4 cannot edit eslint.config.js or tsconfig.json; only T-1 and T-5 own them. If T-1 does not already configure browser globals for public/** and a D |
| F-3 | critic | medium | fixed | `eslint .` and a tsconfig that includes all JS will also lint and typecheck tests/acceptance/**, which the Test Author writes and implementers may not edit. A lint or type error in those files would fail the lint and typ |
| F-4 | critic | low | fixed | Every new DATABASE_PATH is seeded, and createApp has no way to skip seeding. Tests that need empty or exact data, such as REQ-21 "With no data: all counts 0", the exact dashboard example and REQ-17 "all tasks returned",  |
| F-5 | critic | low | fixed | Deep-link reloads such as /projects/5 only work if index.html references its assets with root-absolute URLs (`/assets/app.js`, `/assets/styles.css`). Relative URLs would resolve to /projects/assets/..., which hits the HT |
| F-6 | reviewer | medium | fixed | REQ-29 says: 'When no tasks match, an empty state is shown with a clear-filters action'. The empty state is `emptyState('No tasks found', 'Try changing or clearing the filters, or create a task.')` and has no action argu |
| F-7 | reviewer | low | open | With no data, the dashboard empty state offers a 'Go to projects' link, not an action that creates a project. Creating one takes an extra click on the Projects page. |
| F-8 | reviewer | low | open | REQ-28 asks for 'an empty state with a create-task action' when a project has no tasks. The empty state only has text pointing at the 'New task' button in the header. It has no action of its own. |
| F-9 | reviewer | low | open | REQ-36 says the README explains the stack choice. The 'Stack and architecture' section lists the modules but never says why this stack was picked (node:http, the built-in node:sqlite, a vanilla SPA, no runtime dependenci |
| F-10 | reviewer | low | open | A non-numeric PORT crashes the server with a raw stack trace. `PORT=abc node src/server.js` printed `RangeError [ERR_SOCKET_BAD_PORT]: ... Received type number (NaN)`. |
| F-11 | reviewer | low | open | test_req_1_default_port_3000_and_no_setup returns early and passes when port 3000 is busy. In that case the 'Without PORT, the server listens on 3000' condition is silently not checked. |

By mechanism: critic 5, reviewer 6.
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
| 1 | prompt-reader-questions | claude-opus-5-5 | 5 | 43 | 3514 |
| 2 | answerer | claude-sonnet-5-5 | 2 | 6 | 664 |
| 3 | prompt-reader-spec | claude-opus-5-5 | 2 | 127 | 14525 |
| 4 | architect | claude-opus-5-5 | 6 | 153 | 16198 |
| 5 | critic | claude-opus-5-5 | 8 | 57 | 5495 |
| 6 | architect-revise | claude-opus-5-5 | 2 | 86 | 11660 |
| 7 | test-author | claude-sonnet-5-5 | 10 | 193 | 16984 |
| 8 | implementer-T-1-a1 | claude-sonnet-5-5 | 12 | 82 | 12230 |
| 9 | implementer-T-2-a1 | claude-sonnet-5-5 | 2 | 748 | 425 |
| 10 | implementer-T-3-a1 | claude-sonnet-5-5 | 9 | 66 | 9160 |
| 11 | implementer-T-4-a1 | claude-sonnet-5-5 | 7 | 135 | 23286 |
| 12 | implementer-T-5-a1 | claude-sonnet-5-5 | 4 | 64 | 2246 |
| 13 | reviewer-0 | claude-opus-5-5 | 18 | 129 | 6347 |
| 14 | implementer-review-fix-1 | claude-sonnet-5-5 | 3 | 7 | 666 |

Total: 14 agent runs, 32 min agent time, 123400 output tokens.

## Not verified

- Network is not isolated in v0.0; the agents could reach the internet.
- File permissions per role are not enforced in v0.0; path limits rely on the PreToolUse hook and the post-run diff check.
- Container configuration of the product (if any) was not built or run.

## How to run

See `.forge/plan.md` for the interface. Gate commands:

- setup: `npm install`
- typecheck: `npm run typecheck`
- lint: `npm run lint`
- unit: `node --test --test-concurrency=1 "tests/unit/**/*.test.js"`
- acceptance: `node --test --test-concurrency=1 "tests/acceptance/**/*.test.js"`
