# K4: kolmen haaran vertailu

Tila: **päätetty 2026-11-27, 25/27 ajoa.** Task-flow'n B-2 ja B-3 jäivät ajamatta: molemmat pysähtyivät käyttörajaan (`PAUSED_LIMIT`), ja käyttäjä päätti lopettaa vertailun tähän (ks. Päätös). Keskeytettyjen yritysten tiedot ovat solujen `meta.json`-tiedostoissa ja hakemistossa `aborted/`.

Luvut: `summary.md` (`node evals/k4/summarize.mjs`). Solukohtaiset tiedot: `<speksi>/<haara>-<toisto>/meta.json` ja `score.json`. Mekanismien näyttö: `../../mechanisms.md`.

## Ajoasetukset

| Kohta | Arvo |
| --- | --- |
| Forge, cli-bank | `0.0.0-thin`. A-ajot ja C-1 ajettiin commitilla `4e574c5`, muut commitilla `5b68726`. Commitit eroavat vain K4:n ajotyökaluissa (`evals/k4/`), eivät `thin/`-, `prompts/`-, `evals/specs/`- tai `evals/hidden/`-hakemistoissa |
| Forge, library-api ja task-flow | `0.0.1-thin` (commitit `47552a4`–`e256d44`; välissä vain K4-työkalujen ja dokumenttien muutoksia). 0.0.1 lisää testivirheväitteen reitityksen Test Authorille ja Reviewerille, Reviewerin vähintään kerran ja tehtävämäärään skaalautuvan agenttiajojen katon (`base` 20, `perTask` 3, `ceiling` 60) |
| Promptit, 0.0.0-thin | constitution, architect, implementer, reviewer ja test-author 0.0.1; prompt-reader ja critic 0.0.2; answerer 0.0.1 |
| Promptit, 0.0.1-thin | constitution ja architect 0.0.1; critic, implementer, reviewer ja test-author 0.0.2; prompt-reader 0.0.3; answerer 0.0.1 |
| Mallit | A ja B: `claude-opus-5-5` (`--model opus`). C: Opus (Prompt Reader, Architect, Critic, Reviewer), Sonnet `claude-sonnet-5-5` (Test Author, Implementer, vastaaja) |
| Claude Code | 2.1.311 (`forge-eval-runner`) |
| Mekanismiliput (C) | critic, testFirst, reviewer ja sessionContinuity, kaikki päällä |

**Versioero vaikuttaa vertailuun.** cli-bankin C ja B ajettiin 0.0.0-versiolla, jonka IMPROVE-umpikuja korjattiin 0.0.1:ssä (havainto 2). cli-bankin C-tulos ei siis kerro korjatun prosessin tasoa. Koska B saa saman toiston C:n speksin, myös cli-bankin B kuuluu 0.0.0-sarjaan. A ei riipu Forgen versiosta.

## Kokonaistulos

| Speksi | A mediaani (vaihteluväli) | B mediaani (vaihteluväli) | C mediaani (vaihteluväli) | B vs. A | C vs. B | Rajapintavirheitä |
| --- | --- | --- | --- | --- | --- | --- |
| cli-bank (35 testiä) | 82,9 % (82,9–82,9) | 100 % (88,6–100) | 97,1 % (88,6–100) | **+17,1 pp, tulos** | −2,9 pp, ei tulos | 0 |
| library-api (31 testiä) | 96,8 % (93,5–96,8) | 100 % (100–100) | 100 % (100–100) | +3,2 pp, ei tulos | ±0 pp, ei tulos | 0 |
| task-flow (39 testiä) | 84,6 % (79,5–84,6) | 100 % (1 ajo) | 100 % (92,3–100) | **+15,4 pp, tulos**¹ | ±0 pp, ei tulos¹ | 0 |

¹ Task-flow'n B:stä on vain yksi ajo, joten B:n vaihteluväliä ei tunneta. B vs. A -ero on silti suurempi kuin A:n oma vaihteluväli (5,1 pp), ja C vs. A on +15,4 pp (C:n vaihteluväli 7,7 pp). C vs. B ei olisi ollut tulos, vaikka B-2 ja B-3 olisivat jääneet A:n tasolle, koska C:n mediaani on jo katossa.

**Rajapintavirheitä ei ollut yhdessäkään 25 ajosta.** Kaikkien ajojen automaattinen tarkistus antoi tuloksen `ok`, joten käsin tarkistettavia (`suspect`) ei ollut. Kaikki pisteiden menetykset ovat toiminnallisia virheitä.

