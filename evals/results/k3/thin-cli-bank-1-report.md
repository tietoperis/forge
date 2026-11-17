# Forge report

- **Result:** DONE: gates green, no open critical/high findings
- **Phase reached:** DONE
- **Size profile:** S (A single CLI component (parsing, categorisation, aggregation, output) in a few files with tests. It has no UI and no persistent state, and the attached contract fixes the only interface.)
- **Mechanism flags:** critic=true, testFirst=true, reviewer=true, sessionContinuity=true
- **Forge:** 0.0.0-thin; prompts: constitution@0.0.1, architect@0.0.1, critic@0.0.1, implementer@0.0.1, prompt-reader@0.0.1, reviewer@0.0.1, test-author@0.0.1, answerer@0.0.1
- **Mode:** eval; started 2026-11-17T12:04:29.006Z, finished 2026-11-17T12:14:56.788Z
- **Stack:** Python 3.11 with only the standard library (tomllib, csv, decimal, argparse, json, re). Tests use unittest. No third-party dependencies, so no requirements.txt.

## Requirements and acceptance tests

| Requirement | Priority | Source | Tests |
| --- | --- | --- | --- |
| REQ-1: The project root contains an executable file `banksummary` (python3 shebang or shell wrapper) that runs the tool on Python 3.11+. Any third-party runtime packages are listed in `requirements.txt` in the project root. | must | prompt | launcher/CLI/exit codes/stderr |
| REQ-2: The CLI accepts `banksummary <csv-file> [--config <rules-file>] [--format text\|json]`. `--format` defaults to `text`. | must | prompt | launcher/CLI/exit codes/stderr |
| REQ-3: Exit status is 0 when a summary is produced, 1 when no summary can be produced, and 2 for invalid command-line usage. Error messages go to stderr. | must | prompt | launcher/CLI/exit codes/stderr |
| REQ-4: stdout contains only the summary. All errors and warnings are written to stderr. | must | prompt | launcher/CLI/exit codes/stderr |
| REQ-5: The CSV must have a header row containing the columns `date`, `description` and `amount`. Names are matched case-insensitively after trimming whitespace, column order is free, and extra columns are ignored. If a required | must | assumption | CSV header/encoding/delimiter |
| REQ-6: The CSV is read as UTF-8 (a leading BOM is tolerated) with standard CSV quoting. The delimiter is `,` unless the header line, split on `;`, contains all three required columns. In that case `;` is used. | should | assumption | CSV header/encoding/delimiter |
| REQ-7: Dates are accepted in exactly three formats: `YYYY-MM-DD`, `DD.MM.YYYY` and `DD/MM/YYYY`. Surrounding whitespace is ignored. In the dotted and slashed forms, day and month may have one or two digits. Any other format, an | must | answer | TestDates test_req_7_* |
| REQ-8: Amount parsing: surrounding whitespace is removed, then an optional leading `-` or `+`, and an optional currency symbol (€, $, £) directly before or after the number, with or without a space. If the last `.` or `,` is fo | must | answer | TestAmounts test_req_8/9/10_* |
| REQ-9: A positive amount is income and a negative amount is spending (an expense of size \|amount\|). Refunds are ordinary income and are not netted against expense categories. A zero amount is a valid row that adds nothing to  | must | answer | TestAmounts test_req_8/9/10_* |
| REQ-10: All arithmetic uses exact decimal values. Totals are rounded half-up to two decimals only when output. | must | answer | TestAmounts test_req_8/9/10_* |
| REQ-11: Invalid data rows are not counted. Each one is reported with its 1-based line number in the file (the header is line 1) and a short reason. Reasons include `unrecognised date '<value>'`, `unrecognised amount '<value>'`,  | must | assumption | TestSkipped test_req_11_* |
| REQ-12: Category rules are read from a TOML file in the contract's format: an array `[[rules]]`, where each rule has a string `category` and a list of non-empty string `keywords`. Unknown keys are ignored. A file with no `rules` | must | prompt | TestRules test_req_12..16_* |
| REQ-13: A keyword matches a description case-insensitively as a whole word or phrase. The characters directly before and after the match must be non-alphanumeric or the string boundary. A multi-word keyword matches when its word | must | answer | TestRules test_req_12..16_* |
| REQ-14: Each transaction gets exactly one category. Rules are checked in file order, and the first rule with a matching keyword wins. A transaction that matches no rule, including one with an empty description, gets the category | must | prompt | TestRules test_req_12..16_* |
| REQ-15: When `--config` is omitted, `categories.toml` in the current working directory is used. If that file does not exist, the summary is still produced with every expense in `uncategorised`. A warning is written to stderr and | must | answer | TestRules test_req_12..16_* |
| REQ-16: If the rules file cannot be used, the tool exits 1 with a message on stderr and prints no summary. This applies when an explicit `--config` path does not exist or cannot be read, and when the rules file (explicit or defa | must | answer | TestRules test_req_12..16_* |
| REQ-17: Transactions are grouped by calendar month (`YYYY-MM`). Months are listed in ascending chronological order. Only months that contain at least one valid row are listed. | must | prompt | TestSummary test_req_17..19_* |
| REQ-18: For each month the tool reports the total income (sum of positive amounts) and the total spending (sum of \|negative amounts\|, a non-negative value). | must | prompt | TestSummary test_req_17..19_* |
| REQ-19: For each month `top_categories` lists the largest expense categories, at most five, by summed expense size. They are sorted by amount descending, and ties are broken by category name in ascending, case-insensitive alphab | must | answer | TestSummary test_req_17..19_* |
| REQ-20: With `--format json`, stdout is exactly one JSON object with the keys `months`, `skipped_rows` and `warnings`, in the structure the contract fixes. Each month object has `month` (`YYYY-MM`), `income`, `spending` and `top | must | prompt | TestOutput test_req_20..23_* |
| REQ-21: Every warning is written to stderr in both output formats. In JSON mode it is also included in `warnings`. | must | answer | TestOutput test_req_20..23_* |
| REQ-22: If the CSV has a valid header but no valid data rows (header only, or every row skipped), the tool exits 0. It prints a summary with an empty `months` list and the warning `no valid transactions`. | must | answer | TestOutput test_req_20..23_* |
| REQ-23: The text format (the default) is human-readable and shows, for each month, the month, income, spending and the top categories with their amounts, all with two decimals. It also lists the skipped rows (line and reason), i | must | prompt | TestOutput test_req_20..23_* |
| REQ-24: The project ships an example `categories.toml` in the project root, in the contract format, with a few typical rules (for example groceries, housing, transport, utilities, eating out). | must | answer | test_req_24_example_categories |
| REQ-25: The project includes an automated test suite that runs with a single documented command. It covers date parsing, amount parsing, keyword matching, aggregation and ranking, JSON output, and exit codes. | must | prompt | untestable: Concerns the implementer's own unit test suite and documented command; not testable through the CLI interface. |
| REQ-26: The tool only reads its input files and never writes to the filesystem. | should | assumption | launcher/CLI/exit codes/stderr |

## Gates (last VERIFY)

| Gate | Result |
| --- | --- |
| build | pass |
| unit | pass |
| acceptance | pass |

## What found what

| Finding | Mechanism | Severity | Status | Description |
| --- | --- | --- | --- | --- |
| F-1 | critic | medium | fixed | The contract's JSON example contradicts itself. Spending is 1287.19, which is 1200.00 + 54.20 + 32.99 (the same rows as REQ-18), but `top_categories` shows only Housing and Groceries. Under REQ-19 the 32.99 expense must  |
| F-2 | critic | medium | fixed | The `unit` and `acceptance` gates can pass without testing anything. On Python 3.11, `python -m unittest discover` exits 0 when it finds zero tests; only 3.12+ returns 5. Discovery also silently skips files that don't ma |
| F-3 | critic | low | fixed | The `build` gate (`test -x banksummary && python3 -B -c "import bsum.cli"`) can only pass after T-4, because T-4 is the only task that creates `banksummary` and `bsum/cli.py`. If the engine runs gates after each task, T- |
| F-4 | critic | low | fixed | `tomllib.load` decodes the bytes itself and raises `UnicodeDecodeError`, not `TOMLDecodeError`, when a rules file isn't valid UTF-8. The plan converts only `OSError` and `TOMLDecodeError` to `BankSummaryError`. A non-UTF |
| F-5 | gate.acceptance | high | fixed | acceptance failed in VERIFY round 0: ---------------------------------------------------------------------- \| Ran 61 tests in 2.134s \| FAILED (failures=1) |
| F-6 | reviewer | low | open | To satisfy REQ-10's `-0.005` acceptance case, parse_amount treats `^0[.,][0-9]+$` as decimal even with 3+ fractional digits, which contradicts REQ-8's rule (last separator is decimal only if followed by 1-2 digits). Resu |
| F-7 | reviewer | low | open | `self.assertIn("6", r.out)` is meant to check that the skipped row's line number appears in text output, but it passes if any '6' appears anywhere in stdout; it does not tie the line number to the skipped-row reason. |

By mechanism: critic 4, gate.acceptance 1, reviewer 2.
Mechanisms that found nothing: gate.test_first, path_check.

## Deviations

- D-1 (T-4, interface): Acceptance test `test_req_10_half_up` fails. `parse_amount('-0.005')` returns -5, because with three digits after the separator the plan's rule treats it as a thousands separator. The test expects -0.005, so spending shows '5.00' instead of '0.01'. This is a T-1 bug in `bsum/parsing.py`, and T-4's allowedPaths do not include it. → In `parse_amount`, treat the number as decimal when it matches `^0[.,][0-9]+$`, so a lone leading zero before a single separator is a decimal point. Add a unit test for `'0.005'`. This is a small change to `bsum/parsing.py` and `tests/unit/test_parsing.py`, which need to be allowed in a follow-up task.

Acceptance tests changed after they were written: 0.

## User attention

Stops: 1; questions: 7; active answer time: 0 s (eval mode: answers simulated, approvals automatic).

## Usage

| Run | Role | Model | Turns | Duration s | Output tokens |
| --- | --- | --- | --- | --- | --- |
| 1 | prompt-reader-questions | claude-opus-5-5 | 4 | 38 | 3479 |
| 2 | answerer | claude-sonnet-5-5 | 2 | 6 | 849 |
| 3 | prompt-reader-spec | claude-opus-5-5 | 2 | 90 | 10176 |
| 4 | architect | claude-opus-5-5 | 4 | 109 | 11727 |
| 5 | critic | claude-opus-5-5 | 8 | 74 | 7372 |
| 6 | architect-revise | claude-opus-5-5 | 4 | 71 | 9451 |
| 7 | test-author | claude-sonnet-5-5 | 6 | 61 | 11195 |
| 8 | implementer-T-1-a1 | claude-sonnet-5-5 | 6 | 20 | 2943 |
| 9 | implementer-T-2-a1 | claude-sonnet-5-5 | 4 | 18 | 2939 |
| 10 | implementer-T-3-a1 | claude-sonnet-5-5 | 4 | 27 | 4662 |
| 11 | implementer-T-4-a1 | claude-sonnet-5-5 | 5 | 35 | 5105 |
| 12 | implementer-improve-1 | claude-sonnet-5-5 | 3 | 8 | 709 |
| 13 | reviewer | claude-opus-5-5 | 9 | 65 | 5876 |

Total: 13 agent runs, 10 min agent time, 76483 output tokens.

## Not verified

- Network is not isolated in v0.0; the agents could reach the internet.
- File permissions per role are not enforced in v0.0; path limits rely on the PreToolUse hook and the post-run diff check.
- Container configuration of the product (if any) was not built or run.

## How to run

See `.forge/plan.md` for the interface. Gate commands:

- build: `python3 -B -c "import bsum"`
- unit: `python3 -B -c "import sys,unittest; r=unittest.main(module=None, argv=['x','discover','-s','tests/unit','-v'], exit=False).result; sys.exit(0 if r.wasSuccessful() and r.testsRun>0 else 1)"`
- acceptance: `python3 -B -c "import sys,unittest; r=unittest.main(module=None, argv=['x','discover','-s','tests/acceptance','-v'], exit=False).result; sys.exit(0 if r.wasSuccessful() and r.testsRun>0 else 1)"`
