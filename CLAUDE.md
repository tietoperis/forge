# Forge

Forge on henkilökohtainen, autonominen ohjelmistokehityksen harness, joka rakennetaan Claude Agent SDK:n päälle. Tämä repositorio on Forge itse, ei Forgella rakennettu projekti.

## Määrittely

- `docs/SPEC.md` (v1.2) on auktoritatiivinen tekninen määrittely. Lue siitä vain nykyisen virstanpylvään kannalta olennaiset luvut. Luku 20 listaa muutokset v1:stä ja v1.1:stä.
- Älä poikkea määrittelystä hiljaa. Jos toteutus paljastaa määrittelyssä virheen, ristiriidan tai puutteen: pysähdy, kuvaa ongelma ja ehdota muutosta `docs/SPEC.md`:hen. Jatka vasta, kun muutos on hyväksytty.
- `docs/PROGRESS.md` kertoo valmiit virstanpylväät, tehdyt päätökset ja avoimet asiat. Päivitä se jokaisen session lopussa.

## Nykyinen virstanpylväs

Versio: v0.1 (ydin)
Virstanpylväs: M7 (ks. SPEC luku 18, taulukko "v0.1:n virstanpylväät"). M1–M4 valmistuivat 2026-11-27, M5 ja M6 2026-11-28. v0.0 päätettiin 2026-11-27.

Toteuta vain nykyinen virstanpylväs. Älä rakenna myöhempien virstanpylväiden ominaisuuksia "valmiiksi". Rajapinnat saavat kuitenkin varautua niihin siten kuin määrittely kuvaa.

Versiosta toiseen siirrytään, kun edellisen Definition of Done täyttyy ja savuajot menevät läpi. Täysi eval ajetaan vain tarkistuspisteissä v0.3:n ja v0.5:n lopussa (SPEC luvut 14 ja 18). Käyttäjä päätti 2026-11-27 rakentaa Enginen K4:n tulosten jälkeen.

## Työtapa jokaisessa sessiossa

1. Lue virstanpylvään sisältö ja Definition of Done määrittelystä.
2. Esitä lyhyt toteutussuunnitelma: tiedostot, rajapinnat, testit. Odota hyväksyntä.
3. Toteuta pienissä, testattavissa osissa.
4. Aja testit, typecheck ja lint, kun virstanpylväässä on koodia. Kaikkien pitää mennä läpi.
5. Raportoi DoD kohta kohdalta: täyttyikö, ja millä näytöllä (testin nimi, komennon tulos, tiedosto).
6. Päivitä `docs/PROGRESS.md`.

## v0.0: havainnot ja ohut versio

v0.0 ei sisällä TypeScript-monorepoa eikä Engineä. Sen tuotokset ovat:

- `evals/failures.md`: virheloki tavallisen Claude Coden ajoista (K1). Promptit ovat valmiina tiedostossa `evals/k1-prompts.md` (kuusi promptia ja ajosäännöt); älä muuta niitä ajon aikana. Kirjaa jokaisesta ajosta, mitä pyydettiin, mitä saatiin ja mikä puuttui tai oli väärin. Älä kaunistele äläkä tulkitse puutteita mekanismeiksi vielä tässä vaiheessa.
- `evals/specs/<speksi>/`: vertailuspeksi, kiinnitetty ulkoinen rajapinta ja intake-vastaukset (`answers.md`) (K2).
- `evals/hidden/<speksi>/`: piilotettu mustan laatikon hyväksymistestisarja ja pisteytysskripti (K2).
- `thin/`: ohut versio eli roolitiedostot Claude Code -agentteina, polkuhookit, porttiskripti ja ajoskripti (K3). Roolitiedostot kirjoitetaan SPEC luvun 16 muodossa, koska v0.1 käyttää niitä sellaisinaan.
- `evals/results/` ja `evals/mechanisms.md`: kolmen haaran vertailu ja mekanismirekisteri (K4).

## Eval-säännöt (kaikki versiot)

