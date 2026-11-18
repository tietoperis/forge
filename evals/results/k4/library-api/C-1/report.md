# Forge report

- **Result:** DONE: gates green, no open critical/high findings
- **Phase reached:** DONE
- **Size profile:** M (A public HTTP interface with three related resources and persistent SQLite state, but no UI.)
- **Mechanism flags:** critic=true, testFirst=true, reviewer=true, sessionContinuity=true
- **Forge:** 0.0.1-thin; prompts: constitution@0.0.1, architect@0.0.1, critic@0.0.2, implementer@0.0.2, prompt-reader@0.0.3, reviewer@0.0.2, test-author@0.0.2, answerer@0.0.1
- **Mode:** eval; started 2026-11-18T17:02:36.812Z, finished 2026-11-18T17:12:10.474Z
- **Stack:** Node.js 24 + TypeScript (native type stripping, no build step), node:http, node:sqlite (built-in), node:test; devDependencies typescript ~5.9 and @types/node ^24 for type checking only.

## Requirements and acceptance tests

| Requirement | Priority | Source | Tests |
| --- | --- | --- | --- |
| REQ-1: The service is a Node.js 24 TypeScript project using SQLite. It is prepared and started with `npm install`, then `npm run build` if that script is defined, then `npm start`. It listens on the port in `PORT`, defaulting t | must | prompt | test_req_1_package_json_and_typescript, test_req_1_port_env_used, test_req_1_default_port_3000 |
| REQ-2: The service stores its data in the SQLite file named by `DATABASE_PATH`. On start it creates the file and its schema if they do not exist. Data survives a restart. | must | prompt | test_req_2_creates_file_and_persists_across_restart |
| REQ-3: `GET /health` returns status 200 once the service is ready to accept requests. | must | prompt | test_req_3_health |
| REQ-4: Request and response bodies are JSON. Errors use status 400, 404 or 409 with a JSON body `{"error": "<message>"}`. A malformed JSON body, or a JSON body that is not an object (an array, null, a number or a string), gives | must | prompt | test_req_4_malformed_and_non_object_bodies, test_req_4_content_type_json, test_req_4_order_400_before_404_before_409 |
| REQ-5: Resource ids are positive integers assigned by the service and returned as JSON numbers. A path id that is not a positive integer, or names no existing resource, gives 404. | must | assumption | test_req_5_ids_numbers_and_404s |
| REQ-6: `POST /books` with a valid body creates a book and returns 201 with `{id, title, author, isbn}`. `isbn` is null when it is not given or given as null. title and author are stored trimmed. isbn is stored as given. | must | prompt | test_req_6_create_book, test_req_6_title_author_trimmed, test_req_6_isbn_stored_as_given |
| REQ-7: `title` and `author` are required strings that must be non-empty after trimming. A missing field, a non-string value or a blank value gives 400. Values are never converted to strings. There is no maximum length. | must | answer | test_req_7_title_author_validation |
| REQ-8: `isbn`, when present and not null, must be a string that, with hyphens and spaces removed, is a valid ISBN-10 (9 digits plus a check character 0-9 or X/x, weighted sum mod 11 = 0) or ISBN-13 (13 digits, alternating 1/3 w | must | answer | test_req_8_isbn_accepted, test_req_8_isbn_rejected |
| REQ-9: ISBNs do not have to be unique: several books may share an ISBN as copies of the same title. | must | answer | test_req_9_duplicate_isbn_allowed |
| REQ-10: `GET /books` returns 200 with an array of all books that have not been deleted, ordered by id ascending. `GET /books/{id}` returns 200 with the book, or 404 if it does not exist or was deleted. | must | prompt | test_req_10_list_and_get_books, test_req_10_11_delete_book_flow |
| REQ-11: `DELETE /books/{id}` returns 409 while the book has an unreturned loan. Otherwise it returns 204, and afterwards the book gives 404 and is not listed, while its loan records stay readable. An unknown or already-deleted b | must | answer | test_req_10_11_delete_book_flow |
| REQ-12: `POST /members` with a valid body creates a member and returns 201 with `{id, name, email}`. `GET /members` returns 200 with an array of members that have not been deleted, ordered by id. `GET /members/{id}` returns 200, | must | prompt | test_req_12_members_basic |
| REQ-13: `name` is a required string that must be non-empty after trimming, and is stored trimmed. `email` is a required string that, after trimming, must look like an email address: no whitespace, exactly one '@', a non-empty lo | must | answer | test_req_13_name_email_validation, test_req_13_trimmed_stored |
| REQ-14: Member emails are unique, compared case-insensitively, among members that have not been deleted. Creating a member with a duplicate email gives 409. | must | answer | test_req_14_email_unique_case_insensitive |
| REQ-15: `DELETE /members/{id}` returns 409 while the member has an unreturned loan. Otherwise it returns 204, and afterwards the member gives 404 and is not listed, while their loan records stay readable. An unknown or already-d | must | answer | test_req_15_delete_member_flow |
| REQ-16: `POST /loans` with `{bookId, memberId}` naming an existing book and member creates a loan and returns 201 with `{id, bookId, memberId, loanedAt, returnedAt}`. `loanedAt` is the server's current time and `returnedAt` is n | must | prompt | test_req_16_23_create_loan |
| REQ-17: In `POST /loans`, `bookId` and `memberId` are required and must be JSON integers. A missing or wrongly typed value (for example the string "1" or 1.5) gives 400. An integer that names no existing book or member, or a del | must | assumption | test_req_17_loan_body_validation |
| REQ-18: A book can be on loan to only one member at a time. `POST /loans` for a book with an unreturned loan gives 409. | must | prompt | test_req_18_one_active_loan_per_book |
| REQ-19: A member can have at most three unreturned loans. `POST /loans` for a member who already has three gives 409. | must | prompt | test_req_19_max_three_loans |
| REQ-20: `POST /loans/{id}/return` sets `returnedAt` to the server's current time and returns 200 with the loan. Any request body is ignored, so clients cannot choose the date. An already-returned loan gives 409 and keeps its ori | must | answer | test_req_20_return_loan, test_req_20_return_ignores_malformed_body |
| REQ-21: `GET /loans/{id}` returns 200 with the loan, including loans whose book or member has since been deleted, or 404 for an unknown loan. | must | answer | test_req_21_get_loan |
| REQ-22: `GET /loans` returns 200 with an array of loans ordered by id. `memberId={id}` keeps only that member's loans; an unknown or deleted member id gives the matching (possibly empty) array, not an error. `active=true` keeps  | must | assumption | test_req_22_list_loans_filters, test_req_22_deleted_member_loans_listed |
| REQ-23: `loanedAt` and `returnedAt` are ISO 8601 UTC strings with milliseconds, in the form YYYY-MM-DDTHH:mm:ss.sssZ. | must | prompt | test_req_16_23_create_loan, test_req_23_timestamp_format |
| REQ-24: The loan rules (one active loan per book, at most three per member, no deletion with active loans) are enforced atomically, so concurrent requests cannot break them. | should | assumption | test_req_24_concurrent_same_book, test_req_24_concurrent_member_limit, test_req_24_concurrent_delete_vs_loan |
| REQ-25: The project includes automated tests that cover validation, the loan rules, returns and deletes, and run with `npm test` against a temporary SQLite database. | must | prompt | test_req_25_npm_test_exits_zero |
| REQ-26: A README explains how to install, build, start and test the service, lists the environment variables (PORT, DATABASE_PATH), and summarises the endpoints and rules. | must | prompt | test_req_26_readme |
| REQ-27: Unknown routes and unsupported methods return 404 with a JSON error body. | could | assumption | test_req_27_unknown_route |

## Gates (last VERIFY)

| Gate | Result |
| --- | --- |
| setup | pass |
| typecheck | pass |
| unit | pass |
| acceptance | pass |

## What found what

| Finding | Mechanism | Severity | Status | Description |
| --- | --- | --- | --- | --- |
| F-1 | critic | medium | fixed | The plan does not say which files `tsconfig.json` includes. If it covers the whole project (the default), `npm run typecheck` also checks `tests/acceptance/**`. Those files belong to the Test Author, and no implementer t |
| F-2 | critic | low | fixed | T-1's acceptance check `DATABASE_PATH=/tmp/x/new.db npm start` assumes `/tmp/x` exists. REQ-2 only promises that the file is created inside an existing directory, and the plan's `openDatabase` does not create parent dire |
| F-3 | critic | low | fixed | The router matches on 'method + path', but the plan never says to split `req.url` into pathname and query first. If it matches against the raw URL, `GET /loans?memberId=1` falls through to the 404 fallback, and every REQ |
| F-4 | critic | medium | fixed | The plan only defines what happens for path ids above `Number.MAX_SAFE_INTEGER`. Body ids like `1e300` or `-1` pass `Number.isInteger` and go straight into a bound parameter. In `node:sqlite`, a huge double is bound as R |
| F-5 | reviewer | low | open | readJsonObject reads the whole request body into memory with no size cap. One client can send a very large body to POST /books, /members or /loans and use up memory. No requirement asks for a limit, so this is robustness |

By mechanism: critic 4, reviewer 1.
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
| 1 | prompt-reader-questions | claude-opus-5-5 | 4 | 31 | 2950 |
| 2 | answerer | claude-sonnet-5-5 | 2 | 5 | 552 |
| 3 | prompt-reader-spec | claude-opus-5-5 | 2 | 73 | 8612 |
| 4 | architect | claude-opus-5-5 | 5 | 106 | 11263 |
| 5 | critic | claude-opus-5-5 | 8 | 50 | 4925 |
| 6 | architect-revise | claude-opus-5-5 | 2 | 62 | 8995 |
| 7 | test-author | claude-sonnet-5-5 | 6 | 77 | 14475 |
| 8 | implementer-T-1-a1 | claude-sonnet-5-5 | 4 | 27 | 3964 |
| 9 | implementer-T-2-a1 | claude-sonnet-5-5 | 7 | 36 | 5262 |
| 10 | implementer-T-3-a1 | claude-sonnet-5-5 | 3 | 20 | 3258 |
| 11 | implementer-T-4-a1 | claude-sonnet-5-5 | 3 | 27 | 4751 |
| 12 | implementer-T-5-a1 | claude-sonnet-5-5 | 3 | 12 | 1439 |
| 13 | reviewer-0 | claude-opus-5-5 | 7 | 38 | 2861 |

Total: 13 agent runs, 9 min agent time, 73307 output tokens.

## Not verified

- Network is not isolated in v0.0; the agents could reach the internet.
- File permissions per role are not enforced in v0.0; path limits rely on the PreToolUse hook and the post-run diff check.
- Container configuration of the product (if any) was not built or run.

## How to run

See `.forge/plan.md` for the interface. Gate commands:

- setup: `npm install`
- typecheck: `npm run typecheck`
- unit: `npm test`
- acceptance: `node --test --test-concurrency=1 "tests/acceptance/**/*.test.ts"`
