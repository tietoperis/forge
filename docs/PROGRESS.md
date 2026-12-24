# Forge: edistyminen

## Tila

- **Versio:** v0.1 (ydin)
- **Valmiit virstanpylväät:** v0.0 (K1–K4); v0.1: M1–M4 (2026-11-27) sekä M5 ja M6 (2026-11-28).
- **Seuraavaksi:** v0.1 M7: kevyt suunnitelma, APPROVE-yhteenveto, hyväksymistestit, peräkkäinen build, Gate Runner ja portit, loppureview ja loppuraportti (SPEC luku 18). Suunnitelma on hyväksytty 2026-12-24, ks. seuraava luku. Koodia ei ole vielä kirjoitettu.
- **Suunnitelma:** SPEC v1.2 (2026-11-27) ja jokaisen virstanpylvään M1–M6 alussa hyväksytyt tarkennukset (luku 20, "Tarkennukset v0.1:n M1:n alussa" … "M6:n alussa"). Dynaaminen orkestrointi ja samanaikaiset agentit tulevat v0.2–v0.3:ssa. Täysi eval ajetaan vain tarkistuspisteissä v0.3:n ja v0.5:n lopussa, ja versioiden välillä ajetaan savuajot.

## v0.1 M7: lähtötilanne ja suunnitelma (hyväksytty 2026-12-24, toteutus aloittamatta)

Koodia ei ole vielä kirjoitettu. Uusi sessio jatkaa tästä: vie hyväksytyt kohdat ensin `docs/SPEC.md`:hen (luku 20, "Tarkennukset v0.1:n M7:n alussa") ja toteuta sitten osat 1 ja 2.

**Tarkistettu lähtötila (2026-12-24)**

- `pnpm test` 589 testiä läpi, typecheck ja lint koodi 0. Docker toimii ja `~/.forge/oauth_token` on olemassa.
- v0.0 ja v0.1:n M1–M6 on yhdistetty `main`-haaraan (GitHubin pull request 1, 2026-12-24), ja vanhat haarat on poistettu. M7 tehdään `main`-haarasta luodussa haarassa `v0.1-m7`.
- **GitHub-repositorio on julkinen** (käyttäjä vahvisti 2026-12-24). Koko historiasta haettiin tunnettuja token- ja avainmuotoja sekä paikallista OAuth-tokenia: ei osumia. Myös `evals/hidden/` on julkinen. Käyttäjä päätti pitää repositorion julkisena (CV ja työhakemukset): nykyiset testisarjat jäävät tänne julkaistuina, ja tarkistuspiste 1 käyttää kahta uutta speksiä, jotka testisarjoineen pidetään yksityisessä repositoriossa (SPEC luvut 14 ja 18). Yksityistä repositoriota ei ole vielä luotu; se tarvitaan ennen v0.3:n speksien kirjoittamista.
- Kontin kuva `forge:0.1.0` ei päivity itsestään koodin muuttuessa. Aja koodimuutosten jälkeen `FORGE_REBUILD=1 bin/forge doctor` ennen savuajoa.
- M6:n savuajon 3 tulos (`evals/smoke/results/m6-wordfreq-intake-2026-11-28-run3/`) on tilassa PLAN ja käy suunnitteluvaiheen syötteeksi.

**Mitä on jo valmiina M7:ää varten**

- `runPlan` (`packages/engine/src/engine.ts`): yritykset, sessiot, budjetti ja eristys. Porttien liitoskohdat ovat `afterItem` ja `runEngineItem`, ja pyynnöt rakentaa `requestFor`.
- `baselinePlan`, `transition` ja `phaseOf` ovat valmiina ja testattuina.
- Ohut versio (`thin/run.mjs`, `thin/lib/gates.mjs`, `thin/lib/report.mjs`, `thin/schemas/`) on toimiva malli suunnittelulle, porteille ja raportille.

**Havainnot, jotka M7:n pitää ratkaista**

| # | Havainto | Näyttö | Ehdotettu ratkaisu |
| --- | --- | --- | --- |
| 1 | Suunnitelman koneluettavalle osalle (portit, testihakemistot, päätökset, riskit), testien ja vaatimusten vastaavuudelle ja loppuraportille ei ole paikkaa `.forge/`-rakenteessa | SPEC luku 4; luku 11 sanoo `plan.md`: `gates:` | Uudet tiedostot `plan.json`, `tests.json` ja `report.md`; portit luetaan `plan.json`:sta |
| 2 | Roolipromptit viittaavat tiedostoihin `requirements.json` ja `plan.json`, mutta Engine kirjoittaa `requirements.yaml`:n. Architectin prompti ei pyydä `interfacesTouched`-kenttää, joka on pakollinen `Task`-skeemassa | `prompts/roles/{architect,critic,test-author,reviewer}.md` | Promptit 0.1.0: viittaukset ja puuttuva kenttä, ei laadun viritystä |
| 3 | Testihakemistoja ei suojata: `testPaths` on kiinteästi tyhjä | `apps/cli/src/context.ts`: `createToolGuard([])` ja `createIsolation({ testPaths: [] })` | Testihakemistot luetaan hyväksytystä `plan.json`:sta ennen buildia |
| 4 | Portit ajavat agentin kirjoittamaa koodia. Engine on kontissa root, ja sen ympäristössä on `CLAUDE_CODE_OAUTH_TOKEN` | `bin/forge` (`-e CLAUDE_CODE_OAUTH_TOKEN`); ohut versio välitti portille koko ympäristön | Gate Runner ajaa komennot agenttikäyttäjänä ilman tokenia ja API-avaimia |
| 5 | Testien ajaminen luo `__pycache__`-tiedostoja, jotka diff-tarkistus tulkitsee kielletyksi kirjoitukseksi. Reviewerin ja Implementerin ajo hylättäisiin aiheetta | Todennettu kontissa `forge:0.1.0`: `git status` näyttää `tests/__pycache__/*.pyc`. macOS-koneella ilmiö ei näy, koska siellä on `PYTHONDONTWRITEBYTECODE=1` | Engine kirjoittaa kiinteän listan (`__pycache__/`, `*.pyc`, `.pytest_cache/`, `node_modules/`, `.venv/`) tiedostoon `.git/info/exclude`; projektin omaan `.gitignore`-tiedostoon ei kosketa |
| 6 | Agenttikäyttäjä ei voi ajaa `git diff` -komentoa, jota Reviewer tarvitsee | Todennettu kontissa: "Not a git repository", kun repositorion omistaa root | Kontin kuvaan `git config --system safe.directory /project` |
| 7 | Liput `testFirst` ja `reviewer` eivät vaikuta perustason työsuunnitelmaan | `packages/engine/src/baseline.ts`: `baselinePlan` lukee vain `sessionContinuity`-lipun | Lippu pois jättää työyksikön pois; ilman `testFirst`-lippua hyväksymis- ja jäljitettävyysporttia ei ajeta |
| 8 | `/resume` ei voi jatkaa epäonnistuneesta työyksiköstä: `failed` jää graafiin ja ajo päättyy tilaan `stuck`. `runPlan` ei myöskään päivitä projektin tilaa | `runPlan` palauttaa jonoon vain tilat `running` ja `ready` | `/resume` palauttaa `failed`-yksikön tilaan `pending` uusin yrityksin; projektin tila johdetaan `phaseOf`-funktiolla |

**Hyväksytyt päätökset (2026-12-24)**

1. **SPEC-muutokset** havainnoista 1, 4, 5, 6 ja 7 yllä olevan taulukon mukaan.
2. **Hyväksymisportti ilman IMPROVE-silmukkaa.** v0.1:ssä ei ole IMPROVEa, joten vasta VERIFYssä punaiseksi menevää hyväksymistestiä ei korjaisi kukaan. Suositus: `acceptance` ajetaan myös viimeisen toteutustehtävän porttina, jolloin Implementer korjaa sen samassa sessiossa (`maxAttempts` 3). Jos portti jää punaiseksi, ajo pysähtyy tilaan `AWAITING_USER`.
3. **Poikkeamat.** `minor` kirjataan. Muut lajit, myös testivirheväite, pysäyttävät ajon käyttäjälle. Käsittely agenteilla tulee myöhemmin (luku 10).
4. **Reviewerin `critical`- ja `high`-löydökset.** Projekti päätyy DONE-tilaan, mutta raportin ensimmäinen rivi kertoo avoimien löydösten määrän. Peruste: luku 18, "löydökset loppuraporttiin".
5. **Promptimuutos 0.1.0** ilman virhelokiperustetta, kuten M6:ssa. Peruste on SPECin rakenne (havainto 2).
6. **Ei-interaktiivinen hyväksyntä savuajoihin:** `forge plan` ja `forge approve --yes`. Hyväksyntä on oma komentonsa ja kirjataan lokiin, joten APPROVEa ei ohiteta.

**Toteutus**

- **Osa 1, suunnitelma ja APPROVE:**
  - `packages/shared/src/schemas/`: tulosskeemat Architectille, Criticille, Test Authorille, Implementerille ja Reviewerille sekä `plan.json` ja `tests.json`.
  - `packages/state`: uudet dokumentit.
  - `packages/engine/src/plan.ts`: Architect → Critic → yksi päivitys, deterministinen suunnitelman tarkistus (jokainen `must` katettu, riippuvuudet, `allowedPaths` ei osu testihakemistoihin, hyväksymisportti on olemassa), ADR:t, `tasks.json`, perustason uudelleenlaskenta ja `workplan.json`.
  - `packages/engine/src/approve.ts`: yhden näytön yhteenveto, hyväksyntä ja muutospyyntö.
  - Intaken agenttiajofunktio (`run` tiedostossa `intake.ts`) siirretään yhteiseksi.
- **Osa 2, build ja raportti:**
  - `gates.ts`: Gate Runner, aikaraja ja jäljitettävyysportti.
  - `build.ts`: `requestFor`, `afterItem`, `runEngineItem`, tilasiirtymät ja viimeinen checkpoint.
  - `report.ts`: `report.md` ja Mikä löysi minkä -taulukko.
