# Journey

Eén app voor de iPhone (PWA) met alles op één plek: **Vandaag**, **Journey**, **Leren**, **Woorden** en **Training**. Alles draait op één PocketBase op de NAS (`:8092`) met één login.

- **Vandaag:** je dagelijkse doelen uit journey (afvinken kan hier direct), de les van vandaag, je Duitse kaarten en de training van vandaag, met één voortgangsbalk.
- **Journey:** drie subtabs. **Doelen** (native, `screens/Goals.svelte`): poppetje en level, vandaag, tracks met treden en trofeeën; werkt offline via de outbox, de server rekent XP en reeksen (`pb_hooks/xp.pb.js`; serverberekende velden worden nooit meegestuurd, zie `SERVER_FIELDS`). **Beheren** (`screens/GoalsManage.svelte`): doelen en categorieën. **Dagboek** (`screens/Journal.svelte`): schrijven met stemming en automatisch opslaan, gebedsstrook (Diyanet-tijden voor Soest, `lib/namaz.ts`), groot doel en dagvraag, doelen van vandaag (+10 XP), terugkijken en inzichten. Zelfde data als de oude app (`journey_state`), nu via de offline-opslag. De oude journey-app staat nog als reserve op `/journey/` (Instellingen); niet tegelijk gebruiken.
- **Leren:** elke dag een Koranvers (Arabisch, Nederlands van Fred Leemhuis, Turks van Diyanet İşleri) en een hadith (Turks en Engels; een Nederlandse vertaling staat niet in de bron). De volgende dag krijg je een invulvraag over het vers van gisteren. Taal kies je bovenaan: Nederlands, Türkçe of beide. "Gelezen" vinkt het journey-doel **Dagelijkse les** af (naam aan te passen in Instellingen). De teksten komen ongewijzigd uit de bronnen; `scripts/build-learn-data.py` bouwt `web/public/learn/*.json`.
- **Woorden** (`screens/Words.svelte`, `lib/words.ts`): native. Woordenlijsten komen ongewijzigd uit `apps/wortschatz/data.js` (meegebouwd naar `/words/data.js`); voortgang in `words_state` in hetzelfde formaat als de oude app, via de offline-opslag. Zelfde SM-2-beoordeling, daglog en Herr Brandt. De oude Wortschatz (met pad, badges en grammaticagids) staat als reserve op `/words/`. **Nieuwe woorden altijd achteraan toevoegen** (zie data.js), anders verschuift de voortgang. Haal je het minimum (10 Duitse kaarten), dan vinkt Vandaag meteen **Duits oefenen** af.
- **Nederlandse tijd:** alle dagen (afvinken, reeksen, straffen, herinnering, Wortschatz) tellen in Nederlandse tijd (`pb_hooks/time_lib.js`), niet meer in UTC.
- **Vrije dagen:** "Vrije dag nemen" op Vandaag, of vakantie plannen in Instellingen. Geen straf, geen herinnering, reeksen lopen door. Voor het doel "Training" tellen ook de rustdagen uit het schema niet mee.
- **Weekoverzicht:** elke zondag op het herinneringstijdstip een ntfy-melding met % gehaald, XP erbij/eraf, meest gemiste doel, les/Duits/training en trofeeën. Historie staat in `completions` (bijgehouden door `xp.pb.js`).
- **Training → Journey:** een afgeronde training van vandaag vinkt het dagelijkse doel "Training" af (`pb_hooks/training.pb.js`).
- **Backups:** PocketBase maakt elke nacht om 03:00 (UTC) een backup in `pb_data/backups`, 14 stuks bewaard (ingesteld door migratie 1764700000).
- **Streng:** elk uur controleert `pb_hooks/strict.pb.js` de vorige dag. Een dagelijks doel dat je liet liggen kost de XP die het oplevert (nooit onder 0 per doel) en je reeks; Vandaag toont "Gisteren gemist". Telt vanaf 30 nov 2026.
- **Avondherinnering:** `pb_hooks/reminder.pb.js` stuurt op de gekozen tijd één ntfy-melding met wat er nog open staat (Instellingen → Avondherinnering).
- **Koran lezen** (tab Leren): de hele Koran in volgorde, 5 verzen per keer, met een leeswijzer die meesynct. Een dagelijks journey-doel "Koran lezen" wordt afgevinkt.
- **Training:** de trainingslog hieronder, met bovenaan Vandaag · Skills · Voortgang · Schema. Instellingen zit onder het tandwiel op Vandaag.

