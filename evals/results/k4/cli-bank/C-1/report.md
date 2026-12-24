# Forge report

- **Result:** NOT DONE: VERIFY gates are not green
- **Phase reached:** DONE_WITH_OPEN_ISSUES
- **Size profile:** S (A single Python CLI component in a few files with no UI and no persistent state; the attached contract already fixes the CLI and JSON output.)
- **Mechanism flags:** critic=true, testFirst=true, reviewer=true, sessionContinuity=true
- **Forge:** 0.0.0-thin; prompts: constitution@0.0.1, architect@0.0.1, critic@0.0.2, implementer@0.0.1, prompt-reader@0.0.2, reviewer@0.0.1, test-author@0.0.1, answerer@0.0.1
- **Mode:** eval; started 2026-11-18T12:26:11.797Z, finished 2026-11-18T12:36:18.757Z
- **Stack:** Python 3.11 standard library only (argparse, csv, tomllib, decimal, re, json); tests run with unittest.

## Requirements and acceptance tests

| Requirement | Priority | Source | Tests |
| --- | --- | --- | --- |
| REQ-1: The project root contains an executable file `banksummary` (with a `#!/usr/bin/env python3` shebang or a shell wrapper) that runs the tool on Python 3.11 or newer. | must | prompt | test_req_1_executable_and_runs_directly |
| REQ-2: Any third-party packages are listed in `requirements.txt` in the project root. The tool itself uses only the Python standard library. | must | prompt | test_req_2_no_third_party_imports |
| REQ-3: The CLI accepts `banksummary <csv-file> [--config <rules-file>] [--format text\|json]`. `--format` defaults to `text`. | must | prompt | test_req_3_default_text_and_json |
| REQ-4: Invalid command-line usage exits with status 2 and prints a message on stderr. | must | prompt | test_req_4_usage_errors |
| REQ-5: If no summary can be produced, the tool exits 1 with an error message on stderr and nothing on stdout. This covers: the CSV is missing or unreadable, the CSV is not valid UTF-8, or the CSV has no header. | must | prompt | test_req_5_unusable_csv |
| REQ-6: When a summary is produced the exit status is 0. Stdout contains only the summary; warnings and errors go to stderr. | must | prompt | test_req_6_default_config_missing_stdout_clean |
| REQ-7: The CSV header must name the columns `date`, `description` and `amount`. Names match case-insensitively, ignoring surrounding whitespace. Any column order is allowed and extra columns are ignored. If any required column  | must | answer | test_req_7_header_flexible / test_req_7_missing_column |
| REQ-8: The CSV is read as UTF-8, with or without a BOM. It is comma-delimited with standard CSV quoting, so quoted fields may contain commas. | must | answer | test_req_8_bom_and_quoting / test_req_8_bom_bytes |
| REQ-9: Dates are accepted in the formats `YYYY-MM-DD`, `DD.MM.YYYY` and `DD/MM/YYYY`, with exactly 4-digit years and 2-digit days and months, ignoring surrounding whitespace. The date must be a real calendar date. Any other val | must | answer | test_req_9_formats / day_first / invalid / leap |
| REQ-10: Amounts are parsed by this rule: if the last `.` or `,` is followed by exactly one or two digits (and nothing else), it is the decimal separator. Every other `.`, `,`, space or non-breaking space is a thousands separator | must | answer | test_req_10_valid |
| REQ-11: An amount that cannot be parsed by REQ-10 makes the row invalid. This includes: empty, no digits, letters or other symbols, more than one sign, thousands groups that are not exactly three digits, or more than two decimal | must | assumption | test_req_11_invalid |
| REQ-12: All monetary arithmetic uses exact decimals. Values are rounded half-up to exactly two decimals only when output. | must | answer | test_req_12_exact_decimals |
| REQ-13: Positive amounts count as income and negative amounts count as spending. Refunds (positive amounts, whatever their description) are income and are never netted against a category. Zero amounts are valid rows that add not | must | answer | test_req_13_income_spending_refund_zero / zero_only_row_valid |
| REQ-14: Invalid rows are excluded from all totals and listed in `skipped_rows` with the 1-based physical line number where the record starts (header = line 1) and a short reason. Invalid rows are: a bad date, a bad amount, or th | must | prompt | test_req_14_* (line_numbers, wrong_field_count, blank_lines_count, quoted_multiline_record, empty_skipped) |
| REQ-15: Each expense is assigned to the category of the first rule in file order that has a keyword matching its description. A keyword matches if it occurs in the description case-insensitively as a whole word: the characters d | must | answer | test_req_15_* (whole_word, multiword_and_case, first_rule_wins) |
| REQ-16: Expenses that match no rule, including those with an empty description, are assigned to the category `uncategorised`. It is ranked like any other category. | must | prompt | test_req_16_uncategorised |
| REQ-17: The rules file is TOML with an optional top-level array of tables `rules`. Each rule has a non-empty string `category` and a list of non-empty string `keywords`. If several rules share a category name, their amounts are  | must | prompt | test_req_17_shared_category_combined / no_rules_key |
| REQ-18: Without `--config`, the tool uses `categories.toml` in the current working directory. If that file does not exist, the summary is still produced with every expense in `uncategorised`, exit status 0, and a warning both on | must | answer | test_req_6_default_config_missing_stdout_clean, test_req_18_default_missing / default_used_when_present |
| REQ-19: If the file given with `--config` does not exist or cannot be read, or if any rules file used (explicit or default) is not valid TOML or does not have the REQ-17 structure, the tool exits 1 with an error on stderr. | must | answer | test_req_19_missing_explicit / invalid_files / invalid_default |
| REQ-20: Transactions are grouped by calendar month (`YYYY-MM`). Months are listed in ascending order, and only months with at least one valid row appear. | must | assumption | test_req_20_month_order |
| REQ-21: For each month, `income` is the sum of the positive amounts and `spending` is the sum of the absolute values of all negative amounts (all categories, including those outside the top five). Both are positive decimal strin | must | prompt | test_req_21_income_only / spending_counts_all_categories |
| REQ-22: For each month, `top_categories` lists at most five expense categories as `{"category", "amount"}`, where amount is the positive total for that category with two decimals. They are sorted by amount, largest first, with t | must | prompt | test_req_22_top_five_sorted / tie_by_name / tie_cutoff |
| REQ-23: `--format json` writes exactly one JSON object to stdout with the keys `months`, `skipped_rows` and `warnings`, shaped as in the interface contract. | must | prompt | test_req_23_json_shape |
| REQ-24: A CSV that has a valid header but no valid data rows produces a summary with `months: []` (plus any `skipped_rows`) and exit status 0. | must | assumption | test_req_24_header_only / only_invalid_rows |
| REQ-25: `--format text` (the default) prints a human-readable summary to stdout. For each month it shows the month, income, spending and top categories with their amounts in two-decimal form. Skipped rows (line and reason) and w | must | assumption | test_req_25_text_output / warnings_on_stderr |
| REQ-26: The project ships an example `categories.toml` in the project root with several typical rules (e.g. groceries, housing, transport, utilities, eating out) in the contract format. | must | answer | test_req_26_categories_toml / no_warning_from_root |
| REQ-27: The project includes an automated test suite that covers date parsing, amount parsing, keyword matching, monthly aggregation and ranking, config handling, and the CLI exit codes and JSON output. It runs with a single com | must | prompt | test_req_27_unit_tests_and_requirements |

