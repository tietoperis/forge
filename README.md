# Forge

Forge is a personal, autonomous software development harness built on the [Claude Agent SDK](https://code.claude.com/docs/en/agent-sdk/overview). It is designed to take a prompt, ask the questions that matter, turn the answers into a testable specification, and then plan, build, test and review the software with specialised AI agents.

The agents do the creative work. Everything else, such as state, scheduling, budgets, path limits and quality gates, is ordinary deterministic TypeScript that can be tested without calling a model.

> **Status: work in progress (v0.1).** Spec intake works end to end with real models. The engine core, runtime, state store and container isolation are built and tested. Planning, building and review are the current milestone (M7), so Forge cannot yet build a complete project.

## How it works

```mermaid
flowchart LR
  P[Prompt] --> I[Intake<br/>questions and answers]
  I --> S[Spec<br/>testable requirements]
  S --> L[Plan<br/>architect and critic]
  L --> A{User<br/>approves}
  A --> B[Build<br/>tests first, then code]
  B --> G[Quality gates]
  G --> R[Independent review]
  R --> D[Final report]
  classDef built fill:#d5f0dd,stroke:#2e7d4f,color:#123
  classDef next fill:#eeeeee,stroke:#888888,color:#333
  class P,I,S built
  class L,A,B,G,R,D next
```

Green steps work today. Grey steps are being built.

## Design choices

- **A deterministic engine around non-deterministic agents.** The state machine and scheduler are pure functions. Agent calls go through one interface, so whole workflows are tested with scripted responses.
- **Agent output is never trusted as is.** Every result is validated against a Zod schema, and every agent run is followed by a check of what actually changed on disk.
- **Limits are enforced in code, not in prompts.** Path limits have three layers: file permissions, tool-call checks and a diff check after each run. On macOS, Docker Desktop doesn't enforce the first layer on the project folder; Forge detects and reports this.
- **Reviewers start fresh.** Roles that check work never see the conversation that produced it.
- **Every mechanism has to earn its place.** Quality mechanisms such as the critic and the reviewer have an off switch for ablation runs, and a [register](evals/mechanisms.md) records the evidence for each one.

## What the evaluation showed

Before building the engine, I tested the idea with a thin prototype. Three approaches were scored with black-box acceptance tests that none of them were given:

- **A:** plain Claude Code with the original prompt
- **B:** plain Claude Code with the spec produced by Forge's intake
- **C:** the thin version of Forge, with the full set of agent roles

| Task | A | B | C |
| --- | --- | --- | --- |
| CLI tool (`cli-bank`) | 82.9% | 100% | 97.1% |
| CRUD API (`library-api`) | 96.8% | 100% | 100% |
| Web app (`task-flow`) | 84.6% | 100% (1 run) | 100% |

Median pass rate of three runs, except where noted. 25 of the 27 planned runs were completed. The comparison isn't perfectly even: A and B wrote code with Claude Opus, while C used the smaller Claude Sonnet for coding.

- **Clarifying the spec helped.** On two of the three tasks, B beat A by 15–17 percentage points, more than the variation between runs.
- **Orchestration did not improve the result.** C never beat B, and on the two smaller tasks it took 2–3 times the time and tokens.
- **The tasks were too easy to settle the question.** B and C were both close to 100%, so the next checkpoint uses new, harder tasks. Those stay in a private repository until it is finished, because this one is public.

Details: [results](evals/results/k4/README.md), [failure log](evals/failures.md).

## Repository

| Path | Contents |
| --- | --- |
| [`apps/cli`](apps/cli) | Command-line interface |
| [`packages/engine`](packages/engine) | State machine, work graph, scheduler, intake, isolation |
| [`packages/runtime`](packages/runtime) | Agent interface, with SDK and scripted implementations |
| [`packages/state`](packages/state) | Atomic state files and the append-only event log |
| [`packages/shared`](packages/shared) | Zod schemas and configuration |
| [`prompts`](prompts) | Versioned role prompts and their changelog |
| [`evals`](evals) | Evaluation tasks, test suites, results and smoke runs |
| [`thin`](thin) | The prototype used in the evaluation |
| [`docs/SPEC.md`](docs/SPEC.md) | Full technical specification |
| [`docs/PROGRESS.md`](docs/PROGRESS.md) | Milestones, decisions and evidence |

Code and prompts are in English. The specification, progress log and evaluation reports are in Finnish.

## Running it

You need Node.js, pnpm, Docker and a Claude subscription. The tests don't call any models:

```bash
pnpm install
pnpm test
pnpm typecheck
pnpm lint
```

To try the intake, create a token with `claude setup-token` and save it in `~/.forge/oauth_token`. Then make a new folder containing only your `prompt.md`, and start Forge there:

```bash
/path/to/forge/bin/forge
```

Type `/intake prompt.md` to begin. Agent runs count against your Claude usage limits.

Forge runs in a container that can see only the current project folder. Outgoing network access is not restricted yet; an allowlist is planned for v0.4.

## Roadmap

| Version | Focus |
| --- | --- |
| **v0.1** | Core: intake, plan, sequential build, gates and report |
| v0.2 | Quality and concurrency: parallel work in git worktrees, improvement loop |
| v0.3 | Dynamic orchestration, followed by the next evaluation checkpoint |
| v0.4 | Resilience: failure handling, automatic resume, network allowlist |
| v0.5 | Working with existing codebases |
| v0.6 | Interactive UI and user-interface projects |
