# Mekanismirekisteri

Jokainen Forgen mekanismi: mihin havaittuun virheeseen tai kustannukseen se vastaa, mikä lippu sen kytkee ja mikä eval-näyttö sitä tukee (SPEC luku 14). Mekanismi, jolla ei ole eval-näyttöä, on tilassa **ei näyttöä**, ja se todennetaan seuraavassa tarkistuspisteessä ablaatiolla.

Päivitetty 2026-11-27 K4:n jälkeen. Lähteet:

- **Virheloki:** `failures.md` (K1, viittaukset muodossa "K1-yhteenveto n" yhteenvedon toistuviin puutteisiin)
- **K4-tulokset:** `results/k4/README.md` ja `results/k4/summary.md`
- **Löydökset:** C-ajojen `findings.json`- ja `report.md`-tiedostot hakemistossa `results/k4/<speksi>/C-<n>/`

**Varaus koko rekisteriin.** K4:ssä ei ajettu ablaatioita. Siksi yhdenkään mekanismin vaikutusta piilotetun testisarjan tulokseen ei ole erotettu muista. Alla oleva näyttö kertoo, mitä mekanismi löysi tai teki ajojen aikana, ei sitä, paransiko se lopputulosta.

## Yhteenveto

| Mekanismi | Lippu | Peruste | Näyttö K4:stä | Tila |
| --- | --- | --- | --- | --- |
| Intake (Prompt Reader ja vastaaja) | ei lippua (haara B vs. A mittaa) | K1-yhteenveto 1 ja 6 | B vs. A +17,1 pp (cli-bank) ja +15,4 pp (task-flow), molemmat tuloksia | **näyttö** |
| Critic (kevyen suunnitelman kritiikki) | `critic` | K1-yhteenveto 6 | 3–5 löydöstä per C-ajo, 37 löydöstä 9 ajossa, lähes kaikki korjattu suunnitelmaan | ei näyttöä (löytää, vaikutus mittaamatta) |
| Test-first (hyväksymistestit ennen toteutusta) | `testFirst` | K1-yhteenveto 2 ja 3 | Hyväksymistestit kaikissa 9 C-ajossa; cli-bankissa 1–3 virheellistä testiä per ajo | ei näyttöä |
| Testivirheväite (Test Author ja Reviewer ratkaisevat) | ei lippua (osa test-firstiä) | K4 cli-bank: IMPROVE-umpikuja 3/3 ajossa | task-flow C-3: kaksi virheellistä testiä korjattiin väitteen kautta | ei näyttöä (toimi kerran) |
| Reviewer | `reviewer` | K1-yhteenveto 2 ja 5 | Ajautui 6/6 ajossa 0.0.1:ssä, 0/3 ajossa 0.0.0:ssa; 1–6 löydöstä per ajo, yksi `medium` korjattu | ei näyttöä |
| Implementerin jatkuva sessio | `sessionContinuity` | SPEC periaate 7 (ei K1-riviä) | Ei erillistä havaintoa | ei näyttöä |
| Deterministiset portit | ei lippua (turvaraja) | K1-yhteenveto 2 ja 3 | `gate.acceptance` 11 löydöstä (cli-bank 10, task-flow 1) | käytössä, ei lippua |
| Polkurajat (PreToolUse-hook) | ei lippua (turvaraja) | SPEC luku 12 | 0 estettyä toimintoa 9 ajossa | käytössä, ei lippua |
| Diff-tarkistus agenttiajon jälkeen | ei lippua (turvaraja) | SPEC luku 12 | 0 rikkomusta 9 ajossa | käytössä, ei lippua |
| Tiedosto-oikeudet roolin mukaan (agenttikäyttäjä) | ei lippua (turvaraja) | SPEC luku 12 | v0.1 M5: toimii kontin tiedostojärjestelmässä; macOS:n kansioliitos ei noudata oikeuksia, joten tila tunnistetaan ja raportoidaan | käytössä, ei lippua |
| Lokin eheystarkistus agenttiajon jälkeen | ei lippua (turvaraja) | SPEC luku 12; v0.1 M5: `.forge/log/` on gitin ulkopuolella, joten diff-tarkistus ei näe sitä | Ei vielä oikeaa ajoa | käytössä, ei lippua |
| Skaalautuva agenttiajojen katto | ei lippua (budjetti) | K4 cli-bank ja library-api: kiinteä katto 30 | Yksikään 0.0.1-ajo ei pysähtynyt kattoon | käytössä, ei lippua |

Turvarajat ja budjetit eivät ole lippuja (SPEC luku 14), joten niille ei ajeta ablaatiota. Niiden rivi kertoo, toimivatko ne ja aiheuttivatko ne turhia pysähdyksiä.

## Mekanismit

### Intake: Prompt Reader ja vastaaja

