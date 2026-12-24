# Forge report

- **Result:** NOT DONE: VERIFY gates are not green
- **Phase reached:** DONE_WITH_OPEN_ISSUES
- **Size profile:** M (A single CLI with no UI or database, but with a fixed public interface (CLI, TOML rules format, JSON output, exit codes) and several parts: parsing, rule matching, aggregation and two output formats.)
- **Mechanism flags:** critic=true, testFirst=true, reviewer=true, sessionContinuity=true
- **Forge:** 0.0.0-thin; prompts: constitution@0.0.1, architect@0.0.1, critic@0.0.2, implementer@0.0.1, prompt-reader@0.0.2, reviewer@0.0.1, test-author@0.0.1, answerer@0.0.1
- **Mode:** eval; started 2026-11-18T12:46:41.068Z, finished 2026-11-18T12:56:04.142Z
- **Stack:** Python 3.11+ standard library only (argparse, csv, tomllib, decimal, re, json, unittest). No third-party runtime or test dependencies; no requirements.txt.

## Requirements and acceptance tests

| Requirement | Priority | Source | Tests |
| --- | --- | --- | --- |
| REQ-1: The project root contains an executable file `banksummary` that runs the tool with Python 3.11 or newer, invoked as `banksummary <csv-file> [--config <rules-file>] [--format text\|json]`. | must | prompt | TestCli (req_1,2,3,4,5,6,16,17,18,19) |
| REQ-2: The tool uses only the Python standard library at runtime. If any third-party package is needed, it is listed in `requirements.txt` in the project root. | must | prompt | TestCli (req_1,2,3,4,5,6,16,17,18,19) |
| REQ-3: Invalid command-line usage exits with status 2 and a usage message on stderr. This covers a missing csv argument, an unknown option, a `--format` value other than text/json, and `--config` without a value. | must | prompt | TestCli (req_1,2,3,4,5,6,16,17,18,19) |
| REQ-4: When `--config` is omitted, the tool reads `categories.toml` from the current working directory. When `--format` is omitted, the output is text. | must | prompt | TestCli (req_1,2,3,4,5,6,16,17,18,19) |
| REQ-5: Exit status is 0 when a summary was produced and 1 when it could not be produced. On exit 1, an error message goes to stderr and nothing goes to stdout. | must | prompt | TestCli (req_1,2,3,4,5,6,16,17,18,19) |
| REQ-6: stdout contains only the summary. All errors and warnings are written to stderr. | must | prompt | TestCli (req_1,2,3,4,5,6,16,17,18,19) |
| REQ-7: The CSV is read as UTF-8 with an optional BOM. The header row must contain the columns `date`, `description` and `amount`, matched case-insensitively with surrounding whitespace ignored. Columns may be in any order and e | must | assumption | TestCsvReading (req_7..14) |
| REQ-8: The tool exits 1 with an error on stderr if the CSV file cannot be opened, is not valid UTF-8, is empty (no header), or its header lacks any of the required columns. | must | assumption | TestCsvReading (req_7..14) |
| REQ-9: The CSV delimiter is a semicolon if the header line contains `;`, and a comma otherwise. Standard CSV double-quote quoting is supported. | should | assumption | TestCsvReading (req_7..14) |
| REQ-10: Each data row that is not included in the summary is reported in `skipped_rows` with its 1-based physical line number in the file (header = line 1) and a short reason. Completely empty lines are ignored and not reported. | must | prompt | TestCsvReading (req_7..14) |
| REQ-11: Dates are accepted in exactly three formats: `YYYY-MM-DD`, `DD.MM.YYYY` and `DD/MM/YYYY`, with exactly 2-digit day and month and a 4-digit year. Leading and trailing whitespace is trimmed. A date in any other format, an  | must | answer | TestCsvReading (req_7..14) |
| REQ-12: Amounts are parsed as exact decimals. Surrounding whitespace is trimmed. An optional leading `-` marks an expense, and an optional leading `+` is allowed. One currency symbol (`€`, `$` or `£`) may appear immediately befo | must | answer | TestCsvReading (req_7..14) |
| REQ-13: Decimal separator rule: if the last `.` or `,` in the number is followed by exactly one or two digits, it is the decimal separator. Every other `.`, `,` or space (incl. U+00A0) is a thousands separator. Thousands groups  | must | answer | TestCsvReading (req_7..14) |
| REQ-14: A row with an empty or invalid amount is skipped and reported in skipped_rows with reason `unrecognised amount '<value>'` (empty: `missing amount`). | must | answer | TestCsvReading (req_7..14) |
| REQ-15: Positive amounts count as income and negative amounts count as spending (absolute value). Refunds are not netted against categories. A zero amount (e.g. `0.00`, `-0,00`) is included and not skipped. It adds to neither in | must | answer | TestAggregation (req_15,23,24,25,26,27) |
| REQ-16: The rules file is TOML with an optional array of tables `rules`. Each rule has a non-empty string `category` and a list `keywords` of non-empty strings. A file that is not valid TOML, or that violates this shape, is inva | must | prompt | TestCli (req_1,2,3,4,5,6,16,17,18,19) |
| REQ-17: If `--config` is given and the file does not exist, cannot be read, or is invalid, the tool exits 1 with an error on stderr naming the file and the problem. | must | answer | TestCli (req_1,2,3,4,5,6,16,17,18,19) |
| REQ-18: If `--config` is omitted and `categories.toml` does not exist in the cwd, the summary is still produced (exit 0) with every expense categorised as `uncategorised`. A warning saying the default config was not found is pri | must | answer | TestCli (req_1,2,3,4,5,6,16,17,18,19) |
| REQ-19: If `--config` is omitted and `categories.toml` exists in the cwd but is unreadable or invalid, the tool exits 1 with an error on stderr. | must | assumption | TestCli (req_1,2,3,4,5,6,16,17,18,19) |
| REQ-20: A keyword matches a description case-insensitively as a whole word: the match must be preceded by the start of the description or a non-alphanumeric character, and followed by the end or a non-alphanumeric character. Let | must | answer | TestCategorise (req_20,21,22) |
| REQ-21: A multi-word keyword matches when its words appear in sequence as whole words. Each run of whitespace in the keyword matches one or more whitespace characters in the description. Other characters in keywords (e.g. `&`) m | must | answer | TestCategorise (req_20,21,22) |
| REQ-22: Each transaction gets the category of the first rule in file order that has any keyword matching its description. If no rule matches (including a blank description), the category is `uncategorised`. | must | answer | TestCategorise (req_20,21,22) |
| REQ-23: Transactions are grouped by calendar month (`YYYY-MM`). `months` lists only months with at least one included transaction, in chronological order. | must | assumption | TestAggregation (req_15,23,24,25,26,27) |
| REQ-24: For each month, `income` is the sum of the positive amounts and `spending` is the sum of the absolute values of the negative amounts. Both are formatted with exactly two decimals and are `0.00` when there are none. | must | prompt | TestAggregation (req_15,23,24,25,26,27) |
| REQ-25: `top_categories` for each month lists categories by total expense amount (absolute), largest first, ties broken by category name ascending, at most five. Only categories with expenses that month appear, and `uncategorise | must | prompt | TestAggregation (req_15,23,24,25,26,27) |
| REQ-26: Exact decimal arithmetic is used throughout. Values are quantised to two decimals (ROUND_HALF_UP) only when output. | must | answer | TestAggregation (req_15,23,24,25,26,27) |
| REQ-27: With `--format json`, stdout is a single JSON object with keys `months` (objects with `month`, `income`, `spending` and `top_categories` [objects with `category` and `amount`]), `skipped_rows` (objects with integer `line | must | prompt | TestAggregation (req_15,23,24,25,26,27) |
| REQ-28: With a header but no data rows, or with all rows skipped, the tool exits 0 and outputs an empty months list (plus any skipped rows and warnings). | must | assumption | TestEmptyAndText (req_28,29,30) |
| REQ-29: Text format (default) prints a human-readable summary to stdout showing, for each month, the month, income, spending and up to five top categories with amounts, using the same values as the JSON output. Skipped rows (lin | must | assumption | TestEmptyAndText (req_28,29,30) |
| REQ-30: The project includes automated tests (pytest or unittest) covering date parsing, amount parsing, keyword matching, config error handling, aggregation/top-5 and the CLI exit codes and JSON output. | must | prompt | TestEmptyAndText (req_28,29,30) |

## Gates (last VERIFY)

| Gate | Result |
| --- | --- |
| build | pass |
| unit | pass |
| acceptance | FAIL (exit 1) |

## What found what

| Finding | Mechanism | Severity | Status | Description |
| --- | --- | --- | --- | --- |
| F-1 | critic | medium | fixed | The test convention in conventionsMd breaks the CLI tests it describes. It says to run `[sys.executable, "banksummary", ...]` with `cwd` set to the temp dir for default-config tests. With that cwd, the relative path `ban |
| F-2 | critic | medium | fixed | The environment has Python 3.11.2. On 3.11, `python3 -m unittest discover` exits 0 with 'Ran 0 tests' when it finds no tests. If acceptance_tests/ (or unit_tests/) is empty, or the files are misnamed or lack TestCase cla |
| F-3 | critic | low | fixed | `json.dumps(..., ensure_ascii=False)` and the text output write raw non-ASCII characters (descriptions do not appear, but category names like 'Café' and reasons with '€' do) to stdout. Under a non-UTF-8 locale this raise |
| F-4 | critic | low | fixed | plan.md contradicts itself on dates. It lists the regexes with `\d{4}`/`\d{2}`, then says to use `[0-9]` because `\d` matches Unicode digits. An implementer who copies the listed regexes would accept, for example, Arabic |
| F-5 | gate.acceptance | high | open | acceptance failed in VERIFY round 0: Ran 50 tests in 2.454s \| FAILED (failures=2) \| tests found: 50 |
| F-6 | gate.acceptance | high | open | acceptance failed in VERIFY round 1: Ran 50 tests in 2.388s \| FAILED (failures=2) \| tests found: 50 |
| F-7 | gate.acceptance | high | open | acceptance failed in VERIFY round 2: Ran 50 tests in 2.362s \| FAILED (failures=2) \| tests found: 50 |

By mechanism: critic 4, gate.acceptance 3.
Mechanisms that found nothing: gate.test_first, path_check, reviewer.

## Blocked actions (path guard hook)

None.

## Deviations

- D-1 (T-4, requirement): Two acceptance tests in acceptance_tests/test_banksummary.py fail, and I think the tests are wrong. (1) test_req_15_zero_amount writes the unquoted row `2024-03-01,Fee waived,-0,00` into a comma-delimited file. That row has 4 fields against a 3-column header, so the plan's rule (REQ-7, REQ-9, REQ-10, delimiter is `;` only if the header line has one) skips it as 'expected 3 fields, got 4', but the test expects `skipped_rows == []`. (2) test_req_29_text_output appends a bad row to CONTRACT_CSV, which is a header plus 4 rows, so the bad row is on physical line 6. The test asserts '7' appears in stderr, but the output is 'skipped line 6: unrecognised date ...', which matches REQ-10. → Fix the tests. In (1), quote the amount (`"-0,00"`) or use a `;`-delimited file. In (2), assert '6' instead of '7'. If the intent was a different behaviour, such as treating `-0,00` as a single amount, the plan's delimiter and field-count rules would need to change instead.

Acceptance tests changed after they were written: 0.

## User attention

Stops: 1; questions: 6; active answer time: 0 s (eval mode: answers simulated, approvals automatic).

## Usage

| Run | Role | Model | Turns | Duration s | Output tokens |
| --- | --- | --- | --- | --- | --- |
| 1 | prompt-reader-questions | claude-opus-5-5 | 4 | 28 | 2560 |
| 2 | answerer | claude-sonnet-5-5 | 2 | 6 | 882 |
| 3 | prompt-reader-spec | claude-opus-5-5 | 2 | 101 | 11136 |
| 4 | architect | claude-opus-5-5 | 4 | 108 | 11824 |
| 5 | critic | claude-opus-5-5 | 8 | 66 | 6614 |
| 6 | architect-revise | claude-opus-5-5 | 2 | 66 | 9170 |
| 7 | test-author | claude-sonnet-5-5 | 6 | 61 | 11082 |
| 8 | implementer-T-1-a1 | claude-sonnet-5-5 | 5 | 19 | 2967 |
| 9 | implementer-T-2-a1 | claude-sonnet-5-5 | 4 | 16 | 2656 |
| 10 | implementer-T-3-a1 | claude-sonnet-5-5 | 5 | 22 | 3862 |
| 11 | implementer-T-4-a1 | claude-sonnet-5-5 | 8 | 35 | 4450 |
| 12 | implementer-improve-1 | claude-sonnet-5-5 | 3 | 19 | 2193 |
| 13 | implementer-improve-2 | claude-sonnet-5-5 | 2 | 8 | 899 |

Total: 13 agent runs, 9 min agent time, 70295 output tokens.

## Not verified

- Network is not isolated in v0.0; the agents could reach the internet.
- File permissions per role are not enforced in v0.0; path limits rely on the PreToolUse hook and the post-run diff check.
- Container configuration of the product (if any) was not built or run.

## How to run

See `.forge/plan.md` for the interface. Gate commands:

- build: `python3 -m compileall -q bank_summary && test -x banksummary`
- unit: `python3 -c "import sys,unittest; s=unittest.defaultTestLoader.discover('unit_tests', pattern='test_*.py'); n=s.countTestCases(); r=unittest.TextTestRunner(verbosity=1).run(s); print('tests found:', n, file=sys.stderr); sys.exit(0 if n>0 and r.wasSuccessful() else 1)"`
- acceptance: `python3 -c "import sys,unittest; s=unittest.defaultTestLoader.discover('acceptance_tests', pattern='test_*.py'); n=s.countTestCases(); r=unittest.TextTestRunner(verbosity=1).run(s); print('tests found:', n, file=sys.stderr); sys.exit(0 if n>0 and r.wasSuccessful() else 1)"`
