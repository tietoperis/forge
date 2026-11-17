# TaskFlow — Clarification Answers

## Instructions

This document provides predefined answers to likely clarification questions about the TaskFlow product specification.

Before asking the user a question:

1. Search this document for an existing answer.
2. Check the product specification.
3. If the answer exists, use it without asking.
4. If no answer exists, use your best judgment.

**Best judgment rule:**

When an answer is not explicitly available, choose the simplest conventional, maintainable implementation that satisfies the product requirements.

Do not block implementation because of minor ambiguities.

Do not invent major additional features or expand the product scope.

---

## 1. Product Scope

### Q: Is TaskFlow intended for multiple users?

A: No. TaskFlow is a single-user application. Authentication, user registration, and multi-user collaboration are outside the MVP scope.

### Q: Should users be able to share projects?

A: No. Projects are private to the single application user.

### Q: Should tasks support comments?

A: No. Comments and discussions are outside the MVP scope.

### Q: Should tasks support attachments?

A: No. File attachments are not required.

### Q: Should tasks support recurring schedules?

A: No. Recurring tasks are outside the MVP scope.

### Q: Should tasks have subtasks?

A: No. Tasks are independent items in the MVP.

### Q: Should tasks have labels or tags?

A: Not required. Project, status, and priority provide sufficient organization.

### Q: Should users receive notifications or reminders?

A: No. Notifications and reminder systems are outside the MVP scope.

### Q: Should the application support multiple languages?

A: English is sufficient for the MVP.

---

## 2. Technology Stack

### Q: Which frontend framework should be used?

A: If the repository already has an established framework, use it. Otherwise, prefer React with TypeScript.

### Q: Which backend framework should be used?

A: Follow the existing repository conventions. If no backend exists, choose a lightweight backend compatible with the selected frontend stack.

### Q: Which database should be used?

A: SQLite is preferred for the single-user MVP. Use an appropriate ORM or query layer if beneficial.

### Q: Should the frontend and backend be separate applications?

A: Not necessarily. A monolithic application with clear separation of concerns is preferred.

### Q: Should Docker be used?

A: Docker is optional. Do not introduce it unless it provides a clear development benefit.

### Q: Should the application expose a REST API?

A: Use conventional HTTP endpoints or the selected framework's recommended server-side architecture. The exact API design is an implementation decision.

### Q: Should the project support future scalability?

A: Maintain reasonable separation between presentation, business logic, and data access. Do not overengineer for hypothetical scaling.

### Q: What if the repository already contains an implementation?

A: Inspect it first. Preserve existing conventions and functionality. Do not unnecessarily replace existing code.

---

## 3. Project Management

### Q: Can two projects have the same name?

A: No. Project names should be unique, ignoring leading and trailing whitespace and case differences.

### Q: Can a project description be empty?

A: Yes. Descriptions are optional.

### Q: What happens when a project is deleted?

A: Delete the associated tasks as well. Use cascading deletion or an equivalent consistent transaction.

### Q: Should project names be trimmed?

A: Yes. Trim leading and trailing whitespace before validation and persistence.

### Q: Can users delete projects that contain tasks?

A: Yes. Require explicit confirmation and communicate that associated tasks will also be deleted.

### Q: Can users archive projects?

A: No. Project archiving is outside the MVP scope.

---

## 4. Task Management

### Q: Can tasks exist without a project?

A: No. Every task must belong to exactly one existing project.

### Q: Can two tasks have the same title?

A: Yes. Task titles do not need to be unique.

### Q: Can tasks be moved between projects?

A: Yes. Users can change a task's project association when editing the task.

### Q: Should changing a task's status update its timestamp?

A: Yes. Update the updated timestamp whenever a task is modified.

### Q: Can tasks have past due dates?

A: Yes. Past due dates are allowed and should cause the task to be considered overdue unless its status is Done.

### Q: Can tasks have no due date?

A: Yes. Due dates are optional.

### Q: Can a completed task become active again?

A: Yes. Users can change a Done task back to Todo or In Progress.

### Q: Should completed tasks be deleted automatically?

A: No. Completed tasks remain available until explicitly deleted.

### Q: What happens when a task is moved to Done?

A: Update its status and updated timestamp. Recalculate all relevant dashboard and project statistics.

### Q: Should task descriptions support rich text?

A: No. Plain text is sufficient.

---

## 5. Dates and Time

### Q: Which timezone should be used?

A: Use Europe/Helsinki as the default application timezone.

### Q: How should due dates be stored?

A: Treat due dates as calendar dates rather than timestamps. Avoid unintended date changes caused by UTC conversion.

### Q: How should overdue status be calculated?

A: A task is overdue when its due date is strictly before today's date in Europe/Helsinki and its status is not Done.

### Q: Is a task due today overdue?

A: No. A task becomes overdue on the following calendar day if it remains incomplete.

### Q: Should tasks without due dates be overdue?

A: Never.

### Q: Should completed tasks with past due dates be overdue?

A: No.

### Q: What date should be used as the default when creating a task?

A: Leave the due date empty unless the user explicitly selects a date.

### Q: Which date format should the interface display?

A: Use a clear localized date format. ISO dates are acceptable in technical data and APIs.

---

## 6. Priority and Status

### Q: What is the default task status?

A: Todo.

### Q: What is the default task priority?

A: Medium.

### Q: Should task status and priority be customizable?

A: No. Use the predefined values.

### Q: What is the status order on the Kanban board?

A: Todo, In Progress, Done.

### Q: What is the priority order?

A: High, Medium, Low, from highest to lowest.

### Q: Should the Kanban board allow drag and drop?

A: Prefer drag and drop if a suitable implementation is straightforward. An accessible status selector or equivalent alternative is acceptable.

### Q: Should moving a task between columns require confirmation?

