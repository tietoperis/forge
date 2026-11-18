# K4: yhteenveto

Generoitu 2026-11-18T17:30:24.742Z komennolla `node evals/k4/summarize.mjs`. Mittari: piilotetun sarjan läpäisyaste (`totals.passRate`).

## Haaroittain ja speksikohtaisesti

| Speksi | Haara | Ajoja | Mediaani | Vaihteluväli | Rajapintavirheitä | Mediaani ilman rajapintavirheitä | Vaihteluväli ilman | C: avoimia löydöksiä / pysähtyi |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| cli-bank | A | 3 | 82.9 % | 82.9 %–82.9 % | 0 | 82.9 % | 82.9 %–82.9 % | – |
| cli-bank | B | 3 | 100.0 % | 88.6 %–100.0 % | 0 | 100.0 % | 88.6 %–100.0 % | – |
| cli-bank | C | 3 | 97.1 % | 88.6 %–100.0 % | 0 | 97.1 % | 88.6 %–100.0 % | 3 / 0 |
| library-api | A | 3 | 96.8 % | 93.5 %–96.8 % | 0 | 96.8 % | 93.5 %–96.8 % | – |
| library-api | B | 2 | 100.0 % | 100.0 %–100.0 % | 0 | 100.0 % | 100.0 %–100.0 % | – |
| library-api | C | 3 | 100.0 % | 100.0 %–100.0 % | 0 | 100.0 % | 100.0 %–100.0 % | 0 / 1 |
| task-flow | A | 0 | – | – | 0 | – | – | – |
| task-flow | B | 0 | – | – | 0 | – | – | – |
| task-flow | C | 0 | – | – | 0 | – | – | 0 / 0 |

## Erot

Ero on tulos vain, jos se on suurempi kuin kummankin haaran oma vaihteluväli (CLAUDE.md, eval-säännöt).

| Speksi | Vertailu | Mediaanien ero | Suurempi vaihteluväli | Tulos? |
| --- | --- | --- | --- | --- |
| cli-bank | B vs. A | +17.1 pp | 11.4 pp | kyllä |
| cli-bank | C vs. B | -2.9 pp | 11.4 pp | ei |
| cli-bank | C vs. A | +14.3 pp | 11.4 pp | kyllä |
| library-api | B vs. A | +3.2 pp | 3.2 pp | ei |
| library-api | C vs. B | +0.0 pp | 0.0 pp | ei |
| library-api | C vs. A | +3.2 pp | 3.2 pp | ei |
| task-flow | B vs. A | – | – | ei dataa |
| task-flow | C vs. B | – | – | ei dataa |
| task-flow | C vs. A | – | – | ei dataa |
