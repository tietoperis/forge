# wordfreq: spec

We are building `wordfreq`, a small command-line tool. It reads one UTF-8 text file, counts its words without regard to case, and prints the most frequent words with their counts. Output is plain text by default, or JSON for use in scripts.

We are not building stop-word filtering, stemming, standard-input support, support for several files, or any persistent state.

We assume that invalid UTF-8 counts as an unreadable file, that text output has one `<count> <word>` line per word, that all usage errors exit with status 2, and that apostrophes are handled as described under Words. The full list is in the assumptions.

## Size profile

**S**: a single standard-library Python script with a few files, no UI and no persistent state.

## Project layout (fixed by the interface contract)

- The project root contains an executable `wordfreq`: a `#!/usr/bin/env python3` script or a shell wrapper.
- Python 3.11 or newer, standard library only.

## Invocation (fixed by the interface contract)

```
wordfreq <file> [--top N] [--format text|json]
```

- `<file>`: path to a UTF-8 text file.
- `--top N`: a positive integer; the default is 10.
- `--format`: `text` (the default) or `json`.

## Words

- A word is a run of letters. Any Unicode letter counts, so ä, ö and é are letters and "café" is one word.
- An apostrophe inside a word belongs to it: "don't" is one word.
- Hyphens, digits, whitespace and all other characters separate words. "well-known" is two words, and "42" is not a word.
- Words are lower-cased before counting. There is no stop-word filtering and no stemming.

## Ranking

- Words are sorted by count from high to low. Words with the same count are listed alphabetically.
- At most N words are shown. If N is larger than the number of different words, all of them are shown.

## Output

- JSON (fixed by the contract): one object `{"total": <words in file>, "unique": <different words>, "top": [{"word": "...", "count": n}, ...]}`. `top` is most frequent first, and its words are lower case.
- Text: the layout is our choice (see assumptions).
- An empty file, or a file with no words, is not an error. It gives total 0, unique 0 and an empty top list.

## Errors

- A missing or unreadable file, or an invalid `--top`, exits with status 2 and a one-line message on standard error. Nothing is written to standard output. This is fixed by the contract.
- Success exits with status 0.
