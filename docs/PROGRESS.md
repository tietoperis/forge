# Forge: edistyminen

## Tila

- **Versio:** v0.0 (havainnot ja ohut versio, ei Engineä)
- **Valmiit virstanpylväät:** K1, K2, K3
- **Seuraava:** K4 (kolmen haaran vertailu: 3 haaraa × 2 speksiä × 3 toistoa, mekanismirekisteri `evals/mechanisms.md`, päätös jatkosta). CLAUDE.md:n "Nykyinen virstanpylväs" on päivitettävä K4:ksi, ja ajomäärä hyväksytettävä käyttäjällä ennen aloitusta. K4:n jälkeen v0.0 on valmis, ja käyttäjä päättää, rakennetaanko Engine (v0.1).

## K3: ohut versio (valmis 2026-11-17)

**DoD:** "Ohut versio vie CLI-speksin alusta loppuun ilman käsin tehtyjä korjauksia" → **täyttyi.**

| DoD-kohta | Näyttö |
| --- | --- |
| CLI-speksi alusta loppuun | `thin/run.sh --prompt evals/specs/cli-bank/prompt.md --attach evals/specs/cli-bank/interface.md --answers evals/specs/cli-bank/answers.md --work ~/forge-runs/k3/cli-bank-1` → `run.finished ok=true`, exit 0, tila DONE. Kaikki vaiheet INTAKE → PLAN → APPROVE → TESTS → BUILD (4 tehtävää, kukin 1 yrityksellä) → VERIFY → IMPROVE → VERIFY → REVIEW → DONE |
| Ilman käsin tehtyjä korjauksia | Työkansioon ei koskettu ajon aikana. Ainoa korjaus (pyöristys) tuli Forgen omasta IMPROVE-kierroksesta |
| Tulos | Piilotettu sarja 34/35 (97,1 %), Forgen hyväksymistestit 61/61. Ks. `evals/results/k3/README.md` |
| Ohuen version testit | `node --test thin/test/*.test.mjs` → 13/13 isännällä ja kontissa: 9 yksikkötestiä (glob, policy, hook, diff-tarkistus, skeemat, portit, roolit) ja 4 skenaariota käsikirjoitetulla claude-tyngällä (onnistunut polku polkurikkomuksineen ja IMPROVE-kierroksineen, test-first, loppuneet yritykset, invalid_output) |

**Tuotokset**

- `prompts/`: `constitution.md` (22 riviä) ja kuusi roolia SPEC luvun 16 muodossa (frontmatter: name, description, tools, model, version) sekä `CHANGELOG.md`. v0.1 käyttää näitä sellaisinaan.
- `thin/`: `run.mjs` (vaiheiden järjestys), `lib/` (agenttiajo, roolit, policy, glob, git, diff-tarkistus, portit, skeemavalidointi, raportti), `hooks/path-guard.mjs`, `schemas/` (8 tulosskeemaa), `agents/answerer.md` (eval-vastaaja, ei Forgen rooli), `flags.json`, `run.sh`, `test/` ja `README.md`.

**K3:n havainnot (K4:ää ja v0.1:tä varten)**

- **Critic ansaitsi paikkansa tässä ajossa:** F-3 olisi pysäyttänyt ajon tehtävään T-1 (build-portti vaati T-4:n tiedostoja), ja F-2 olisi päästänyt läpi portit, jotka eivät aja yhtään testiä. Critic luokitteli F-3:n alhaiseksi, vaikka sen vaikutus oli pysäyttävä.
- **Poikkeama toimi ilman v0.3:n poikkeamaprosessia:** Implementer huomasi T-4:ssä T-1:n bugin, ei korjannut sitä polkujensa ulkopuolelta vaan raportoi poikkeaman (D-1), ja IMPROVE korjasi sen.
- **`rm -rf` -esto on liian laaja:** se esti kaksi harmitonta siivousta `/tmp`-hakemistossa. Kandidaatti v0.1:lle: rajaa esto projektikansioon tai salli `/tmp`.
- **Epäselvyys `answers.md`:ssä:** sääntö "pilkkua tai pistettä seuraa 3 numeroa → tuhaterotin" tekee luvusta `0.005` luvun 5. Test Author odotti desimaalia, ja Implementer lisäsi erikoistapauksen. Reviewer huomasi ristiriidan (F-6). Piilotettu sarja ei testaa tapausta. **Ratkaistu 2026-11-17 käyttäjän päätöksellä:** `answers.md`:hen ja `spec.md`:n REQ-3:een lisättiin "summoissa on enintään kaksi desimaalia, eikä sääntöön tehdä poikkeusta alle yhden luvuille". Piilotettu sarja ei muuttunut.
- **Intake ei kysynyt kaikkea:** virheellisten rivien käsittely, puolipiste-erotin ja BOM jäivät kysymättä, mutta toteutus osui niissä silti oikeaan (piilotettu sarja).
- **Speksivirhe korjattu:** Critic löysi `evals/specs/cli-bank/interface.md`:n JSON-esimerkistä virheen (`top_categories`-listasta puuttui uncategorised 32.99). Korjattu ennen vertailuajoja, eikä piilotettu sarja muuttunut.

