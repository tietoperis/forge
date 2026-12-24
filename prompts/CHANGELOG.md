# Promptien muutosloki

## 0.0.1 (2026-11-17, v0.0 K3)

- Ensimmäinen versio: `constitution.md` sekä roolit `prompt-reader`, `architect`, `critic`, `test-author`, `implementer` ja `reviewer` (SPEC luku 16).
- v0.0:n rajaus: Prompt Reader kirjoittaa myös vaatimukset (Spec Analyst -roolia ei ole v0.0:ssa). Käyttäjä hyväksyi tämän 2026-11-17.
- Tiedostot ovat englanniksi, koska ne annetaan agenteille sellaisinaan.

## 0.0.2 (2026-11-17, v0.0 K3:n jälkeen, ennen K4:ää)

**Syy: eval-vuodon poisto.** Versio 0.0.1 kirjoitettiin samassa sessiossa kuin piilotetut testisarjat, ja kahdessa roolissa oli esimerkkejä, jotka vastasivat suoraan sarjojen painopisteitä. Esimerkit on poistettu, ja tilalle on kirjoitettu yleinen menetelmä. Jäljelle jäävät ohjeet perustuvat `evals/failures.md`:n toistuviin puutteisiin (SPEC periaate 6), eivät testisarjoihin.

- `prompt-reader` 0.0.2: `gap`-kuvauksesta poistettu luettelo "input formats, error behaviour, limits, persistence, concurrency, deletion" ja kysymysohjeesta esimerkit "number and date formats, what happens to invalid input, concurrent requests". Tilalle tuli yleinen läpikäynti: syötteet, tulosteet, mikä voi mennä vikaan ja mitä säilytetylle datalle tapahtuu. Peruste: failures.md, toistuva puute 1 (oletukset tehdään hiljaa; P1, P3, P4, P6) ja 6 (ristiriidat ratkaistaan itse; P4, P6).
- `critic` 0.0.2: vikatilalista "invalid input, edge cases in formats, concurrency, persistence" korvattu ohjeella "failure modes that the requirements imply but the plan does not handle".
- `critic` 0.0.2: vakavuusluokka `critical` kattaa nyt myös viat, jotka estäisivät buildin valmistumisen (esim. portti, joka ei voi mennä läpi ennen myöhempää tehtävää). Peruste: K3:n ajossa Critic luokitteli juuri tällaisen vian (F-3) alhaiseksi.
- Ennallaan: `test-author` ja `reviewer` ohjaavat reunatapauksiin vain vaatimusten omien hyväksymisehtojen kautta. Muissa rooleissa ei ollut speksikohtaisia esimerkkejä.
- K3:n DoD-ajo (`evals/results/k3/`) tehtiin versioilla 0.0.1. K4 ajetaan versioilla 0.0.2.

## 0.0.3 / 0.0.2 (2026-11-18, K4:n osan 1 jälkeen, ennen osia 2–4)

**Syy: K4:n osan 1 (cli-bank) eval-tulosten yhteenveto,** `evals/results/k4/README.md`, kohta "Havainnot" 1 ja 2. Muutokset on tehty sessiossa, joka ei lukenut piilotettuja testisarjoja, holdout-speksiä, `spec.md`- eikä `answers.md`-tiedostoja. Prosessimuutokset ovat `thin/run.mjs`:ssä (`FORGE_VERSION` 0.0.1-thin).

- `implementer` 0.0.2: uusi poikkeamalaji `kind: test`, johon kirjataan testit ja väite. Peruste: havainto 2. Kaikissa kolmessa C-ajossa Implementer raportoi virheelliset hyväksymistestit lajilla `requirement`, koska testivirheelle ei ollut omaa lajia, eikä silmukka vienyt väitettä eteenpäin.
- `test-author` 0.0.2:
  - Odotetut arvot johdetaan näkyvästi vaatimuksesta ja testin omasta syötteestä.
  - Testin syötteen pitää olla kelvollinen muiden vaatimusten kannalta.
  - Ennen palautusta testit tarkistetaan ristiin.
  - Uusi osio "Fixing tests": tuomiot `test_fixed` / `test_correct` ja Reviewerin sitova tuomio.
  - Peruste: havainto 2. Virheellisiä testejä oli 1–3 joka toistossa: laskuvirhe odotetussa arvossa, rivinumeroa ei laskettu oikein, syöte rikkoi toista vaatimusta ja apufunktiota kutsuttiin väärin.
  - Erillistä validointiajoa ei lisätty, koska se maksaisi agenttiajon joka ajossa. Implementer tunnisti virheet jo nyt, ja jäljelle jäävät virheet käsitellään uudella reitillä.
