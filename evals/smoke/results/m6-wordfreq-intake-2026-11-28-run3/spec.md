We are building `wordfreq`, a small command-line tool that reads a UTF-8 text file and prints its most common words, each with how many times it appears, as text or as JSON. We are not building stop-word filtering, stemming, multi-file input, reading from stdin, or any UI or persistent state. We assume Unicode letters count as letters, ties are sorted by plain code-point order, and an empty file is a valid input with no words in it (see the assumptions list).

## Size profile

**S**: it is a single command-line script using only the standard library, with no UI, no network interface and no persistent state.

## Project layout (fixed by the interface contract)

- The project root contains an executable file named `wordfreq`: either a `#!/usr/bin/env python3` script or a shell wrapper.
- It needs Python 3.11 or newer and uses only the standard library.

## Invocation (fixed by the interface contract)

```
wordfreq <file> [--top N] [--format text|json]
```

- `<file>`: path to a UTF-8 text file.
- `--top N`: how many words to show. It must be a positive integer and defaults to 10. If N is larger than the number of different words, all words are shown.
- `--format`: `text` (the default) or `json`.

## What counts as a word

- A word is a run of letters. Letters include non-English ones such as ä, ö and é.
- An apostrophe inside a word belongs to the word, so "don't" is one word.
- Digits and every other character separate words. Numbers such as "2024" are not words, and "well-known" counts as the two words "well" and "known".
- Counting ignores upper and lower case. Words are counted and shown in lower case.
- Every word is counted as it is, with no stop-word filtering and no stemming.

## Ordering

- Words are sorted by count, highest first. Words with the same count are sorted alphabetically.
- `--top N` takes the first N entries in this order, so the alphabetical tie-break also decides which tied words make the cut-off.

## Output

- **Text** (the default): the layout is up to the implementer and follows the same order as the JSON output.
- **JSON** (`--format json`): a single JSON object on standard output, for example `{ "total": 12, "unique": 7, "top": [ { "word": "the", "count": 3 }, ... ] }`.
  - `total` is the number of words in the file.
  - `unique` is the number of different words.
  - `top` holds at most N entries, most frequent first, with each word in lower case.

## Errors (fixed by the interface contract)

- A missing or unreadable file, or an invalid `--top`, exits with status 2 and prints a one-line message on standard error. Nothing is written to standard output.
- A successful run exits with status 0.