journey en Wortschatz draaien in een iframe op dezelfde origin, dus ze delen de login. Hun data staat nu in `journey_state`, `words_state`, `categories` en `items` op deze server; `pb_hooks/xp.pb.js` rekent zoals voorheen de XP uit.

## Overstappen vanaf de losse apps (eenmalig)

1. **TrueNAS → Datasets:** maak `Opslag/workout-hooks`.
2. **Runner-app** (`truenas-workout`): voeg storage toe: host path `workout-hooks` → `/hooks`.
3. **PocketBase-app** (`workout-pb`): voeg storage toe: host path `workout-hooks` → `/pb_hooks`.
4. Merge de branch naar `main`; de runner deployt. **Herstart daarna `workout-pb`** (nieuwe migraties en hooks).
5. Open de app → tandwiel → **Data uit oude apps overzetten**. Vul het IP-adres van de NAS in (zoals bij de Garmin-app) en je wachtwoorden van de oude journey en Wortschatz. Opnieuw doen is veilig.
6. **Garmin-app** (`workout-garmin`): verwijder de variabelen `JOURNEY_PB_*` en `WORTSCHATZ_PB_*` en herstart. Meditatie en Duits gaan nu naar deze server, met de `PB_*`-login.
7. **iPhone:** verwijder de oude beginschermiconen en zet de app opnieuw op het beginscherm (iOS neemt de nieuwe naam "Journey" pas dan over).
8. Werkt alles, stop dan de oude apps (journey `:8091`, Wortschatz `:8090`). Bewaar hun data nog even.

# Workout Program (onderdeel Training)

Persoonlijke trainingslog voor de iPhone, als PWA ("Zet op beginscherm" in Safari).
Alle data staat in PocketBase op de NAS, alleen bereikbaar via Tailscale. Er is geen cloud en geen tracking.

- **Vandaag:** de training van vandaag volgens je schema, of "Rustdag" met de volgende training.
- **Loggen:** grote steppers voor kg en reps, vooraf ingevuld met je vorige waarde. Bij elke oefening zie je "vorige: 3×8 @ 60 kg".
- **Extra's:** een rusttimer die na elke set automatisch start, PR-meldingen, een overload-hint (+2,5 kg) en een Norwegian 4×4-timer.
- **Overzicht:** na afloop zie je volume, duur, PR's en ▲ = ▼ ten opzichte van de vorige keer.
- **Voortgang:** een weekoverzicht en per oefening grafieken van je zwaarste gewicht en volume per week.
- **Calisthenics:** oefeningen meet je in reps, seconden (holds, met ingebouwde hold-timer) of minuten. Per oefening in je schema staan een notitie en eventueel een eigen rusttijd.
- **Skills:** een checklist per laag (snel af te vinken, hoofdfocus, lange termijn, later). Een skill gekoppeld aan een oefening vinkt de app voor je aan zodra je het doel haalt.
- **Uitleg per oefening:** een ⓘ-knop bij elke oefening (Vandaag, tijdens het loggen en op de oefeningpagina) opent een bewegend poppetje met de juiste vorm en 3–4 tips. Alles staat ook onder Instellingen → Uitleg per oefening. De houdingen staan in `web/src/lib/guides.ts` (hoeken + vastgepinde handen/voeten), `figure.ts` rekent het skelet uit en `body.ts` tekent er een lichaam omheen. Controleren kan met `#/guides/frames` (sleutelhoudingen) en `#/guides/mids` (tussenbeelden).
- **Materiaal:** onder Skills staat advies over parallettes, gewichtvest en de boxhoogte (`web/src/lib/gear.ts`); wat nu zinvol is verschijnt ook als kaart op Vandaag. Per oefening staat in de uitleg hoe je hem zwaarder maakt met box en stepper.
- **Kleine schemawijzigingen** gaan via `PROGRAM_REV` + `PATCHES` in `program.ts`: die werken ladders en genoemde oefeningen bij zonder het weekschema te resetten.
- **Automatische progressie:** haal je een doel **2 sessies op rij**, dan stelt de app de volgende stap voor (bijvoorbeeld tuck L-sit → one-leg L-sit) of een hoger doel (+1 rep, +2/+5 s). Jij bevestigt met één tik of kiest "Niet nu".
- **Offline:** alles wordt eerst lokaal opgeslagen (IndexedDB) en gesynchroniseerd zodra de server bereikbaar is. Een per ongeluk gesloten sessie gaat verder waar je was.