- **CLI:** `/plan`, `/approve`, `/build` sekä laajennettu `/resume` ja `/status`.
- **Rekisteri:** `evals/mechanisms.md`: havainnot 4 ja 5.
- **Testit:**
  - Yksikkötestit: suunnitelman tarkistus, Gate Runner (myös: token ei näy portille), jäljitettävyys, raportti ja liput.
  - `ScriptedRuntime`-skenaariot: koko kulku, muutospyyntö APPROVEssa, punainen portti ja korjaus samassa sessiossa, loppuneet yritykset ja `/resume`, rajavirhe, testivirheväite, testihakemistoon kirjoitus estyy.

**Savuajot (hyväksytty):** enintään 4 `wordfreq`-ajoa. Yksi ajaa vain suunnittelun M6:n ajon 3 tilasta (2–3 agenttiajoa), ja enintään kolme ajaa koko kulun (noin 10–13 agenttiajoa kukin, jos uusintayrityksiä ei tule). DoD: `check.sh` läpi, tila DONE ja `report.md` syntyy.

**Tokenin suojaus (hyväksytty 2026-12-24)**

1. `CLAUDE_CODE_SUBPROCESS_ENV_SCRUB=1` jokaiseen agenttiajoon. Asetus poistaa tunnukset agentin komentojen ympäristöstä.
2. Portit ajetaan agenttikäyttäjänä ilman tokenia (havainto 4).
3. Kontissa testataan valetokenilla, ettei agentin shell-komento löydä sitä ympäristöstään eikä `/proc`-hakemiston kautta. Tähän saa käyttää enintään 2 Haiku-kutsua savuajojen lisäksi.
4. Jos `/proc`-reitti on auki, se kirjataan tähän ja korjaus tuodaan käyttäjän päätettäväksi.

Välityspalvelin, joka pitäisi tokenin kokonaan poissa agentin prosesseista, hylättiin liian raskaana. Kontista on vapaa pääsy verkkoon v0.4:ään asti (todennettu: `example.com` vastaa oletusverkossa).

**Rajaus:** ei IMPROVE-silmukkaa, testien epäonnistumisen tarkistusta ennen toteutusta, worktreetä eikä siirtomuistioita (v0.2).

## v0.1 M6: rivipohjainen CLI, INTAKE ja SPEC (valmis 2026-11-28)

| DoD | Tila | Näyttö |
| --- | --- | --- |
| Oikea ajo savuspeksillä tuottaa `questions.json`-, `spec.md`- ja `requirements.yaml`-tiedostot | täyttyi | Savuajo 1/3 kontissa (`forge intake prompt.md --attach interface.md --answers-stdin --yes < answers.md`, speksi `evals/smoke/wordfreq`). Kulku: 4 kysymystä, joihin vastattiin `answers.md`:stä, yksi jatkokysymystarkistus (ei uusia kysymyksiä), `spec.md`, automaattinen vahvistus, Spec Analyst ja SPEC-portti läpi. Syntyivät `questions.json`, `spec.md`, `requirements.yaml` (22 vaatimusta), `criteria.yaml` ja `project.json` (tila PLAN, profiili S, perustaso S). Tulokset ja metatiedot: `evals/smoke/results/m6-wordfreq-intake-2026-11-28/` |
| Rivipohjainen CLI | täyttyi | `forge`: komennot `/intake`, `/resume`, `/status`, `/budget`, `/help` ja `/quit`, Ctrl-C keskeyttää ajon. Ei-interaktiivinen `forge intake|resume --answers-stdin --yes`, sekä `forge status|budget|doctor`. `apps/cli/test/cli.test.ts`: interaktiivinen istunto skriptatulla syötteellä (kirjoitettu vastaus, ehdotuksen hyväksyntä, spec-vahvistus, `/status`, `/budget`, vapaa teksti) |
| INTAKE kokoprofiilin ehdotuksineen ja SPEC | täyttyi | `tests/scenarios/intake.test.ts` (`ScriptedRuntime`, oikea `StateStore` ja git), skenaariot: (1) koko kulku, jossa Prompt Readerilla on yksi sessio ja Spec Analyst aloittaa uuden, kysymykset numeroidaan kierrosten yli vaikutusjärjestyksessä, vastausten lähteet ja huomiobudjetti kirjataan, profiili valitaan; (2) 7 kysymyksen raja, jossa ylimääräiset muuttuvat oletuksiksi; (3) enintään 3 kierrosta; (4) spec-korjaus ja raja 3 korjausta; (5) SPEC-portti yritetään kerran uudelleen ja pysähtyy sitten; (6) `intake.maxAgentRuns`; (7) rajavirhe ja `/resume` samasta kohdasta samalla sessiolla; (8) Ctrl-C johtaa tilaan STOPPED; (9) `/intake` APPROVEn jälkeen hylätään; (10) profiili siirretään yhden askeleen päähän perustasosta; (11) lukevan roolin kirjoitus perutaan. `intake-units.test.ts`: `limitQuestions`, `specGateErrors`, `chooseProfile` |
| `pnpm test`, `pnpm typecheck`, `pnpm lint` | läpi | `pnpm test`: 26 testitiedostoa, 582 testiä, tyyppivirheitä 0; typecheck ja lint päättyvät koodiin 0 |

**Savuajo 1** (hyväksytty enintään 3; kaikki kolme on sittemmin käytetty, ks. alla). Agenttiajot: Prompt Reader 3 (Opus 5.5), käyttäjäsimulaattori 1 (Sonnet 5.5) ja Spec Analyst 1 (Opus 5.5). Arvioitu hinta on noin 0,72 USD; tilauksella summa kuluttaa käyttörajoja eikä sitä laskuteta. Promptiversiot: `constitution@0.0.1`, `prompt-reader@0.1.0`, `spec-analyst@0.1.0` ja `answerer@0.1.0`.

**Tiedostot**

- `packages/shared/src/schemas/project.ts`: `ProjectState` siirrettiin enginestä, `ProjectFile`.
- `packages/shared/src/schemas/intake.ts`: `questions.json`, `criteria.yaml` ja intake-roolien tulosskeemat.
- `answerer` lisättiin roolikatalogiin vain eval-käyttöön, ja konfiguraatioon tuli `intake.maxAgentRuns`.
- `packages/state`: dokumentit `project`, `questions` ja `criteria` sekä liitteet.
- `packages/engine/src/intake.ts`: `startIntake`, `continueIntake`, `limitQuestions` ja `specGateErrors`. `baseline.ts` sai funktion `chooseProfile`.
- `packages/runtime`: `AgentRequest.signal`, `loadEvalPrompt`.
- `apps/cli/src/`: `repl.ts`, `lines.ts`, `io.ts` (terminaali ja käyttäjäsimulaattori), `commands.ts`, `reports.ts`, `context.ts`.
- `prompts/roles/prompt-reader.md` 0.1.0, `prompts/roles/spec-analyst.md` 0.1.0 (uusi) ja `prompts/eval/answerer.md` 0.1.0.
- `evals/smoke/wordfreq/`: `prompt.md`, `interface.md`, `answers.md` ja `check.sh`. `check.sh` todennettiin referenssitoteutusta vasten (9/9).

**Päätökset (käyttäjä hyväksyi 2026-11-28, SPEC luvut 2, 4, 7 ja 20)**

- **`project.json`** tallentaa projektin tilan ja profiilin valinnan. Tämä ratkaisee M4:n avoimen asian.
- **Intaken toteutus:**
  - Prompt Readerilla on yksi sessio.
  - Engine valvoo kysymysten enimmäismäärän ja numeroi kysymykset.
  - Jatkokysymyksiä on enintään 3 kierrosta ja `spec.md`:n korjauksia enintään 3.
  - SPEC-portti tarkistetaan koodissa, ja hylätty tulos yritetään kerran uudelleen.
  - Valittu profiili on enintään yhden askeleen päässä perustasosta.
- **Käyttäjäsimulaattori `answerer` on eval-käytössä**, ja vastaustiedosto välitetään vain stdinin kautta.
- **Promptimuutosten peruste on SPECin roolijako**, ei virheloki (poikkeus hyväksytty, `prompts/CHANGELOG.md` 0.1.0).
- **CLI lukee syötteen jonoon** (`LineReader`). Syy: `readline/promises`-kirjaston `question()` hukkasi rivit, jotka tulivat, kun mitään kysymystä ei ollut auki, ja sulki syötteen liian aikaisin. Tämä löytyi CLI-testistä, ja se olisi rikkonut myös putkitetun syötteen.

**Korjaukset savuajon 1 jälkeen (käyttäjä hyväksyi 2026-11-28)**

Käyttäjä ei halunnut jatkaa M7:ään ennen kuin intake toimii kunnolla. Savuajon 1 syyt olivat omiani, eivät mallien:

1. **Engine liitti jokaisen vaiheen oletuslistan edellisten perään.** Poistettiin vain täsmälleen samat rivit, joten 11 erillistä oletusta näkyi 31:nä.
2. **Vaikutusluokille ei ollut määritelmiä** (periytyi versiosta 0.0.3).
3. **Oletuksista tuli `must`-vaatimuksia.**

Korjaukset:

- **Engine:** spec-vaiheen lista korvaa aiemmat, ja jatkokysymystarkistus lisää vain uudet. Enimmäismäärän takia oletuksiksi muutetut kysymykset (`deferredQuestions`) säilyvät aina.
- **Promptit 0.1.1** (`prompts/CHANGELOG.md`).
- **`/stop`**, joka kuuluu v0.1:n komentoihin (SPEC luku 18) ja jäi M6:ssa toteuttamatta. Se toimii kysymyksen kohdalla, spec-vahvistuksessa ja `forge>`-kehotteessa. `/pause` tulee vasta v0.6:ssa.
- **Testit:** 589, kaikki läpi.

| Mittari | Savuajo 1 (0.1.0) | Savuajo 2 (0.1.1) |
| --- | --- | --- |
| Kysymykset | 4 (1 kierros), kaikki `detail` | 8 (2 kierrosta), kaikki `scope` |
| Vastaukset `answers.md`:stä / harkinnalla | 4 / 0 | 4 / 4 |
| Oletukset | 31 (noin 11 erillistä) | 11, ei toistoja |
| Vaatimukset (must) | 22 (21) | 12 (9) |
| Oletuksesta tulleet `must`-vaatimukset | 7 | 1 (tekstitulosteen muoto) |
| Arvioitu hinta | 0,72 USD | 0,74 USD |

Tulokset: `evals/smoke/results/m6-wordfreq-intake-2026-11-28-run2/`. Savuajoja on käytetty 2 hyväksytystä kolmesta.

