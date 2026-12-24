# Savuspeksit (SPEC luku 15)

Pienet speksit, joilla tarkistetaan versioiden välillä, että prosessi, Engine ja agentit toimivat tarkoitetulla tavalla. Ne eivät ole piilotettuja testisarjoja, joten niiden tulosten perusteella saa muokata promptteja ja prosessia (kirjataan `prompts/CHANGELOG.md`:hen).

Jokaisessa speksissä on:

- `prompt.md`: käyttäjän prompti.
- `interface.md`: kiinnitetty rajapinta, joka annetaan liitteenä.
- `answers.md`: käyttäjäsimulaattorin vastaukset. Ne annetaan vain stdinin kautta, eikä niitä kirjoiteta projektiin.
- `check.sh`: näkyvä tarkistus, joka kokeilee kiinnitettyä rajapintaa muutamalla kutsulla.

| Speksi | Kuvaus | Käytössä |
| --- | --- | --- |
| `wordfreq` | Sanafrekvenssi-CLI (Python), 3–6 vaatimusta, muutama aito epäselvyys intakea varten | v0.1 M6 (intake), M7 ja M8 (alusta loppuun) |

Ajo (M6, intake):

```bash
cp evals/smoke/wordfreq/prompt.md evals/smoke/wordfreq/interface.md <tyhjä kansio>/
cd <tyhjä kansio> && <forge>/bin/forge intake prompt.md --attach interface.md --answers-stdin --yes < <forge>/evals/smoke/wordfreq/answers.md
```

Tulokset tallennetaan `results/`-hakemistoon.

| Tulos | Virstanpylväs | Tila |
| --- | --- | --- |
| `results/m6-wordfreq-intake-2026-11-28/` | M6 (intake ja SPEC) | läpi: 22 vaatimusta, profiili S |
| `results/m6-wordfreq-intake-2026-11-28-run2/` | M6, promptit 0.1.1 | läpi: 12 vaatimusta (9 must), 11 oletusta, 8 kysymystä, kaikki `scope` |
| `results/m6-wordfreq-intake-2026-11-28-run3/` | M6, `prompt-reader` 0.1.2 | läpi: 3 kysymystä (kaikki vastattu `answers.md`:stä), 10 oletusta, 14 vaatimusta (8 must, ei yhtään oletuksesta) |
