# Forge report

- **Result:** DONE: gates green, no open critical/high findings
- **Phase reached:** DONE
- **Size profile:** M (A public HTTP API with three related resources, business rules and an SQLite database, but no UI.)
- **Mechanism flags:** critic=true, testFirst=true, reviewer=true, sessionContinuity=true
- **Forge:** 0.0.1-thin; prompts: constitution@0.0.1, architect@0.0.1, critic@0.0.2, implementer@0.0.2, prompt-reader@0.0.3, reviewer@0.0.2, test-author@0.0.2, answerer@0.0.1
- **Mode:** eval; started 2026-11-19T08:58:15.484Z, finished 2026-11-19T09:07:42.776Z
- **Stack:** TypeScript/tsc on Node.js 24, node:http, node:sqlite (DatabaseSync), node:test; no runtime dependencies

## Requirements and acceptance tests

| Requirement | Priority | Source | Tests |
| --- | --- | --- | --- |
| REQ-1: The project root has a package.json. Running npm install, then npm run build (if defined), then npm start starts the service on Node.js 24. The service is written in TypeScript and stores data in SQLite. | must | prompt | test_req_1_typescript_sources_and_package |
| REQ-2: The service listens on the TCP port given by PORT, or 3000 if PORT is not set. | must | prompt | test_req_2_4_health_on_custom_port, test_req_2_default_port_3000 |
| REQ-3: The service uses the SQLite file at DATABASE_PATH. It creates the file and its schema on start if they do not exist, and data persists across restarts. | must | prompt | test_req_3_db_file_created_and_persists_across_restart |
| REQ-4: GET /health returns status 200 once the service is ready to accept requests. | must | prompt | test_req_2_4_health_on_custom_port |
| REQ-5: Request and response bodies are JSON. Success responses with a body, and all error responses, have Content-Type application/json. | must | prompt | test_req_5_content_type_json |
| REQ-6: Error responses use status 400 (invalid input), 404 (a resource in the path or body does not exist) or 409 (conflict with the current state). The JSON body has an `error` field containing a string message. | must | prompt | test_req_6_error_shapes |
| REQ-7: When a request has several faults, the service reports invalid input (400) before a missing resource (404), and a missing resource before a conflict (409). | must | assumption | test_req_7_error_precedence |
| REQ-8: Resource ids are integers assigned by the service and returned as JSON numbers. Ids are not reused after a delete. | must | assumption | test_req_3_db_file_created_and_persists_across_restart, test_req_8_integer_ids_not_reused |
| REQ-9: loanedAt and returnedAt are set by the server to the current time, as ISO 8601 UTC strings with milliseconds (e.g. 2026-11-17T08:00:00.000Z). Clients cannot supply these fields. | must | prompt | test_req_9_timestamps_server_set |
| REQ-10: POST /books with a valid body creates a book and returns 201 with {id, title, author, isbn}. title and author are trimmed. isbn is null when it is not given. | must | prompt | test_req_10_create_book_trims_and_null_isbn |
| REQ-11: POST /books returns 400 when title or author is missing, is not a string, or is empty after trimming. Values of other types are never converted. | must | answer | test_req_11_book_title_author_validation |
| REQ-12: When isbn is given, it must be a string that is a valid ISBN-10 or ISBN-13 with a correct check digit after removing hyphens and spaces. An ISBN-10 may end in X or x. Otherwise the request returns 400. If isbn is null or | must | answer | test_req_12_isbn_valid_accepted, test_req_12_isbn_invalid_rejected |
| REQ-13: Several books may have the same ISBN. ISBN is not unique, and each book record is one copy. | must | answer | test_req_13_duplicate_isbn_allowed |
| REQ-14: GET /books returns 200 with an array of all books ordered by id ascending. GET /books/{id} returns 200 with that book, or 404 if it does not exist. | must | prompt | test_req_14_list_and_get_books |
| REQ-15: DELETE /books/{id} returns 204 with no body and removes the book. It returns 404 if the book does not exist, and 409 if the book has an unreturned loan. | must | answer | test_req_15_delete_book |
| REQ-16: POST /members with a valid body creates a member and returns 201 with {id, name, email}. name and email are trimmed, and email is stored with its case as submitted. | must | prompt | test_req_16_create_member |
| REQ-17: POST /members returns 400 when name is missing, is not a string, or is empty after trimming. It also returns 400 when email is missing, is not a string, or does not look like an email address. An email address here has e | must | answer | test_req_17_member_validation |
| REQ-18: Member emails are unique, compared case-insensitively. Creating a member with an email that already exists returns 409. The uniqueness check applies only to valid input, so format errors give 400 first. | must | answer | test_req_18_duplicate_email_case_insensitive |
| REQ-19: GET /members returns 200 with an array of all members ordered by id ascending. GET /members/{id} returns 200 with that member, or 404 if it does not exist. | must | prompt | test_req_19_list_get_members |
| REQ-20: DELETE /members/{id} returns 204 with no body and removes the member. It returns 404 if the member does not exist, and 409 if the member has an unreturned loan. | must | answer | test_req_20_delete_member |
| REQ-21: When a book or member is deleted, its returned loans are kept unchanged. GET /loans/{id} and GET /loans still return them with the original bookId and memberId. | must | answer | test_req_21_returned_loans_kept_after_deletes |
| REQ-22: If the email of a deleted member is used again, a new member can be created with it. | could | assumption | test_req_22_email_reusable_after_delete |
| REQ-23: POST /loans {bookId, memberId} creates a loan and returns 201 with {id, bookId, memberId, loanedAt, returnedAt: null}. | must | prompt | test_req_23_create_loan |
| REQ-24: POST /loans returns 400 when bookId or memberId is missing or is not a JSON integer. Values of other types are never converted. | must | answer | test_req_24_loan_body_validation |
| REQ-25: POST /loans returns 404 when bookId or memberId is a well-formed integer that does not refer to an existing book or member, including one that has been deleted. | must | answer | test_req_25_loan_unknown_refs_404 |
| REQ-26: A book can be on loan to only one member at a time. POST /loans for a book that already has an unreturned loan returns 409, whoever holds it, including the same member. | must | prompt | test_req_26_book_single_loan |
| REQ-27: A member can have at most three unreturned loans. POST /loans for a member who already has three returns 409. Returned loans do not count towards the limit. | must | prompt | test_req_27_three_loan_limit |
| REQ-28: When a loan request breaks both the book-on-loan rule and the three-loan limit, the service returns 409. Which of the two rules it reports is not specified. | must | answer | test_req_28_both_rules_broken_409 |
| REQ-29: The loan rules hold under concurrent requests. Each availability check and its loan insert run atomically, so a book never has two unreturned loans and a member never has more than three. | should | assumption | test_req_29_concurrent_same_book, test_req_29_concurrent_same_member |
| REQ-30: POST /loans/{id}/return needs no request body. It sets returnedAt to the current time and returns 200 with the updated loan. | must | prompt | test_req_30_return_loan |
| REQ-31: POST /loans/{id}/return returns 409 for a loan that is already returned, and leaves the original returnedAt unchanged. It returns 404 for an unknown loan. | must | answer | test_req_31_return_twice_and_unknown |
| REQ-32: GET /loans/{id} returns 200 with the loan, or 404 if it does not exist. | must | prompt | test_req_32_get_loan |
| REQ-33: GET /loans returns 200 with an array of loans ordered by id ascending. memberId={id} limits it to that member's loans. active=true returns only unreturned loans and active=false only returned ones. The two filters can be | must | prompt | test_req_33_list_loans_filters |
| REQ-34: GET /loans with a memberId that is a well-formed integer but has no matching member returns 200 and an empty array. A memberId that is not an integer returns 400. Any active value other than 'true' or 'false' returns 400 | should | assumption | test_req_34_loans_query_validation |
| REQ-35: A path id that is not a well-formed integer returns 404, the same as an id that does not exist. | should | assumption | test_req_35_malformed_path_ids_404 |
| REQ-36: A POST body that is not valid JSON, or valid JSON that is not an object, returns 400 on POST /books, POST /members and POST /loans. Unknown extra fields are ignored and are not echoed back. | must | answer | test_req_36_body_parsing |
| REQ-37: Requests to unknown routes return 404 with a JSON error body. | could | assumption | test_req_37_unknown_route_404_json |
| REQ-38: The project includes automated tests that run with npm test against a temporary database. They cover the loan rules, validation and status codes. | must | prompt | untestable: Concerns the implementer's own unit tests run via npm test; not observable through the HTTP interface. |
| REQ-39: A README explains how to install, build, start and test the service, and documents PORT and DATABASE_PATH. | must | prompt | untestable: README content is documentation, not behaviour; not covered by the acceptance tests. |