- **Mihin vastaa:** oletukset tehdään hiljaa ja kerrotaan vasta valmiin työn jälkeen (K1-yhteenveto 1, P1, P3, P4 ja P6). Lisäksi ristiriidat huomataan, mutta ratkaistaan itse (K1-yhteenveto 6).
- **Lippu:** ei lippua. Intaken hyöty mitataan haarojen A ja B erotuksella, koska B saa saman toiston C:n intakessa syntyneen speksin.
- **Näyttö:**
  - **cli-bank:** B vs. A +17,1 pp, suurempi kuin vaihteluväli 11,4 pp. A menetti joka toistossa samat 6 testiä: puolipiste-erotin, lainausmerkeissä oleva desimaalipilkku ja päivä ensin -päivämäärät.
  - **task-flow:** B vs. A +15,4 pp (B:stä vain 1 ajo) ja C vs. A +15,4 pp, suurempi kuin vaihteluväli 7,7 pp. A menetti joka toistossa samat 6 testiä (REQ-3, 12, 14, 19 ja 20).
  - **library-api:** +3,2 pp, ei tulos. Prompti oli lähes riittävä.
- **Puute:** cli-bank C-1 ei kysynyt CSV-erotinta (sama kuin K3:ssa), ja B-1 peri oletuksen. Prompt Reader kysyi 5–7 kysymystä per ajo.
- **Tila:** näyttö. Intake on ainoa mekanismi, jonka hyöty näkyi piilotetulla testisarjalla.

### Critic

- **Mihin vastaa:** ristiriitoja ja puutteita ei käsitellä ennen rakentamista (K1-yhteenveto 6).
- **Lippu:** `mechanisms.critic`
- **Näyttö:**
  - **cli-bank:** 4 löydöstä per ajo.
  - **library-api:** 3–5 löydöstä per ajo.
  - **task-flow:** 3–5 löydöstä per ajo, joista kaksi `high`. Toinen niistä oli REQ-21:n järjestys samalla millisekunnilla luoduille tehtäville.
  - **Toistuva löydös:** Python 3.11:n `unittest discover` hyväksyy 0 testiä (cli-bank C-1 ja C-3, sama kuin K3:ssa).
  - **Kustannus:** noin 11 % C:n output-tokeneista (cli-bank).
- **Tila:** ei näyttöä. Löydökset korjattiin suunnitelmaan, mutta niiden vaikutusta pisteisiin ei voi erottaa ilman ablaatiota. Tarkistuspiste 1 ajaa `critic: false`.

### Test-first-hyväksymistestit

- **Mihin vastaa:**
  - Testit vahvistavat toteutuksen omat oletukset eivätkä vaatimuksia (K1-yhteenveto 2).
  - Testejä ei ole tai ne ovat ohuita (K1-yhteenveto 3).
- **Lippu:** `mechanisms.testFirst`
- **Näyttö:**
  - Hyväksymistestit kirjoitettiin kaikissa 9 C-ajossa ennen toteutusta.
  - **cli-bank:** Test Authorin sarjassa oli 1–3 virheellistä testiä per ajo. Esimerkiksi C-1 odotti summaa 34.00, vaikka oikea summa on 33.99. Nämä tuottivat 10 `gate.acceptance`-löydöstä, jotka jäivät avoimiksi (0.0.0).
  - **task-flow C-3:** hyväksymistestit eivät kattaneet REQ-3:n kirjainkoosta riippumatonta yksilöllisyyttä eivätkä REQ-20:n virhemuotoa, ja piilotettu sarja löysi ne. Omat portit menivät läpi.
- **Tila:** ei näyttöä. Testit ovat edellytys porteille ja IMPROVE-silmukalle, mutta niiden virheet maksoivat cli-bankissa agenttiajoja. Tarkistuspiste 1 ajaa `testFirst: false`.

### Testivirheväite (lisätty 0.0.1-thin)

- **Mihin vastaa:** IMPROVE-umpikuja (K4 cli-bank, kaikki kolme C-ajoa).
  - Implementer tunnisti virheelliset hyväksymistestit, mutta ei voinut muuttaa niitä.
  - VERIFY palasi aina Implementerille, ja IMPROVE-kierrokset kuluivat ilman muutoksia.
  - Ajo päättyi ennen Revieweria.
- **Lippu:** ei omaa lippua. Mekanismi on osa test-firstiä (SPEC luku 10).
- **Näyttö:** task-flow C-3. Implementer väitti kahta testiä vääriksi: `isJson` sai parsitun olion vastauksen sijasta. Test Author korjasi testit (F-6, F-7), ja ajo päättyi tilaan `DONE`. Yksikään 0.0.1:n C-ajo ei jäänyt umpikujaan.
- **Tila:** ei näyttöä. Mekanismi toimi kerran. Testien heikentämistä ei havaittu, mutta sitä ei myöskään tarkistettu erikseen.

### Reviewer

- **Mihin vastaa:**
  - Testit eivät löydä vakavia puutteita (K1-yhteenveto 2).
  - Virhetilanteet näkyvät raakoina viesteinä (K1-yhteenveto 5).