## K2: vertailuspeksit ja piilotetut testisarjat (valmis 2026-11-17)

**DoD:** "Testisarjat ajettu yhtä käsin tarkistettua toteutusta vasten; virheelliset testit korjattu" → **täyttyi.** Käsin tarkistuksen teki Claude, ks. avoimet asiat.

| DoD-kohta | Näyttö |
| --- | --- |
| Testisarjat ajettu referenssiä vastaan | `node evals/hidden/validate.mjs cli-bank` → referenssi 35/35, VALID. `node evals/hidden/validate.mjs library-api` → referenssi 31/31, VALID. API-referenssi ajettiin lisäksi 3 kertaa (31/31 joka kerta), jotta rinnakkaisuustestien epävakaus olisi tullut esiin |
| Referenssi käsin tarkistettu | Koodi luettu vaatimus kerrallaan spec.md:tä vasten. Omat yksikkötestit (CLI 5, API 2) menevät läpi. Tarkistuksessa löytyi ja korjattiin yksi bugi CLI-referenssistä |
| Virheelliset testit korjattu | 4 testiä korjattu cli-bankissa: väärä rivinumero, ja kolme testiä, jotka eivät olisi havainneet vikaa. Ne paljastuivat rikotuilla versioilla. Ks. `evals/hidden/cli-bank/VALIDATION.md`. API-sarjasta ei löytynyt virheitä |
| Testit havaitsevat viat | Rikotut versiot: cli-bank 11/11 ja library-api 12/12 kaatuivat vaatimuksensa testeihin. Mukana K1:ssä nähdyt viat (desimaalipilkku, osasanaosumat, `bookId: true`, ISBN `----------`) ja kilpatilanne |

**Tuotokset**

- `evals/specs/{cli-bank,library-api}/`: `prompt.md` (K1:n P1/P2 sellaisenaan), `interface.md`, `answers.md` ja `spec.md` (numeroidut REQ-vaatimukset), lisäksi `evals/specs/README.md`, joka kertoo, mitä kukin haara saa.
- `evals/hidden/`: testit (`node:test`, ei riippuvuuksia), referenssit, rikotut versiot, `score.sh`, `validate.mjs`, `VALIDATION.md` ja README.
- Eval-kuva on siirretty: `evals/runner/Dockerfile` → `forge-eval-runner` (sama kuva kuin K1:n `forge-k1-runner`).

## K1: virheloki (valmis 2026-11-17)

**DoD:** "`evals/failures.md` kirjattu; jokaisesta ajosta tulos ja puutteet" → **täyttyi.**

| DoD-kohta | Näyttö |
| --- | --- |
| `evals/failures.md` kirjattu | Tiedostossa menetelmä, kuusi ajokohtaista osiota ja yhteenveto toistuvista puutteista |
| Jokaisesta ajosta tulos | Joka osiossa kesto, vuorot, kysymysten määrä, tuotos ja tieto siitä, toimiiko se ilman korjauksia; transkriptit `evals/k1-runs/P1`–`P6/turn-*.jsonl`, käyttö `meta.jsonl` |
| Jokaisesta ajosta puutteet | Puutteet on todennettu ajamalla: omat testit, happy path ja vähintään kaksi virhetilannetta. P3 tarkistettiin selaimessa 390 px leveydellä |

