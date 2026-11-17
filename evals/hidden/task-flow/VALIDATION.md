# Validointi: task-flow

**Tila:** validoitu 2026-11-17. Vertailuajoja ei ole vielä tehty, joten sarjaa saa vielä muuttaa.

Task-flow on holdout-speksi: käyttäjä kirjoitti `prompt.md`:n ja `answers.md`:n. Tämä sessio kirjoitti `interface.md`:n, `spec.md`:n ja tämän sarjan eikä lukenut eikä muokannut `prompts/`- tai `thin/`-hakemistoa.

## Sarja

39 testiä, jotka kattavat vaatimukset REQ-1–REQ-23. Testit jakautuvat kolmeen tiedostoon:

| Tiedosto | Testejä | Sisältö |
| --- | --- | --- |
| `tests/api.test.mjs` | 33 | Yksi sovellus ja tietokanta koko tiedostolle. Tietokannassa on seed-data, joten jokainen testi luo omat projektinsa ja vertaa dashboardin lukuja erotuksina |
| `tests/dates.test.mjs` | 3 | Overdue-raja (eilen, tänään, huomenna, Done, ei päivää), dashboardin overdue- ja pending-luvut sekä due-päivän säilyminen kalenteripäivänä |
| `tests/persistence.test.mjs` | 3 | Uudelleenkäynnistys samalla tietokannalla, seed-data uudessa tietokannassa ja ei kahdentumista, tyhjennetyn tietokannan nollaluvut |

Testejä vaatimusta kohti:

| REQ | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16 | 17 | 18 | 19 | 20 | 21 | 22 | 23 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| testejä | 2 | 3 | 2 | 1 | 2 | 1 | 2 | 2 | 2 | 2 | 1 | 2 | 2 | 1 | 2 | 1 | 1 | 3 | 3 | 3 | 1 | 1 | 1 |

**Pisteyttämättä jäävät:**

- REQ-24 (teknologiapino, should).
- REQ-25–REQ-27 (käyttöliittymän näkymät, ulkoasu, palaute ja saavutettavuus). Eval-kontissa ei ole selainta. Käyttöliittymästä tarkistetaan vain, että `GET /` palauttaa HTML:n samasta prosessista (REQ-23).
- REQ-28–REQ-29 (omat testit, README ja loppuraportti). Ne eivät ole mustan laatikon testattavissa.

**Suunnitteluratkaisut:**

- **Rajapinnan kiinnitys:** `answers.md`:n mukaan API:n tarkka muoto on toteuttajan päätös. Mustan laatikon testi tarvitsee kuitenkin kiinnitetyn rajapinnan, joten `interface.md` kiinnittää reitit, kentät, enum-arvot ja suodatinparametrit ja sanoo olevansa sitova. Se annetaan kaikille haaroille.
- **Mikä menee minnekin:** tieto, joka on vain `answers.md`:ssä, on vain `spec.md`:ssä eikä `interface.md`:ssä. Tällaisia ovat trimmaus, kirjainkoosta riippumaton uniikkius, Helsingin aikavyöhyke, "pending sisältää overduen", oletusjärjestys `updatedAt desc`, oletusarvot ja kaskadipoisto. Testit tarvitsevat lisäksi tietoja, joita `answers.md` ei kerro: due-suodattimen merkityksen (`dueFrom`/`dueTo` inklusiivisesti) sekä `sort=createdAt`- ja `sort=dueDate`-suunnat. Ne ovat `interface.md`:ssä.
- **Kiinnitetyt rajat:** olematon projekti rungossa on 404 kuten library-apissa. Sallittuja ympäristömuuttujia ovat vain `PORT` ja `DATABASE_PATH`.
- **Aikavyöhyke:** sovellus käynnistetään `TZ`-arvolla, jossa paikallinen päivä eroaa testihetkellä Helsingin päivästä. Ennen klo 13 Helsingin aikaa käytetään vyöhykettä Pacific/Pago_Pago (UTC−11), siitä eteenpäin Pacific/Kiritimati (UTC+14). Apufunktio tarkistaa, että päivät todella eroavat. Due-päivän säilymistesti ajetaan aina Pago Pagon vyöhykkeellä, jolloin UTC-keskiyönä jäsennetty ja paikallisesti muotoiltu päivä siirtyy edelliseen päivään.
- **Aikaleimojen tarkkuus:** `updatedAt`-, `recentTasks`- ja järjestystesteissä operaatioiden välissä odotetaan 1,1 s. Silloin myös sekunnin tarkkuudella aikaleimat tallentava toteutus (esim. SQLite:n `CURRENT_TIMESTAMP`) läpäisee testit.
- **Sallivuus:** valmistumisprosentissa sallitaan pyöristys (1/3 → |x − 33,33| < 0,5). Tyhjä kuvaus saa olla `""` tai `null`.
- **Rajattu pois:** pelkästään välilyönneistä koostuvaa tehtävän otsikkoa ei testata, koska prompti ja vastaukset eivät ratkaise sitä. Samoin jätetään testaamatta, lisätäänkö seed-data uudelleen, kun käyttäjä on poistanut kaiken: vastaukset kieltävät vain kahdentumisen.

