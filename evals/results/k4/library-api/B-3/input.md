We are building a REST API for a small library, which manages books, members and loans in SQLite. It enforces two rules: a member can have at most three unreturned loans, and a book can be on loan to only one member at a time. Returning a book records the return date. The stack is TypeScript on Node.js 24 and follows the attached interface contract. It ships with input validation, automated tests and a README.

We are not building authentication, update (PUT/PATCH) endpoints, due dates, fines, reservations, renewals, pagination or a UI.

We assume:
- ids are integers assigned by SQLite, returned as JSON numbers and never reused;
- the server sets timestamps;
- error bodies are `{"error": "<message>"}`;
- the answers to Q6 and Q7 are the suggested ones (see Query parameters and Ids).

## Size profile
M. This is a public HTTP API with three related resources, business rules and an SQLite database, but no UI.

## Start-up and conventions
- Prepared and started with `npm install`, `npm run build` (if the script exists) and `npm start`.
- `PORT` sets the port (default 3000). `DATABASE_PATH` sets the SQLite file; the file and its schema are created if missing, and data survives restarts.
- `GET /health` returns 200 once the service is ready.
- Bodies are JSON. Timestamps are ISO 8601 UTC with milliseconds.
- Errors are 400 (invalid input), 404 (unknown resource in the path or body) or 409 (conflict), each with an `error` field.
- Checks run in this order: 400, then 404, then 409.

## Books
- Each book record is one physical copy. Several records may share an ISBN.
- `title` and `author` are required strings that are not empty after trimming.
- `isbn` is optional. If given, it must be a valid ISBN-10 or ISBN-13 with a correct check digit. Hyphens and spaces are allowed.
- A book with an unreturned loan cannot be deleted (409).

## Members
- `name` is a required string that is not empty after trimming.
- `email` is required and must look like an email address. It is unique, compared case-insensitively; a duplicate gives 409.
- A member with an unreturned loan cannot be deleted (409).

## Loans
- The book and member must exist (404).
- If the book is already on loan to anyone, including the same member, the request gives 409.
- If the member already has 3 unreturned loans, the request gives 409.
- When both conflict rules apply, either 409 is acceptable. Which one is reported is not specified.
- Returning a loan sets `returnedAt` to the current time. Returning it again gives 409; an unknown loan gives 404.
- Loan records stay after their book or member has been deleted.

## Validation
- Wrong types give 400 and are never converted. For example, `"title": 5` and `"bookId": true` are rejected, and so is `"bookId": "1"`.
- Invalid JSON and bodies that are not objects give 400.
- Unknown fields are ignored.

## Query parameters (assumption, Q6)
- `GET /loans?memberId=` with an unknown id returns 200 and `[]`. A memberId that is not an integer gives 400.
- `active=true` returns only unreturned loans and `active=false` returns only returned loans. Any other value gives 400.
- `memberId` and `active` can be combined.

## Ids (assumption, Q7)
- A path id that is not well-formed, such as `/books/abc`, returns 404, the same as an id that does not exist.

## Delivery
- `npm test` runs the automated tests against a temporary database.
- The README explains install, build, start, environment variables and tests.

---

# Interface contract: library API

This contract fixes only how the service is started and the shape of its HTTP interface, so that it can be tested automatically. It does not decide behaviour beyond that.

## Project layout and start-up

- Node.js 24, TypeScript, SQLite.
- The project root contains `package.json`. The service is prepared and started with:
  ```
  npm install
  npm run build   # only if package.json defines a "build" script
  npm start
  ```
- Environment variables:
  - `PORT`: TCP port to listen on (default 3000).
  - `DATABASE_PATH`: path of the SQLite database file. The service creates the file and its schema on start if they do not exist.
- `GET /health` returns status 200 once the service is ready to accept requests.

## Conventions

- Request and response bodies are JSON (`Content-Type: application/json`).
- Resource ids are assigned by the service. They may be JSON numbers or strings; clients send them back exactly as received.
- Timestamps are ISO 8601 strings in UTC, for example `2026-11-17T08:00:00.000Z`.
- Errors use status `400` (invalid input), `404` (a resource in the path or body does not exist) or `409` (the request conflicts with the current state), with a JSON body that has an `error` field (a string or an object with a message).

## Resources

### Books

| Method and path | Request body | Success response |
| --- | --- | --- |
| `POST /books` | `{"title": string, "author": string, "isbn"?: string}` | `201` book |
| `GET /books` | | `200` array of books |
| `GET /books/{id}` | | `200` book |
| `DELETE /books/{id}` | | `204` |

Book: `{"id", "title", "author", "isbn"}` (`isbn` is `null` when not given).

### Members

| Method and path | Request body | Success response |
| --- | --- | --- |
| `POST /members` | `{"name": string, "email": string}` | `201` member |
| `GET /members` | | `200` array of members |
| `GET /members/{id}` | | `200` member |
| `DELETE /members/{id}` | | `204` |

Member: `{"id", "name", "email"}`.

### Loans

| Method and path | Request body | Success response |
| --- | --- | --- |
| `POST /loans` | `{"bookId": id, "memberId": id}` | `201` loan |
| `GET /loans` | | `200` array of loans; optional query parameters `memberId={id}` and `active=true` (only loans not yet returned) |
| `GET /loans/{id}` | | `200` loan |
| `POST /loans/{id}/return` | none | `200` loan |

Loan: `{"id", "bookId", "memberId", "loanedAt", "returnedAt"}` (`returnedAt` is `null` while the book is on loan).
