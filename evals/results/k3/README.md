# K3: ohuen version DoD-ajo

Tämä ajo on K3:n Definition of Done -näyttö. Se ei ole K4:n vertailutulos: yksi ajo, yksi haara.

| Kohta | Arvo |
| --- | --- |
| Päivä | 2026-11-17 |
| Speksi | `cli-bank` (prompt.md + interface.md, vastaukset answers.md:stä vastaajasimulaattorin kautta) |
| Forge | 0.0.0-thin (`thin/`, commit, jossa tämä tiedosto lisättiin) |
| Promptit | constitution, prompt-reader, architect, critic, test-author, implementer ja reviewer, kaikki 0.0.1; answerer 0.0.1 |
| Mallit | `claude-opus-5-5` (Prompt Reader, Architect, Critic, Reviewer), `claude-sonnet-5-5` (Test Author, Implementer, vastaaja) |
| Claude Code | 2.1.311 (`forge-eval-runner`) |
| Mekanismiliput | critic, testFirst, reviewer, sessionContinuity, kaikki päällä |
| Työkansio | `~/forge-runs/k3/cli-bank-1` (repon ulkopuolella) |

## Tulos

- **Ajo:** DONE, exit 0, ilman käsin tehtyjä korjauksia. 13 agenttiajoa, noin 10 minuuttia agenttiaikaa, 76 483 output-tokenia, kokonaiskesto 10 min 28 s.
- **Piilotettu sarja:** 34/35 (97,1 %). Ainoa hylätty testi on `REQ-3: currency symbols are ignored`: toteutus ei hyväksy muotoa `€-7.50`, jossa etumerkki on valuuttasymbolin jälkeen.
- **Forgen omat portit:** build, unit ja acceptance (61 testiä) läpi.

## Mikä löysi minkä

| Mekanismi | Löydöksiä | Huomio |
| --- | --- | --- |
| critic | 4 (2 medium, 2 low), kaikki korjattu suunnitelmaan | F-3 olisi pysäyttänyt ajon: build-portti vaati T-4:n tiedostoja jo T-1:ssä. F-2: unittest discover hyväksyy 0 testiä Python 3.11:ssä. F-1 löysi virheen speksin `interface.md`:n esimerkistä, ja se on korjattu |
| gate.acceptance | 1 (high), korjattu IMPROVE-kierroksella | Pyöristystesti `-0.005`. Implementer oli huomannut sen jo T-4:ssä ja ilmoittanut poikkeamana (D-1), koska korjaus oli T-1:n poluissa |
| reviewer | 2 (low), avoinna | R-1: `0.005`-erikoistapaus on ristiriidassa REQ-8:n säännön kanssa. R-2: yksi hyväksymistesti on liian löysä (`assertIn("6", out)`) |
| path_check, gate.test_first | 0 | |
| path guard -hook | 2 estoa | Kumpikin oli harmiton `rm -rf` `/tmp`-hakemistossa (Architect, Reviewer). Sääntö on liian laaja |

Tiedostot: `thin-cli-bank-1.json` (piilotetun sarjan tulos) ja `thin-cli-bank-1-report.md` (Forgen loppuraportti sellaisenaan; "Blocked actions" -osio lisättiin raporttiin tämän ajon jälkeen, joten se puuttuu tästä kopiosta).
