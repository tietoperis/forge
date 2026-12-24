# Vertailuspeksit

Speksit: `cli-bank` (CLI-työkalu), `library-api` (CRUD-API) ja `task-flow` (verkkosovellus, holdout-speksi, jota promptien kirjoittaja ei ole nähnyt). Jokainen speksi on oma hakemistonsa. Tiedostot ovat englanniksi, koska ne annetaan sellaisenaan agenteille.

| Tiedosto | Sisältö | Kuka saa |
| --- | --- | --- |
| `prompt.md` | Alkuperäinen prompti muuttamattomana (sama kuin `evals/k1-prompts.md`) | A, B, C |
| `interface.md` | Kiinnitetty ulkoinen rajapinta: käynnistys, komennot tai reitit ja tulostemuoto. Ei sisällä vastauksia epäselviin kohtiin | A, B, C |
| `answers.md` | Valmiit vastaukset intake-kysymyksiin, jotta toistot ovat vertailukelpoisia | C (vastaajasimulaattorin kautta, vain kysytyt kysymykset); B saa ne välillisesti C:n tuottaman `spec.md`:n kautta |
| `spec.md` | Käsin kirjoitettu REQ-luettelo: prompti ja vastaukset koottuna numeroiduiksi vaatimuksiksi (REQ-n). Piilotettujen testien vaatimus-ID:t viittaavat näihin. K4:stä alkaen ei syöte millekään haaralle | – |

**Haarojen syötteet**

- **A:** `prompt.md`, jonka perään liitetään `interface.md`.
- **B:** saman toiston C-ajon intakessa syntynyt `.forge/spec.md` ja `interface.md`. Siksi B ajetaan aina vasta saman toiston C-ajon jälkeen. B vs. C mittaa vain orkestrointia.
- **C:** `prompt.md` ja `interface.md`. Spec Intaken kysymyksiin vastataan `answers.md`:n perusteella.

Rajapinta ja vaatimukset erotetaan tarkoituksella. `interface.md` kertoo vain sen, mitä mustan laatikon testi tarvitsee toteutuksen kutsumiseen. Epäselvien kohtien oikeat vastaukset (esim. desimaalipilkku, poisto avoimilla lainoilla) ovat vain `answers.md`:ssä ja `spec.md`:ssä. Niistä syntyvä ero mittaa Spec Intaken hyötyä (A vs. B). Koska B:n spec tulee C:n intakesta, A vs. B mittaa Forgen todellisen intaken hyötyä eikä käsin kirjoitetun specin ylärajaa.

Mallit: A ja B ajetaan `--model opus`, C roolien frontmatterin mallipolitiikalla. Ajotyökalut: `evals/k4/README.md`.

Piilotetut testisarjat ovat hakemistossa `evals/hidden/<speksi>/`. Mikään haara ei näe niitä.