## Opbouw

```
web/                Frontend: Vite + Svelte 5 + TypeScript (PWA)
  src/lib/          data (IndexedDB + outbox), sync, statistiek, timers
  src/screens/      Vandaag, Sessie, Cardio, Overzicht, Voortgang, Oefening, Schema, Dag, Instellingen
  src/components/   Stepper, RestBar, Chart, TabBar, …
pb_migrations/      PocketBase-schema (JS-migraties)
deploy/             PocketBase-installer (voor de migratietest in de workflow)
.github/workflows/  push-to-deploy via de self-hosted runner
```

**Waarom Svelte:** de compiler levert een kleine runtime (de hele app is ±48 kB gzip). Je krijgt wel reactiviteit, en die is handig bij steppers, timers en live totalen. Er is geen zwaar framework nodig, en grafieken zijn eenvoudige SVG.

### Datamodel (PocketBase)

Elke collectie heeft een `user`-relatie, en de API-regels laten alleen de eigenaar lezen en schrijven. Registreren is uitgeschakeld.

| Collectie | Inhoud |
|---|---|
| `exercises` | oefeningenbibliotheek (naam, stapgrootte, gearchiveerd) |
| `days` | weekschema: weekdag 1–7, naam, type `strength`/`cardio`/`rest` |
| `plan_items` | oefening per dag met volgorde en doel sets × reps |
| `sessions` | een training: datum, start/einde (epoch ms), cardio gedaan, gem. hartslag, notitie |
| `sets` | gewicht en reps per set |
| `settings` | rusttijd, standaard stapgrootte en het geladen programma |
| `skills` | skill, laag, gekoppelde oefening, doel per set, datum gehaald |
| `dismissals` | voorstellen die je hebt geaccepteerd of weggeklikt |

Oefeningen hebben daarnaast `measure` (reps/seconds/minutes), `next` (volgende stap in de ladder), `default_sets`/`default_target` (startdoel van die stap), `progress` (doel automatisch verhogen) en `cue` (tip tijdens het loggen). Bij holds staat de tijd in het veld `reps` van een set.

Het calisthenics-programma (`web/src/lib/program.ts`) wordt één keer per `PROGRAM_ID` geladen. Nu is dat upper/lower: ma Upper A · di Lower A · wo Mobility + zone 2 · do Upper B · vr Lower B · za/zo Rust, met alle progressieladders en de skilllijst. Bestaande oefeningen worden op naam hergebruikt, dus je geschiedenis blijft. Voortgang uit het oude schema (een verhoogd doel of een volgende stap in de ladder) neemt het nieuwe schema over. Seed-records krijgen een vaste id, zodat een tweede toestel geen dubbele records maakt. Voor een nieuw programma pas je `DAYS` aan en verhoog je `PROGRAM_ID`.

### Sync

Elke wijziging komt eerst in IndexedDB terecht en in een outbox. De outbox wordt in volgorde naar PocketBase gestuurd:

- na elke wijziging
- als je weer online bent
- als je de app opent
- elke 30 s zolang er iets wacht

ID's worden op het toestel gemaakt, dus opnieuw versturen is veilig. Het bolletje rechtsboven geeft de status: groen = alles gesynchroniseerd, grijs = wachtend, rood = offline.

## Lokaal ontwikkelen