**Keskeiset havainnot** (yksityiskohdat tiedostossa `evals/failures.md`)

- 5/6 ajoa tuotti toimivan happy pathin. Yksikään ei läpäissyt tarkistuslistaa ilman löydöksiä.
- Vain P5 (tahallisen epäselvä prompti) kysyi ennen rakentamista. Muut tekivät oletukset itse ja kertoivat niistä vasta lopussa.
- Testit eivät löytäneet yhtään vakavaa tarkistuksessa löytynyttä puutetta. Esimerkkejä: P1 desimaalipilkku → 100-kertainen summa; P2 rinnakkaiset kirjoitukset → 500; P6 olemassa olevaa salasanaa ei voi tallentaa, vaikka kattavuus on 100 %.
- P6:n toista ristiriitaa (150 riviä vs. tuotantovalmis) ei mainittu.

## Päätökset

**K3**

- **Rooleja ajetaan komennolla `claude -p --agents <roolit> --agent <rooli> --json-schema <skeema> --settings <hook>`** litteästi, eli jokainen rooli on oma prosessinsa. `StructuredOutput` lisätään jokaisen roolin työkaluihin; ilman sitä `--json-schema` ei palauta tulosta (todennettu savutestillä).
- **Polkurajojen kerrokset v0.0:ssa:** PreToolUse-hook (Write/Edit/MultiEdit/NotebookEdit-polut ja vaaralliset Bash-komennot) sekä diff-tarkistus jokaisen agenttiajon jälkeen. Engine tekee checkpointin juuri ennen jokaista ajoa, joten diff näyttää vain agentin muutokset. Tiedosto-oikeudet roolin mukaan tulevat v0.1:n M5:ssä.
- **`answers.md` välitetään stdinin kautta** eikä koskaan kontin levylle. Vain vastaajasimulaattori saa sen, ja vain kysytyt kysymykset (käyttäjän hyväksymä).
- **Prompt Reader kirjoittaa myös vaatimukset** (ei Spec Analystia v0.0:ssa, käyttäjän hyväksymä). Vaatimukset tallennetaan `requirements.json`-muodossa, koska v0.0:ssa ei ole YAML-riippuvuutta.
- **Tehtäväkohtaiset portit:** setup, build, typecheck, lint ja unit. Hyväksymistestit ajetaan vasta VERIFYssä, koska S-profiilissa ei ole skeletonia ja hyväksymistestit epäonnistuvat, kunnes kaikki tehtävät on tehty.
- **Mallitunnisteet ovat aliaksia** (`opus`, `sonnet`) roolitiedostojen frontmatterissa. Tarkat tunnisteet näkyvät ajon raportissa.

**K2**

- **Rajapinta on eri asia kuin vaatimukset.** `interface.md` (käynnistys, komento tai reitit, JSON-muoto, virhestatukset) annetaan kaikille haaroille, myös A:lle promptin perään. Epäselvien kohtien vastaukset ovat vain `answers.md`:ssä ja `spec.md`:ssä. Käyttäjä hyväksyi intake-vastaukset 2026-11-17.
- **Haaran B syöte** on valmis `spec.md` + `interface.md`, jotta toistot ovat vertailukelpoisia. Ohut versio (C) tuottaa oman speksinsä intakessa, ja sen kysymyksiin vastataan `answers.md`:n perusteella.
- **Agenteille annettavat speksitiedostot ovat englanniksi**, kuten K1:n promptit. Dokumentaatio (README, VALIDATION) on suomeksi.
- **Testit on kirjoitettu `node:test`-ajurilla ilman riippuvuuksia**, joten sama ajuri käy Python-CLI:lle ja TypeScript-API:lle. Testin nimi alkaa REQ-tunnisteilla, ja tulos raportoidaan vaatimuksittain.
- **Testien pätevyys todennetaan rikotuilla versioilla** (`mutants.json`): jokaisen pitää kaatua sen vaatimuksen testiin, jonka se rikkoo.
- **Ei pisteytetä:** REQ-19 (cli-bank) ja REQ-18 (library-api) eli projektin omat testit ja README, koska niitä ei voi testata mustana laatikkona. Ne voidaan arvioida K4:ssä sokkoreviewerillä.