- **Lippu:** `mechanisms.reviewer`
- **Näyttö:**
  - **0.0.0:** Reviewer ei ajautunut kertaakaan (cli-bank, 0/3), koska ajo päättyi IMPROVE-umpikujaan.
  - **0.0.1:** Reviewer ajautui 6/6 ajossa, ja löydöksiä oli 1–6 per ajo. Lähes kaikki olivat `low`-tasoisia ja jäivät avoimiksi.
  - Yksi `medium` korjattiin: task-flow C-2:ssa tyhjästä listasta puuttui "tyhjennä suodattimet" -toiminto (REQ-29).
  - Piilotettu sarja ei testaa UI-vaatimuksia REQ-25–27, joten korjauksen vaikutus ei näy pisteissä.
- **Tila:** ei näyttöä. Tarkistuspiste 1 ajaa `reviewer: false`.

### Implementerin jatkuva sessio

- **Mihin vastaa:** kädenvaihdot hävittävät perusteluja (SPEC periaate 7). Virhelokissa ei ole tätä vastaavaa riviä, koska K1:n ajot olivat yksisessioisia.
- **Lippu:** `mechanisms.sessionContinuity`
- **Näyttö:** ei erillistä havaintoa K4:ssä.
- **Tila:** ei näyttöä. Tarkistuspiste 1 ajaa `sessionContinuity: false`. Mekanismi on halpa ja vaikuttaa ytimen rakenteeseen (luku 9), joten se pidetään siihen asti.

### Deterministiset portit

- **Mihin vastaa:** testit puuttuvat tai niitä ei ajeta (K1-yhteenveto 3), ja todentaminen siirtyy käyttäjälle (K1-yhteenveto 7).
- **Lippu:** ei lippua (turvaraja ja prosessin osa).
- **Näyttö:** `gate.acceptance` tuotti 11 löydöstä.
  - Task-flow C-3:ssa portti johti korjaukseen.
  - Cli-bankissa löydökset olivat virheellisiä testejä (ks. testivirheväite).
- **Tila:** käytössä. Porttien läpäisy ei ole vertailumittari, koska Forge kirjoittaa omat testinsä (SPEC luku 14).

### Polkurajat ja diff-tarkistus

- **Mihin vastaa:** kriittiset kiellot ovat teknisiä estoja eivätkä prompttiohjeita (SPEC periaate 4 ja luku 12). Esimerkiksi Implementer ei saa muuttaa hyväksymistestejä.
- **Lippu:** ei lippua (turvaraja).
- **Näyttö:** 9 C-ajossa hook ei estänyt yhtään toimintoa, eikä diff-tarkistus hylännyt yhtään ajoa.
  - Implementer pysyi rajoissaan myös silloin, kun se piti testejä virheellisinä: se raportoi poikkeaman eikä yrittänyt kiertää estoa (cli-bank).
  - Turhia pysähdyksiä rajat eivät aiheuttaneet.
- **Tila:** käytössä. Niiden arvoa ei voi mitata, kun rikkomuksia ei tullut. Rajat pidetään, koska ne estävät kalliit virheet halvalla.

### Skaalautuva agenttiajojen katto (lisätty 0.0.1-thin)

- **Mihin vastaa:** kiinteä katto 30 agenttiajoa ei riitä suurelle suunnitelmalle (havaittu K4:n valmistelussa).
- **Lippu:** ei lippua (budjetti, SPEC luku 3).
- **Näyttö:** 0.0.1:n C-ajot käyttivät 12–14 agenttiajoa, eikä yksikään pysähtynyt kattoon.
- **Tila:** käytössä.

## v1.2:n uudet mekanismit (ei vielä toteutettu)

Nämä tulevat SPEC v1.2:n mukana. Ne perustuvat K4:ssä mitattuun kustannukseen, eivät virhelokiin, joten ne ovat tilassa "ei näyttöä" ja todennetaan tarkistuspisteessä 1 (v0.3:n lopussa).

| Mekanismi | Lippu tai asetus | Peruste | Versio |
| --- | --- | --- | --- |
| Samanaikaiset työyksiköt (Test Author yhtä aikaa Implementerin kanssa, Reviewer heti yhdistämisen jälkeen) | `orchestration.maxConcurrency` (1 = peräkkäinen) | K4: C-ajo kesti 9–17 min peräkkäisinä agenttiajoina ja maksoi 2–3 kertaa B:n verran; 27 ajoa veivät noin viikon | v0.2 |
| PM:n työsuunnitelma perustasojen sisällä | `mechanisms.dynamicPlan` | K4: sama kiinteä putki kaikilla speksillä; library-apissa kaikki haarat olivat katossa, joten raskas putki ei tuonut lisäarvoa | v0.3 |
| Rinnakkaiset Implementerit | `orchestration.maxConcurrency` | Sama kuin samanaikaisilla työyksiköillä | v0.3 |

## Ablaatiot tarkistuspisteessä 1

Yhdellä speksillä, joka erottelee haarat (uusi ja vaikeampi, SPEC luku 14), C ajetaan täydellä konfiguraatiolla ja kukin seuraavista pois päältä: `critic`, `testFirst`, `reviewer`, `sessionContinuity`, `dynamicPlan` ja `maxConcurrency: 1`. Mekanismi, joka ei paranna laatua, aikaa tai käyttöä, kytketään oletuksena pois tai poistetaan.