**Savuajo 3 (`prompt-reader` 0.1.2, käyttäjä hyväksyi 2026-11-28).** Korjaus kohdistui savuajon 2 uuteen havaintoon. Kysytään vain se, minkä tyypillinen käyttäjä huomaa; harvinaiset reunatapaukset kirjataan oletuksiksi; liitteen toteuttajalle jättämä valinta on ratkaistu.

| Mittari | Ajo 1 (0.1.0) | Ajo 2 (0.1.1) | Ajo 3 (0.1.2) |
| --- | --- | --- | --- |
| Kysymykset | 4, kaikki `detail` | 8, kaikki `scope` | 3, kaikki `scope` |
| Vastattu `answers.md`:stä / harkinnalla | 4 / 0 | 4 / 4 | 3 / 0 |
| Oletukset | 31 (noin 11 erillistä) | 11 | 10 |
| Vaatimukset (must) | 22 (21) | 12 (9) | 14 (8) |
| Oletuksesta tulleet `must`-vaatimukset | 7 | 1 | 0 |
| Arvioitu hinta | 0,72 USD | 0,74 USD | 0,47 USD |

Ajon 3 kysymykset (sanan määritelmä, tasatilanteiden järjestys, täytesanat) kattoivat viisi `answers.md`:n seitsemästä kohdasta. Kaksi muuta (tyhjä tiedosto ja `--top 0`) kirjattiin oletuksiksi, ja molemmat vastaavat vastaustiedostoa. Ne näkyvät käyttäjälle spec-vahvistuksessa. Kaikki kolme hyväksyttyä savuajoa on käytetty. Tulokset: `evals/smoke/results/m6-wordfreq-intake-2026-11-28-run3/`.

**Uusi havainto savuajosta 2:** kysymyksiä tuli kaksi kertaa enemmän, ja 4 niistä vastattiin harkinnalla, koska `answers.md` ei kata niitä. Yksi kysymys (Q5, tekstitulosteen asettelu) koski asiaa, jonka `interface.md` jättää toteuttajalle ("layout is up to you"), vaikka prompti kieltää kysymästä liitteen ratkaisemista asioista. Kaksi muuta (Q4 UTF-8 ja Q8 kaareva heittomerkki) koskivat harvinaisia reunatapauksia. Tämä on käyttäjän huomion kustannus (SPEC periaate 9).

**Havainnot savuajosta 1**

- **Yliyksityiskohtaisuus:** pieneen speksiin (tavoite 3–6 vaatimusta) tuli 22 vaatimusta, joista 21 must, ja 31 oletusta. Tämä voi kasvattaa M7:n buildin ja testien kokoa. Ratkaistaan M7:n savuajojen perusteella, jos se näkyy kustannuksena tai testien määränä.
- **Vaikutusluokat:** kaikki 4 kysymystä luokiteltiin `detail`-tasolle, vaikka ne ratkaisevat, mikä syöte hyväksytään ja mitä käyttäjä näkee. Kysymykset tulivat silti esitetyiksi, koska rajaa (7) ei ylitetty.
- **Huomiobudjetin "kysymykset"** sisältävät myös spec-vahvistuksen (2 pysähdystä, 5 kysymystä). Simulaattoriajossa aktiivinen aika on 0.

**Avoimet asiat M6:n jälkeen**

- **`/stop` agenttiajon aikana ja `/pause`:** `/stop` toimii kehotteissa (lisätty savuajon 1 jälkeen), mutta käynnissä oleva agenttiajo pysäytetään Ctrl-C:llä, koska rivipohjainen CLI ei lue komentoja ajon aikana. Taustalla ajettava Engine ja `/pause` tulevat v0.6:ssa.
- **APPROVE-vaiheen profiilin vahvistus** ja `/plan` tulevat M7:ssä.

## v0.1 M5: eristys ja polkurajat (valmis 2026-11-28)

| DoD | Tila | Näyttö |
| --- | --- | --- |
| `forge` käynnistyy tyhjässä kansiossa | täyttyi | `bin/forge --version` → `forge 0.1.0` ja `bin/forge doctor` tyhjässä kansiossa → `doctor: ok`, exit 0. Doctor raportoi Node v26.13.1, Agent SDK 0.3.332 ja Claude Code 2.1.332, Engine uid 0, agentti `agent (2001:2000)` ja OAuth-tokenin (arvoa ei tulosteta). Kansioon ei jäänyt tiedostoja (0 kpl ennen ja jälkeen). `apps/cli/test/doctor.test.ts` |
| Kansioeristys todennettu | täyttyi | `docker inspect`: `privileged=false`, `CapDrop=[ALL]`, lisätty vain CHOWN, DAC_OVERRIDE, FOWNER, KILL, SETGID ja SETUID, `no-new-privileges`. Liitokset ovat vain `/project` (kansioliitos) ja `/home/agent` (nimetty taltio). Kontissa ei näy `/Users`-hakemistoa eikä Docker-socketia, eikä kuvassa ole `evals/`- tai `thin/`-hakemistoa (`.dockerignore`), joten piilotetut testisarjat eivät koskaan ole kontissa |
| Tiedosto-oikeudet todennettu tiedostojärjestelmässä, joka noudattaa niitä | täyttyi | `node /opt/forge/packages/engine/smoke/permissions-check.ts /var/lib/forge` kontissa, agenttikäyttäjä teki oikeat shell-kirjoitukset. Implementerinä `src/`-kirjoitukset onnistuivat. Kirjoitus `tests/`-hakemistoon, `.forge/`-kirjoitus, `rm .forge/plan.md` ja `chmod 777 .forge` estyivät. Test Authorina `tests/`-kirjoitus onnistui ja `.forge/`-kirjoitus estyi. Tunnistus: `enforced` |
| Oikeuksien tunnistus raportoi projektikansion tilan | täyttyi | Sama tarkistus `/project`-kansioliitoksessa (macOS, Docker Desktop): kaikki kirjoitukset onnistuivat, ja tunnistus palautti `not_enforced`. `forge doctor`: `file permissions: project folder not_enforced, container file system enforced` sekä varoitus. `createIsolation` kirjaa tapahtuman `isolation.checked` (`isolation.test.ts`) |
| Kielletty kirjoitus estyy kaikilla kerroksilla, jotka voivat sen estää, myös shell-komennolla tehtynä | täyttyi | **Kerros 1:** ks. yllä, shell-kirjoitus estyy kontin tiedostojärjestelmässä. **Kerros 2:** `policy.test.ts` (Write, Edit, MultiEdit ja NotebookEdit sekä shell-kohteet `>`, `>>`, `tee`, `cp`, `mv`, `touch`, `rm` ja `cd`-ketju) ja `sdk-runtime.test.ts` (sama tarkistus sekä `canUseTool`- että `PreToolUse`-hookissa, ja jokainen esto kirjataan `tool.blocked`-tapahtumana). **Kerros 3:** `isolation.test.ts` ja `tests/scenarios/engine-isolation.test.ts`. Tiedostojärjestelmän kautta tehty kirjoitus (kuten shell-komento, jota kerros 2 ei näe) heikensi hyväksymistestiä. Yritys epäonnistui tilaan `path_violation`, puu palautettiin checkpointiin (myös sallitut muutokset), ja uusintayritys sai rikkomuslistan ja onnistui. Lukeva Reviewer, joka kirjoittaa, epäonnistuu samoin. Lokin muokkaus pysäyttää ajon tilaan `awaiting_user` |
| Agentti toimii erillisenä käyttäjänä oikealla mallilla | täyttyi | Hyväksytty savuajo kontissa (2 Haiku 5.5 -kutsua): `SMOKE PASSED`, sama sessio molemmissa kutsuissa. Session tiedosto `/home/agent/.claude/projects/…/da6400bd-….jsonl` on käyttäjän `2001:2000` omistama, ja `apiKeySource` on `none` (OAuth). Tulos: `evals/smoke/results/m5-runtime-session-2026-11-28T10-49-25-659Z.json` |
| `pnpm test`, `pnpm typecheck`, `pnpm lint` | läpi | `pnpm test`: 23 testitiedostoa, 532 testiä, tyyppivirheitä 0; typecheck ja lint päättyvät koodiin 0; `node --test thin/test/*.test.mjs` 21/21 |

**Oikeat mallikutsut:** hyväksytty 2 Haiku-kutsua kontissa agenttikäyttäjänä; toteutui 2, hinta noin 0,0007 USD.

**Tiedostot**

- `packages/engine/src/`:
  - `policy/glob.ts`, `policy/policy.ts`: polku- ja komentosäännöt, shell-kirjoituskohteet
  - `git.ts`: checkpoint, muutetut polut, palautus
  - `permissions.ts`: agenttikäyttäjä, oikeudet roolin mukaan, toimivuuden tunnistus
  - `isolation.ts`: `createIsolation`, `createToolGuard`
- `runPlan` kutsuu isolaatiota jokaisen agenttiajon ympärillä.
- `packages/state/src/integrity.ts` ja `StateStore.verifyLogIntegrity()`.
- `packages/runtime`: `toolGuard` (`canUseTool` ja `PreToolUse`-hook), `agentUser` (`spawnClaudeCodeProcess` agenttikäyttäjänä, umask 002), `sdkVersions()`.
- `apps/cli`: `forge --version` ja `forge doctor [--json]`.
- `devcontainer/Dockerfile`, `.dockerignore`, `bin/forge`.
- `packages/engine/smoke/permissions-check.ts`.

**Päätökset (käyttäjä hyväksyi 2026-11-28, SPEC luvut 12, 18 ja 20)**