- Piilotettu testisarja on ensisijainen mittari. Vertailtava haara (tavallinen Claude Code, ohut versio tai Forge) ei saa koskaan nähdä `evals/hidden/`-hakemistoa: sitä ei anneta syötteeksi, ei liitetä konttiin eikä kopioida ajohakemistoon. Pisteytys ajetaan erikseen ajon jälkeen.
- Tämä repositorio on julkinen. Älä koskaan lisää tänne uutta piilotettua testisarjaa tai tarkistuspisteen speksiä, älä edes väliaikaisesti: git-historia säilyttää ne. Ne kuuluvat yksityiseen repositorioon (SPEC luku 14). Nykyiset `evals/hidden/`-sarjat katsotaan julkaistuiksi, eikä niitä käytetä tarkistuspisteissä. Tuloksista julkaistaan vain yhteenvedot ilman testien nimiä, syötteitä tai odotettuja arvoja.
- Eval-sääntöjen `evals/hidden/`-rajoitukset koskevat myös yksityisen repositorion testisarjoja ja speksejä.
- Kolme haaraa: (A) tavallinen Claude Code alkuperäisellä promptilla, (B) tavallinen Claude Code hyväksytyllä `spec.md`:llä, (C) ohut versio tai Forge.
- Tarkistuspisteen evalissa vähintään 3 toistoa haaraa ja speksiä kohti. Raportoi mediaani ja vaihteluväli. Ero, joka on pienempi kuin haaran oma vaihteluväli, ei ole tulos, äläkä raportoi sitä voittona.
- Älä muuta piilotettua testisarjaa sen jälkeen, kun ensimmäinen vertailuajo on tehty, ilman käyttäjän hyväksyntää. Muutos mitätöi aiemmat tulokset.
- Tallenna jokaiseen tulokseen Forgen versio, promptien versiot, mallit ja mekanismiliput.
- Eval-ajot kuluttavat tilauksen käyttörajoja. Kerro etukäteen ajojen määrä ja odota hyväksyntä.
- Savuajot (SPEC luku 15) ovat kehityksen ensisijainen tarkistus versioiden välillä. Ne käyttävät savuspeksejä (`evals/smoke/`), eivät piilotettuja testisarjoja, joten niiden tulosten perusteella saa muokata promptteja ja prosessia. Kerro virstanpylvään suunnitelmassa savuajojen määrä; sen jälkeen ne saa ajaa ilman erillistä hyväksyntää.
- Versioiden välillä ei ajeta vertailua. Älä raportoi savuajon tulosta laatuparannuksena tavalliseen Claude Codeen verrattuna.
- Älä muokkaa Forgen promptteja (`prompts/`) tai prosessia (`thin/`, myöhemmin `packages/`) piilotettujen testisarjojen tai holdout-speksien sisällön perusteella. Perustele promptimuutos virhelokilla (`evals/failures.md`) tai eval-tulosten yhteenvedolla, ja kirjaa se `prompts/CHANGELOG.md`:hen.
- Sessio, joka kirjoittaa tai lukee `evals/hidden/`-sisältöä tai holdout-speksiä, ei muokkaa samassa sessiossa `prompts/`- tai `thin/`-hakemistoa. Tee tällaiset muutokset omassa sessiossaan.

## Tekniset linjaukset (v0.1:stä alkaen)

- TypeScript (strict), Node.js LTS, pnpm-monorepo. Rakenne: SPEC luku 17.
- Kaikki tietorakenteet määritellään Zod-skeemoina `packages/shared/schemas`-paketissa. Tyypit johdetaan skeemoista.
- Engine on deterministinen koodi. LLM-kutsut kulkevat aina `AgentRuntime`-rajapinnan kautta; mikään muu paketti ei kutsu Agent SDK:ta suoraan.
- Jokainen Engine-logiikan osa testataan `ScriptedRuntime`-vastauksilla ilman oikeita mallikutsuja.
- Oikeita mallikutsuja (tilauksen käyttörajat) tehdään vain, kun DoD sitä vaatii. Kerro etukäteen, mitä ajat.
- Vain `state`-paketti kirjoittaa `.forge/`-tiedostoihin. Kirjoitukset ovat atomisia. Tapahtumaloki ja transkriptit ovat `.forge/log/`-hakemistossa gitin ulkopuolella.
- Jokainen mekanismi on kytkettävissä pois `mechanisms`-lipulla (SPEC luku 14). Turvarajat ja APPROVE eivät ole lippuja.
- Polkurajat valvotaan kolmella kerroksella: tiedosto-oikeudet, `canUseTool` ja ajon jälkeinen diff-tarkistus (SPEC luku 12). Diff-tarkistus on pakollinen jokaisen agenttiajon jälkeen. Docker Desktopin kansioliitos macOS:ssä ei noudata tiedosto-oikeuksia, joten siellä projektikansiota suojaavat vain `canUseTool`, hookit ja ajon jälkeinen tarkistus. Engine tunnistaa tilan käynnistyksessä ja raportoi sen (`forge doctor`, `isolation.checked`). `.forge/log/` tarkistetaan erikseen eheystarkistuksella, koska se on gitin ulkopuolella.
- Engine ajaa työgraafia (SPEC luku 9): riippumattomat työyksiköt samanaikaisesti, jokainen kirjoittava työyksikkö omassa worktreessään, yhdistäminen yksi kerrallaan porttien kautta. PM:n työsuunnitelma validoidaan aina deterministisiä perustasoja vasten.
- Implementer jatkaa samaa sessiota tehtäväryhmän sisällä. Tarkistavat roolit (Reviewer, Test Author, Critic) aloittavat aina tyhjällä kontekstilla.
- Jokaisella löydöksellä on `mechanism`-kenttä, ja loppuraportissa on Mikä löysi minkä -taulukko.
- Testit: Vitest. Testit sijaitsevat paketin `test/`-hakemistossa tai `tests/scenarios/`-hakemistossa.
- Koodi, tunnisteet ja kommentit englanniksi. Dokumentaatio ja raportit suomeksi.

