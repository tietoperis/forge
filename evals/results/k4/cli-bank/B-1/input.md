# banksummary: spec

We are building **banksummary**, a Python 3.11+ command-line tool. It reads a CSV file of bank transactions (date, description, amount) and prints a summary for each month: total income, total spending, and the five largest expense categories. Categories come from keyword rules in a TOML file that the user edits. Expenses that match no rule go to `uncategorised`. Output is either human-readable text or JSON, as fixed by the attached interface contract. The project includes an automated test suite and an example `categories.toml`.

We are **not** building: netting of refunds against categories, categorisation of income, multi-currency handling, US `MM/DD/YYYY` dates, date guessing, persistent state, or any UI beyond the CLI.

We **assume**:
- Only the standard library is used at runtime.
- Zero amounts are counted as included rows but add nothing to any total.
- A CSV with no valid rows still produces an (empty) summary with exit 0.
- Thousands groups must have exactly three digits.
- Ties between categories are broken by name.
- Line numbers are physical file lines.
- Skipped rows and warnings in text mode go to stderr.

## Size profile
**S**: a single CLI component in a few files, with no UI and no persistent state. The interface contract already fixes the CLI and the JSON output.

## Invocation (contract)
`banksummary <csv-file> [--config <rules-file>] [--format text|json]` is an executable in the project root. Exit status: 0 = summary produced, 1 = no summary could be produced (message on stderr), 2 = invalid usage. Stdout holds only the summary.

## CSV input
- UTF-8, optionally with a BOM. Comma-delimited with standard quoting.
- The header must contain `date`, `description` and `amount`. Names match case-insensitively, ignoring surrounding spaces. Any column order is allowed, and extra columns are ignored.
- A missing required column means exit 1.
- Invalid rows go to `skipped_rows` with the 1-based physical line number (header = line 1) and a short reason.

## Dates
Accepted formats: `YYYY-MM-DD`, `DD.MM.YYYY` and `DD/MM/YYYY`. Each must be a real calendar date. Anything else, including US order and impossible dates, skips the row. The tool never guesses.

## Amounts
- The last `.` or `,` is the decimal separator if one or two digits follow it. Every other `.`, `,` or space is a thousands separator.
- A leading `-` means an expense.
- The currency symbols € $ £ next to the number are ignored.
- Arithmetic is exact (Decimal). Values are rounded to two decimals only for output.
- Positive amounts are income, including refunds. Negative amounts are spending.

## Categorisation
- Keyword matching is case-insensitive and whole-word. A keyword may contain several words.
- The first matching rule in file order wins. Expenses with no match go to `uncategorised`. Income is not categorised.

## Rules file
- Default: `./categories.toml`. If the default file is missing, the tool prints a warning (stderr and JSON `warnings`) and every expense is uncategorised.
- An explicit `--config` that is missing or invalid means exit 1. So does an existing default file that is invalid.
- An example `categories.toml` with typical rules ships in the project root.

## Output
- JSON exactly as in the contract. Months are in chronological order.
- `top_categories` lists at most 5 categories, largest first.
- Text layout is free but shows the same figures.

## Tests
An automated test suite covers parsing, categorisation, summarising, the CLI exit codes and the JSON output.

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