- **Tunnista ja raportoi (vaihtoehto A).** Docker Desktopin kansioliitos macOS:ssä ei noudata Unix-oikeuksia. Agentti pystyi kirjoittamaan Enginen omistamiin vain luku -tiedostoihin ja poistamaan niitä, ja sen luomat tiedostot näkyivät uid 0:n omistamina. Kerros 1 on siksi käytössä aina, mutta sen toimivuus tunnistetaan käynnistyksessä ja raportoidaan.
- **Lokin eheystarkistus.** Engine pitää kirjaa jokaisen kirjoittamansa lokitiedoston koosta ja SHA-256-tiivisteestä ja vertaa niitä jokaisen agenttiajon jälkeen. Muuttunut tai odottamaton tiedosto pysäyttää ajon.
- **M5:n DoD muotoiltiin uudelleen** samalla päätöksellä: oikeudet todennetaan tiedostojärjestelmässä, joka noudattaa niitä, ja esto vaaditaan kerroksilta, jotka voivat estää.
- **Engine ajetaan kontissa rootina** rajatuilla capabilityillä (CHOWN, DAC_OVERRIDE, FOWNER, KILL, SETGID ja SETUID; `no-new-privileges`), koska sen pitää vaihtaa tiedostojen omistajia ja käynnistää agentti toisena käyttäjänä. Agentti `agent` (2001) kuuluu ryhmään `agents` (2000). Projektin tiedostot ovat `root:agents`-omistuksessa ja ryhmän kirjoitettavissa, ja `.forge/` ja `.git/` ovat vain rootin.
- **Kontti on kansiokohtainen** (nimi kansion polun tiivisteestä), koska liitosta ei voi lisätä käynnissä olevaan konttiin. Agentin kotihakemisto on kansiokohtaisessa nimetyssä taltiossa, joten sessiot säilyvät kontin uudelleenluonnissa. Kontti luodaan uudelleen, kun kuva vaihtuu (`FORGE_REBUILD=1` rakentaa kuvan, `FORGE_RECREATE=1` luo kontin uudelleen).
- **Token välitetään ympäristömuuttujana** ilman arvoa komentorivillä (`-e CLAUDE_CODE_OAUTH_TOKEN`).
- **Checkpoint tehdään juuri ennen jokaista agenttiajoa.** Engine ajaa gitin omalla identiteetillään, ilman projektin hookeja ja `safe.directory=*`-asetuksella.

**Havainnot**

- **Palautus checkpointiin poistaa tyhjät hakemistot,** koska git ei seuraa niitä. Tämä löytyi skenaariotestistä, ja se on oikea toiminta: checkpoint ei sisällä tyhjiä hakemistoja.
- **macOS:n bash 3.2:ssa tyhjä taulukko kaatuu `set -u` -tilassa.** `bin/forge` korjattiin.

**Avoimet asiat M5:n jälkeen**

- **macOS:ssä kerros 1 ei estä kirjoituksia projektikansiossa.** Shell-komennolla tehty kielletty kirjoitus ehtii tapahtua, ja kerros 3 palauttaa sen ajon jälkeen. Linux-isännällä kansioliitos noudattaa oikeuksia, mutta sitä ei ole todennettu, koska käytössä on vain Docker Desktop.
- **Kerros 3 ei näe gitin ohittamia polkuja** (esimerkiksi `node_modules/` ja `dist/`), paitsi `.forge/log/`-hakemiston, jonka eheystarkistus kattaa. Muutos `.gitignore`-tiedostoon näkyy itse muutoksena.
- **Verkkorajausta ei vielä ole** (v0.4).

## v0.1 M4: `engine`-ydin (valmis 2026-11-27)

| DoD | Tila | Näyttö |
| --- | --- | --- |
| Skenaariotestit `ScriptedRuntime`-vastauksilla | täyttyi | `tests/scenarios/engine-run.test.ts` (oikea `StateStore`), skenaariot: (1) S-suunnitelma ajautuu loppuun, ja jokaisella tehtäväryhmällä on yksi Implementer-sessio; (2) epäonnistunut tarkistus yritetään uudelleen samassa sessiossa edellisen virheen kanssa; (3) loppuneet yritykset johtavat tilaan `awaiting_user`, ja riippuvat työyksiköt jäävät odottamaan; (4) rajavirhe johtaa tilaan `paused_limit`, ja uudelleenkäynnistyksen jälkeen ryhmän sessio jatkuu `sessions.json`-tiedostosta; (5) kaatumisessa kesken jäänyt työyksikkö ajetaan uudelleen; (6) agenttiajojen katto pysäyttää ajon, myös aiempien ajojen kanssa (laskettu tapahtumalokista); (7) `sessionContinuity: false` |
| Ajoittaja noudattaa riippuvuuksia ja kirjoitusalueita | täyttyi | `packages/engine/test/schedule.test.ts`: valmiit riippuvuudet, samanaikaisuusraja, kirjoitusalueet käynnissä olevia ja jo valittuja vastaan, `sharedPaths` ja vain lukevat työyksiköt eivät estä, yhteinen rajapinta sarjoittaa. `graph.test.ts`: syklit, puuttuvat riippuvuudet, glob-päällekkäisyys, sarjoittavat riippuvuudet. Skenaariot "runs a task after the task it depends on even when it is listed first" ja "orders tasks with overlapping write areas". Mutaatiotarkistus käsin: kun riippuvuustarkistus poistettiin, 2 testiä kaatui; kun kirjoitusalueiden tarkistus poistettiin, 2 testiä kaatui |
| Perustaso ja perustason suunnitelma testattu | täyttyi | `baseline.test.ts`: jokainen sääntö ja kynnysarvo, K4-speksien piirteet (cli-bank S, library-api M, task-flow L), selitykset, konfiguroidut kynnysarvot; jokaisen profiilin suunnitelma sisältää täsmälleen lattian APPROVEn jälkeiset työyksiköt, riippuvuusjärjestyksen, Implementerin polut ja ryhmäsessiot, tarkistavat roolit ilman kirjoitusoikeutta uudella sessiolla, eikä Implementer odota hyväksymistestejä |
| Tilasiirtymät profiileineen | täyttyi | `transition.test.ts`: pääpolku (S ohittaa SKELETONin, M ja L pysähtyvät skeleton-tarkistukseen), `skeletonCheck`- ja `reviewer`-liput, IMPROVE palaa aina VERIFYyn, Reviewer ajetaan kierrosrajalla, mikään lippuyhdistelmä ei ohita APPROVEa, erikoistilat ja paluu, `phaseOf` |
| `pnpm test`, `pnpm typecheck`, `pnpm lint` | läpi | `pnpm test`: 18 testitiedostoa, 448 testiä, tyyppivirheitä 0; typecheck ja lint päättyvät koodiin 0; `node --test thin/test/*.test.mjs` 21/21 |

Savuajoja ja mallikutsuja ei tehty, eikä niitä tarvittu.

**Tiedostot**

- `packages/engine/src/`:
  - `graph.ts`: `validateGraph`, `pathsOverlap`, `withSerializingDeps`
  - `schedule.ts`: `schedule`, `effectiveConcurrency`, `graphStatus`
  - `transition.ts`: `transition`, `phaseOf`
  - `baseline.ts`: `computeBaseline`, `baselinePlan`
  - `engine.ts`: `runPlan`, `agentRunCap`
- `packages/shared`:
  - uudet skeemat: `BaselineFeaturesSchema`, `SessionsFileSchema`
  - `WorkItem.role` on valinnainen vain `final_verify`-työyksiköllä
  - konfiguraatioon `orchestration.baseline`
- `packages/state`: `sessions.json`-dokumentti.
- `ScriptedRuntime` sai `knownSessions`-option uudelleenkäynnistysskenaarioita varten.

**Päätökset (käyttäjä hyväksyi 2026-11-27, SPEC luvut 4, 9, 18 ja 20)**

- **v0.1 ajaa Test Authorin ja yhden loppureview'n peräkkäin** (vaihtoehto A1). Peruste: S-profiilin lattiaan kuuluvat hyväksymistestit ja review, ja molempien roolien promptit ovat jo olemassa. Muutos kasvattaa M7:ää.
- **Perustaso lasketaan SPEC-vaiheen jälkeen ja uudelleen suunnitelman jälkeen.** Säännöt ovat luvussa 9, ja kynnysarvot ovat konfiguraatiossa.
- **`sessions.json` tallentaa ryhmien sessiot.**
- **Samanaikaisuuden katto on pienin** työsuunnitelman, profiilin, konfiguraation ja version (1) katoista.
- **Toteutuksessa löytyneet ja luvun 9 kirjattuun linjaan sopivat tarkennukset** (kirjattu SPECiin, ilmoitettu raportissa):
  - Perustason työsuunnitelma kattaa APPROVEn jälkeisen työn, koska `plan` ja `critique` ajetaan PLAN-vaiheessa ennen tehtäviä.
  - `final_verify`-työyksiköllä ei ole roolia.
- **Glob-päällekkäisyys on konservatiivinen** (staattinen etuliite polkusegmenteittäin). Se sarjoittaa tarvittaessa liikaa mutta ei koskaan liian vähän. `sharedPaths` ei sarjoita, koska sen ristiriidat ratkaistaan yhdistämisessä (v0.2).
- **Rajapintaristiriita koskee vain `implement`-työyksiköitä.** Muuten Test Author sarjoittuisi jokaisen toteutuksen kanssa, vaikka Implementer ei SPECin mukaan odota hyväksymistestejä.
- **`mechanisms.critic` ja lattia:** `critique` ajetaan PLAN-vaiheessa, joten lippu ja M/L-lattia ratkaistaan M7:ssä. Lippu voittaa, koska sen tarkoitus on ablaatio.

**Avoimet asiat M4:n jälkeen**

- **Projektin vaihetta ei vielä tallenneta tiedostoon.** `runPlan` palauttaa lopputuloksen (`done`, `paused_limit`, `awaiting_user` tai `budget_exceeded`), ja kutsuja siirtää tilan `transition`-funktiolla. Tilan tallennus ja jatkaminen kuuluvat CLI:n kulkuun (M6). Luvun 4 tiedostolistassa ei ole tilatiedostoa, joten siitä tehdään SPEC-ehdotus M6:ssa.
- **Rajapintojen lukitus ennen rinnakkaista toteutusta ja `needs_update`** tulevat yhdistämisjonon kanssa v0.2:ssa.

## v0.1 M3: `runtime`-paketti (valmis 2026-11-27)

