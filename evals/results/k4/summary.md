# K4: yhteenveto

Generoitu 2026-11-27T14:00:56.450Z komennolla `node evals/k4/summarize.mjs`. Mittari: piilotetun sarjan läpäisyaste (`totals.passRate`).

## Haaroittain ja speksikohtaisesti

| Speksi | Haara | Ajoja | Mediaani | Vaihteluväli | Rajapintavirheitä | Mediaani ilman rajapintavirheitä | Vaihteluväli ilman | C: avoimia löydöksiä / pysähtyi |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| cli-bank | A | 3 | 82.9 % | 82.9 %–82.9 % | 0 | 82.9 % | 82.9 %–82.9 % | – |
| cli-bank | B | 3 | 100.0 % | 88.6 %–100.0 % | 0 | 100.0 % | 88.6 %–100.0 % | – |
| cli-bank | C | 3 | 97.1 % | 88.6 %–100.0 % | 0 | 97.1 % | 88.6 %–100.0 % | 3 / 0 |
| library-api | A | 3 | 96.8 % | 93.5 %–96.8 % | 0 | 96.8 % | 93.5 %–96.8 % | – |
| library-api | B | 3 | 100.0 % | 100.0 %–100.0 % | 0 | 100.0 % | 100.0 %–100.0 % | – |
| library-api | C | 3 | 100.0 % | 100.0 %–100.0 % | 0 | 100.0 % | 100.0 %–100.0 % | 0 / 0 |
| task-flow | A | 3 | 84.6 % | 79.5 %–84.6 % | 0 | 84.6 % | 79.5 %–84.6 % | – |
| task-flow | B | 1 | 100.0 % | 100.0 %–100.0 % | 0 | 100.0 % | 100.0 %–100.0 % | – |
| task-flow | C | 3 | 100.0 % | 92.3 %–100.0 % | 0 | 100.0 % | 92.3 %–100.0 % | 0 / 0 |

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
| task-flow | B vs. A | +15.4 pp | 5.1 pp | kyllä |
| task-flow | C vs. B | +0.0 pp | 7.7 pp | ei |
| task-flow | C vs. A | +15.4 pp | 7.7 pp | kyllä |