- `test-author` 0.0.2: esimerkkinimi `test_req_3_decimal_comma` korvattu muodolla `test_req_3_<condition>`. Peruste: sama vuotoperiaate kuin versiossa 0.0.2, sillä esimerkki oli speksikohtainen.
- `reviewer` 0.0.2:
  - Toimii riippumattomana ratkaisijana, kun Implementer ja Test Author ovat eri mieltä (`disputes`).
  - Tarkistaa, ettei testien muutos heikentänyt testejä.
  - Tarkistaa, onko testin odotettu arvo oikea syötteelle.
  - Peruste: havainto 2. Reviewer ei ajautunut kertaakaan, ja kiistalle ei ollut ratkaisijaa.
- `prompt-reader` 0.0.3: oletus, joka ratkaisee, hyväksytäänkö vai hylätäänkö syöte tai mitä käyttäjä näkee kelvollisesta syötteestä, on kysymys. Tällaiset kysytään ennen `detail`-tason kysymyksiä, ja enimmäismäärä on edelleen 7. Peruste: havainto 1. C-1 oletti syötteen muodon kysymättä, ja oletus oli väärä. Sama tapahtui K3:ssa. Ohje on yleinen eikä mainitse formaatteja.
- Ennallaan: `constitution`, `architect` 0.0.1 ja `critic` 0.0.2.
- cli-bankin K4-ajot (B ja C) tehtiin versioilla `prompt-reader` 0.0.2, `test-author` / `implementer` / `reviewer` 0.0.1 ja `FORGE_VERSION` 0.0.0-thin.

## 0.1.0 (2026-11-28, v0.1 M6)

**Syy: SPECin roolijako (luvut 6 ja 7), ei virheloki.** Tämä poikkeaa CLAUDE.md:n säännöstä, jonka mukaan promptimuutos perustellaan virhelokilla tai eval-tuloksilla. Käyttäjä hyväksyi poikkeuksen M6:n suunnitelmassa 2026-11-28. Muutos toteuttaa SPECin kuvaaman rakenteen eikä viritä laatua. Sessio ei lukenut piilotettuja testisarjoja eikä holdout-speksiä.

- `prompt-reader` 0.1.0:
  - Vaatimusten kirjoitus siirtyy Spec Analystille (v0.0:n rajaus päättyy).
  - Uudet vaiheet: jatkokysymykset (SPEC luku 7, kohta 3, enintään 3 kierrosta) ja `spec.md`:n korjaus käyttäjän pyynnöstä.
  - Koko intake tehdään yhdessä sessiossa.
  - Konttiajoa koskeva huomautus (SPEC luku 7, säännöt) lisättiin kysymysvaiheeseen.
  - Kysymysohjeet, kategoriat, 7 kysymyksen raja ja 0.0.3:n sääntö syötteen hyväksymisestä ovat ennallaan.
- `spec-analyst` 0.1.0 (uusi):
  - Kirjoittaa vaatimukset (sama kenttäkuvaus kuin `prompt-reader` 0.0.3:ssa) ja kriteerit (rajoitteet ja SPEC luvun 8 ulottuvuudet).
  - Palauttaa lisäksi laajuustiedot, joista Engine laskee perustason (SPEC luku 9).
- `eval/answerer` 0.1.0: siirretty tiedostosta `thin/agents/answerer.md` (0.0.1). Lähteiden nimet ovat nyt `answers_file` ja `judgement`. Muuten sisältö on ennallaan.

## 0.1.1 (2026-11-28, v0.1 M6:n savuajon jälkeen)

**Syy: M6:n savuajo 1** (`evals/smoke/results/m6-wordfreq-intake-2026-11-28/`). Savuajot eivät käytä piilotettuja testisarjoja, joten niiden tulosten perusteella saa muuttaa promptteja (CLAUDE.md, eval-säännöt). Sessio ei lukenut piilotettuja testisarjoja eikä holdout-speksiä.