| DoD | Tila | Näyttö |
| --- | --- | --- |
| Skenaariotestit vihreänä | täyttyi | `tests/scenarios/runtime-sessions.test.ts` (`ScriptedRuntime` ja oikea `StateStore`): Implementer jatkaa sessiota tehtävästä toiseen; tarkistavat roolit aloittavat aina uuden session, eikä niiden sessiota voi jatkaa; epäkelpo tulos yritetään kerran uudelleen samassa sessiossa ja toinen epäonnistuminen on `invalid_output`; rajavirhe pysäyttää ajon `resetsAt`-ajan kanssa; transkripti tallentuu `.forge/log/runs/`-hakemistoon ja `agent.started`/`agent.finished`-tapahtumat käyttötietoineen tapahtumalokiin |
| Rajavirheet rakenteisista kentistä ja jokainen tunnettu viesti testattu | täyttyi | `packages/runtime/test/limits.test.ts`: hylätty `rate_limit_event`, viestin virhe `rate_limit` ja HTTP 429 luokitellaan ennen tekstiä; jokaiselle kuudelle viestimallille on testi, myös "You've hit your session limit" (thin-bugi); ylikuormitus ja 5xx ovat `environment` |
| `SdkRuntime` tilausautentikoinnilla, validointi, käytön kirjaus, session jatkaminen | täyttyi | `sdk-runtime.test.ts` (SDK-viestisarjat ilman mallikutsuja): optioiden muunnos (`tools`, `settingSources: []`, `outputFormat`, `resume`, `maxTurns`), `ANTHROPIC_API_KEY` poistetaan subscription-tilassa, työkalukutsut kulkevat `canUseTool`-politiikan kautta, käyttö ja `contextUsed`, uusintayritys samassa sessiossa, `max_turns`, käynnistysvirhe |
| Yksi oikea savutestiajo palauttaa skeeman mukaisen tuloksen ja jatkaa samaa sessiota | täyttyi | `node packages/runtime/smoke/session.ts`, kaksi Haiku 5.5 -kutsua: kutsu 1 palautti `{"word":"tangerine-47","remembered":true}`, ja kutsu 2 jatkoi samaa sessiota (`4d5c1a68-…`) ja palautti saman sanan. Tulos: `evals/smoke/results/m3-runtime-session-2026-11-27T15-25-21-169Z.json`, arvioitu hinta yhteensä noin 0,001 USD. Transkriptin `apiKeySource` on `none`, eli ajo käytti OAuth-tilausta eikä API-avainta |
| `pnpm test`, `pnpm typecheck`, `pnpm lint` | läpi | `pnpm test`: 13 testitiedostoa, 294 testiä, tyyppivirheitä 0; `pnpm typecheck` kattaa nyt myös `tests/`-hakemiston; lint päättyy koodiin 0; `node --test thin/test/*.test.mjs` 21/21 |

**Oikeat mallikutsut:** hyväksytty 2 kutsua Haiku 5.5:llä (enintään 4, jos uusintayritys tarvitaan); toteutui 2. Ensimmäinen ajoyritys kaatui ennen mallikutsua (ks. havainnot), eikä se kuluttanut käyttöä. Sen tulos on tallennettu: `evals/smoke/results/m3-runtime-session-2026-11-27T15-24-50-440Z.json`.

**Tiedostot**

- `packages/shared/src/schemas/agent.ts`: `UsageSchema`, `AgentFailureKindSchema`, `addUsage`.
- Konfiguraatioon lisättiin `agents.maxTurns.<rooli>` (oletukset `thin/flags.json`:sta, muille 30).
- `packages/runtime/src/`:
  - `types.ts`: `AgentRuntime`, `AgentRequest`, `AgentResult`, `RunRecorder`
  - `attempt.ts`: `runWithValidation`, yhteinen validointi ja uusintayritys
  - `limits.ts`: `classifyFailure`
  - `sdk-runtime.ts`, `scripted-runtime.ts`
  - `prompts.ts`: `loadRolePrompt`
  - `recorder.ts`: `storeRecorder`
- `packages/runtime/smoke/session.ts`.
- `tests/scenarios/runtime-sessions.test.ts` ja `tests/tsconfig.json`.

**Päätökset (käyttäjä hyväksyi 2026-11-27, SPEC luvut 2 ja 20)**

- **`AgentRequest` sai kentät** `systemPrompt`, `prompt`, `cwd`, `runId` ja `taskId`. Epäonnistuneella tuloksella on oma `AgentFailureKind` sekä `sessionId`, `transcriptRef` ja `resetsAt`.
- **Validointi ja yksi uusintayritys ovat Runtimessa**, joten sama logiikka koskee `SdkRuntime`- ja `ScriptedRuntime`-toteutusta.
- **Tarkistavan roolin session jatkaminen on ohjelmointivirhe**, ja se heittää poikkeuksen.
- **Ylikuormitus (`overloaded`, 5xx) on `environment`, ei `rate_limited`.**
- **Agentit eivät lataa käyttäjän eikä projektin Claude Code -asetuksia** (`settingSources: []`).
- **`tools` määrää käytettävissä olevat työkalut, eikä mitään hyväksytä automaattisesti.** Jokainen kutsu kulkee `canUseTool`-politiikan kautta, ja M5 lisää siihen polkurajat. Oletuspolitiikka sallii vain pyynnössä luetellut työkalut ja `StructuredOutput`-työkalun.
- **Riippuvuus:** `@anthropic-ai/claude-agent-sdk` 0.3.332, jonka mukana on Claude Code 2.1.332. Alustakohtainen binääri (noin 175 Mt ladattuna) tulee valinnaisena riippuvuutena ilman asennusskriptiä, ja pnpm asentaa SDK:n vertaisriippuvuudet (`@anthropic-ai/sdk`, `@modelcontextprotocol/sdk`) automaattisesti.

**Havainnot**

- **Ensimmäinen oikea ajo löysi virheen**, jota testit eivät nähneet: Zodin `z.toJSONSchema` tuottaa oletuksena draft-2020-12-viittauksen (`$schema`), ja Claude Code -CLI hylkää sen ennen mallikutsua. Korjaus: `outputJsonSchema` tuottaa draft-07:n ilman `$schema`-avainta, ja testi kiinnittää muodon. Tämä on esimerkki siitä, miksi komponenttisavu kuuluu DoD:hen.
- **SDK lisää `StructuredOutput`-työkalun itse**, kun `outputFormat` on annettu (transkriptissä `tools: ["StructuredOutput"]`, vaikka pyynnössä oli `[]`). Ohuessa versiossa se piti lisätä käsin.
- **OAuth-tokenilla SDK raportoi `apiKeySource: "none"`.** `/budget`-näkymän autentikointitieto (luku 3) on siksi johdettava tästä ja konfiguraation `auth.mode`-arvosta yhdessä.

**Avoimet asiat M3:n jälkeen**

- **Ohuen version rajavirhebugi** (`thin/lib/agent.mjs`) on yhä korjaamatta, koska ohutta versiota ei enää ajeta. Runtime luokittelee saman viestin oikein.
- **`limits.maxTokens` ei vielä vaikuta SDK-ajoon**, koska SDK:ssa ei ole suoraa vastinetta. Tokenibudjetit toteutetaan v0.4:ssä.
- **`apiKeySource` ei vielä kulje tulokseen.** Se näkyy transkriptissä, ja `/budget` (M6/M7) lukee sen sieltä tai lisää sen `agent.finished`-tapahtumaan.

## v0.1 M2: `state`-paketti (valmis 2026-11-27)

| DoD | Tila | Näyttö |
| --- | --- | --- |
| Testit `.forge/`-tiedostoille | täyttyi | `packages/state/test/store.test.ts`: kerrosrakenne, jokaisen tyypitetyn dokumentin (tasks, workplan, findings, deviations, requirements.yaml) kirjoitus ja luku, tekstitiedostot ja ADR:t, rikkinäinen tiedosto nimetään virheessä, polkukarkaamiset hylätään |
| Atomiset kirjoitukset | täyttyi | `atomic.test.ts`: luonti ja korvaus jättämättä väliaikaistiedostoja; epäonnistuminen ennen renamea säilyttää vanhan sisällön; `cleanupStaleTemp` |
| Tapahtumaloki gitin ulkopuolella | täyttyi | `store.test.ts` "creates the .forge layout and keeps the log out of git": oikealla `git status` -komennolla näkyvät vain `.forge/.gitignore` ja `.forge/spec.md`, eivät `log/events.jsonl` ja `log/runs/` |
| Keskeytetty kirjoitus | täyttyi | `atomic.test.ts` "interrupted write": lapsiprosessi kirjoittaa 1 Mt:n tiedostoa, ja se tapetaan SIGKILLillä 20 kertaa. Tiedosto on aina joko kokonaan vanha tai kokonaan uusi, ja 8/20 tappoa osui kesken kirjoituksen (väliaikaistiedosto jäi). Testi kaatui, kun atominen kirjoitus korvattiin suoralla kirjoituksella (tarkistettu käsin). `event-log.test.ts`: tapettu lisääjä jättää aina kelvollisen lokin, jossa seq on aukoton (10 kierrosta); katkennut viimeinen rivi katkaistaan ja kirjataan `log.recovered`-tapahtumana; rikkinäinen keskirivi ja aukko seq:ssä ovat virheitä |
| Tapahtuma ennen tilamuutosta | täyttyi | `store.test.ts` "commit": tapahtuma kirjataan ennen tiedostoja; virheellinen kirjoitus ei kirjoita mitään, ei edes tapahtumaa; tiedostokirjoituksen epäonnistuessa tapahtuma jää lokiin |
| `pnpm test`, `pnpm typecheck`, `pnpm lint` | läpi | `pnpm test`: 9 testitiedostoa, 189 testiä, tyyppivirheitä 0; typecheck ja lint päättyvät koodiin 0; `node --test thin/test/*.test.mjs` 21/21 |

Savuajoja ja mallikutsuja ei tehty, eikä niitä tarvittu.

**Tiedostot:** `packages/state/src/` (`paths.ts`, `atomic.ts`, `event-log.ts`, `store.ts`, `errors.ts`) ja `packages/state/test/` (testit sekä `fixtures/` lapsiprosessiskripteille, jotka Node 26 ajaa suoraan TypeScriptinä).

**Päätökset (käyttäjä hyväksyi 2026-11-27, SPEC luvut 4 ja 20)**

- Ohitussääntö on `.forge/.gitignore`-tiedostossa (`log/`), joten projektin omaa `.gitignore`-tiedostoa ei muokata.
- Katkennut viimeinen lokirivi katkaistaan avattaessa, ja `log.recovered`-tapahtuma kirjaa pudotettujen tavujen määrän ja ensimmäisen kilotavun.
- `questions.json`- ja `criteria.yaml`-skeemat tulevat M6:ssa.
- **`StateStore.commit(event, writes)` on ainoa tapa muuttaa tilaa.** Se validoi kaikki kirjoitukset, kirjaa sitten tapahtuman ja kirjoittaa lopuksi tiedostot atomisesti. Transkriptit kirjoitetaan erikseen `appendRunRecord`-metodilla, koska ne ovat lokia eivätkä tilaa.
- Epäonnistunut lisäys merkitsee lokin rikkinäiseksi, ja seuraavat lisäykset epäonnistuvat, kunnes loki avataan uudelleen ja katkennut rivi korjataan.