**K1**

- **Ajoympäristö K1:ssä:** haara A ajettiin Docker-kontissa (`evals/k1/runner/Dockerfile`, image `forge-k1-runner`). Kontti ajaa ei-root-käyttäjänä `--cap-drop ALL` -asetuksella, ilman Docker-socketia ja privileged-tilaa. Ajokansio on ainoa liitetty projektikansio. Käyttäjä valitsi Dockerin vaihtoehdoista.
- **Headless-ajo:** käyttäjä hyväksyi `claude -p` -ajot. Kysymyksiin vastattiin jatkamalla samaa sessiota (`--resume`). Vinouma on kirjattu failures.md:hen. Käytännössä se ei estänyt kysymistä (P5).
- **Malli:** `claude-sonnet-5-5`, CLI:n oletus tilauksella. Claude Code 2.1.311.
- **Token:** `claude setup-token` → `~/.forge/oauth_token` (chmod 600). Ajoskripti välittää tokenin ympäristömuuttujana, eikä sitä tallenneta repoon. Transkriptit on tarkistettu, eikä niissä ole tokenia.
- **Rinnakkaisuus:** ajoja ajettiin kaksi kerrallaan. Käyttörajaa ei tullut vastaan.

## Työkalut

- `evals/k1/run.sh P<n>` ajaa promptin `evals/k1-prompts.md`:stä muuttamattomana kontissa. `evals/k1/run.sh P<n> --answer "…"` jatkaa samaa sessiota vastauksella. Koodi jää kansioon `~/forge-runs/k1/P<n>/work` (repon ulkopuolelle), transkriptit tallentuvat kansioon `evals/k1-runs/P<n>/`.
- Rakennuskomento: `docker build -t forge-eval-runner evals/runner` (siirretty K2:ssa).
- Ajoskriptiä voi käyttää pohjana K4:n haaroille A ja B. Piilotettua testisarjaa ei saa liittää konttiin.

## Avoimet asiat

- **K4** on tekemättä.
- **Ohuen version tunnetut puutteet K4:ää varten:** ajoa ei voi jatkaa keskeytyksen jälkeen, ja rajavirhe pysäyttää ajon (`PAUSED_LIMIT`, exit 3). K4:n ajoskriptin on tunnistettava tämä ja ajettava kyseinen toisto uudelleen.
- **Piilotettujen sarjojen ihmistarkistus:** referenssit ja testit on kirjoittanut sama tekijä (Claude), joten yhteinen väärintulkinta ei näy. Käyttäjän kannattaa lukea `answers.md` ja testien nimet ennen K4:n ensimmäistä vertailuajoa. Sen jälkeen sarjaa ei saa muuttaa ilman hyväksyntää.
- **Rajapinnan noudattaminen K4:ssä:** K1:n tuotokset saivat 0 pistettä, koska rajapintaa ei ollut annettu. K4:ssä jokainen haara saa `interface.md`:n. Jos haara silti rikkoo rajapinnan, tulos on 0, ja se on kirjattava erikseen, jotta rajapintavirhettä ei tulkita toiminnalliseksi virheeksi.
- **K4:n käyttö:** täysi vertailu on 3 haaraa × 2 speksiä × 3 toistoa = 18 ajoa, ja lisäksi ohuen version ajot ovat monivaiheisia. K1:n ajot olivat lyhyitä (37–187 s), mutta haaran C ajot ovat pidempiä. Ajomäärä on hyväksytettävä etukäteen.
- **SQLite bind-mountilla:** SQLite:n WAL-tila ei toimi macOS:n bind-mount-levyllä (`disk I/O error`). K2:n pisteytysskriptin on ajettava tietokantaa käyttävät toteutukset (esim. CRUD-API) kontin omalla levyllä.
- **Mekanismikandidaatit** (toistuvat puutteet, failures.md:n yhteenveto) tulkitaan vasta K4:ssä `evals/mechanisms.md`:ssä.
