We are building a REST API for a small library, in TypeScript on Node.js 24 with SQLite. It manages books, members and loans. A member can have at most three active loans, a book can be on loan to only one member at a time, and returning a book records the return time. We are not building authentication, due dates or overdue tracking, fines, reservations, pagination, update (PUT/PATCH) endpoints or any UI. We assume ids are positive integers assigned by the server and never reused, timestamps come from the server clock in UTC, and the API is open to anyone.

## Size profile
M: one service with a public HTTP interface (three resources plus loan rules) backed by SQLite, and no UI.

## Start-up and conventions (binding contract)
- Started with `npm install`, `npm run build` (if the script is defined) and `npm start`.
- `PORT` sets the port (default 3000). `DATABASE_PATH` sets the SQLite file; the service creates the file and schema on start if they are missing.
- `GET /health` returns 200 when the service is ready.
- Bodies are JSON. Timestamps are ISO 8601 UTC strings.
- Errors use 400, 404 or 409 with body `{"error": "message"}`.

## Books
- `POST`/`GET`/`GET {id}`/`DELETE {id}` on `/books`.
- `title` and `author` are required strings, non-empty after trimming.
- `isbn` is optional. If given, it must be a valid ISBN-10 or ISBN-13 with a correct check digit; hyphens and spaces are allowed. Several books may share an ISBN, since each book is one copy.
- Deleting a book with an unreturned loan returns 409. Otherwise the book is deleted and its past loans are kept.

## Members
- `POST`/`GET`/`GET {id}`/`DELETE {id}` on `/members`.
- `name` is required and must be non-empty after trimming. `email` is required and must look like an email address.
- Emails are unique, compared case-insensitively; a duplicate returns 409.
- Deleting a member with an unreturned loan returns 409. Otherwise the member is deleted and their past loans are kept.

## Loans
- `POST /loans {bookId, memberId}` creates a loan.
  - The book must not already be on an active loan (409).
  - The member must have fewer than 3 active loans (409).
- `POST /loans/{id}/return` sets `returnedAt`. A loan that is already returned gives 409.
- `GET /loans` accepts the filters `memberId` and `active` (true or false). The filters can be combined.

## Validation
- Wrong JSON types are rejected with 400 and are never converted.
- Invalid JSON returns 400.
- Unknown fields are ignored.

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