Je hebt Node 22+ nodig en het [PocketBase-binary](https://pocketbase.io/docs/) (v0.40.x).

```sh
# 1. PocketBase starten met de migraties uit deze repo
./pocketbase serve --dir=./pb_data --migrationsDir=./pb_migrations --automigrate=false

# 2. Account aanmaken: open http://127.0.0.1:8090/_/, maak een superuser,
#    en voeg daarna in de collectie "users" een record toe (e-mail + wachtwoord).

# 3. Frontend met hot reload (proxy't /api naar :8090)
cd web
npm install
npm run dev          # http://localhost:5173

npm test             # unit tests (statistiek: PR's, overload-hint, volume…)
npm run check        # type-check
npm run build        # productie-build in web/dist
```

Op `localhost` werkt ook de service worker (`npm run build && npx vite preview`).

## Deployment naar de NAS

Zelfde recept als Wortschatz (`:8090`) en journey (`:8091`). Workout draait op **`:8092`**.

Bij een push naar `main` doet de runner op de NAS (`.github/workflows/deploy.yml`) het volgende:

1. installeren, testen, type-checken en de frontend bouwen
2. de migraties testen op een lege database
3. `web/dist` naar `/deploy` kopiëren (= dataset `workout-public`, in PocketBase `/pb_public`)
4. `pb_migrations` naar `/migrations` kopiëren (= dataset `workout-migrations`, in PocketBase `/pb_migrations`)

Komt er een nieuwe migratie bij, dan geeft de workflow een waarschuwing. Herstart dan de PocketBase-app in TrueNAS, want PocketBase voert migraties uit bij het opstarten.

### Eenmalige installatie

| Onderdeel | Instelling |
|---|---|
| Datasets | `Opslag/workout-public` en `Opslag/workout-migrations` |
| Runner (Custom App `myoung34/github-runner`) | `REPO_URL=https://github.com/Celplaya/Workout`, verse `RUNNER_TOKEN`, `RUNNER_NAME=truenas-workout`, `LABELS=truenas`, `RUNNER_SCOPE=repo`. Storage: `workout-public` → `/deploy`, `workout-migrations` → `/migrations` |
| PocketBase (Custom App `ghcr.io/muchobien/pocketbase`) | host-poort 8092 → container 8090. Storage: ixVolume → `/pb_data`, `workout-public` → `/pb_public`, `workout-migrations` → `/pb_migrations`. Alle drie vast. |
| Superuser | `docker exec <container> pocketbase superuser upsert jij@example.com 'wachtwoord' --dir /pb_data` |
| App-account | admin `:8092/_/` → `users` → *New record* (vink *verified* aan) |

Volgorde: eerst de runner en een eerste deploy, daarna PocketBase installeren. Dan staan de migraties al klaar en maakt PocketBase bij de eerste start meteen alle collecties aan.

**HTTPS (aanbevolen):** iOS staat offline werken (service worker) en "scherm aan houden" alleen toe via HTTPS. Via de Tailscale-app op de NAS:
`tailscale serve --bg --https=10443 http://127.0.0.1:8092`. Daarvoor moeten in de Tailscale admin console *MagicDNS* en *HTTPS Certificates* aan staan. Daarna open je `https://truenas-scale.tail5a4b66.ts.net:10443`. Zonder HTTPS werkt de app ook, maar alleen met verbinding.

### PocketBase updaten

Update de PocketBase-app in TrueNAS en verhoog `PB_VERSION` in de workflow (die versie wordt alleen gebruikt voor de migratietest). Lees eerst de [changelog](https://github.com/pocketbase/pocketbase/blob/master/CHANGELOG.md) en maak een backup.

### Schema wijzigen

Voeg een nieuw bestand toe in `pb_migrations/` (bijvoorbeeld `1761000000_iets.js`). Pas het schema niet via de admin-UI aan, anders loopt de database uit de pas met git.

## Backups

De data staat in het ixVolume dat op `/pb_data` gekoppeld is (SQLite). Gebruik bij voorkeur twee lagen.

**1. PocketBase-backups (consistent, ook tijdens gebruik)**

Ga in `http://truenas-scale.tail5a4b66.ts.net:8092/_/` naar Settings → **Backups**:

- Zet *auto backups* aan, bijvoorbeeld cron `0 3 * * *` met *max keep* 14.
- De zips komen in `pb_data/backups/`.
- *Initialize new backup* maakt er direct een. Met het downloadicoon haal je een kopie op.

**2. ZFS-snapshots en replicatie**

Maak in TrueNAS onder Data Protection → **Periodic Snapshot Tasks** een taak voor de pool of de app-datasets, bijvoorbeeld dagelijks met 30 dagen bewaren. Let op: een ixVolume valt onder `ix-apps`, neem dat dus mee. De backup-zips uit stap 1 staan in `/pb_data/backups`.

Wil je een kopie buiten de NAS? Gebruik dan *Replication Tasks* naar een tweede pool of machine, of een Cloud Sync-taak naar een eigen doel.

**Terugzetten**

- **Via de admin-UI:** Settings → Backups → *Restore*. PocketBase herstart zelf.
- **Handmatig:**
  1. Stop de app.
  2. Pak de backup-zip uit over `pb_data/`, of zet een ZFS-snapshot terug.
  3. Start de app weer.

> De app op de iPhone heeft altijd ook een lokale kopie. Na een restore haalt hij de serverdata opnieuw op. Lokale wijzigingen die nog niet gesynchroniseerd waren, worden daarna alsnog verstuurd.

- **Trainingsplan:** Instellingen → Trainingsplan toont het plan (doelen, weekplanning, Zone 2-opbouw, 4×4, herstel/HRV); de tekst staat in `web/src/lib/plan.ts`.

## Garmin koppelen (Zone 2 automatisch)

Een klein script op de NAS haalt je Garmin-activiteiten op en zet ze in de collectie `activities`. De app maakt van een wandel-, hike-, fiets- of loopactiviteit (≥ 10 min) op de dag van een sessie met Zone 2 automatisch een set met de duur, en toont de gemiddelde hartslag erbij. Elke activiteit wordt één keer gebruikt; verwijder je de set, dan komt hij niet terug.

Het script (`web/public/garmin-sync.py`) wordt met de app mee gedeployed naar de dataset `workout-public`. Het gebruikt de onofficiële bibliotheek `garminconnect`: als Garmin de inlog verandert, werkt het een tijd niet (app herstarten haalt de nieuwste versie op).

1. Herstart na de deploy eenmalig de app `workout-pb` (nieuwe migratie `activities`).
2. TrueNAS → Apps → Discover → Custom App:
   - Naam `workout-garmin`, image `python`, tag `3.12-slim`
   - Command: `sh` · Arguments: `-c` en `pip install -q --upgrade garminconnect && python /app/garmin-sync.py`
   - Environment: `GARMIN_API_KEY` (officiële Personal API-key, aanrader), `GARMIN_EMAIL`, `GARMIN_PASSWORD` (alleen nog voor hersteldata), `PB_URL` (bijv. `http://<ip-van-de-nas>:8092`), `PB_EMAIL`, `PB_PASSWORD` (je login van de Workout-app), `TZ=Europe/Amsterdam`
   - Optioneel, meditatie → journey: `JOURNEY_PB_URL` (bijv. `http://<ip-van-de-nas>:8091`), `JOURNEY_PB_EMAIL`, `JOURNEY_PB_PASSWORD` (je login van journey), `JOURNEY_MEDITATION_ITEM` (standaard `10 min mediteren`), `MEDITATION_MIN` (standaard `10`)
   - Optioneel, Wortschatz → journey (vinkt "Duits oefenen" af bij ≥ 10 Duitse kaarten per dag): `WORTSCHATZ_PB_URL` (bijv. `http://<ip-van-de-nas>:8090`), `WORTSCHATZ_PB_EMAIL`, `WORTSCHATZ_PB_PASSWORD`, `WORTSCHATZ_MIN`, `JOURNEY_LANGUAGE_ITEM`
   - Storage: host path `workout-public` → `/app` (read-only) en een nieuwe dataset `workout-garmin` → `/data` (bewaart de Garmin-sessie)
   - Restart policy: Unless stopped
3. Kijk in de logs van de app: elke ronde (standaard elk uur, `INTERVAL_MIN`) staat er `N activiteiten van Garmin`.

Het script haalt ook hersteldata per dag op (HRV, rusthartslag, slaap, Body Battery, stappen; de eerste keer 28 dagen terug) naar de collectie `daily`, en de tijd per hartslagzone bij activiteiten. Voortgang → Conditie toont daarmee een hersteladvies volgens het trainingsplan (`web/src/lib/recovery.ts`), de week, de Zone 2-opbouw en trends. Na een update van het script: eerst `workout-pb` herstarten (als er een migratie bij zit), dan `workout-garmin`. Zet `DEBUG=1` om de ruwe Garmin-velden in de log te zien.

Werkt alleen zonder tweestapsverificatie op je Garmin-account.
