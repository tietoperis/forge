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