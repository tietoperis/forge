# Forge report

- **Result:** NOT DONE: VERIFY gates are not green
- **Phase reached:** DONE_WITH_OPEN_ISSUES
- **Size profile:** M (A single CLI with no UI or database, but it has a public interface fixed by a contract (arguments, JSON schema, exit codes) and several parts: parsing, TOML rules, categorisation and aggregation.)
- **Mechanism flags:** critic=true, testFirst=true, reviewer=true, sessionContinuity=true
- **Forge:** 0.0.0-thin; prompts: constitution@0.0.1, architect@0.0.1, critic@0.0.2, implementer@0.0.1, prompt-reader@0.0.2, reviewer@0.0.1, test-author@0.0.1, answerer@0.0.1
- **Mode:** eval; started 2026-11-18T12:38:14.350Z, finished 2026-11-18T12:46:38.905Z
- **Stack:** Python 3.11 standard library (argparse, csv, tomllib, decimal, datetime, json); pytest (dev only, installed into .venv by setup)

## Requirements and acceptance tests

| Requirement | Priority | Source | Tests |
| --- | --- | --- | --- |
| REQ-1: The project root contains an executable file `banksummary` that runs the tool on Python 3.11+. Any third-party dependencies are listed in `requirements.txt`. | must | prompt | test_req_1_* |
| REQ-2: The CLI accepts `banksummary <csv-file> [--config <rules-file>] [--format text\|json]`. `--format` defaults to `text`. | must | prompt | test_req_2_* |
| REQ-3: Invalid command-line usage exits with status 2 and writes a message to stderr. | must | prompt | test_req_3_usage_errors |
| REQ-4: If no summary can be produced, the tool exits with status 1, writes an error message to stderr and writes nothing to stdout. This covers: the CSV file is missing, unreadable or not decodable as UTF-8, or its header lacks | must | prompt | test_req_4_* |
| REQ-5: The CSV header row is line 1. Columns are found by header name, matched case-insensitively after trimming whitespace. Extra columns are ignored, and so is a UTF-8 BOM. | must | assumption | test_req_5_* |
| REQ-6: The CSV delimiter is detected from the header line. If the header contains `;` and no `,`, the delimiter is `;`. Otherwise it is `,`. Standard CSV quoting is supported. | should | assumption | test_req_6_* |
| REQ-7: Dates are accepted in exactly these formats: `YYYY-MM-DD`, `DD.MM.YYYY` and `DD/MM/YYYY`, after trimming whitespace. A row whose date is in any other format, does not exist on the calendar, or is missing or empty is skip | must | answer | test_req_7_* |
| REQ-8: Amounts are parsed as follows, after trimming whitespace. An optional leading `-` or `+` sign is allowed. A currency symbol `€`, `$` or `£` directly before or after the number (optionally separated by a space, and before | must | answer | test_req_8_* |
| REQ-9: A row with a missing or empty amount is skipped with reason `unrecognised amount ''`. A row whose amount parses to zero is skipped with reason `zero amount`. | must | assumption | test_req_9_* |
| REQ-10: A row with fewer fields than the header needs to reach the required columns is skipped with reason `missing fields`. Fully blank lines are ignored and are not reported. | should | assumption | test_req_10_* |
| REQ-11: Each skipped row is reported in `skipped_rows` with its 1-based physical line number in the file (the header is line 1) and a reason. Skipped rows do not count towards any total, and they do not stop processing. | must | prompt | test_req_11_* |
| REQ-12: Positive amounts count as income and negative amounts as spending. Refunds are not netted: a positive amount is always income, even if its description matches an expense rule. | must | answer | test_req_12_* |
| REQ-13: The rules file is TOML with an array `[[rules]]`. Each entry has a `category` string and a `keywords` array of strings. A transaction's description is matched against the keywords case-insensitively, as whole words: the  | must | answer | test_req_13_* |
| REQ-14: If `--config` is not given and `categories.toml` does not exist in the current working directory, the tool still produces the summary with every expense in `uncategorised`. It writes a warning to stderr, lists the same w | must | answer | test_req_14_default_config_missing |
| REQ-15: If `--config` names a path that does not exist or cannot be read, or if the rules file in use (explicit or default) is not valid TOML or does not match the structure (`rules` must be an array of tables, each with a strin | must | answer | test_req_15_* |
| REQ-16: Non-fatal problems in the rules file produce warnings (stderr and `warnings`) but do not stop processing. These are: a rule with an empty keyword list, and an empty keyword string, which is ignored. | could | assumption | test_req_16_* |
| REQ-17: The project ships with an example `categories.toml` in the project root containing several typical rules (e.g. Groceries, Housing, Transport, Utilities, Eating out) in the contract format. | must | answer | test_req_17_example_categories |
| REQ-18: Transactions are grouped by calendar month (`YYYY-MM`). Months are listed in chronological order, and only months with at least one included transaction appear. | must | prompt | test_req_18_* |
| REQ-19: For each month, `top_categories` lists the expense categories by total spending (the sum of the absolute values of the negative amounts), largest first. Equal amounts are ordered alphabetically by category name. At most  | must | answer | test_req_19_* |
| REQ-20: Arithmetic is exact decimal (no binary floating point). Values are rounded half-up to exactly two decimals only when output. | must | answer | test_req_20_exact_decimal |
| REQ-21: With `--format json`, stdout holds exactly one JSON object `{"months": [...], "skipped_rows": [...], "warnings": [...]}`. Each month is `{"month": "YYYY-MM", "income": str, "spending": str, "top_categories": [{"category" | must | prompt | test_req_21_* |
| REQ-22: Text output (the default) shows, for each month, the month, income, spending and the top categories with amounts. It then lists the skipped rows (line and reason). Stdout contains only the summary. Warnings and skipped-r | must | prompt | test_req_22_* |
| REQ-23: The project includes an automated pytest test suite. It covers date and amount parsing, keyword matching, aggregation and ranking, and the CLI contract: exit codes 0/1/2, the JSON shape, and the missing or invalid config | must | prompt | untestable: Meta-requirement about the implementer's own pytest suite in tests/unit; not testable through the CLI interface. |

## Gates (last VERIFY)

| Gate | Result |
| --- | --- |
| setup | pass |
| unit | pass |
| acceptance | FAIL (exit 1) |

## What found what

| Finding | Mechanism | Severity | Status | Description |
| --- | --- | --- | --- | --- |
| F-1 | critic | medium | fixed | The `setup` gate installs from `requirements-dev.txt`, but that file only appears once T-1 creates it. If the engine runs `setup` in a fresh checkout before T-1 (for example once at the start of the run, or before the fi |
| F-2 | critic | low | fixed | Python's `\d` matches any Unicode digit (for example full-width `２０２４-０１-１５` or Arabic-Indic digits), and both `int()` and `Decimal()` accept these. So dates and amounts outside the listed formats would be accepted when  |
| F-3 | critic | low | fixed | The plan treats a row whose fields are all whitespace (for example `,,` or ` ; ; `) as a blank line and drops it silently. REQ-10 only exempts fully blank lines. Such a row is a real row with an empty date and should be  |
| F-4 | critic | low | fixed | Python's default decimal context has 28 digits of precision. Very long amounts would make sums round silently, which breaks the 'exact decimal' rule. `quantize` would also raise `InvalidOperation`, which surfaces as an u |
| F-5 | gate.acceptance | high | open | acceptance failed in VERIFY round 0: =========================== short test summary info ============================ \| FAILED tests/acceptance/test_acceptance.py::test_req_5_bom - TypeError: j() missing 1 required posi |
| F-6 | gate.acceptance | high | open | acceptance failed in VERIFY round 1: =========================== short test summary info ============================ \| FAILED tests/acceptance/test_acceptance.py::test_req_5_bom - TypeError: j() missing 1 required posi |
| F-7 | gate.acceptance | high | open | acceptance failed in VERIFY round 2: =========================== short test summary info ============================ \| FAILED tests/acceptance/test_acceptance.py::test_req_5_bom - TypeError: j() missing 1 required posi |

By mechanism: critic 4, gate.acceptance 3.
Mechanisms that found nothing: gate.test_first, path_check, reviewer.

## Blocked actions (path guard hook)

None.

## Deviations

- D-1 (T-3, requirement): tests/acceptance/test_acceptance.py::test_req_5_bom calls j(tmp_path, raw=...) but the helper is defined as j(tmp_path, csv, **kw), so it raises TypeError before the program runs. → Test Author should change the helper to j(tmp_path, csv=None, **kw) (run() already takes csv=None). I did not edit the test.

Acceptance tests changed after they were written: 0.

## User attention

Stops: 1; questions: 7; active answer time: 0 s (eval mode: answers simulated, approvals automatic).

## Usage

| Run | Role | Model | Turns | Duration s | Output tokens |
| --- | --- | --- | --- | --- | --- |
| 1 | prompt-reader-questions | claude-opus-5-5 | 4 | 32 | 2905 |
| 2 | answerer | claude-sonnet-5-5 | 2 | 6 | 937 |
| 3 | prompt-reader-spec | claude-opus-5-5 | 2 | 70 | 8133 |
| 4 | architect | claude-opus-5-5 | 5 | 109 | 11357 |
| 5 | critic | claude-opus-5-5 | 8 | 75 | 6494 |
| 6 | architect-revise | claude-opus-5-5 | 2 | 58 | 8000 |
| 7 | test-author | claude-sonnet-5-5 | 7 | 60 | 10855 |
| 8 | implementer-T-1-a1 | claude-sonnet-5-5 | 6 | 19 | 2763 |
| 9 | implementer-T-2-a1 | claude-sonnet-5-5 | 4 | 15 | 2464 |
| 10 | implementer-T-3-a1 | claude-sonnet-5-5 | 6 | 33 | 4888 |
| 11 | implementer-improve-1 | claude-sonnet-5-5 | 2 | 6 | 721 |
| 12 | implementer-improve-2 | claude-sonnet-5-5 | 2 | 4 | 457 |

Total: 12 agent runs, 8 min agent time, 59974 output tokens.

## Not verified

- Network is not isolated in v0.0; the agents could reach the internet.
- File permissions per role are not enforced in v0.0; path limits rely on the PreToolUse hook and the post-run diff check.
- Container configuration of the product (if any) was not built or run.

## How to run

See `.forge/plan.md` for the interface. Gate commands:

- setup: `python3 -m venv .venv && .venv/bin/python -m pip install -q 'pytest>=7'`
- unit: `.venv/bin/python -m pytest -q tests/unit`
- acceptance: `.venv/bin/python -m pytest -q tests/acceptance`
