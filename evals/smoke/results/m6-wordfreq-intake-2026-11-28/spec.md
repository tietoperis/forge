# Spec: wordfreq

We are building `wordfreq`, a small command-line tool that reads one UTF-8 text file, counts its words without regard to case, and prints the most frequent words with their counts. Output is plain text or JSON. We are not building stop-word filtering, stemming, stdin input, support for several files, or any configuration beyond `--top` and `--format`. We assume that a word is a run of Unicode letters, that ties are broken alphabetically by code point, and that invalid UTF-8 counts as an unreadable file.

## Size profile

**S**: a single command-line script with a few files, no UI, no network interface and no persistent state.

## Invocation (fixed by the interface contract)

```
wordfreq <file> [--top N] [--format text|json]
```

- An executable `wordfreq` sits in the project root. It is a `#!/usr/bin/env python3` script or a shell wrapper.
- Python 3.11 or newer, standard library only.
- `<file>`: path to a UTF-8 text file. Exactly one file per run.
- `--top N`: a positive integer, default 10.
- `--format`: `text` (default) or `json`.

## Words

- A word is a run of Unicode letters. Non-English letters such as ä, ö and é count as letters.
- Everything else separates words: digits, hyphens, punctuation, whitespace and symbols.
  - `2024` is not a word.
  - `well-known` is two words.
  - `abc123def` is two words, `abc` and `def`.
- An apostrophe belongs to a word only when it has a letter on both sides, so `don't` is one word. A leading or trailing apostrophe (`'hello'`, `dogs'`) is not part of the word.
- The typographic apostrophe `’` (U+2019) is treated as `'` and printed as `'`. So `don’t` and `don't` are the same word.
- Words are lower-cased with Python's `str.lower()`. No other changes are made: no stemming and no stop-word filtering.

## Counting and ordering

- `total` is the number of word occurrences in the file. `unique` is the number of different words.
- Words are ordered by count from high to low. Words with the same count are ordered alphabetically by the lower-cased word, using Python's default string (code point) order.
- Exactly min(N, unique) entries are shown. Words tied at the cut-off are dropped in alphabetical order. If N is larger than `unique`, all words are shown.

## Output

- **Text** (default): one line per word, with the word and its count in two aligned columns, most frequent first. For an empty or word-free file it prints a single line saying no words were found.
- **JSON** (fixed by the contract): one JSON object on stdout, for example `{ "total": 12, "unique": 7, "top": [ { "word": "the", "count": 3 } ] }`. `top` holds at most N entries, most frequent first, and the words are lower case.
- An empty or word-free file is not an error. It exits 0 with `total` 0, `unique` 0 and an empty `top` list.

## Errors

- All of the following exit with status 2, write a one-line message to stderr and write nothing to stdout:
  - a missing or unreadable file
  - a file that is not valid UTF-8
  - an invalid `--top` (not an integer, zero or negative)
  - an unknown `--format` value, a missing file argument or an unknown option
- A leading UTF-8 BOM is ignored.
- Success exits with status 0.

## Limits

- The whole file is read into memory. Files larger than available memory are out of scope.
