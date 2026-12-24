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