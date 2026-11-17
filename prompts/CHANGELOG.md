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