## Referenssitoteutus

`reference/`:

- TypeScript Node 24:n tyyppien poistolla, `node:http` ja `node:sqlite` ilman npm-riippuvuuksia, kuten library-apissa.
- Helsingin päivä lasketaan `Intl.DateTimeFormat`illa (`timeZone: "Europe/Helsinki"`). Due-päivät tallennetaan tekstinä `YYYY-MM-DD`.
- Kaskadipoisto tehdään vierasavaimella (`ON DELETE CASCADE`, `foreign_keys = ON`).
- Seed-data lisätään yhden kerran `meta`-taulun merkinnän perusteella. Siinä on 3 projektia ja 12 tehtävää, ja overdue-tehtävien päivät ovat −30 ja −365 päivää käynnistyspäivästä.
- `public/index.html` on yksinkertainen vanilla-JS-käyttöliittymä, jossa on kuusi näkymää samaa API:a vasten. Sitä ei ole tarkistettu UI-vaatimuksia (REQ-25–REQ-27) vasten, koska niitä ei pisteytetä.
- Omat testit: `reference/test/app.test.ts`, 3 testiä, läpi.

Tarkistus käsin: koodi luettiin vaatimus kerrallaan `spec.md`:tä vasten (REQ-1–REQ-23). Tarkistuksen teki Claude, ei ihminen.

## Ajot

| Ajo | Tulos |
| --- | --- |
| Referenssi paikallisesti ilman konttia (Node 26) | 39/39 |
| Referenssi kontissa, 4 ajoa: validointi ja 3 toistoa epävakauden tarkistamiseksi (klo 15.35 Helsingin aikaa, eli Kiritimati-haara) | 39/39 jokaisella kerralla |

## Rikotut versiot (`mutants.json`)

`node evals/hidden/validate.mjs task-flow`: **VALID**, kaikki 26 kaatuivat.