- `prompt-reader` 0.1.1:
  - **Vaikutusluokat määriteltiin** (`architecture`: rakenne; `scope`: mitä rakennetaan tai mitä käyttäjä näkee, myös syötteen hyväksyminen; `detail`: ei näy käyttäjälle). Peruste: savuajossa kaikki 4 kysymystä luokiteltiin `detail`-tasolle, vaikka ne ratkaisivat sanan määritelmän, järjestyksen ja virhekäytöksen. Engine muuttaa yli 7 kysymyksen ylimenevät, vaikutukseltaan pienimmät kysymykset oletuksiksi, joten väärä luokka voisi hiljaa poistaa tärkeän kysymyksen. Luokat ilman määritelmiä periytyivät versiosta 0.0.3.
  - **Spec-vaihe palauttaa lopullisen oletuslistan,** joka korvaa aiemmat. Jatkokysymystarkistus palauttaa vain uudet oletukset. Vastaus ei ole oletus, eikä käytöstä keksitä avoimen kysymyksen ratkaisemisen ulkopuolelta. Peruste: savuajossa 31 oletusta, kun erillisiä oli noin 11. Sama oletus toistui kolmessa muotoilussa, ja osa toisti vastauksia.
- `spec-analyst` 0.1.1:
  - **Pienin kattava joukko:** yksi vaatimus havaittavaa käyttäytymistä kohti, ja saman käyttäytymisen ehdot kirjataan hyväksymisehdoiksi.
  - **Prioriteetti seuraa lähdettä:** prompti, vastaus ja liitteen rajapinta ovat `must`; oletus on enintään `should`, paitsi jos `must`-vaatimusta ei voi testata ilman sitä. Käyttäjälle näkymättömät oletukset (resurssirajat, epätodennäköiset koodaukset) eivät ole vaatimuksia.
  - Peruste: savuajossa 7 oletuksesta tullutta vaatimusta oli `must`-tasolla, myös käytöksiä, joita kukaan ei pyytänyt (kaareva heittomerkki, BOM, koodipistejärjestys). Hyväksymistestit olisivat sitoneet buildin niihin.
- Ennallaan: `constitution` 0.0.1 ja `eval/answerer` 0.1.0.
- Engine-korjaus samassa yhteydessä: spec-vaiheen oletuslista korvaa aiemmat, eikä sitä enää liitetä niiden perään.

## 0.1.2 (2026-11-28, v0.1 M6:n savuajon 2 jälkeen)

**Syy: M6:n savuajo 2** (`evals/smoke/results/m6-wordfreq-intake-2026-11-28-run2/`).

- `prompt-reader` 0.1.2:
  - **Kysytään vain se, minkä tyypillinen käyttäjä huomaa normaalissa käytössä.** Harvinaiset reunatapaukset (epätavalliset koodaukset, merkkien typografiset muunnelmat, ääripäiden koot, virheellinen syöte, jota kukaan ei maininnut) kirjataan oletuksiksi.
  - **Liitteen toteuttajalle jättämä valinta** ("layout is up to you") on ratkaistu, eikä siitä kysytä.
  - **0.0.3:n sääntö** syötteen hyväksymisestä rajattiin syötteeseen, jota tuote todennäköisesti saa.
  - **Jatkokysymyksiin sovelletaan samaa rajausta.**
  - Peruste: savuajossa 2 kysymyksiä oli 8, eli kaksi kertaa enemmän kuin ajossa 1. Näistä 4 vastattiin harkinnalla, koska vastaustiedosto ei kattanut niitä. Q5 koski asiaa, jonka `interface.md` jättää toteuttajalle, ja Q4 (UTF-8) ja Q8 (kaareva heittomerkki) olivat harvinaisia reunatapauksia (SPEC periaate 9, käyttäjän huomio).
  - K4:n osan 1 havainto, joka on 0.0.3:n säännön peruste (syötteen muodon oletus oli väärä), koski tavallista syötettä, joten rajaus ei kumoa sitä.
- Ennallaan: `spec-analyst` 0.1.1, `constitution` 0.0.1 ja `eval/answerer` 0.1.0.