A: No. Status changes should be immediate and should provide appropriate feedback.

---

## 7. Dashboard and Statistics

### Q: Which dashboard statistics should be displayed?

A: Use the statistics listed in the product specification: project count, total task count, completed tasks, pending tasks, overdue tasks, recent tasks, status distribution, and priority distribution.

### Q: What does pending mean?

A: Pending means any task whose status is not Done.

### Q: Are overdue tasks included in pending tasks?

A: Yes. Overdue tasks are incomplete tasks and therefore count as pending.

### Q: Should overdue tasks include completed tasks?

A: No.

### Q: How should completion percentage be calculated?

A: Completed tasks divided by total tasks multiplied by 100.

### Q: What if a project has no tasks?

A: Display 0% completion.

### Q: How should dashboard statistics handle an empty database?

A: Display zero values and informative empty states without errors.

### Q: What should recent tasks mean?

A: Show the most recently created or updated tasks, using the updated timestamp as the primary sorting criterion.

### Q: Should dashboard statistics be cached?

A: No. Calculate them from persisted data. The MVP does not require caching.

---

## 8. Filtering and Sorting

### Q: Should filters work together?

A: Yes. All active filters must be combined using AND logic.

### Q: Should search be case-sensitive?

A: No. Search should be case-insensitive.

### Q: Should search match descriptions?

A: Searching task titles is mandatory. Searching descriptions is a useful optional enhancement.

### Q: How should priority sorting work?

A: High first, then Medium, then Low.

### Q: What should happen if no tasks match the filters?

A: Display an informative empty state and provide an option to clear filters.

### Q: Should filters remain active after navigating away?

A: Not required. Keeping filters in URL query parameters is optional.

### Q: What is the default task sorting?

A: Newest updated tasks first.

---

## 9. User Interface

### Q: Should the application use a dark theme?

A: Use a light theme by default. Dark mode is optional.

### Q: What design style should be used?

A: Modern, minimalist SaaS design with clear navigation and consistent visual hierarchy.

### Q: Should the application have a sidebar?

A: Yes, on desktop. Use a suitable compact navigation pattern on mobile.

### Q: Should the application use modal dialogs?

A: Modals or dedicated pages are both acceptable. Choose the simplest clear interaction.

### Q: Should deletion require confirmation?

A: Yes. Confirm project and task deletions. Project deletion must clearly communicate its effect on associated tasks.

### Q: Should the UI support keyboard navigation?

A: Yes. Follow basic accessibility best practices.

### Q: Are animations required?

A: No. Subtle transitions are optional.

### Q: Should all controls be functional?

A: Yes. Do not create decorative or non-functional primary actions.

---

## 10. Persistence and Database

### Q: Should data survive application restarts?

A: Yes. Persistent database storage is mandatory.

### Q: Should data be stored in localStorage?

A: No. Use a persistent backend database as the source of truth.

### Q: Should the application support database migrations?

A: Use the selected database layer's recommended schema initialization or migration approach.

### Q: Should task deletion and project deletion be transactional?

A: Yes, where supported. Maintain referential integrity.

### Q: Should the application use soft deletion?

A: No. Normal deletion is sufficient for the MVP.

### Q: Should seed data be inserted automatically?

A: Only when the database has not already been initialized with the seed data. Do not duplicate seed data on every restart.

### Q: Should seed data include overdue tasks?

A: Yes. Include at least two incomplete tasks with past due dates, using dates that reliably qualify as overdue when the application is evaluated.

---

## 11. Testing

### Q: Which testing framework should be used?

A: Reuse the existing framework if available. Otherwise, choose suitable tools for unit, integration, and end-to-end testing.

### Q: Are unit tests sufficient?

A: No. Test important business logic and complete user workflows.

### Q: Should tests use a real database?

A: Use an isolated test database or a suitable in-memory configuration. Tests must not modify development data.

### Q: Should tests depend on seed data?

A: No. Tests should create and clean up their own test data.

### Q: Should tests include edge cases?

A: Yes. Particularly date boundaries, empty projects, invalid references, deletion behavior, and combined filters.

### Q: Is visual regression testing required?

A: No.

### Q: Should the application include end-to-end tests?

A: At least the most important user workflows should be covered if the repository and execution environment support them.

### Q: What should happen if a test fails?

A: Investigate the underlying issue, fix the implementation, and rerun relevant tests. Do not simply remove or weaken failing tests to achieve a passing result.

---

## 12. Development and Delivery

### Q: Should the application include a README?

A: Yes. Document setup, dependencies, database initialization, startup commands, testing commands, and architecture.

### Q: Should the application include CI/CD?

A: Not required. A basic CI workflow is an optional enhancement.

### Q: Should deployment infrastructure be included?

A: No. Local development and execution are sufficient.

### Q: Should environment variables be documented?

A: Yes, if the application uses them.

### Q: Should the agent ask permission before installing dependencies?

A: Follow the surrounding execution environment and harness permission policies. Never bypass safety restrictions.

### Q: Should the agent report unfinished functionality?

A: Yes. Clearly distinguish implemented, tested, partially implemented, and unimplemented requirements.

---

## 13. Unresolved Questions

If a question cannot be answered using this document or the product specification:

- Use best judgment.
- Prefer conventional implementation decisions.
- Preserve simplicity.
- Avoid expanding product scope.
- Do not ask the user unless the ambiguity creates a major security, data integrity, or architectural risk.

---

## 14. Final Decision Policy

The product specification and this document together define the expected MVP.

Decision precedence:

1. Explicit product requirements.
2. Clarifications in this document.
3. Existing repository conventions.
4. Best judgment.

Do not repeatedly ask for information that is already available.

Do not block implementation for minor ambiguities.

The expected outcome is a complete, functional, tested TaskFlow MVP.
