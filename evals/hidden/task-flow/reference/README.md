# TaskFlow reference

Reference implementation for validating the hidden test suite of `evals/specs/task-flow`. It is not given to any branch.

- `npm start` (Node 24, no dependencies, no build step). `PORT` and `DATABASE_PATH` as in `interface.md`.
- `npm test` runs the reference's own unit tests.
- `src/app.ts`: API, validation, statistics and seed data on `node:sqlite`. `public/index.html`: a minimal single-page UI on the same API.