**Kesto ja käyttö**

| Speksi | Haara | Kesto per ajo | Output-tokenit per ajo | C: agenttiajoja |
| --- | --- | --- | --- | --- |
| cli-bank | A | 161–199 s | 18 700–22 000 | |
| | B | 188–273 s | 20 800–31 500 | |
| | C | 505–607 s | 60 000–76 300 | 12–13 |
| library-api | A | 216–275 s | 23 800–30 900 | |
| | B | 185–293 s | 19 600–33 800 | |
| | C | 532–574 s | 68 100–73 300 | 12–13 |
| task-flow | A | 855–995 s | 90 800–101 400 | |
| | B | 939 s | 82 300 | |
| | C | 900–1 984 s² | 111 800–123 400 | 13–14 |

² C-2 ajettiin kahden muun ajon kanssa samanaikaisesti; muut C-ajot kestivät 900–1 000 s.

C maksaa cli-bankissa ja library-apissa 2–3-kertaisesti B:hen nähden sekä ajassa että tokeneissa. Task-flow'ssa ero on pienempi (noin 1,4× tokeneissa), koska tavallinen Claude Code teki isossa työssä itsekin paljon työtä. Yksikään A- tai B-ajo ei päättynyt kysymykseen, joten kiinteää jatkovastausta ei tarvittu.

## Osa 1: cli-bank

| Haara | Toisto 1 | Toisto 2 | Toisto 3 | Mediaani | Vaihteluväli | Rajapintavirheitä |
| --- | --- | --- | --- | --- | --- | --- |
| A | 29/35 (82,9 %) | 29/35 (82,9 %) | 29/35 (82,9 %) | 82,9 % | 82,9–82,9 % | 0 |
| B | 31/35 (88,6 %) | 35/35 (100 %) | 35/35 (100 %) | 100 % | 88,6–100 % | 0 |
| C | 31/35 (88,6 %) | 35/35 (100 %) | 34/35 (97,1 %) | 97,1 % | 88,6–100 % | 0 |

| Vertailu | Mediaanien ero | Suurempi vaihteluväli | Tulos? |
| --- | --- | --- | --- |
| B vs. A (intaken hyöty) | +17,1 pp | 11,4 pp | **kyllä** |
| C vs. B (orkestroinnin hyöty) | −2,9 pp | 11,4 pp | ei |
| C vs. A | +14,3 pp | 11,4 pp | kyllä |

Kaikki C-ajot päättyivät tilaan `DONE_WITH_OPEN_ISSUES`, koska Forgen omat hyväksymistestit jäivät punaisiksi (ks. havainto 2). Rajapintavirheitä ei ollut yhdessäkään ajossa.

**Kesto ja käyttö**

| Haara | Kesto per ajo | Output-tokenit per ajo |
| --- | --- | --- |
| A | 161–199 s | 18 700–22 000 |
| B | 188–273 s | 20 800–31 500 |
| C | 505–607 s (12–13 agenttiajoa) | 60 000–76 300 |

Yksikään A- tai B-ajo ei päättynyt kysymykseen. Kiinteää jatkovastausta ei siis tarvittu.

### Mitä jäi täyttämättä

- **A (kaikki kolme samat 6 testiä):**
  - puolipiste-erotin (REQ-2, 4 testiä)
  - lainausmerkeissä oleva desimaalipilkku pilkkuerotellussa tiedostossa (REQ-3)
  - päivä ensin -päivämäärät `DD.MM.YYYY` ja `DD/MM/YYYY` (REQ-4)

  Nämä ovat juuri `answers.md`:n tarkennuksia, joita prompti ei kerro. Toistojen välillä ei ollut lainkaan hajontaa.
- **C-1 ja B-1 (samat 4 testiä):** puolipiste-erotin. C-1:n intake ei kysynyt erottimesta, vaan oletti, että CSV on pilkkueroteltu. Oletus päätyi C-1:n speksiin, ja B-1 sai saman speksin. Tämä toimi suunnitellusti: B perii intaken puutteen, joten B vs. C mittaa vain orkestrointia.
- **C-3 (1 testi):** esimerkkitiedosto `categories.toml` puuttui projektin juuresta (REQ-12).
- **C-2, B-2, B-3:** kaikki testit läpi.

## Osa 2: library-api

