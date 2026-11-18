# banksummary: spec

We are building `banksummary`, a Python 3.11+ command-line tool. It reads a CSV file of bank transactions (`date`, `description`, `amount`), assigns each transaction to a category using keyword rules from a TOML file the user can edit, and prints one summary per month: total income, total spending and the five largest expense categories. Output is either human-readable text or JSON as fixed by the interface contract. The project ships with automated tests.

We are not building:
- netting refunds against categories
- support for US `MM/DD/YYYY` dates
- currency conversion or multi-currency handling
- budgets, charts, persistent storage or any UI beyond the CLI
- editing of the rules file by the tool

We assume:
- Zero amounts are valid transactions that add to neither income nor spending.
- An existing but invalid default `categories.toml` is a fatal error (exit 1).
- The CSV delimiter is a comma, or a semicolon when the header line contains `;`, because the user's bank uses decimal commas.
- Only the standard library is needed.

## Size profile
**M**: a single CLI with no UI or database, but with a fixed public interface (CLI, TOML format, JSON schema, exit codes) and several parts: CSV/date/amount parsing, rule matching, aggregation and two output formats.

## Invocation (binding contract)
- `banksummary <csv-file> [--config <rules-file>] [--format text|json]` is an executable in the project root.
- The default config is `categories.toml` in the current working directory.
- The default format is `text`.
- Exit codes:
  - 0: summary produced
  - 1: could not produce a summary; error goes to stderr
  - 2: invalid usage
- stdout contains only the summary. Errors and warnings go to stderr.

## Input CSV
- UTF-8 with an optional BOM.
- Header row with `date`, `description` and `amount`, matched case-insensitively and with whitespace trimmed. Columns can be in any order and extra columns are ignored.
- Line numbers are 1-based, and the header is line 1.
- Invalid rows are skipped and listed with a reason. They never abort the run.

## Dates
- Accepted formats: `YYYY-MM-DD`, `DD.MM.YYYY` and `DD/MM/YYYY`.
- Any other format, or a date that does not exist (e.g. `2024-02-30`, `13/25/2024`), skips the row.
- No guessing. Known limitation: a US date such as `03/04/2024` is valid as DD/MM and will be read as 3 April.

## Amounts
- The sign gives the direction: a leading `-` means an expense, otherwise the amount is income.
- `.` and `,` are both accepted as decimal separators. If the last `.` or `,` is followed by exactly 1–2 digits, it is the decimal separator. Every other `.`, `,` or space is a thousands separator.
- A currency symbol `€`, `$` or `£` next to the number is ignored.
- Arithmetic is exact decimal. Values are rounded to 2 decimals only for output.
- Invalid or empty amounts skip the row.

## Categorisation
- Keywords match case-insensitively as whole words. Multi-word keywords are allowed.
- If several rules match, the first matching rule in the file wins.
- A transaction with no match goes to `uncategorised`.
- Only expenses are ranked in the top categories.

## Config errors
- If `--config` is given and the file is missing or invalid: exit 1.
- If the default `categories.toml` is missing: warning, and every transaction is `uncategorised`.
- If the default `categories.toml` exists but is invalid: exit 1.

## Output
- JSON exactly per the contract.
- The text layout is free, but it shows the same figures as the JSON.
