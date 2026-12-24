We are building a REST API for a small library. It manages books, members and loans: a member can have at most three books on loan at a time, a book can be on loan to only one member at a time, and returning a book records the return date. It uses Node.js 24, TypeScript and SQLite, and comes with input validation, automated tests and a README. We are not building a UI, authentication, pagination, reservations, fines, due dates or the ability to edit books and members. We assume ids are integers assigned by SQLite, the server sets all timestamps, and deleted books and members are hidden while their loan records are kept.

## Size profile
M: a public HTTP interface with three related resources and persistent SQLite state, but no UI.

## Start-up (from interface.md)
- `npm install`, then `npm run build` if that script exists, then `npm start`.
- `PORT` defaults to 3000. `DATABASE_PATH` is the SQLite file; the service creates the file and its schema if missing.
- `GET /health` returns 200 once the service is ready.

## Conventions
- Bodies are JSON. Timestamps are ISO 8601 UTC with milliseconds. Ids are JSON numbers.
- Errors: 400 for invalid input, 404 for an unknown resource in the path or body, 409 for a conflict with the current state. The body is `{"error": "<message>"}`.
- Checks run in this order: 400, then 404, then 409.

## Books
- `title` and `author` must be strings that are non-empty after trimming. Other types are rejected and never converted.
- `isbn` is optional. If given, it must be a valid ISBN-10 or ISBN-13, check digit included, and may contain hyphens or spaces.
- An ISBN does not have to be unique: each book record is one copy.
- Deleting a book is refused with 409 while it is on loan. Otherwise the delete succeeds (204), the book disappears from the API, and its loan records stay.

## Members
- `name` must be a string that is non-empty after trimming. `email` must be a string that looks like an email address.
- Emails are unique, compared case-insensitively. A duplicate gives 409.
- Deleting a member works the same way as deleting a book: 409 while they have an active loan, otherwise 204 and their loan records stay.

## Loans
- `POST /loans` returns 409 if the book is on loan or if the member already has 3 active loans.
- Returning a loan sets `returnedAt` to the server's current time. Returning an already-returned loan gives 409.
- `GET /loans` supports `memberId` and `active=true|false` filters.

## Quality
- Rules are enforced atomically, there are automated tests (`npm test`), and the README explains how to install, run and test the service.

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