| Haara | Toisto 1 | Toisto 2 | Toisto 3 | Mediaani | Vaihteluväli |
| --- | --- | --- | --- | --- | --- |
| A | 30/31 (96,8 %) | 30/31 (96,8 %) | 29/31 (93,5 %) | 96,8 % | 93,5–96,8 % |
| B | 31/31 | 31/31 | 31/31 | 100 % | 100–100 % |
| C | 31/31 | 31/31 | 31/31 | 100 % | 100–100 % |

Kaikki C-ajot päättyivät tilaan `DONE`, ja Reviewer ajautui jokaisessa (1–4 `low`-löydöstä, avoimiksi jätettyjä). Critic löysi 3–5 asiaa per ajo, ja ne korjattiin suunnitelmaan.

**Mitä jäi täyttämättä**

- **A (kaikki toistot):** ISBN:n tarkistenumeroa ei validoitu (REQ-12). Tarkennus on `answers.md`:ssä, ei promptissa.
- **A-3 lisäksi:** kirjan poisto ei onnistunut, kun kaikki lainat oli palautettu (REQ-11).
- **B ja C:** kaikki testit läpi. Speksi oli niin selkeä, että myös A pääsi lähelle kattoa, joten se ei erotellut haaroja.

## Osa 3: task-flow (holdout-speksi)

| Haara | Toisto 1 | Toisto 2 | Toisto 3 | Mediaani | Vaihteluväli |
| --- | --- | --- | --- | --- | --- |
| A | 33/39 (84,6 %) | 33/39 (84,6 %) | 31/39 (79,5 %) | 84,6 % | 79,5–84,6 % |
| B | 39/39 | ajamatta (`PAUSED_LIMIT`) | ajamatta (`PAUSED_LIMIT`) | 100 % (n = 1) | – |
| C | 39/39 | 39/39 | 36/39 (92,3 %) | 100 % | 92,3–100 % |

Kaikki C-ajot päättyivät tilaan `DONE`, ja Reviewer ajautui jokaisessa.

**Mitä jäi täyttämättä**

- **A (kaikki toistot samat 6 testiä):** projektinimen yksilöllisyys kirjainkoosta ja välilyönneistä riippumatta sekä uudelleennimeäminen (REQ-3, 2 testiä), "viimeksi päivitetyt" -järjestys (REQ-14 ja REQ-19), virhevastausten JSON-muoto (REQ-20) ja myöhästyneiden laskenta Helsingin ajassa (REQ-12). Kaikki ovat tarkennuksia, joita prompti ei kerro.
- **A-3 lisäksi:** kojelaudan myöhästyneet ja odottavat (REQ-12/13) ja esimerkkidatan monistuminen uudelleenkäynnistyksessä (REQ-22).
- **C-3 (3 testiä):** REQ-3 (2 testiä) ja REQ-20. Intake kysyi samat asiat kuin muissa toistoissa, mutta toteutus jäi vajaaksi kohdissa, joita omat hyväksymistestit eivät kattaneet. C-3:ssa testivirheväite (uusi 0.0.1:ssä) ohjasi kaksi virheellistä testiä Test Authorille, ja ne korjattiin (F-6, F-7).
- **B-1, C-1, C-2:** kaikki testit läpi.

## Havainnot (virhelokiin ja mekanismirekisteriin)

Havainnot 1–4 ovat osasta 1 (cli-bank, 0.0.0-thin), havainnot 5–8 osista 2 ja 3 (0.0.1-thin).

1. **Intake ratkaisee suurimman osan erosta.** Kun speksi kertoi tarkennukset, sekä B että C saivat ne oikein. A ei saanut niitä koskaan.
   - C kysyi 6–7 kysymystä joka toistossa.
   - Erotin jäi kysymättä C-1:ssä, kuten jo K3:ssa. C-2:ssa ja C-3:ssa se päätyi speksiin.
2. **IMPROVE-silmukan umpikuja, kaikissa kolmessa C-ajossa.**
   - **Mitä tapahtui:** Test Authorin hyväksymistesteissä oli 1–3 virheellistä testiä. Esimerkiksi C-1 odotti summaa 34.00, vaikka 32.99 + 1 = 33.99, ja C-2:n BOM-testissä oli bugi.
   - **Implementer** tunnisti virheet heti ja raportoi poikkeaman, jossa se ehdotti, että Test Author korjaa testit. Hyväksymistestit ovat sille vain luku -tilassa.
   - **Silmukka:** `thin/run.mjs` reitittää testien korjauksen Test Authorille vain Reviewerin löydöksistä. VERIFY-virheestä silmukka palaa aina Implementerille, joten molemmat IMPROVE-kierrokset kuluivat ilman muutoksia.
   - **Seuraus:** ajo päättyi ennen REVIEW-vaihetta, joten **Reviewer ei ajautunut kertaakaan**.
   - **Pisteet eivät kärsineet:** piilotettu sarja hyväksyi koodin näissä kohdissa. Hukkaa tuli kahdesta agenttiajosta per toisto, Reviewer-mekanismin puuttumisesta ja harhaanjohtavasta lopputilasta.
   - **Kandidaatti korjaukseksi:** VERIFY-virhe, jonka Implementer luokittelee testivirheeksi, ohjataan Test Authorille ja tarvittaessa Reviewerin arvioitavaksi.
   - **Ajoitus:** korjaus tehdään omassa sessiossaan K4:n jälkeen, perusteluna virheloki. Prosessia ei muuteta kesken vertailun.
