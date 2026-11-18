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