**Havainnot**

- SIGKILL ei katkaise ytimessä jo käynnissä olevaa `write()`-kutsua, joten tapettu lisääjä ei käytännössä jätä katkennutta riviä (0/10 sekä 64 kt:n että 1 Mt:n tapahtumilla). Katkennut rivi syntyy virtakatkosta, käyttöjärjestelmän kaatumisesta tai täydestä levystä, ja sen käsittely on testattu deterministisesti.

**Avoimet asiat M2:n jälkeen**

- Lukkotiedostoa kahden Forge-prosessin estämiseksi samassa projektissa ei ole. Asia päätetään CLI:n kanssa M6:ssa.
- Jos tiedoston kirjoitus epäonnistuu tapahtuman jälkeen, tapahtuma jää lokiin ilman tilamuutosta. Tämä on hyväksytty ristiriita v0.4:ään asti, jolloin tila rakennetaan lokista (SPEC luku 4).

## v0.1 M1: monorepo ja `shared`-paketti (valmis 2026-11-27)

| DoD | Tila | Näyttö |
| --- | --- | --- |
| Skeemojen yksikkötestit vihreänä | täyttyi | `packages/shared/test/schemas.test.ts`: jokaiselle luvun 4 ja 9 skeemalle kelvollinen esimerkki ja keskeiset hylkäykset sekä tyyppitestit (`expectTypeOf`), jotka osoittavat, että tyypit johdetaan skeemoista |
| Konfiguraation yksikkötestit vihreänä | täyttyi | `config.test.ts`: oletukset, kerrokset (oletukset ← globaali ← projekti), tiedoston ja avaimen nimeävät virheet, rikkinäinen YAML, repon `forge.config.yaml` on sama kuin oletukset |
| Mekanismiliput ja kokoprofiilit | täyttyi | `mechanisms.test.ts` (täsmälleen luvun 14 kahdeksan lippua, oletuksena päällä, turvarajat eivät ole lippuja), `profiles.test.ts` (lattiat kasautuvat, katot 2/3/4), `roles.test.ts` |
| `pnpm test`, `pnpm typecheck`, `pnpm lint` | läpi | `pnpm test`: 5 testitiedostoa, 131 testiä, tyyppivirheitä 0; `pnpm typecheck` ja `pnpm lint` päättyvät koodiin 0. Tyyppitestin rikottu versio kaatui typecheckiin (tarkistettu käsin) |
| Ohuen version testit eivät rikkoutuneet | läpi | `node --test thin/test/*.test.mjs`: 21/21; `node thin/lint.mjs`: lint ok |

Savuajoja ja mallikutsuja ei tehty, eikä niitä tarvittu.

**Tiedostot**

- Juuri: `package.json` (pnpm 12.23.0, Node ≥ 24), `pnpm-workspace.yaml`, `tsconfig.base.json` (strict, `noUncheckedIndexedAccess`, `erasableSyntaxOnly`, noEmit), `vitest.config.ts`, `eslint.config.js` ja `forge.config.yaml`.
- `packages/shared/src/`:
  - `schemas/` (common, requirement, task, finding, deviation, event, workplan)
  - `roles.ts` (roolikatalogi, `MODEL_IDS`)
  - `profiles.ts` (`PROFILES`, `profileSteps`)
  - `config/` (`ForgeConfigSchema`, `loadConfig`, `parseConfig`, `mergeConfig`, `ConfigError`, mekanismiliput)

**Päätökset (käyttäjä hyväksyi 2026-11-27)**

- **M1–M8-jakoa säädettiin** (SPEC luvut 18 ja 20):
  - Gate Runner siirtyy M7:ään.
  - Polkurajat, hookit ja diff-tarkistus siirtyvät M5:een tiedosto-oikeuksien kanssa.
  - Ensimmäinen CLI-savuspeksi tehdään M6:ssa.
  - cli-bank ajetaan M8:ssa, ja "menee läpi" tarkoittaa DONE-tilaa Forgen omilla porteilla ilman piilotettua testisarjaa.
  - M3:n DoD:hen lisättiin rajaviestien luokitus.
- **SPEC-tarkennukset:**
  - `RoleId`, `ArtifactRef`, `FailureKind` ja `TaskGraphFile` (`sharedPaths` tallennetaan `tasks.json`:iin) määriteltiin.
  - `Task.acceptance` ja `WorkItem.status: needs_update` lisättiin.
  - `build.agentRuns` on oletuksena 20/3/60.
  - `orchestration.maxConcurrency` on valinnainen, ja `orchestration.baseline` määritellään M4:ssä.
- **Riippuvuudet:** `zod` 4.6.7 ja `yaml` 2.9.1; kehityksessä `typescript` 6.0.3, `vitest` 5.1.2, `@types/node`, `eslint` 10, `@eslint/js` ja `typescript-eslint` 8.74. TypeScript on kiinnitetty 6.0:aan, koska typescript-eslint 8 tukee vain versioita `<6.1`. pnpm asennettiin globaalisti nvm:n Node 26:een (`npm install -g pnpm@12.23.0`), koska Node 26:ssa ei ole corepackia.
- **Ei build-vaihetta:** pakettien `exports` osoittaa `src/*.ts`-tiedostoihin, ja tuonnit käyttävät `.ts`-päätteitä (`erasableSyntaxOnly`), jotta Node 26 voi ajaa ne suoraan tyyppien poistolla. Build-tarve arvioidaan uudelleen, kun CLI:tä ajetaan (M6).
- **Konfiguraatio on tiukka:** tuntematon avain on virhe, jotta väärin kirjoitettu mekanismilippu ei hiljaa mitätöi ablaatiota. Jokainen kerros validoidaan erikseen, jotta virhe nimeää oikean tiedoston.
- **Skeemoissa tarkistetaan vain yhden olion invariantit, jotka SPEC nimeää:**
  - Tarkistavilla rooleilla (`reviewer`, `test-author`, `critic`, `judge`, `ui-reviewer`) on aina `session: "new"`.
  - `test`-poikkeama nimeää testit.
  - Graafin validointi (syklit, lattiat, katot, profiilin etäisyys) on Enginen tehtävä (M4 ja v0.3).
- **`requirementIds` käyttää `REQ-<n>`-muotoa** myös `Task`- ja `Finding`-olioissa. SPECin `string[]` on tulkittu vaatimustunnisteiksi.

**Avoimet asiat M1:n jälkeen**

- `proposer-unconventional`:n oletusmalliksi valittiin Opus. SPEC luku 6 sanoo "Opus / Sonnet", ja tarkka valinta tehdään Arenassa (v0.7).
- `maxTurns` roolikohtaisesti (ohuessa versiossa `thin/flags.json`) ei ole vielä konfiguraatiossa. Se lisätään M3:ssa `AgentRequest.limits`-rajapinnan kanssa.

## K4: kolmen haaran vertailu (päätetty 2026-11-27)

**Päätetty 2026-11-27, 25/27 ajoa.** Tulokset: `evals/results/k4/README.md` ja `summary.md`; mekanismit: `evals/mechanisms.md`.

| Asia | Tila | Näyttö |
| --- | --- | --- |
| task-flow-speksi ja piilotettu sarja checkoutissa | commitoitu | commit "v0.0 K4 prep: holdout spec task-flow …" |
| K4:n valmistelun prompti- ja `thin/`-muutokset | commitoitu | commit "v0.0 K4 prep: prompt-reader and critic 0.0.2 …"; `node --test thin/test/*.test.mjs` → 15/15, `node thin/lint.mjs` → lint ok |
| Käyttäjän tarkistukset (piilotetut sarjat, promptimuutos) | tehty | käyttäjä vahvisti 2026-11-17 |
| SPEC: kolme speksiä, B:n syöte, mallit, rajapintavirheet | hyväksytty ja muutettu | SPEC luvut 14, 18 ja 20 ("Tarkennukset K4:ää varten") |
| `evals/specs/README.md` ja CLAUDE.md (K4, task-flow komentoihin, K4-komennot) | hyväksytty ja muutettu | |
| Ajotyökalut | valmis | `evals/k4/run.sh`, `status.mjs`, `summarize.mjs`, `lib/`; `node --test evals/k4/test/*.test.mjs` → 10/10 (tynkä-docker, ei mallikutsuja); `--dry-run` kaikille haaroille oikeassa repossa |
| Ajosuunnitelma | hyväksytty | `evals/k4/README.md`: järjestys, neljä osaa, kesto, keskeytykset |
| Osa 1: cli-bank, 9 ajoa | **valmis 2026-11-18** | `evals/results/k4/README.md`, `summary.md`: mediaani A 82,9 %, B 100 %, C 97,1 %. B vs. A +17,1 pp on tulos, C vs. B −2,9 pp ei ole tulos (vaihteluväli 11,4 pp). Rajapintavirheitä 0 |
| Ohuen version korjaus osan 1 havaintojen perusteella (0.0.1-thin) | **valmis 2026-11-18** | ks. alla "Prosessikorjaus 0.0.1-thin" |
| Osa 2: library-api, 9 ajoa (0.0.1-thin) | **valmis 2026-11-19** | mediaani A 96,8 %, B 100 %, C 100 %. Yksikään ero ei ole tulos, koska kaikki haarat ovat lähellä kattoa. C-3 ja B-3 ajettiin uudelleen, koska C-3 oli pysähtynyt käyttörajaan |
| Osat 3–4: task-flow, 9 ajoa (0.0.1-thin) | **7/9, päätetty 2026-11-27** | mediaani A 84,6 % (79,5–84,6 %), B 100 % (vain B-1), C 100 % (92,3–100 %). B vs. A ja C vs. A +15,4 pp ovat tuloksia, C vs. B ei ole. B-2 ja B-3 pysähtyivät käyttörajaan, ja käyttäjä päätti olla ajamatta niitä |
| Yhteenveto, `evals/mechanisms.md`, päätös | **valmis 2026-11-27** | `evals/results/k4/summary.md` ja `README.md` (osat 1–3, havainnot 1–8, päätös); `evals/mechanisms.md`; päätös myös SPEC luvussa 18 ja kohdassa Päätökset |
| `thin/`-bugi (korjataan omassa sessiossaan) | avoin | `thin/lib/agent.mjs` ei tunnista viestiä "You've hit your session limit" rajavirheeksi, vaan ajo päätyy tilaan STOPPED. K4-työkalu kiertää tämän lukemalla pysähdyksen syyn (`evals/k4/lib/k4.mjs`) |

