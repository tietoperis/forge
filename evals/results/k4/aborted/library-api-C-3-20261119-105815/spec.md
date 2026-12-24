We are building a REST API for a small library that manages books, members and loans. A member can have at most three active loans at once. A book can be on active loan to only one member at a time. Returning a book records the server's current UTC time. The stack is Node.js 24, TypeScript and SQLite, as fixed by `interface.md`. The project includes input validation, automated tests and a README.

We are not building authentication, due dates or fines, pagination, update endpoints (PUT/PATCH) or a UI.

We assume the following. Ids are positive integers returned as JSON numbers. A malformed id in the path is treated like an unknown id (404). Validation runs before existence checks (400, then 404, then 409). Tests run with `npm test` against a temporary database.

## Size profile
M: a public HTTP API with three resources, business rules and SQLite persistence, but no UI.

## Start-up and conventions
- The service is started with `npm install`, then `npm run build` if the script exists, then `npm start`.
- `PORT` sets the port (default 3000). `DATABASE_PATH` sets the database file; the file and schema are created if missing.
- `GET /health` returns 200 once the service is ready.
- Bodies are JSON. Timestamps are ISO 8601 UTC.
- Errors use 400, 404 or 409 with a JSON body that has an `error` field.

## Books
- Endpoints: create, list, get, delete.
- `title` and `author` are required strings that must be non-empty after trimming. They are stored trimmed.
- `isbn` is optional. If given, it must be a valid ISBN-10 or ISBN-13, with hyphens or spaces allowed, and the check digit is verified. It is stored as sent. Copies may share an ISBN. When absent, `isbn` is `null`.
- A book with an active loan cannot be deleted (409). A book whose loans are all returned can be deleted (204), and its loan records remain.

## Members
- Endpoints: create, list, get, delete.
- `name` is a required string, non-empty after trimming.
- `email` is required, must look like an email address, and is unique when compared case-insensitively. A duplicate is 409.
- Deleting a member follows the same rules as deleting a book.

## Loans
- `POST /loans` with `bookId` and `memberId` creates a loan.
  - Wrong or missing types are 400 and are not converted.
  - An unknown book or member is 404.
  - A book already on loan, or a member who already has 3 active loans, is 409.
- `loanedAt` is set by the server.
- `POST /loans/{id}/return` sets `returnedAt` to the server's current time.
  - An already-returned loan is 409.
  - An unknown loan is 404.
- `GET /loans` supports `memberId` and `active` filters. An unknown `memberId` is 404. `active=true` returns open loans, `active=false` returns returned loans, and any other value is 400.

## Validation
- A body that is not valid JSON or not a JSON object is 400.
- Wrong types are 400 and never converted.
- Unknown fields are ignored.

## Deliverables
- Automated tests run with `npm test`.
- A README covers install, build, start, environment variables and testing.