## Gates (last VERIFY)

| Gate | Result |
| --- | --- |
| unit | pass |
| acceptance | FAIL (exit 1) |

## What found what

| Finding | Mechanism | Severity | Status | Description |
| --- | --- | --- | --- | --- |
| F-1 | critic | medium | fixed | Both gates use `python3 -m unittest discover`. On the Python 3.11.2 installed here, a discovery that finds zero tests prints 'Ran 0 tests ... OK' and exits 0. The exit code 5 for 'no tests ran' only arrived in 3.12. So t |
| F-2 | critic | medium | fixed | REQ-27 asks for a suite that 'runs with a single command'. The plan documents two commands, one per directory. The Stack section says tests run with `python3 -m unittest`, but run from the root that finds 0 tests. `tests |
| F-3 | critic | medium | fixed | REQ-1 requires the executable bit and a working `./banksummary` call. Files created with an editor tool are usually mode 0644. The conventions tell every CLI test to call `[sys.executable, '<root>/banksummary', ...]`, wh |
| F-4 | critic | low | fixed | load_rules only catches a missing or unreadable explicit file and `tomllib.TOMLDecodeError`. Three cases slip through: `tomllib.load` raising `UnicodeDecodeError` on a rules file that is not valid UTF-8, an `OSError` fro |
| F-5 | gate.acceptance | high | open | acceptance failed in VERIFY round 0: ---------------------------------------------------------------------- \| Ran 49 tests in 1.929s \| FAILED (failures=3) |
| F-6 | gate.acceptance | high | open | acceptance failed in VERIFY round 1: ---------------------------------------------------------------------- \| Ran 49 tests in 1.913s \| FAILED (failures=3) |
| F-7 | gate.acceptance | high | open | acceptance failed in VERIFY round 2: ---------------------------------------------------------------------- \| Ran 49 tests in 1.906s \| FAILED (failures=3) |

By mechanism: critic 4, gate.acceptance 3.
Mechanisms that found nothing: gate.test_first, path_check, reviewer.

## Blocked actions (path guard hook)

None.

## Deviations

- D-1 (T-4, requirement): Three acceptance tests in tests/acceptance/test_banksummary.py fail, and the code follows the spec in each case:
1. test_req_16_uncategorised expects 'uncategorised' to total 34.00 from rows -32.99 and -1. The sum is 33.99.
2. test_req_21_spending_counts_all_categories uses descriptions c1..c7 with rules.toml containing only Groceries and Housing. Per REQ-16 all seven rows are 'uncategorised' and form one category, but the test expects 5 top categories.
3. test_req_25_text_output expects '5' in stderr for a bad date. The bad row is on physical line 6 (header plus 4 data rows), so the correct message is 'skipped line 6: ...', which contains no '5'. → Test Author should fix the tests:
1. Expect 33.99.
2. Add rules c1..c7, or expect a single 'uncategorised' category.
3. Assert on 'line 6'.

Acceptance tests changed after they were written: 0.

## User attention

Stops: 1; questions: 7; active answer time: 0 s (eval mode: answers simulated, approvals automatic).

## Usage

| Run | Role | Model | Turns | Duration s | Output tokens |
| --- | --- | --- | --- | --- | --- |
| 1 | prompt-reader-questions | claude-opus-5-5 | 4 | 34 | 3183 |
| 2 | answerer | claude-sonnet-5-5 | 2 | 7 | 902 |
| 3 | prompt-reader-spec | claude-opus-5-5 | 2 | 82 | 9465 |
| 4 | architect | claude-opus-5-5 | 4 | 122 | 13410 |
| 5 | critic | claude-opus-5-5 | 8 | 100 | 9826 |
| 6 | architect-revise | claude-opus-5-5 | 3 | 78 | 10891 |
| 7 | test-author | claude-sonnet-5-5 | 7 | 69 | 12708 |
| 8 | implementer-T-1-a1 | claude-sonnet-5-5 | 4 | 16 | 2448 |
| 9 | implementer-T-2-a1 | claude-sonnet-5-5 | 6 | 20 | 3193 |
| 10 | implementer-T-3-a1 | claude-sonnet-5-5 | 3 | 19 | 3322 |
| 11 | implementer-T-4-a1 | claude-sonnet-5-5 | 7 | 33 | 4465 |
| 12 | implementer-improve-1 | claude-sonnet-5-5 | 5 | 14 | 1750 |
| 13 | implementer-improve-2 | claude-sonnet-5-5 | 2 | 7 | 754 |

Total: 13 agent runs, 10 min agent time, 76317 output tokens.

## Not verified

- Network is not isolated in v0.0; the agents could reach the internet.
- File permissions per role are not enforced in v0.0; path limits rely on the PreToolUse hook and the post-run diff check.
- Container configuration of the product (if any) was not built or run.

## How to run

See `.forge/plan.md` for the interface. Gate commands:

- unit: `python3 -c "import sys,unittest; r=unittest.main(module=None, argv=['u','discover','-s','tests/unit','-t','.','-p','test_*.py'], exit=False).result; sys.exit(0 if r.wasSuccessful() and r.testsRun>0 else 1)"`
- acceptance: `python3 -c "import sys,unittest; r=unittest.main(module=None, argv=['u','discover','-s','tests/acceptance','-t','.','-p','test_*.py'], exit=False).result; sys.exit(0 if r.wasSuccessful() and r.testsRun>0 else 1)"`