**Osan 1 havainnot (yksityiskohdat: `evals/results/k4/README.md`)**

- **IMPROVE-umpikuja kaikissa kolmessa C-ajossa:** Test Authorin hyväksymistesteissä oli 1–3 virheellistä testiä. Implementer tunnisti ne, mutta VERIFY-virhe ohjautuu vain Implementerille, joten molemmat kierrokset kuluivat ilman muutoksia. Ajo päättyi tilaan `DONE_WITH_OPEN_ISSUES`, eikä Reviewer ajautunut kertaakaan. *Korjattu 2026-11-18 versiossa 0.0.1-thin (ks. alla). Käyttäjä päätti korjata prosessin ennen osia 2–4.*
- **Intake ei aina kysy kaikkea:** C-1 ei kysynyt CSV-erottimesta (sama kuin K3:ssa), ja oletus siirtyi B-1:n speksiin.
- **Työkalukorjaus:** K4:n ajotyökalu ei tuntenut lopputiloja `DONE_WITH_OPEN_ISSUES` ja `AWAITING_USER`. Korjattu commitissa `5b68726`, ja C-1 pisteytettiin uudelleen ajamatta sitä uudestaan.

**Prosessikorjaus 0.0.1-thin (2026-11-18)**

Peruste on osan 1 havainnot (`evals/results/k4/README.md`, "Havainnot" 1 ja 2). Muutokset tehtiin sessiossa, joka ei lukenut piilotettuja sarjoja, holdout-speksiä eikä `spec.md`- tai `answers.md`-tiedostoja. Mallikutsuja ei tehty.

| Muutos | Näyttö |
| --- | --- |
| SPEC: testivirheväite (luvut 4, 5, 10, 11), Reviewer vähintään kerran, buildin agenttiajojen katto (luku 3), luku 20 | käyttäjä hyväksyi 2026-11-18; `docs/SPEC.md` |
| `thin/run.mjs`: Implementerin `kind: test` -väite menee Test Authorille tyhjällä kontekstilla, kiista Reviewerille ja Reviewerin tuomio sitovana Test Authorille tai Implementerille. Reviewer ajetaan viimeistään viimeisellä kierroksella, vaikka portit olisivat punaisia. IMPROVE-vaiheen poikkeamat tallennetaan (ennen ne katosivat). `FORGE_VERSION` 0.0.1-thin | skenaariotestit "a test claim from the implementer goes to a fresh test author…", "a test claim the test author rejects is judged by the reviewer…", "the reviewer runs once at the last round even when the acceptance tests stay red", "a test claim made during IMPROVE is recorded; an unresolved dispute stays open" |
| Agenttiajojen katto `min(ceiling, base + perTask × tehtävät)`, `flags.json`: `agentRuns: {base: 20, perTask: 3, ceiling: 60}` (korvaa kiinteän arvon 30) | `thin/lib/budget.mjs`; yksikkötesti "budget: …", skenaario "the agent run budget grows with the planned task count and still stops the run" |
| Roolit: `implementer` 0.0.2, `test-author` 0.0.2, `reviewer` 0.0.2, `prompt-reader` 0.0.3 | `prompts/CHANGELOG.md` |
| Tarkistukset | `node --test thin/test/*.test.mjs` → 21/21, `node thin/lint.mjs` → lint ok, `node --test evals/k4/test/*.test.mjs` → 11/11 (lopputiloja ja exit-koodeja ei muutettu) |

**Versiot K4:n tuloksissa:** cli-bankin C- ja B-tulokset (osa 1) on ajettu korjaamattomalla versiolla 0.0.0-thin ja promptiversioilla `prompt-reader` 0.0.2, `test-author` / `implementer` / `reviewer` 0.0.1. library-api ja task-flow ajetaan korjatulla versiolla 0.0.1-thin. Versio näkyy jokaisen C-tuloksen `meta.json`:ssa (`forgeVersion`, `promptVersions`). Koska C:n prosessi vaihtuu speksien välillä, yhteenvedossa C:tä ei saa yhdistää speksien yli ilman versiomerkintää. cli-bankin C-tulos kuvaa vanhaa prosessia.

**Ajotyökalujen päätökset**

- **Yksi komento per solu.** `evals/k4/run.sh <haara> <speksi> <toisto>` ajaa yhden solun ja pisteyttää sen heti. Tulokset menevät kansioon `evals/results/k4/<speksi>/<haara>-<toisto>/`, työkansiot ja A:n ja B:n transkriptit kansioon `~/forge-runs/k4/` repon ulkopuolelle.
- **B odottaa C:tä.** B ei käynnisty, ennen kuin saman toiston C on pisteytetty ja sen `spec.md` on tallessa. Jos C pysähtyy ennen speksiä, B jää estetyksi, ja asiasta päätetään erikseen.
- **Kysymykseen päättyvä A- tai B-ajo** jatkuu kerran kiinteällä vastauksella. Sääntö on sama molemmille haaroille, ja jatko kirjataan.
- **Valideja tuloksia** ovat `done`, `open_issues` (C valmis avoimin löydöksin) ja `stopped` (C pysähtyi), ja ne pisteytetään. `paused_limit` ja `error` ajetaan alusta `--retry`-lipulla, jolloin edellinen yritys arkistoidaan.
- **Commitoimattomat muutokset estävät ajon.** `run.sh` kieltäytyy, jos `prompts/`-, `thin/`-, `evals/specs/`-, `evals/k4/`-, `evals/hidden/`- tai `evals/runner/`-hakemistossa on commitoimattomia muutoksia. Testit ohittavat tarkistuksen `K4_ALLOW_DIRTY=1`:llä.
- **Rajapintatarkistus** on automaattinen esiluokittelu (`interface_error`, `suspect`, `ok`). `suspect` tarkistetaan käsin, ja päätös kirjataan `meta.json`:iin (`interfaceCheck.manual`).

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

## Valmistelu K4:ää varten (2026-11-17)

Arvion jälkeen tunnistettiin vinoumia, jotka vääristäisivät K4:n vertailua. Korjatut:

| Asia | Korjaus | Näyttö |
| --- | --- | --- |
| Eval-tiedon vuoto roolipromptteihin | `prompt-reader` ja `critic` 0.0.2: speksikohtaiset esimerkit poistettu; Criticin vakavuusluokitus tarkennettu K3:n havainnon perusteella | `prompts/CHANGELOG.md` |
| `rm -rf` -esto liian laaja | Sallittu vain, kun jokainen kohde on `/tmp`-hakemiston alla; seuraa `cd`-komentoja | `thin/test/units.test.mjs` ("dangerous commands") |
| Ei linttiä `thin/`-koodille | `thin/lint.mjs`: syntaksi, käyttämättömät importit, välilyönnit; ajetaan myös testinä. Löysi yhden käyttämättömän importin | `node thin/lint.mjs` → lint ok |
| Interaktiivista tilaa ei testattu | Skenaariotesti: kysymykset, specin korjauspyyntö, suunnitelman muutospyyntö ja `/approve`. Interaktiivinen polku toimii myös putkitetulla stdinillä (`FORGE_INTERACTIVE_STDIN=1`, vain testejä varten) | `thin/test/scenarios.test.mjs` ("interactive mode") |
| Ei sääntöä vuodon estämiseksi jatkossa | CLAUDE.md:n eval-sääntöihin: promptimuutokset perustellaan virhelokilla tai eval-tuloksilla, ei piilotettujen sarjojen sisällöllä; sama sessio ei sekä lue piilotettuja sarjoja että muokkaa promptteja | CLAUDE.md |

Testit: `node --test thin/test/*.test.mjs` → 15/15, `node thin/lint.mjs` → lint ok.

**Rajoitus:** vuotokatselmuksen teki sama sessio, joka kirjoitti piilotetut sarjat (uuden säännön vastaisesti, koska korjattava vuoto syntyi juuri tässä sessiossa). Siksi käyttäjän tai toisen session kannattaa tarkistaa muutos (kohta 5 alla).

**Käyttäjän päätökset ja tehtävät ennen K4:ää**

1. **Holdout-speksi (päätös ja työ).** Kolmas speksi, jota promptien kirjoittaja ei ole nähnyt. Käyttäjä kirjoittaa `prompt.md`:n ja `answers.md`:n (tuotepäätökset). Uusi Claude Code -sessio kirjoittaa `interface.md`:n, `spec.md`:n, piilotetun sarjan, referenssin ja rikotut versiot K2:n työkaluilla, eikä lue `prompts/`- tai `thin/`-hakemistoa eikä muokkaa niitä.
   **Tehty 2026-11-17: `task-flow`** (TaskFlow-verkkosovellus, kokoprofiili L). Sessio ei lukenut eikä muokannut `prompts/`- tai `thin/`-hakemistoa.
   - **Speksi:** `evals/specs/task-flow/interface.md` ja `spec.md` (REQ-1–REQ-29).
   - **Piilotettu sarja:** `evals/hidden/task-flow/`, 39 testiä REQ-1–REQ-23:lle. Lisäksi `reference/`, jossa on `node:sqlite` ja yksinkertainen HTML-käyttöliittymä, ja 26 rikottua versiota.
   - **Pisteytys:** `score.mjs` asentaa task-flow'n samoin kuin library-apin.
   - **Näyttö:**
     - `node evals/hidden/validate.mjs task-flow` → VALID, referenssi 39/39 ja 26/26 rikottua versiota kaatui.
     - Referenssi kontissa vielä 3 × 39/39.
     - Korjauksia ei tarvittu (`evals/hidden/task-flow/VALIDATION.md`).
   - **Käyttäjän hyväksymät linjaukset:**
     - Vain API ja HTML-savutesti, eli UI-vaatimuksia (REQ-25–REQ-27) ei pisteytetä.
     - Aikavyöhyke testataan TZ-tempulla ilman kellon ohjausta, joten UTC-päivän käyttö jää yleensä huomaamatta.
     - Due-suodatin kiinnitetään `dueFrom`/`dueTo`-parametreiksi, ja olematon projekti on 404.
   - **Tulkinta:** rajapinnan kiinnitys on mittaussopimus eikä intake-vastaus. Siksi `interface.md` ohittaa `answers.md`:n lauseen, jonka mukaan API:n muoto on toteuttajan päätös. Tuotekäytös (trimmaus, aikavyöhyke, oletukset ym.) on vain `answers.md`:ssä ja `spec.md`:ssä.