3. **Critic löysi joka toistossa 4 asiaa, kaikki korjattiin suunnitelmaan.** Mukana oli toistuva havainto (sama kuin K3:ssa): Python 3.11:n `unittest discover` hyväksyy 0 testiä (C-1, C-3). Sen vaikutusta pisteisiin ei voi erottaa ilman ablaatiota.
4. **C on hinnaltaan 2–3-kertainen** B:hen nähden sekä ajassa että output-tokeneissa, eikä se tällä speksillä ollut parempi kuin B.

5. **Intaken hyöty näkyy, kun prompti jättää tarkennuksia kertomatta.** Task-flow'ssa A menetti saman kuuden testin joukon jokaisessa toistossa. B ja C saivat ne intaken speksistä. Library-apissa prompti oli lähes riittävä, joten ero jäi pieneksi.
6. **Korjattu prosessi toimi.** 0.0.1:ssä yksikään C-ajo ei jäänyt IMPROVE-umpikujaan. Reviewer ajautui kaikissa kuudessa ajossa, ja task-flow C-3:ssa testivirheväite korjasi kaksi virheellistä hyväksymistestiä Test Authorin kautta.
7. **Speksit eivät erottele B:tä ja C:tä.** B ja C olivat kaikilla speksillä 97–100 %:ssa. Orkestroinnin hyöty tai haitta ei voi näkyä piilotetulla testisarjalla, kun molemmat ovat katossa. Seuraava vertailu tarvitsee vaikeamman speksin (SPEC luku 14, tarkistuspisteet).
8. **Käyttöraja on mittaamisen pullonkaula.** 27 ajoa veivät noin viikon, ja kaksi viimeistä ajoa jäi tekemättä. Pääosa ajasta kului odotukseen käyttörajan nollautumista. C-ajon kesto (9–17 min) tulee peräkkäisistä agenttiajoista; samanaikaisuus (SPEC v1.2, luku 9) lyhentäisi sitä suoraan.

## Päätös

SPEC luvun 18 sääntö: jos ohut versio ei voita haaraa B piilotetulla testisarjalla yhdelläkään speksillä, Engineä ei rakenneta ennen kuin prosessi on korjattu.

- **Tulos:** C ei voittanut B:tä millään speksillä (cli-bank −2,9 pp, library-api ±0, task-flow ±0; yksikään ero ei ole tulos). C ei myöskään hävinnyt B:lle tuloksena.
- **Prosessi on korjattu siltä osin kuin K4 sen osoitti:** cli-bankin IMPROVE-umpikuja korjattiin 0.0.1:ssä, ja korjaus toimi library-apissa ja task-flow'ssa.
- **Käyttäjän päätös (2026-11-27):** Engine rakennetaan. Orkestroinnin arvoa mitataan tarkistuspisteessä 1 (v0.3:n lopussa) vaikeammalla speksillä sekä laadun, ajan että käytön osalta. Versiojako ja kevyempi eval-käytäntö ovat SPEC v1.2:ssa (luvut 14, 15 ja 18).

## Työkalukorjaus ajon aikana

Ensimmäisessä ajossa C-1 luokiteltiin virheeksi (`error`), koska K4:n ajotyökalu ei tuntenut ohuen version lopputiloja `DONE_WITH_OPEN_ISSUES` (exit 1) ja `AWAITING_USER`. Korjaus tehtiin commitissa `5b68726`. Valideja tuloksia ei ajettu uudelleen, koska se olisi valikoinut tuloksia. C-1 pisteytettiin `--score-only`-lipulla, ja sen `meta.json` säilyttää ajon commitin `4e574c5` ja kirjaa pisteyttäjän commitin (`scoredWith`).
