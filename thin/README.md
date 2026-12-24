# Forge v0.0: ohut versio

Ohut versio testaa Forgen prosessin ilman Engineä. Roolit ovat Claude Code -agentteja (`prompts/roles/`), polkurajat ovat PreToolUse-hook ja ajon jälkeinen diff-tarkistus, portit ovat suunnitelman komentoja, ja vaiheiden järjestys on lyhyt deterministinen skripti (`run.mjs`).

## Käyttö

```bash
# interaktiivinen: kysymykset, specin vahvistus ja /approve tässä terminaalissa
thin/run.sh --prompt my-prompt.md --work ~/forge-runs/my-project

# eval-tila (haara C): vastaajasimulaattori ja automaattinen hyväksyntä
thin/run.sh --prompt evals/specs/cli-bank/prompt.md --attach evals/specs/cli-bank/interface.md \
  --answers evals/specs/cli-bank/answers.md --work ~/forge-runs/k3/cli-bank-1

# testit (ei mallikutsuja) ja tarkistukset
node --test thin/test/*.test.mjs
node thin/lint.mjs
```

Vaatii Dockerin, kuvan `forge-eval-runner` (`docker build -t forge-eval-runner evals/runner`) ja tokenin tiedostossa `~/.forge/oauth_token`. Ajo tapahtuu kontissa, johon on liitetty vain työkansio sekä `thin/` ja `prompts/` vain luku -tilassa. `answers.md` välitetään stdinin kautta, joten se ei ole kontin levyllä, ja agentit eivät näe sitä.

## Kulku

| Vaihe | Kuka | Mitä | Tuotos (`.forge/`) |
| --- | --- | --- | --- |
| INTAKE | Prompt Reader (ja vastaaja tai käyttäjä) | Kysymykset, enintään 7; vastaukset; spec ja vaatimukset | `intake/questions.json`, `spec.md`, `requirements.json` |
| PLAN | Architect, Critic | Suunnitelma, kritiikki tyhjällä kontekstilla, yksi päivitys, deterministinen tarkistus (jokainen must-vaatimus kuuluu johonkin tehtävään) | `plan.json`, `plan.md`, `conventions.md`, `critique.json` |
| APPROVE | käyttäjä | Yhden näytön yhteenveto, `/approve` | `approve.md` |
| TESTS | Test Author | Hyväksymistestit vain testihakemistoon; portti varmistaa, että ne epäonnistuvat ennen toteutusta | `tests.json` |
| BUILD | Implementer | Tehtävä kerrallaan saman session sisällä: checkpoint, ajo, diff-tarkistus ja portit; enintään 3 yritystä | git-checkpointit |
| VERIFY | engine | Kaikki portit, myös hyväksymistestit | `verify.json` |
| REVIEW / IMPROVE | Reviewer, Implementer, Test Author | VERIFY-virheen korjaa Implementer, testivirheväitteen Test Author; kiistan ratkaisee Reviewer. Reviewer ajetaan kerran: kun VERIFY on vihreä, kun on kiista tai viimeistään viimeisellä kierroksella. Critical/high korjataan ja VERIFY ajetaan uudelleen (enintään 2 kierrosta) | `review.json`, `findings.json`, `deviations.json` |
| DONE | engine | Loppuraportti ja Mikä löysi minkä -taulukko | `report.md` |

Tapahtumaloki ja agenttien transkriptit ovat hakemistossa `.forge/log/`, joka on gitin ulkopuolella.

## Testivirheväite (0.0.1-thin)

Implementer ei voi muokata hyväksymistestejä. Jos se pitää testiä vääränä vaatimuksiin nähden, se palauttaa poikkeaman lajilla `test` (testit ja väite). Väite kirjataan löydökseksi (`test_claim`), ja kun VERIFY on punainen, se käsitellään IMPROVE-kierroksella näin:

1. Test Author saa väitteen, porttitulosteen ja vaatimukset tyhjällä kontekstilla. Se antaa jokaisesta väitteestä tuomion: `test_fixed` (korjattu) tai `test_correct` (testi pätee).
2. Jos portit ovat Test Authorin jälkeen yhä punaisia eikä kiistaa ole, Implementer korjaa samalla kierroksella.
3. Kiistan (`test_correct`) ratkaisee Reviewer. Tuomio `test_wrong` menee Test Authorille sitovana, `code_wrong` Implementerille.
4. Jos hyväksymistestit menevät läpi, avoin väite merkitään tilaan `moot`. Ratkaisematon kiista jää avoimeksi high-löydökseksi, ja tila on `DONE_WITH_OPEN_ISSUES`.

Reviewer saa testihakemistojen diffin testien kirjoittamisen jälkeen, jotta testien heikentäminen näkyy. Reitti on `testFirst`-lipun alla ja ratkaisija `reviewer`-lipun alla.

## Mekanismiliput ja rajat

`flags.json`: `critic`, `testFirst`, `reviewer` ja `sessionContinuity` voi kytkeä pois ablaatiota varten. Turvarajat (hook, diff-tarkistus) eivät ole lippuja. Rajoja ovat:

- **Agenttiajojen enimmäismäärä** `agentRuns`: ennen APPROVEa `base` (20), sen jälkeen `min(ceiling, base + perTask × tehtävät)` eli `min(60, 20 + 3 × tehtävät)`. Katto kirjataan tapahtumaksi `budget.set` ja `run.json`:iin (`agentRunBudget`).
- **Yritykset** per tehtävä (3).
- **IMPROVE-kierrokset** (2).
- **`maxTurns`** roolikohtaisesti.

## v0.0:n rajaukset

- Ei SKELETON-vaihetta, ei virheluokitusta, ei eskalointiportaita, ei rajataukoa: rajavirhe ja loppuneet yritykset pysäyttävät ajon.
- Prompt Reader kirjoittaa myös vaatimukset, koska Spec Analyst -roolia ei ole v0.0:ssa.
- Vaatimukset tallennetaan JSONina (`requirements.json`) eikä YAMLina, koska v0.0:ssa ei ole riippuvuuksia.
- Tiedosto-oikeudet roolin mukaan ja verkkorajaus puuttuvat. Loppuraportti kertoo tämän.
- Ajoa ei voi jatkaa keskeytyksen jälkeen.
