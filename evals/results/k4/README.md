# K4: kolmen haaran vertailu

Tila: **osa 1 (cli-bank) valmis 2026-11-18**. Osat 2–4 (library-api ja task-flow) ovat ajamatta. Lopullinen arvio, `evals/mechanisms.md` ja päätös jatkosta tehdään, kun koko matriisi on ajettu.

Luvut: `summary.md` (`node evals/k4/summarize.mjs`). Solukohtaiset tiedot: `<speksi>/<haara>-<toisto>/meta.json` ja `score.json`.

## Ajoasetukset

| Kohta | Arvo |
| --- | --- |
| Forge | `0.0.0-thin`. A-ajot ja C-1 ajettiin commitilla `4e574c5`, muut commitilla `5b68726`. Commitit eroavat vain K4:n ajotyökaluissa (`evals/k4/`), eivät `thin/`-, `prompts/`-, `evals/specs/`- tai `evals/hidden/`-hakemistoissa |
| Promptit | constitution, architect, implementer, reviewer ja test-author 0.0.1; prompt-reader ja critic 0.0.2; answerer 0.0.1 |
| Mallit | A ja B: `claude-opus-5-5` (`--model opus`). C: Opus (Prompt Reader, Architect, Critic, Reviewer), Sonnet `claude-sonnet-5-5` (Test Author, Implementer, vastaaja) |
| Claude Code | 2.1.311 (`forge-eval-runner`) |
| Mekanismiliput (C) | critic, testFirst, reviewer ja sessionContinuity, kaikki päällä |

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

## Havainnot (virhelokiin ja mekanismirekisteriin)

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

## Työkalukorjaus ajon aikana

Ensimmäisessä ajossa C-1 luokiteltiin virheeksi (`error`), koska K4:n ajotyökalu ei tuntenut ohuen version lopputiloja `DONE_WITH_OPEN_ISSUES` (exit 1) ja `AWAITING_USER`. Korjaus tehtiin commitissa `5b68726`. Valideja tuloksia ei ajettu uudelleen, koska se olisi valikoinut tuloksia. C-1 pisteytettiin `--score-only`-lipulla, ja sen `meta.json` säilyttää ajon commitin `4e574c5` ja kirjaa pisteyttäjän commitin (`scoredWith`).
