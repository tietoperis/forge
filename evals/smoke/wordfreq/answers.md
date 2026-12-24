# Intake answers (smoke run user simulator)

- A word is a run of letters. Apostrophes inside a word belong to it ("don't" is one word); digits and other characters separate words, so numbers are not words.
- Letters include non-English letters such as ä, ö and é.
- Words with the same count are listed in alphabetical order.
- An empty file (or one with no words) is not an error: total 0, unique 0 and an empty top list.
- If N is larger than the number of different words, show all of them.
- `--top 0` and negative numbers are invalid (status 2).
- No stop-word filtering, no stemming: every word counts as it is, only lower-cased.
