We are building `banksummary`, a Python 3.11+ command-line tool. It reads a CSV file of bank transactions (date, description, amount) and prints a monthly summary for each calendar month: total income, total spending, and the five largest expense categories. Categories come from keyword rules in a TOML file that the user can edit. Transactions that match no rule go to `uncategorised`. Output is human-readable text (the default) or JSON as fixed by the interface contract. The project ships with tests and an example `categories.toml`.

We are not building: refund netting, currency conversion, US-format (MM/DD/YYYY) dates, interactive editing of rules, persistent storage, or any UI beyond the CLI.

We assume:
- only the Python standard library is used;
- zero-amount rows are skipped;
- the CSV delimiter is auto-detected as `,` or `;`, because decimal-comma bank exports are usually semicolon-separated;
- a default `categories.toml` that exists but is invalid is an error, the same as an invalid explicit `--config`.

## Size profile
M: one CLI with no UI or database, but with a public contract (arguments, JSON schema, exit codes) and several parts: CSV/amount/date parsing, TOML rules, categorisation and aggregation.

## Invocation (contract)
`banksummary <csv-file> [--config <rules-file>] [--format text|json]`
- There is an executable `banksummary` in the project root. Any third-party packages go in `requirements.txt` (none are expected).
- Exit codes: 0 = summary produced, 1 = no summary could be produced (error on stderr), 2 = invalid usage.
- stdout holds only the summary. Errors and warnings go to stderr.

## Input CSV
- The header row names `date`, `description` and `amount`. Extra columns are ignored.
- Line 1 is the header. Line numbers are 1-based.
- Invalid rows are skipped, each with a line number and a reason. They never abort the run.

## Dates
- Accepted formats: `YYYY-MM-DD`, `DD.MM.YYYY`, `DD/MM/YYYY`.
- Dates that do not exist on the calendar are invalid (e.g. `2024-02-30`), as are US-style dates (e.g. `13/25/2024`) and missing or empty dates. The tool never guesses.

## Amounts
- Positive amounts are income. Negative amounts (leading `-`) are spending.
- Separator rule: if the last `.` or `,` is followed by exactly one or two digits, it is the decimal separator. Every other `.`, `,` or space is a thousands separator.
- A currency symbol (`€`, `$`, `£`) next to the number is ignored.
- Arithmetic is exact decimal. Values are rounded to two decimals only for output.
- Missing, empty or unparseable amounts make the row invalid.

## Rules and categorisation
- Rules use the TOML format `[[rules]] category = "..." keywords = [...]`.
- Matching is case-insensitive and whole-word. A keyword may contain several words. If several rules match, the first rule in the file wins. No match means `uncategorised`.
- Default config: `categories.toml` in the current working directory. If it is missing, the tool prints a warning, treats every transaction as uncategorised and exits 0.
- An explicit `--config` that is missing or invalid gives exit 1.

## Summary
- Months are listed in chronological order.
- `top_categories` lists at most five expense categories, by amount, largest first. Ties are ordered alphabetically by category name. `uncategorised` competes like any other category.
- Refunds count as income. Nothing is netted.

---

# Interface contract: banksummary

This contract fixes only how the tool is invoked and how its machine-readable output looks, so that it can be tested automatically. It does not decide behaviour beyond that.

## Project layout and installation

- The project root contains an executable file named `banksummary` (with a `#!/usr/bin/env python3` shebang or a shell wrapper) that runs the tool.
- Python 3.11 or newer.
- If the tool needs third-party packages, list them in `requirements.txt` in the project root. They are installed with `pip install -r requirements.txt` into a virtual environment before the tool is run.

## Invocation

```
banksummary <csv-file> [--config <rules-file>] [--format text|json]
```

- `<csv-file>`: path to the transactions file. The file has a header row naming the columns `date`, `description` and `amount`.
- `--config <rules-file>`: path to the category rules file. If omitted, the tool uses `categories.toml` in the current working directory.
- `--format`: `text` (default, human-readable, layout is up to you) or `json` (see below).

## Rules file format (TOML)

```toml
[[rules]]
category = "Groceries"
keywords = ["tesco", "lidl", "whole foods"]

[[rules]]
category = "Housing"
keywords = ["rent", "mortgage"]
```

## JSON output (`--format json`)

Written to standard output as a single JSON object:

```json
{
  "months": [
    {
      "month": "2024-01",
      "income": "3000.00",
      "spending": "1287.19",
      "top_categories": [
        {"category": "Housing", "amount": "1200.00"},
        {"category": "Groceries", "amount": "54.20"},
        {"category": "uncategorised", "amount": "32.99"}
      ]
    }
  ],
  "skipped_rows": [
    {"line": 7, "reason": "unrecognised date '2024-13-01'"}
  ],
  "warnings": []
}
```

- `month`: `YYYY-MM`.
- `income`, `spending` and `amount`: decimal strings with exactly two decimals. `spending` and category amounts are positive numbers (the size of the expense).
- `top_categories`: the largest expense categories of that month, largest first, at most five.
- `skipped_rows`: input rows that were not included in the summary, with the 1-based line number in the file (the header is line 1) and a short reason. Empty list if none.
- `warnings`: free-text warnings. Empty list if none.

## Exit status and errors

- `0`: a summary was produced.
- `1`: the tool could not produce a summary (for example the CSV file cannot be read). An error message goes to standard error.
- `2`: invalid command-line usage.

Error and warning messages go to standard error; standard output contains only the summary.
