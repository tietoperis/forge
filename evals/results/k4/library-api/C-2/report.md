# Forge report

- **Result:** DONE: gates green, no open critical/high findings
- **Phase reached:** DONE
- **Size profile:** M (One service with a public HTTP interface (three resources plus loan rules) backed by SQLite, but no UI, so it fits M rather than L.)
- **Mechanism flags:** critic=true, testFirst=true, reviewer=true, sessionContinuity=true
- **Forge:** 0.0.1-thin; prompts: constitution@0.0.1, architect@0.0.1, critic@0.0.2, implementer@0.0.2, prompt-reader@0.0.3, reviewer@0.0.2, test-author@0.0.2, answerer@0.0.1
- **Mode:** eval; started 2026-11-18T17:12:15.818Z, finished 2026-11-18T17:21:07.736Z
- **Stack:** TypeScript on Node.js 24.22 (runs .ts directly through built-in type stripping, so no build step). HTTP with node:http, storage with node:sqlite (DatabaseSync), tests with node:test and global fetch. Dev dependencies only: typescript ~5.9.3 and @types/node ^24 (used for the typecheck gate). No runtime dependencies.

## Requirements and acceptance tests

| Requirement | Priority | Source | Tests |
| --- | --- | --- | --- |
| REQ-1: The project root has a package.json. After `npm install`, `npm run build` (if a build script is defined) and `npm start`, the service runs on Node.js 24, is written in TypeScript and uses SQLite for storage. | must | prompt | test_req_1_typescript_sources_and_package_json |
| REQ-2: The service listens on the TCP port given in PORT, or on 3000 if PORT is not set. | must | prompt | test_req_2_custom_port_and_req_4_health, test_req_2_default_port_3000 |
| REQ-3: The service uses the SQLite file at DATABASE_PATH. On start it creates the file and its schema if they do not exist, and it keeps existing data when it restarts on an existing file. | must | prompt | test_req_3_creates_db_file_and_persists_across_restart |
| REQ-4: GET /health returns status 200 once the service is ready to accept requests. | must | prompt | test_req_2_custom_port_and_req_4_health |
| REQ-5: Request and response bodies are JSON with Content-Type application/json. Timestamps are ISO 8601 UTC strings such as 2026-11-17T08:00:00.000Z. | must | prompt | test_req_5_content_type_and_timestamps |
| REQ-6: Error responses use status 400 (invalid input), 404 (a resource named in the path or body does not exist) or 409 (conflict with the current state), with a JSON body {"error": "<message>"} where the message is a non-empty | must | prompt | test_req_6_error_bodies |
| REQ-7: Resource ids are positive integers assigned by the service and returned as JSON numbers. Ids of deleted records are never reused. | must | assumption | test_req_7_ids_positive_integers_never_reused |
| REQ-8: A path id that is not a positive integer, or that does not match an existing resource, returns 404. | must | assumption | test_req_8_bad_or_missing_path_ids_404 |
| REQ-9: A request body that is not valid JSON, or is not a JSON object where one is expected, returns 400. | must | answer | test_req_9_invalid_json_and_non_objects |
| REQ-10: Fields with the wrong JSON type are rejected with 400 and never converted. Unknown extra fields are ignored and do not appear in responses. | must | answer | test_req_10_wrong_types_and_extra_fields |
| REQ-11: POST /books with {title, author, isbn?} creates a book and returns 201 with {id, title, author, isbn}. title and author must be strings that are non-empty after trimming, and they are stored trimmed. isbn is null when no | must | answer | test_req_11_create_book |
| REQ-12: If isbn is given, it must be a string that, with hyphens and spaces removed, is a valid ISBN-10 (9 digits plus a check digit 0-9 or X/x, mod-11 checksum) or a valid ISBN-13 (13 digits, mod-10 checksum with weights 1/3).  | must | answer | test_req_12_isbn_validation |
| REQ-13: Several books may share the same ISBN, since each book record is one physical copy. | must | answer | test_req_13_duplicate_isbn_allowed |
| REQ-14: GET /books returns 200 with an array of all existing books ordered by id ascending. GET /books/{id} returns 200 with the book. | must | prompt | test_req_14_list_and_get_books |
| REQ-15: DELETE /books/{id} returns 409 if the book has an unreturned loan. Otherwise it deletes the book and returns 204 with no body. Its returned loans are kept unchanged. | must | answer | test_req_15_delete_book_rules |
| REQ-16: POST /members with {name, email} creates a member and returns 201 with {id, name, email}. name must be a string that is non-empty after trimming. email must be a string that looks like an email address: after trimming, e | must | answer | test_req_16_create_member |
| REQ-17: Member emails are unique among existing members, compared case-insensitively. Creating a member with a duplicate email returns 409. Deleted members do not block their email. | must | answer | test_req_17_unique_email_case_insensitive |
| REQ-18: GET /members returns 200 with an array of all existing members ordered by id ascending. GET /members/{id} returns 200 with the member. | must | prompt | test_req_18_list_and_get_members |
| REQ-19: DELETE /members/{id} returns 409 if the member has an unreturned loan. Otherwise it deletes the member and returns 204. Their returned loans are kept unchanged. | must | answer | test_req_19_delete_member_rules |
| REQ-20: POST /loans with {bookId, memberId} creates a loan and returns 201 with {id, bookId, memberId, loanedAt, returnedAt}. loanedAt is the server's current UTC time and returnedAt is null. | must | prompt | test_req_20_create_loan |
| REQ-21: POST /loans checks in this order: 400 if bookId or memberId is missing or not a positive integer JSON number; then 404 if the book or member does not exist (including deleted ones); then 409 for conflicts (REQ-22, REQ-23 | must | assumption | test_req_21_loan_validation_order |
| REQ-22: A book can be on only one active (unreturned) loan at a time. Lending a book that is already on an active loan returns 409. | must | prompt | test_req_22_book_single_active_loan |
| REQ-23: A member can have at most 3 active loans. A fourth concurrent loan returns 409. Returned loans do not count. | must | prompt | test_req_23_member_max_three_active_loans |
| REQ-24: Creating and returning loans are atomic, so concurrent requests cannot break REQ-22 or REQ-23. | should | assumption | test_req_24_concurrent_loans_atomic |
| REQ-25: POST /loans/{id}/return (no body needed) sets returnedAt to the server's current UTC time and returns 200 with the loan. Returning a loan that is already returned returns 409 and leaves returnedAt unchanged. | must | prompt | test_req_25_return_loan |
| REQ-26: GET /loans returns 200 with an array of all loans (including those of deleted books or members) ordered by id ascending. GET /loans/{id} returns 200 with the loan. | must | prompt | test_req_26_list_and_get_loans |
| REQ-27: GET /loans supports optional query parameters, which can be combined. memberId=<positive integer> keeps only that member's loans. active=true keeps only unreturned loans. active=false keeps only returned loans. Any other | must | assumption | test_req_27_loan_filters |
| REQ-28: The project includes automated tests that run with `npm test` against a temporary SQLite database. They cover validation, the loan rules and the delete rules. | must | prompt | test_req_28_npm_test_script_and_tests_exist |
| REQ-29: A README explains how to install, build, start and test the service, and documents PORT and DATABASE_PATH. | must | prompt | test_req_29_readme_documents_usage |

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
| F-1 | critic | medium | fixed | The tsconfig.json in the plan has no `include`. Without one, `tsc --noEmit` type-checks every .ts file under the root, including the Test Author's files in `tests/acceptance/`. If those files have type errors, the typech |
| F-2 | critic | low | wont_fix | The risks say the default `./library.db` is 'covered by the *.db entry in .gitignore', but no task creates .gitignore and no allowedPaths includes it. Running T-1's own check ('Without PORT the server listens on 3000', p |
| F-3 | critic | low | fixed | The plan sends `Content-Type: application/json; charset=utf-8`. REQ-5 and the attachment say `application/json`. An acceptance test that compares the header exactly would fail, and the charset parameter adds nothing. |
| F-4 | reviewer | low | open | readJsonObject buffers the whole request body in memory with no size cap (`for await (const c of req) chunks.push(c)`). A client can send a very large body to any POST create endpoint and use up the server's memory. |
| F-5 | reviewer | low | open | Bad configuration crashes the server with a raw stack trace. `PORT=abc node src/server.ts` printed `RangeError [ERR_SOCKET_BAD_PORT]: ... Received type number (NaN)`. `DATABASE_PATH=/nonexistent/x.db` printed `Error: una |

By mechanism: critic 3, reviewer 2.
Mechanisms that found nothing: gate.test_first, path_check.

## Blocked actions (path guard hook)

None.

## Deviations

None.

Acceptance tests changed after they were written: 0.

## User attention

Stops: 1; questions: 5; active answer time: 0 s (eval mode: answers simulated, approvals automatic).

## Usage

| Run | Role | Model | Turns | Duration s | Output tokens |
| --- | --- | --- | --- | --- | --- |
| 1 | prompt-reader-questions | claude-opus-5-5 | 4 | 29 | 2655 |
| 2 | answerer | claude-sonnet-5-5 | 2 | 4 | 465 |
| 3 | prompt-reader-spec | claude-opus-5-5 | 2 | 60 | 7613 |
| 4 | architect | claude-opus-5-5 | 7 | 101 | 10488 |
| 5 | critic | claude-opus-5-5 | 8 | 42 | 4093 |
| 6 | architect-revise | claude-opus-5-5 | 2 | 59 | 8786 |
| 7 | test-author | claude-sonnet-5-5 | 8 | 69 | 12656 |
| 8 | implementer-T-1-a1 | claude-sonnet-5-5 | 5 | 24 | 3376 |
| 9 | implementer-T-2-a1 | claude-sonnet-5-5 | 5 | 31 | 5159 |
| 10 | implementer-T-3-a1 | claude-sonnet-5-5 | 5 | 22 | 3238 |
| 11 | implementer-T-4-a1 | claude-sonnet-5-5 | 3 | 30 | 5287 |
| 12 | implementer-T-5-a1 | claude-sonnet-5-5 | 3 | 7 | 659 |
| 13 | reviewer-0 | claude-opus-5-5 | 7 | 44 | 3627 |

Total: 13 agent runs, 9 min agent time, 68102 output tokens.

## Not verified

- Network is not isolated in v0.0; the agents could reach the internet.
- File permissions per role are not enforced in v0.0; path limits rely on the PreToolUse hook and the post-run diff check.
- Container configuration of the product (if any) was not built or run.

## How to run

See `.forge/plan.md` for the interface. Gate commands:

- setup: `npm install`
- typecheck: `npm run typecheck`
- unit: `npm test`
- acceptance: `node --test "tests/acceptance/**/*.test.ts"`