## Git

- Älä lisää commit-viesteihin `Co-Authored-By`-rivejä tai muita tekijämerkintöjä.

## Älä

- Älä lisää riippuvuuksia, joita määrittely ei mainitse, kysymättä.
- Älä lisää SQLiteä, HTTP-palvelinta, WebSocketia tai web-UI:ta (rajattu pois v1:stä).
- Älä rakenna ennen niiden versiota: samanaikaisia työyksiköitä ja worktreetä (v0.2), PM:n työsuunnitelmaa ja rinnakkaisia Implementereitä (v0.3), verkkorajausta, nauhoitusta tai tilan rakentamista lokista (v0.4), Ink-käyttöliittymää tai PM-keskustelua (v0.6), Arenaa (v0.7, ehdollinen).
- Älä lisää mekanismia ilman perustetta virhelokissa tai mitatussa kustannuksessa, lippua ja riviä `evals/mechanisms.md`:ssä. Merkitse näytöttä lisätty mekanismi tilaan "ei näyttöä" (SPEC luku 14).
- Älä jaa Docker-socketia äläkä käytä privileged-tilaa.
- Älä muuta testejä vain siksi, että ne saadaan menemään läpi.

## Komennot

<!-- Täydennä, kun v0.1:n M1 on valmis. v0.0:n skriptit lisätään tähän K2:n ja K3:n jälkeen. -->
v0.0 (vaativat Dockerin):

- `docker build -t forge-eval-runner evals/runner`: eval-kontin kuva
- `evals/k1/run.sh P<n> [--answer "…"]`: K1-prompti tavallisella Claude Codella kontissa
- `evals/hidden/score.sh <cli-bank|library-api|task-flow> <toteutus> <tulos.json>`: piilotettu testisarja
- `node evals/hidden/validate.mjs <cli-bank|library-api|task-flow>`: testisarjan validointi (referenssi ja rikotut versiot)
- `thin/run.sh --prompt <p.md> --work <dir> [--attach <f>] [--answers <a.md>]`: ohut versio kontissa (eval-tila `--answers`-lipulla)
- `node --test thin/test/*.test.mjs`: ohuen version testit ilman mallikutsuja
- `node thin/lint.mjs`: ohuen version tarkistukset ilman riippuvuuksia (syntaksi, käyttämättömät importit, välilyönnit)
- `evals/k4/run.sh <A|B|C> <cli-bank|library-api|task-flow> <toisto>`: yksi K4-ajo ja sen pisteytys (`--dry-run` ilman mallikutsuja), ks. `evals/k4/README.md`
- `node evals/k4/status.mjs`: K4-matriisin tila ja seuraavat ajettavat
- `node evals/k4/summarize.mjs`: mediaani ja vaihteluväli haaroittain ja speksikohtaisesti (`evals/results/k4/summary.md`)

v0.1:stä alkaen:

- `pnpm install`
- `pnpm test`
- `pnpm typecheck`
- `pnpm lint`
- `bin/forge`: interaktiivinen CLI projektikansiossa (`/intake`, `/resume`, `/status`, `/budget`)
- `bin/forge intake prompt.md --attach interface.md --answers-stdin --yes < answers.md`: savu- ja eval-ajon intake käyttäjäsimulaattorilla (ks. `evals/smoke/README.md`)
- `bin/forge doctor [--json]`: käynnistää kansiokohtaisen Forge-kontin ja tarkistaa ympäristön (`FORGE_REBUILD=1` rakentaa kuvan, `FORGE_RECREATE=1` luo kontin uudelleen)
- `docker exec <kontti> node /opt/forge/packages/engine/smoke/permissions-check.ts <hakemisto>`: tiedosto-oikeuksien tarkistus agenttikäyttäjällä kontissa
- `node packages/runtime/smoke/session.ts`: M3:n komponenttisavu (2 oikeaa Haiku-kutsua, tilauksen token `CLAUDE_CODE_OAUTH_TOKEN`-muuttujasta tai `~/.forge/oauth_token`-tiedostosta)