2. **Mallipariteetti (päätös).** *Hyväksytty 2026-11-17 suosituksen mukaan (SPEC luku 14).* K1:ssä haara A ajettiin Sonnetilla, ja C käyttää Opusta neljässä roolissa. Suositus: A ja B ajetaan `--model opus` -lipulla (paras tavallinen Claude Code), ja C ajetaan ennallaan.
3. **Haaran B syöte (päätös).** *Hyväksytty 2026-11-17 suosituksen mukaan (SPEC luku 14, `evals/specs/README.md`).* Suositus: B saa saman toiston C-ajon intakessa tuottaman `spec.md`:n ja `interface.md`:n (SPECin "hyväksytty spec.md"). Silloin B vs. C mittaa vain orkestrointia. Vaihtoehto on nykyinen käsin kirjoitettu spec.md, joka on intaken laadun yläraja; se kirjataan silloin rajoitukseksi.
4. **Piilotettujen sarjojen ihmistarkistus.** *Tehty 2026-11-17 (käyttäjä).* `evals/specs/*/answers.md` ja testien nimet (`grep '^test(' evals/hidden/*/tests/*.test.mjs`), noin 15 minuuttia.
5. **Promptimuutoksen tarkistus.** *Tehty 2026-11-17 (käyttäjä).* `git diff` tiedostoille `prompts/roles/prompt-reader.md` ja `prompts/roles/critic.md`, noin 5 minuuttia.
6. **K4 omaan sessioonsa.** *Valmistelu tehty 2026-11-17, ajot tekemättä (ks. K4-osio).* Päivitä CLAUDE.md:n virstanpylvääksi K4. Ajomäärä: 3 haaraa × 3 speksiä × 3 toistoa = 27 ajoa; C-ajo on noin 13 agenttiajoa ja 10–20 minuuttia, A- ja B-ajot 1–5 minuuttia. Ajot jaetaan usealle päivälle.

## Päätökset

**2026-11-27: jatko K4:n jälkeen (käyttäjän päätös)**

- **Engine rakennetaan**, vaikka ohut versio ei voittanut haaraa B millään speksillä. Mediaanit A/B/C: cli-bank 82,9 / 100 / 97,1 %, library-api 96,8 / 100 / 100 %, task-flow 84,6 / 100 (1 ajo) / 100 %. Haarat B ja C olivat kaikilla speksillä katon tuntumassa, joten speksit eivät erotelleet orkestroinnin hyötyä. Intaken hyöty (B vs. A) näkyi cli-bankissa ja task-flow'ssa.
- **K4 päätetään 25/27 ajoon.** Kaksi puuttuvaa B-ajoa eivät olisi muuttaneet johtopäätöstä, ja täysi vertailu vei käyttörajojen takia noin viikon.
- **SPEC v1.2:** kiinteä vaiheputki korvataan työgraafilla. PM kokoaa työsuunnitelman roolikatalogista deterministisen perustason lattian ja kattojen sisällä, ja riippumattomat agentit työskentelevät samanaikaisesti: Test Author yhtä aikaa Implementerin kanssa, Reviewer heti yhdistämisen jälkeen ja useampi Implementer rinnakkain. Uusi versiojako on v0.1 ydin, v0.2 laatu ja samanaikaisuus, v0.3 dynaaminen orkestrointi, v0.4 kestävyys, v0.5 Existing Project Mode, v0.6 interaktiivisuus ja v0.7 Arena.
- **Kevyempi mittaaminen (tietoinen kompromissi):** versioiden välillä ajetaan vain komponentti- ja päästä päähän -savuajoja savuspekseillä. Täysi kolmen haaran vertailu ajetaan tarkistuspisteissä v0.3:n ja v0.5:n lopussa, ja niissä on mukana ainakin yksi vaikeampi speksi. Mekanismi voi tulla versioon ilman eval-näyttöä, jos se merkitään rekisteriin tilaan "ei näyttöä".

**K3**

- **Rooleja ajetaan komennolla `claude -p --agents <roolit> --agent <rooli> --json-schema <skeema> --settings <hook>`** litteästi, eli jokainen rooli on oma prosessinsa. `StructuredOutput` lisätään jokaisen roolin työkaluihin; ilman sitä `--json-schema` ei palauta tulosta (todennettu savutestillä).
- **Polkurajojen kerrokset v0.0:ssa:** PreToolUse-hook (Write/Edit/MultiEdit/NotebookEdit-polut ja vaaralliset Bash-komennot) sekä diff-tarkistus jokaisen agenttiajon jälkeen. Engine tekee checkpointin juuri ennen jokaista ajoa, joten diff näyttää vain agentin muutokset. Tiedosto-oikeudet roolin mukaan tulevat v0.1:n M5:ssä.
- **`answers.md` välitetään stdinin kautta** eikä koskaan kontin levylle. Vain vastaajasimulaattori saa sen, ja vain kysytyt kysymykset (käyttäjän hyväksymä).
- **Prompt Reader kirjoittaa myös vaatimukset** (ei Spec Analystia v0.0:ssa, käyttäjän hyväksymä). Vaatimukset tallennetaan `requirements.json`-muodossa, koska v0.0:ssa ei ole YAML-riippuvuutta.
- **Tehtäväkohtaiset portit:** setup, build, typecheck, lint ja unit. Hyväksymistestit ajetaan vasta VERIFYssä, koska S-profiilissa ei ole skeletonia ja hyväksymistestit epäonnistuvat, kunnes kaikki tehtävät on tehty.
- **Mallitunnisteet ovat aliaksia** (`opus`, `sonnet`) roolitiedostojen frontmatterissa. Tarkat tunnisteet näkyvät ajon raportissa.

**K2**

- **Rajapinta on eri asia kuin vaatimukset.** `interface.md` (käynnistys, komento tai reitit, JSON-muoto, virhestatukset) annetaan kaikille haaroille, myös A:lle promptin perään. Epäselvien kohtien vastaukset ovat vain `answers.md`:ssä ja `spec.md`:ssä. Käyttäjä hyväksyi intake-vastaukset 2026-11-17.
- **Haaran B syöte** on valmis `spec.md` + `interface.md`, jotta toistot ovat vertailukelpoisia. *Korvattu K4:ssä 2026-11-17: B saa saman toiston C-ajon `spec.md`:n (SPEC luku 14).* Ohut versio (C) tuottaa oman speksinsä intakessa, ja sen kysymyksiin vastataan `answers.md`:n perusteella.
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

- **Avoin `thin/`-bugi:** `thin/lib/agent.mjs` ei tunnista viestiä "You've hit your session limit" rajaksi. Ohutta versiota ei enää ajeta K4:ssä, joten korjaus on tarpeen vain, jos sitä käytetään v0.1:n vertailukohtana.
- **Ohuen version tunnetut puutteet K4:ää varten:** ajoa ei voi jatkaa keskeytyksen jälkeen, ja rajavirhe pysäyttää ajon (`PAUSED_LIMIT`, exit 3). *Hoidettu ajoskriptissä:* `evals/k4/run.sh` tunnistaa tilanteen (exit 3), ja toisto ajetaan alusta `--retry`-lipulla. Agenttiajojen katto skaalautuu 2026-11-18 alkaen tehtävien määrän mukaan (0.0.1-thin, `base` 20 + 3 per tehtävä, enintään 60).
- **Piilotettujen sarjojen muutokset:** käyttäjä tarkisti sarjat 2026-11-17. Ensimmäisen K4-ajon jälkeen sarjaa ei saa muuttaa ilman hyväksyntää.
- **Rajapinnan noudattaminen K4:ssä:** K1:n tuotokset saivat 0 pistettä, koska rajapintaa ei ollut annettu. K4:ssä jokainen haara saa `interface.md`:n. Jos haara silti rikkoo rajapinnan, tulos on 0, ja se on kirjattava erikseen, jotta rajapintavirhettä ei tulkita toiminnalliseksi virheeksi.
- **K4:n dokumentit päivitettävä ennen ajoja:** *tehty 2026-11-17 (SPEC luvut 14, 18 ja 20, `evals/specs/README.md`, CLAUDE.md).*
  - **Speksien määrä:** SPECin K4-rivi ja DoD puhuvat kahdesta speksistä, mutta task-flow on kolmas.
  - **Haaran B syöte:** jos kohdan 3 suositus hyväksytään (B saa C:n intakessa syntyneen `spec.md`:n), muutos koskee SPEC luvun 14 haaramäärittelyä, `evals/specs/README.md`:tä ja K2-päätöstä "Haaran B syöte". Käsin kirjoitetut `spec.md`:t jäävät silloin REQ-luetteloiksi, joihin piilotettujen testien tunnisteet viittaavat.
  - **Mallit:** kohdan 2 mallivalinnalla C:n Implementer (Sonnet) koodaa heikommalla mallilla kuin A ja B (Opus). C:n voitto on silloin konservatiivinen tulos, mutta C:n tappiota ei voi erottaa mallierosta.
- **K4:n käyttö:** käyttäjä hyväksyi ajosuunnitelman (27 ajoa) 2026-11-17. Ajot tehdään neljässä osassa (`evals/k4/README.md`).
- **Sokkoreviewer** jätettiin pois K4:stä, koska se ei kuulu DoD:hen. Siksi task-flow'n UI-vaatimuksia (REQ-25–27) ja projektien omia testejä tai READMEa ei arvioida K4:ssä.
- **SQLite bind-mountilla:** SQLite:n WAL-tila ei toimi macOS:n bind-mount-levyllä (`disk I/O error`). K2:n pisteytysskriptin on ajettava tietokantaa käyttävät toteutukset (esim. CRUD-API) kontin omalla levyllä.
- **Mekanismikandidaatit** (toistuvat puutteet, failures.md:n yhteenveto) tulkitaan vasta K4:ssä `evals/mechanisms.md`:ssä.
