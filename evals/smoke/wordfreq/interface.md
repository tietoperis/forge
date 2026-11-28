# Interface contract: wordfreq

This contract fixes how the tool is invoked and how its machine-readable output looks, so that it can be checked automatically. It does not decide behaviour beyond that.

## Project layout

- The project root contains an executable file named `wordfreq` (a `#!/usr/bin/env python3` script or a shell wrapper).
- Python 3.11 or newer, standard library only.

## Invocation

```
wordfreq <file> [--top N] [--format text|json]
```

- `<file>`: path to a UTF-8 text file.
- `--top N`: how many words to show, a positive integer. Default 10.
- `--format`: `text` (default, layout is up to you) or `json`.

## JSON output (`--format json`)

A single JSON object on standard output:

```json
{ "total": 12, "unique": 7, "top": [ { "word": "the", "count": 3 }, { "word": "cat", "count": 2 } ] }
```

- `total`: number of words in the file. `unique`: number of different words.
- `top`: at most N entries, most frequent first. Words are lower case.

## Errors

- A missing or unreadable file, or an invalid `--top`, exits with status 2 and a one-line message on standard error. Nothing is written to standard output.
- Success exits with status 0.
