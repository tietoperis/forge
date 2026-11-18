# K4: kolmen haaran vertailu

Matriisi: 3 haaraa × 3 speksiä × 3 toistoa = 27 ajoa, ja jokainen ajo pisteytetään piilotetulla sarjalla heti ajon jälkeen. Määrittely: SPEC luku 14 ("Eval-ajot") ja luku 18 (K4).

| Haara | Mitä ajetaan | Syöte | Malli |
| --- | --- | --- | --- |
| A | tavallinen Claude Code (`claude -p`) | `prompt.md` + `---` + `interface.md` | `--model opus` |
| B | tavallinen Claude Code (`claude -p`) | saman toiston C-ajon `spec.md` + `---` + `interface.md` | `--model opus` |
| C | ohut versio (`thin/run.sh`, eval-tila) | `prompt.md`, liitteenä `interface.md`, vastaajalle `answers.md` stdinin kautta | roolien frontmatter (Opus: Prompt Reader, Architect, Critic, Reviewer; Sonnet: Test Author, Implementer) |

Jos A tai B lopettaa kysymykseen (viimeinen kappale päättyy kysymysmerkkiin), sessiota jatketaan **kerran** kiinteällä vastauksella "There is no one to answer; make your own decisions and complete the work." Jatko kirjataan `meta.json`:iin (`continuedWithNoAnswer`).

## Komennot

```bash
evals/k4/run.sh <A|B|C> <cli-bank|library-api|task-flow> <1|2|3>   # yksi ajo + pisteytys
evals/k4/run.sh C task-flow 1 --dry-run                           # näyttää syötteet ja komennot, ei mallikutsuja
evals/k4/run.sh A cli-bank 2 --retry                              # PAUSED_LIMIT, virhe tai keskeytys: arkistoi yritys ja aja alusta
evals/k4/run.sh A cli-bank 2 --score-only                         # pisteytys uudelleen (esim. Docker kaatui pisteytyksessä)
node evals/k4/status.mjs                                          # matriisin tila ja seuraavat ajettavat komennot
node evals/k4/summarize.mjs                                       # evals/results/k4/summary.md
node --test evals/k4/test/*.test.mjs                              # työkalujen testit tynkä-dockerilla, ei mallikutsuja
```

Ennen ajoja: Docker käynnissä, `docker build -t forge-eval-runner evals/runner` ja token tiedostossa `~/.forge/oauth_token`. `run.sh` kieltäytyy ajamasta, jos `prompts/`-, `thin/`-, `evals/specs/`-, `evals/k4/`-, `evals/hidden/`- tai `evals/runner/`-hakemistossa on commitoimattomia muutoksia. Näin jokainen tulos osoittaa tarkkaan commitiin.

## Järjestys ja osiin jakaminen

- **C ennen saman toiston B:tä.** B käyttää saman toiston C-ajon `spec.md`:tä, ja `run.sh` kieltäytyy ajamasta B:tä ennen kuin C on pisteytetty ja sen spec on tallessa.
- **A on riippumaton.** Sen voi ajaa samaan aikaan C:n kanssa. Ajoja on enintään kaksi kerrallaan, kuten K1:ssä. Saman speksin ja toiston A ja C ovat eri kansioissa, joten ne eivät törmää.
- Ehdotettu jako, jossa yksi osa on yksi istunto tai päivä:

| Osa | Ajot | Arvioitu kesto |
| --- | --- | --- |
| 1 | cli-bank: C-1 ‖ A-1, sitten B-1; C-2 ‖ A-2, B-2; C-3 ‖ A-3, B-3 | 1–1,5 h |
| 2 | library-api: sama kaava | 1–1,5 h |
| 3 | task-flow toistot 1–2: C ‖ A, sitten B | 2–3 h |
| 4 | task-flow toisto 3, uudelleenajot, yhteenveto, `evals/mechanisms.md`, päätös | 1–2 h + kirjoitus |

Ennen ensimmäistä oikeaa ajoa kannattaa ajaa yksi solu (esim. `A cli-bank 1`) ja katsoa sen `meta.json`. `node evals/k4/status.mjs` kertoo aina, missä mennään ja mitkä komennot voi ajaa seuraavaksi.

**Kesto ja käyttö (arvio):**

| Haara ja speksi | Kesto per ajo |
| --- | --- |
| C cli-bank, library-api | 10–20 min (K3: 10,5 min, noin 76 000 output-tokenia) |
| C task-flow (L-profiili) | 30–60 min |
| A ja B cli-bank, library-api | 2–5 min |
| A ja B task-flow | 10–30 min |

Koko matriisi vie noin 6–9 tuntia ja todennäköisesti satojatuhansia tai yli miljoona output-tokenia. Ohuen version agenttiajojen katto skaalautuu versiosta 0.0.1-thin alkaen suunnitelman tehtävien määrän mukaan: `min(60, 20 + 3 × tehtävät)` (`thin/flags.json`, `agentRuns`). cli-bankin osa 1 ajettiin vielä kiinteällä 30 ajon katolla (0.0.0-thin). Jos C osuu kattoon, ajo pysähtyy, ja tulos pisteytetään sellaisenaan.