## Gates (last VERIFY)

| Gate | Result |
| --- | --- |
| setup | pass |
| build | pass |
| typecheck | pass |
| unit | pass |
| acceptance | pass |

## What found what

| Finding | Mechanism | Severity | Status | Description |
| --- | --- | --- | --- | --- |
| F-1 | critic | medium | fixed | The plan does not say which module test files import. Unit tests are .ts files run through Node type stripping and are told to call createApp(db). If a test imports `../../src/app.ts`, it fails with ERR_MODULE_NOT_FOUND: |
| F-2 | critic | medium | fixed | tsconfig is given only as `rootDir src`. Without `include: ["src"]`, tsc also picks up test/**/*.ts. That causes a 'file is not under rootDir' error, so the build, typecheck and unit gates fail as soon as the first test  |
| F-3 | critic | medium | fixed | The acceptance gate runs with `--test-concurrency=1`, but the `npm test` script runs unit and acceptance files with default parallelism. Acceptance tests that start child servers can collide, notably the REQ-2 test for t |
| F-4 | critic | medium | fixed | T-4 has to make `rm -rf dist node_modules && npm install && npm test` exit 0, and npm test includes the acceptance tests. But T-4's allowedPaths exclude src/**. If any acceptance test fails because of a product bug, T-4  |
| F-5 | critic | low | fixed | The plan says dist/ and *.db are gitignored, but no task's allowedPaths includes `.gitignore`. Build output and stray DB files would then end up in the engine checkpoints. |
| F-6 | reviewer | low | open | No acceptance test covers the must requirements REQ-38 (npm test exits 0, and the tests cover the loan limit, double loan, double return, ISBN and duplicate email) or REQ-39 (README has npm install, npm start and npm tes |
| F-7 | reviewer | low | open | test_req_1 only checks that src/ has .ts files and no .js files. It does not check the condition 'the database is an SQLite file'. test_req_3 only checks that the file exists, not its format. |
| F-8 | reviewer | low | open | readJsonObject buffers the whole request body with no size limit. A client can send a very large body and use up the process's memory. |
| F-9 | reviewer | low | open | PORT is converted with Number() and not validated. A non-numeric PORT such as 'abc' makes listen throw a raw Node error instead of a clear message the user can act on. |

By mechanism: critic 5, reviewer 4.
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
| 1 | prompt-reader-questions | claude-opus-5-5 | 4 | 33 | 2943 |
| 2 | answerer | claude-sonnet-5-5 | 2 | 5 | 652 |
| 3 | prompt-reader-spec | claude-opus-5-5 | 2 | 86 | 10437 |
| 4 | architect | claude-opus-5-5 | 6 | 100 | 10487 |
| 5 | critic | claude-opus-5-5 | 8 | 53 | 5200 |
| 6 | architect-revise | claude-opus-5-5 | 2 | 57 | 7870 |
| 7 | test-author | claude-sonnet-5-5 | 5 | 73 | 13858 |
| 8 | implementer-T-1-a1 | claude-sonnet-5-5 | 5 | 27 | 3917 |
| 9 | implementer-T-2-a1 | claude-sonnet-5-5 | 6 | 42 | 5387 |
| 10 | implementer-T-3-a1 | claude-sonnet-5-5 | 3 | 23 | 3446 |
| 11 | implementer-T-4-a1 | claude-sonnet-5-5 | 3 | 11 | 832 |
| 12 | reviewer-0 | claude-opus-5-5 | 6 | 41 | 3039 |

Total: 12 agent runs, 9 min agent time, 68068 output tokens.

## Not verified

- Network is not isolated in v0.0; the agents could reach the internet.
- File permissions per role are not enforced in v0.0; path limits rely on the PreToolUse hook and the post-run diff check.
- Container configuration of the product (if any) was not built or run.

## How to run

See `.forge/plan.md` for the interface. Gate commands:

- setup: `npm install`
- build: `npm run build`
- typecheck: `npx tsc --noEmit`
- unit: `npm run build && node --test --test-concurrency=1 "test/unit/**/*.test.ts"`
- acceptance: `npm run build && node --test --test-concurrency=1 "test/acceptance/**/*.test.ts"`