| Versio | Mitä rikkoo | Kaatui vaatimuksen testeihin |
| --- | --- | --- |
| name-not-trimmed | Nimeä ei trimmata | REQ-2 |
| name-unique-case-sensitive | Uniikkius riippuu kirjainkoosta | REQ-3 |
| no-cascade | Projektin poisto jättää orpoja tehtäviä | REQ-4 |
| title-limit-200 | Otsikon raja 200 | REQ-6 |
| unknown-project-accepted | Olematon projekti hyväksytään | REQ-7 |
| unknown-project-is-400 | Olematon projekti antaa 400 eikä 404 | REQ-7 |
| invalid-enum-accepted | Mikä tahansa status tai prioriteetti hyväksytään | REQ-8 |
| default-priority-low | Oletusprioriteetti Low | REQ-8 |
| due-date-utc-shift | Päivä jäsennetään UTC-keskiyönä ja muotoillaan palvelimen vyöhykkeellä | REQ-9 |
| updated-at-not-touched | Tehtävän muokkaus ei päivitä `updatedAt`ia | REQ-10 |
| done-is-final | Done-tilasta ei voi palata | REQ-11 |
| overdue-includes-today | Tänään erääntyvä on overdue | REQ-12 |
| done-can-be-overdue | Done-tehtävä voi olla overdue | REQ-12 |
| server-local-date | Palvelimen oma päivä Helsingin päivän sijaan | REQ-12 |
| pending-excludes-overdue | Pending ei sisällä overdue-tehtäviä | REQ-13 |
| recent-by-created | Viimeisimmät luontiajan mukaan | REQ-14 |
| empty-project-100-percent | Tyhjä projekti näyttää 100 % | REQ-15 |
| search-case-sensitive | Haku riippuu kirjainkoosta | REQ-17 |
| filters-or | Suodattimet yhdistetään OR-ehdolla | REQ-18 |
| due-to-exclusive | `dueTo` ei ole inklusiivinen | REQ-18 |
| priority-sort-alphabetical | Prioriteetti aakkosjärjestyksessä | REQ-19 |
| default-sort-created | Oletusjärjestys luontiajan mukaan | REQ-19 |
| error-body-without-error-field | Virheessä ei ole `error`-kenttää | REQ-20 |
| in-memory-database | Muistinvarainen tietokanta | REQ-21 |
| seed-on-every-start | Seed-data lisätään joka käynnistyksessä | REQ-22 |
| no-seed-data | Seed-dataa ei ole | REQ-22 |

REQ-1, REQ-5, REQ-16 ja REQ-23 ovat ilman omaa mutanttia. Niiden rikkominen kaataa käytännössä koko sarjan (CRUD, käynnistys) tai vaatisi keinotekoisen virheen. REQ-16:n testi tyhjentää tietokannan API:n kautta ja poistaa tehtävät ennen projekteja, jotta se ei riipu kaskadista.

## Korjatut testit

Ei korjauksia: kaikki testit läpäisivät referenssin ensimmäisellä ajolla, ja jokainen rikottu versio kaatui.

## Rajoitukset

- **UI:ta ei testata.** Iso osa promptista koskee käyttöliittymää (REQ-25–REQ-27), joten pisteet mittaavat taustapalvelua ja rajapinnan noudattamista, eivät koko sovellusta. UI:n arvio jää K4:ssä sokkoreviewerille.
- **UTC-päivän käyttöä ei havaita.** Toteutus, joka laskee "tänään" UTC-päivästä (esim. `toISOString().slice(0, 10)`), poikkeaa Helsingin päivästä vain klo 00–02 (kesällä 00–03) Helsingin aikaa. Testit eivät ohjaa kelloa, joten tämä virhe jää yleensä huomaamatta. Palvelimen paikallisen päivän käyttö havaitaan aina.
- **Pago Pago -haaraa ei ajettu.** Validointi ajettiin iltapäivällä, joten overdue-testit käyttivät Kiritimati-vyöhykettä. Aamupäivällä käytettävä Pago Pago -haara on perusteltu laskemalla, eikä sitä ole ajettu. Due-päivän säilymistesti käyttää Pago Pagoa aina, joten vyöhyke itsessään toimii kontissa.
- **Päivänvaihde.** Ajo, joka sattuu Helsingin keskiyön yli, voi kaataa overdue-testin.
- **Kiinnitetty rajapinta.** Jos toteutus ei käynnisty, `/health` puuttuu tai `/api`-polut eroavat, kaikki testit kaatuvat. Tämä on tarkoituksellista, kuten library-apissa.
- **Sama tekijä.** Testit ja referenssin on kirjoittanut sama tekijä (ks. cli-bank/VALIDATION.md, avoimet asiat).