## Keskeytykset

| Tulos (`meta.outcome`) | Merkitys | Toimenpide |
| --- | --- | --- |
| `done` | ajo valmis (C: tila `DONE`) | pisteytetty |
| `open_issues` | C valmis, mutta hyväksymistestit tai review jäivät auki IMPROVE-kierrosten jälkeen (tila `DONE_WITH_OPEN_ISSUES`, exit 1) | pisteytetty; validi tulos |
| `stopped` | C pysähtyi: tehtävän yritykset loppuivat (`AWAITING_USER`) tai vaihe epäonnistui, esim. agenttiajot loppuivat tai tuloste oli virheellinen (`STOPPED`) | pisteytetty sellaisenaan; validi tulos |
| `paused_limit` | käyttöraja (C: exit 3 ja `PAUSED_LIMIT`; A/B: rajavirhe), `run.sh` palauttaa exit 3 | odota rajan nollautumista ja aja `--retry` |
| `error` | infra- tai muu virhe | katso loki ja aja `--retry` |

`--score-only` säilyttää ajon oman commitin, ajan ja exit-koodin ja luokittelee C:n uudelleen sen `state.json`:sta. Jos pisteyttävä commit on eri kuin ajon commit, se kirjataan kenttään `scoredWith`.

`--retry` siirtää edellisen yrityksen työkansion nimellä `<solu>.aborted-<aika>` ja tulokset kansioon `evals/results/k4/aborted/`. Pisteytettyä solua ei ajeta uudelleen. Ohut versio ei osaa jatkaa keskeytyksestä (v0.3), joten toisto ajetaan aina alusta.

## Tulokset

`evals/results/k4/<speksi>/<haara>-<toisto>/`:

- `meta.json` sisältää:
  - haaran, speksin, toiston, tuloksen ja ajan
  - Forgen commitin (ja `dirty`-tiedon) sekä Claude Coden version
  - mallit: tarkat tunnisteet sekä C:lle roolien mallipolitiikan
  - promptien versiot ja mekanismiliput (C)
  - syötetiedostojen SHA-256:n, käytön sekä pisteet ja rajapintatarkistuksen
- `score.json` on piilotetun sarjan tulos (`evals/hidden/score.sh`).
- A ja B: `input.md` on täsmälleen se viesti, joka annettiin. Transkriptit ovat repon ulkopuolella (`~/forge-runs/k4/<speksi>/<solu>/log/`).
- C: `spec.md` (B:n syöte), `report.md`, `run.json`, `requirements.json`, `findings.json`, `state.json` ja `questions.json`. Agenttien transkriptit ovat työkansion `.forge/log/`-hakemistossa.

## Rajapintavirheet

`meta.interfaceCheck.verdict` on yksi seuraavista:

- **`interface_error`:** asennus epäonnistui tai yhtään testiä ei ajettu.
- **`suspect`:** vähintään 90 % testeistä kaatui, ja vähintään puolet kaatumisista on käynnistys- tai yhteysvirheitä.
- **`ok`:** muut tapaukset.

`suspect` tarkistetaan käsin `score.json`:n virheistä ja toteutuksesta. Päätös kirjataan `meta.json`:iin:

```json
"interfaceCheck": { "verdict": "suspect", "reason": "…", "manual": { "verdict": "interface_error", "note": "npm start käynnistää vain frontendin" } }
```

`summarize.mjs` raportoi kaksi lukua: kaikki ajot (rajapintavirheet omilla pisteillään, yleensä 0) ja vain toiminnalliset ajot. Lisäksi se kertoo, onko mediaanien ero suurempi kuin kummankin haaran oma vaihteluväli. Pienempi ero ei ole tulos.

## Ajojen jälkeen

1. `node evals/k4/summarize.mjs` → `evals/results/k4/summary.md`.
2. Kirjoita `evals/results/k4/README.md`: tulokset, rajapintavirheet erikseen, vaatimuskohtaiset erot (`score.json`: `perRequirement`) ja C:n Mikä löysi minkä -taulukot raporteista.
3. Kirjoita `evals/mechanisms.md` (SPEC luku 14): jokaisesta mekanismista virhelokin rivi, lippu ja eval-näyttö.
4. Kirjaa päätös SPEC luvun 18 säännöllä: jos C ei voita B:tä piilotetulla sarjalla yhdelläkään speksillä, Engineä ei rakenneta ennen prosessin korjausta.
5. Promptikorjaukset kirjataan, mutta ne tehdään omassa sessiossaan. Sessio, joka lukee `evals/hidden/`-sisältöä, ei muokkaa `prompts/`- tai `thin/`-hakemistoa.
