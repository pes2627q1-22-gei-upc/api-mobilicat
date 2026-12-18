# Mobilicat API

Backend de **Mobilicat**, una aplicació de mobilitat per a Catalunya. És una API REST feta amb [NestJS](https://nestjs.com/) i TypeScript, amb PostgreSQL + [PostGIS](https://postgis.net/) com a base de dades (via TypeORM).

Aquesta és la configuració base del projecte. Inclou la validació de variables d'entorn, la base de dades amb migracions, un endpoint de salut, Swagger, Docker, el linter, el formatador i els tests.

## Índex

- [Requisits](#requisits)
- [Posada en marxa amb Docker](#posada-en-marxa-amb-docker)
- [Posada en marxa sense Docker](#posada-en-marxa-sense-docker)
- [Connexió a la base de dades amb DBeaver](#connexió-a-la-base-de-dades-amb-dbeaver)
- [Variables d'entorn](#variables-dentorn)
- [Scripts disponibles](#scripts-disponibles)
- [Migracions](#migracions)
- [Tests](#tests)
- [Estructura del projecte](#estructura-del-projecte)
- [Desplegament](#desplegament)
- [Estratègia de branques](#estratègia-de-branques)

## Requisits

- **Node.js 24** (LTS), instal·lat amb nvm:
  - Linux/macOS ([nvm](https://github.com/nvm-sh/nvm)): des de l'arrel del projecte, `nvm install` i `nvm use` (llegeixen el fitxer `.nvmrc`).
  - Windows ([nvm-windows](https://github.com/coreybutler/nvm-windows)): `nvm install 24` i `nvm use 24` (nvm-windows no llegeix `.nvmrc`).
  - Comprova-ho amb `node -v` (ha de ser `v24.x`, com a mínim `v24.11`).
- **Docker** amb **Docker Compose v2** (Docker Desktop a Windows/macOS). Comprova-ho amb `docker compose version`.
- **Git**.

## Posada en marxa amb Docker

És la manera més senzilla: aixeca la base de dades i l'API amb recàrrega automàtica (hot reload).

```bash
npm install                # instal·la les dependències i activa el hook de pre-commit
cp .env.example .env       # crea la configuració local (només el primer cop)
docker compose up          # aixeca la BD (PostGIS) i l'API
```

> A Windows PowerShell 5.1 no funciona `&&`: executa les comandes d'una en una, com aquí.

En arrencar, l'API executa les migracions pendents. Quan estigui en marxa:

- API: <http://localhost:3000>
- Estat de salut: <http://localhost:3000/health>
- Swagger: <http://localhost:3000/docs> (JSON a <http://localhost:3000/docs-json>)

Les rutes no porten prefix `/api`, perquè a producció l'API es serveix des del seu propi subdomini (`api.<domini>`).

Quan desis un fitxer de `src/`, l'API es recompila i es reinicia sola.

Comandes útils:

| Comanda                           | Què fa                                                         |
| --------------------------------- | -------------------------------------------------------------- |
| `docker compose up -d`            | Aixeca els serveis en segon pla                                |
| `docker compose logs -f api`      | Mostra els logs de l'API                                       |
| `docker compose down`             | Atura els serveis (les dades de la BD es conserven)            |
| `docker compose down -v`          | Atura els serveis i **esborra** les dades de la BD             |
| `docker compose up --build -V`    | Reconstrueix la imatge després de canviar `package.json`       |
| `docker compose exec api npm ...` | Executa un script dins del contenidor (p. ex. `migration:run`) |

> Els `node_modules` del contenidor viuen en un volum propi. Si algú afegeix o actualitza una dependència, fes `docker compose up --build -V` perquè el contenidor les tingui.

## Posada en marxa sense Docker

La base de dades continua anant a Docker, però l'API s'executa directament amb npm. Va bé per depurar des de l'editor.

```bash
npm install
cp .env.example .env       # DATABASE_HOST=localhost ja apunta a la BD del compose
docker compose up -d db    # aixeca només la base de dades
npm run start:dev          # API amb recàrrega automàtica a http://localhost:3000
```

Si el port `5432` ja està ocupat (per exemple, per un PostgreSQL instal·lat a l'ordinador), atura aquest servei abans d'aixecar la BD.

## Connexió a la base de dades amb DBeaver

Amb la BD aixecada (`docker compose up -d db`):

1. A DBeaver, **Database → New Database Connection → PostgreSQL**.
2. Omple les dades amb els valors del teu `.env`:

   | Camp     | Valor                                         |
   | -------- | --------------------------------------------- |
   | Host     | `localhost`                                   |
   | Port     | `5432`                                        |
   | Database | `DATABASE_NAME` (per defecte `mobilicat`)     |
   | Username | `DATABASE_USER` (per defecte `mobilicat`)     |
   | Password | `DATABASE_PASSWORD` (per defecte `mobilicat`) |

3. Si DBeaver t'ho demana, deixa que descarregui el driver de PostgreSQL. Després, **Test Connection → Finish**.

El port només està publicat a `127.0.0.1`, així que la BD no és accessible des d'altres ordinadors de la xarxa.

## Variables d'entorn

Es defineixen a `.env` (que no es puja mai a git). La plantilla és [`.env.example`](.env.example). En arrencar, l'API les valida (`src/config/env.validation.ts`): si en falta alguna o té un format incorrecte, no arrenca i mostra un missatge amb tots els errors.

| Variable                          | Obligatòria | Per defecte                           | Descripció                                                                                                     |
| --------------------------------- | ----------- | ------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `NODE_ENV`                        | Sí          | —                                     | `development`, `production` o `test`                                                                           |
| `PORT`                            | No          | `3000`                                | Port HTTP de l'API                                                                                             |
| `DATABASE_HOST`                   | Sí          | —                                     | Host de PostgreSQL (`localhost` fora de Docker, `db` dins)                                                     |
| `DATABASE_PORT`                   | Sí          | —                                     | Port de PostgreSQL                                                                                             |
| `DATABASE_USER`                   | Sí          | —                                     | Usuari de PostgreSQL                                                                                           |
| `DATABASE_PASSWORD`               | Sí          | —                                     | Contrasenya de PostgreSQL                                                                                      |
| `DATABASE_NAME`                   | Sí          | —                                     | Nom de la base de dades                                                                                        |
| `DATABASE_RUN_MIGRATIONS`         | No          | `true`                                | Executa les migracions pendents en arrencar                                                                    |
| `CORS_ORIGINS`                    | Sí          | —                                     | Orígens permesos, separats per comes (`http://localhost:5173,...`)                                             |
| `SWAGGER_ENABLED`                 | No          | `false`                               | Serveix Swagger a `/docs`                                                                                      |
| `TMB_APP_ID`                      | No          | —                                     | Credencials de l'API de TMB. Sense elles, el temps real de TMB no s'activa                                     |
| `TMB_APP_KEY`                     | No          | —                                     | Clau de l'API de TMB (no la pugis mai a git)                                                                   |
| `TRAM_CLIENT_ID`                  | No          | —                                     | Credencials de TRAM Open Data. Sense elles, el temps real de TRAM no s'activa                                  |
| `TRAM_CLIENT_SECRET`              | No          | —                                     | Secret de TRAM Open Data (no el pugis mai a git)                                                               |
| `OTP_URL`                         | Sí          | —                                     | URL base d'OpenTripPlanner, sense `/otp` (`http://localhost:8080`)                                             |
| `OTP_TIMEOUT_MS`                  | No          | `10000`                               | Temps màxim de cada petició a OTP, en mil·lisegons                                                             |
| `OTP_SYNC_ENABLED`                | No          | `true`                                | Sincronitza les dades estàtiques d'OTP a la BD (03:00 i 15:00)                                                 |
| `DELAY_HISTORY_ENABLED`           | No          | `true`                                | Desa cada 2 minuts el retard real de les sortides amb temps real                                               |
| `ARRIVAL_REPORTS_MIN_REPORTS`     | No          | `1`                                   | Avisos d'arribada que necessita una parada d'un viatge per enviar-la a OTP                                     |
| `GEOCODING_PROVIDER`              | No          | `icgc`                                | Geocodificador de `/geocoding`; de moment només `icgc`                                                         |
| `GEOCODING_URL`                   | No          | ICGC                                  | URL base del geocodificador (`https://eines.icgc.cat/geocodificador`)                                          |
| `GEOCODING_TIMEOUT_MS`            | No          | `3000`                                | Temps màxim de cada petició al geocodificador, en mil·lisegons                                                 |
| `JWT_ACCESS_SECRET`               | Sí          | —                                     | Clau que signa els access tokens, de 32 caràcters o més (no la pugis mai)                                      |
| `JWT_ACCESS_EXPIRES_IN`           | No          | `15m`                                 | Durada dels access tokens (`30s`, `15m`, `6h`, `30d`...)                                                       |
| `JWT_REFRESH_EXPIRES_IN`          | No          | `30d`                                 | Durada de cada refresh token; cada refresh en dona un de nou                                                   |
| `GOOGLE_CLIENT_IDS`               | No          | —                                     | Client IDs de Google (per comes). Sense ells, no hi ha login amb Google                                        |
| `GOOGLE_CLIENT_SECRET`            | No          | —                                     | Secret del client ID **Web**, el primer de `GOOGLE_CLIENT_IDS`. Només per a Google Calendar                    |
| `GOOGLE_TOKENS_KEY`               | No          | —                                     | Clau (32 bytes en hexadecimal) que xifra els permisos de Google Calendar. Sense ella, no hi ha Google Calendar |
| `FIREBASE_SERVICE_ACCOUNT_BASE64` | No          | —                                     | Clau del compte de servei de Firebase, en base64 (no la pugis mai). Sense ella, no s'envien notificacions push |
| `RESEND_API_KEY`                  | No          | —                                     | Clau de Resend. Sense ella, no s'envien correus (recuperar la contrasenya)                                     |
| `EMAIL_FROM`                      | No          | mobili.cat                            | Remitent dels correus (`MobiliCat <no-reply@mobili.cat>`)                                                      |
| `APP_URL`                         | No          | mobili.cat                            | Web on apunten els enllaços dels correus (`https://mobili.cat`)                                                |
| `APROP_BASE_URL`                  | No          | `https://api-aprop-prod.onrender.com` | URL base de l'API de congestió d'AProp!                                                                        |
| `APROP_API_KEY`                   | No          | —                                     | Clau d'AProp! (no la pugis mai). Sense ella, `/routes` no consulta la congestió                                |
| `APROP_TIMEOUT_MS`                | No          | `2000`                                | Temps màxim de cada petició a AProp!, en mil·lisegons                                                          |
| `APROP_CACHE_TTL_S`               | No          | `600`                                 | Segons que es reutilitza una resposta d'AProp! (`0` desactiva la caché)                                        |
| `CONGESTION_PENALTY_TRANSFER_MIN` | No          | `6`                                   | Minuts (només per ordenar) d'un transbord amb congestió màxima                                                 |
| `CONGESTION_PENALTY_BOARD_MIN`    | No          | `4`                                   | Minuts (només per ordenar) de la parada de pujada amb congestió màxima                                         |
| `CONGESTION_PENALTY_ALIGHT_MIN`   | No          | `2`                                   | Minuts (només per ordenar) de la parada de baixada amb congestió màxima                                        |
| `CONGESTION_PENALTY_MAX_MIN`      | No          | `10`                                  | Màxim de minuts de penalització per ruta                                                                       |

Les variables definides a l'entorn tenen prioritat sobre les del fitxer `.env`.

### OpenTripPlanner

L'API fa servir una instància d'[OpenTripPlanner](https://www.opentripplanner.org/) (OTP) a `OTP_URL`, amb la seva API GraphQL (`/otp/gtfs/v1`). Per no carregar OTP a cada petició, les dades estàtiques es copien a la BD amb una tasca programada (`src/modules/sync/`), i endpoints com `/providers` i `/stops` només llegeixen de la BD:

- La tasca s'executa cada dia a les 03:00 i a les 15:00 (hora d'Europe/Madrid), amb el decorador `@Cron` de `SyncService`. Les dades només canvien quan es reconstrueix el graf d'OTP; l'execució de la tarda recupera la de la nit si OTP no responia.
- Primer copia les agències i després, agència per agència, les seves línies (`routes`), les parades (`stops`) i quines línies passen per cada parada (`stop_routes`). Cada agència es fa amb una consulta petita a OTP i una transacció pròpia.
- En arrencar, només s'executa si la taula `agencies` o la taula `stops` és buida, o si OTP té alguna agència que encara no és a la BD (p. ex. en afegir un GTFS nou al graf), en segon pla i sense endarrerir l'arrencada. Per això, després de reconstruir el graf amb un feed nou, cal reiniciar l'API o esperar la tasca programada: mentrestant, `/routes` ja en retorna les rutes però sense `routeId` ni `stopId`.
- Les agències s'identifiquen pel `sourceId`, que és el `gtfsId` d'OTP (`feed:agency_id`, p. ex. `2:2`), i guarden el feed a `otpFeedId`. Les línies i parades guarden com a `sourceId` l'id del GTFS sense el feed (p. ex. `L6`).
- Una parada per on passen línies de diverses agències té una fila per a cada agència.
- Si una agència, línia o parada desapareix d'OTP, no s'esborra (s'esborrarien en cascada dades com els missatges de xat d'una parada): només surt un avís al log. Les parades que ja no són a OTP es queden sense línies.

El graf d'OTP es construeix amb `otp/setup.sh` (o `setup.ps1`) a partir dels GTFS de Renfe, FGC, TMB, AMB, la Generalitat i TRAM. TRAM en té dos, un per xarxa: Trambaix (feed `tbx`, T1–T3) i Trambesòs (feed `tbs`, T4–T6). Cada GTFS de TRAM només cobreix els 30 dies següents, així que cal tornar a executar `setup.sh` com a mínim un cop al mes, o TRAM desapareix de les rutes.

Alguns operadors no publiquen un GTFS-RT que OTP pugui llegir directament, i l'API els el serveix a `/gtfs-rt/...` (vegeu `otp/config/router-config.json`):

- TMB (`/gtfs-rt/tmb/trip-updates.pb`): es construeix a partir de l'API de temps real de TMB.
- TRAM (`/gtfs-rt/tram/{tbx,tbs}/trip-updates.pb` i `.../alerts.pb`): TRAM ja publica GTFS-RT, però cal un token OAuth2 que caduca cada hora i OTP no el sap renovar. `src/modules/tram-realtime/` el renova i reenvia els feeds tal com arriben, cada 30 s (previsions) i cada minut (avisos). TRAM no publica la posició dels tramvies: `GET /vehicles` l'estima amb l'hora prevista d'arribada a cada parada i el traçat d'OTP, i la marca amb `estimated: true`.
- Generalitat (`/gtfs-rt/generalitat/trip-updates.pb`): es construeix amb els avisos d'arribada dels usuaris.

OTP agafa aquests feeds de l'API indicada a `MOBILICAT_API_URL` (a `otp/.env`, sense `/` al final). Per defecte és la de producció (`https://api.mobili.cat`), així que un OTP local fa servir el temps real de producció. Per provar-lo amb l'API local, posa-hi `MOBILICAT_API_URL=http://host.docker.internal:3000` i reinicia OTP (`docker compose up -d` a `otp/`; no cal reconstruir el graf). Funciona a Linux, Windows i macOS. L'API local llavors necessita les seves pròpies credencials de TMB i TRAM al `.env`, o aquests feeds no tenen dades.

Dins de Docker, `compose.yml` apunta `OTP_URL` a `http://host.docker.internal:8080`, és a dir, a l'OTP que corre a l'ordinador.

### Històric de retards

El mòdul `src/modules/delays/` (US #33) desa els retards reals a `delay_history` per preveure els de les sortides sense temps real:

- Cada 2 minuts, `DelayCollectorService` demana a OTP les sortides dels 5 minuts següents dels operadors amb temps real (Renfe, FGC, AMB, TMB i TRAM). Els operadors només publiquen previsions: com a retard real es pren l'última d'abans que marxi, de 2 minuts abans com a molt.
- Dels operadors sense temps real, `CommunityDelaysService` hi afegeix els avisos d'arribada dels usuaris (US #37). Quan fa 5 minuts que un viatge no rep avisos en una parada, es compara la mediana de les hores avisades amb l'horari i s'hi desa un sol retard. Cal el mínim d'`ARRIVAL_REPORTS_MIN_REPORTS` avisos, i es descarten els viatges amb avisos ambigus. `in_delay_history` marca els avisos ja tractats.
- Hi ha una fila per línia, parada, dia de la setmana i franja de 2 hores, amb els últims 30 retards en segons. Així la taula no creix sense límit i la previsió segueix com va la línia ara.
- No es desen els retards de més d'una hora (són errors del feed) ni les sortides cancel·lades.
- El retard previst (`DelayPredictionService`) és la mediana dels retards del grup més concret amb 10 sortides o més: mateixa línia, parada, dia i franja; si no, qualsevol dia a la mateixa franja; si no, qualsevol hora. Si no n'hi ha prou, no hi ha previsió.
- `GET /delays/:agencyId/:routeId` retorna el percentatge de sortides puntuals d'una línia per dia de la setmana.
- `GET /delays/:agencyId/:routeId/:stopId?at=` retorna el retard previst d'una línia en una parada. `GET /departures` i `GET /routes` ja el porten a `expectedDelay` (`seconds`, `sampleSize` i `basis`) quan no hi ha temps real, i les hores no l'inclouen.
- L'històric comença quan es desplega: no hi ha dades anteriors. Els valors són a `delays.constants.ts`.
- Com els límits del xat, compta que l'API és una sola instància. Amb més d'una, només una hauria de tenir `DELAY_HISTORY_ENABLED=true`.

### Índex de fiabilitat

Cada ruta de `GET /routes` amb transport públic porta un índex de fiabilitat (US #34). Comença a 100 i perd punts per cada factor:

| Factor            | Què es mira                                                                                                                                                                                         | Màxim |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| `PUNCTUALITY`     | % de sortides a l'hora (de 2 min abans a 5 min tard) de la línia amb pitjor històric                                                                                                                | 40    |
| `TRANSFERS`       | 5 punts per transbord                                                                                                                                                                               | 15    |
| `TRANSFER_MARGIN` | Temps de sobres a cada transbord, descomptant el retard habitual: 10 punts si és de menys de 5 min i 20 si és de menys de 2. La meitat si es puja al metro                                          | 30    |
| `INCIDENTS`       | Alertes de l'operador (20 les greus, 10 la resta i 5 si no diuen quin efecte tenen; les d'altres parades de la línia no compten) i incidències de l'app (15 les oficials o confirmades, 5 la resta) | 40    |

El nivell és `HIGH` a partir de 80, `MEDIUM` a partir de 50 i `LOW` per sota. Sense prou històric, la puntualitat no resta punts i el seu `value` és null. Els valors són a `src/modules/routes/reliability.constants.ts`.

### Hora de sortida recomanada

`GET /departure-advice?from=lat,lon&to=lat,lon` (US #28, `src/modules/departure-advice/`) diu a quina hora cal sortir de la ubicació actual per agafar cada un dels pròxims vehicles cap a un destí. Retorna fins a `limit` sortides (3 per defecte, 5 com a màxim), de la primera a l'última:

- `leaveAt` és l'hora de sortida del vehicle (en temps real, si n'hi ha) menys el temps caminant fins a la parada i 1 minut de marge. Si no queda temps per al marge, és l'hora actual.
- Surt de les rutes de `GET /routes`, només amb transport públic. Si dues rutes comencen amb el mateix vehicle, es queda la que arriba abans.
- No hi surten els vehicles a què ja no s'arriba. Si no n'hi ha cap, `departures` és buit (200), i si el planificador no respon, `503`.
- El retard habitual (`expectedDelay`) només informa: no endarrereix `leaveAt`, perquè el vehicle pot passar a l'hora.

### Arribaré a temps?

Amb `targetArrival` (ISO 8601 amb zona horària), cada ruta de `GET /routes` porta `arrivalEstimate` (US #29), que diu si s'arriba a l'hora:

| `level`   | Quan                                                                          |
| --------- | ----------------------------------------------------------------------------- |
| `ON_TIME` | Sobren 5 minuts o més i cap transbord és just                                 |
| `AT_RISK` | Sobren menys de 5 minuts, o hi ha un transbord amb menys de 2 minuts de marge |
| `LATE`    | S'arriba tard, o el retard habitual fa perdre un transbord                    |

- L'arribada estimada surt del temps real i, a les línies que no en tenen, del retard habitual. Suposa que no es perd cap transbord.
- Els transbords a metro compten un grau menys, perquè el següent passa aviat: un de just no resta i un de perdut és `AT_RISK`.
- No canvia quines rutes es busquen ni l'ordre. Per saber si s'arriba a temps sortint ara, s'envia sense `time` ni `timePreference`.
- Els valors són a `src/modules/routes/arrival-estimate.constants.ts`.

### Ruta activa

El mòdul `src/modules/active-route/` segueix la ruta que l'usuari està fent (US #50). Cada usuari en té com a màxim una:

- `PUT /me/active-route` la inicia, amb els trams de transport públic d'una ruta de `GET /routes`, i substitueix la que hi hagués.
- `GET /me/active-route` la retorna amb el que l'afecta ara (`affectations`), o 404 si no n'hi ha cap.
- `DELETE /me/active-route` la finalitza. Una ruta oblidada deixa de seguir-se una hora després de l'arribada prevista.

Cada minut, `ActiveRouteMonitor` mira què afecta els trams que encara no s'han acabat:

| Tipus          | Què es mira                                                                                                          |
| -------------- | -------------------------------------------------------------------------------------------------------------------- |
| `CANCELLATION` | El viatge concret que agafa l'usuari s'ha cancel·lat o no para a la seva parada, segons OTP                          |
| `DELAY`        | El viatge porta més de 5 minuts de retard: a la parada de pujada fins que surt i, després, a la de baixada           |
| `ALERT`        | Alertes vigents de l'operador a la línia o a les parades on es puja o es baixa                                       |
| `INCIDENT`     | Incidències actives de l'app a la línia o a les parades del trajecte, sense les descartades ni les del mateix usuari |

El viatge es busca a OTP per la línia, la parada de pujada i l'hora de sortida. Si OTP no respon, es conserva el que havia dit l'última vegada. Com l'històric de retards, compta que l'API és una sola instància.

Quan troba alguna cosa nova, envia una notificació push amb l'afectació més greu i quantes més n'hi ha. El camp `data` porta `type: "ACTIVE_ROUTE_AFFECTED"` i `activeRouteId`. No es notifica el que ja passava en iniciar la ruta, perquè l'app ho mostra en aquell moment, i un retard es torna a notificar si arriba als 15 o als 30 minuts.

### Recomanacions

El mòdul `src/modules/recommendations/` proposa a cada usuari els trajectes que repeteix (US #30):

- `POST /me/trip-history` (mòdul `src/modules/trip-history/`) desa un trajecte que l'usuari ha cercat (`SEARCHED`) o iniciat (`STARTED`). `GET /routes` no desa res: és l'app qui diu quins trajectes compten. S'esborren al cap de 8 setmanes i quan l'usuari es dona de baixa.
- `GET /users/me/recommendations` retorna els que toca fer ara, amb la sortida que cal agafar (`suggestion`, o null si no n'hi ha cap).

Un trajecte és un hàbit si té el mateix origen i destí (a 250 m com a màxim), el mateix dia de la setmana i la mateixa franja d'una hora. S'ha d'haver fet almenys 3 dies, 2 per cada dia de la setmana, i la meitat de les setmanes des del primer cop. Es recomana des d'una hora abans de sortir, o dues abans d'arribar. Els valors són a `src/modules/recommendations/recommendations.constants.ts`.

Amb `recommendationsEnabled: false` a `PATCH /me/preferences` no es desa cap trajecte nou ni es recomana res.

### Geocodificació

`/geocoding` (`src/modules/geocoding/`) cerca adreces i llocs a partir d'un text (`/search`, i `/autocomplete` mentre l'usuari escriu) i fa la cerca inversa, de coordenades a adreça o lloc (`/reverse`). Cal haver iniciat sessió (`@Auth()`), i hi ha un límit de peticions per usuari (10 per segon i 300 per minut, `429` si se supera).

- Les peticions es reenvien al [geocodificador de l'ICGC](https://eines.icgc.cat/geocodificador/api-docs/), que cobreix Catalunya, no necessita clau i respon en català. No es desa res en memòria cau.
- El proveïdor és darrere de la interfície `GeocodingProvider`: un altre proveïdor (Nominatim, Photon...) seria una classe nova i un valor nou de `GEOCODING_PROVIDER`, sense canviar els endpoints.
- Si l'ICGC no respon, triga més de `GEOCODING_TIMEOUT_MS` o retorna un error, l'API respon `503`.
- Cada resposta porta el text `attribution`, que l'app ha de mostrar sota els resultats.

### Autenticació

El mòdul `src/modules/auth/` fa servir [`@nestjs/authentication`](https://github.com/nestjs/authentication):

- `POST /auth/register` i `POST /auth/login` (amb el `nickname` o l'`email`) retornen un access token (JWT, `JWT_ACCESS_EXPIRES_IN`), un refresh token i l'usuari. `POST /auth/refresh` canvia el refresh token per tokens nous, `POST /auth/logout` el revoca.
- `POST /auth/google` rep l'ID token que l'app obté de Google (`{ "idToken": "..." }`) i retorna el mateix que `/auth/login`. El primer cop crea el compte, sense contrasenya: el `nickname` surt de l'email (amb 4 xifres al final si ja està agafat) i el `preferredName`, del nom de Google. Si l'email ja té un compte, respon 409 i cal entrar amb la contrasenya. No es vinculen sols perquè el registre no verifica l'email: algú podria haver registrat abans l'email d'una altra persona i conservar-hi l'accés.
- La resposta d'un login porta `hasPassword`. És `false` als comptes creats amb Google que encara no tenen contrasenya: l'app en demana una i la desa amb `POST /auth/password` (`@Auth()`, `{ "password": "..." }`), i des d'aleshores també es pot entrar amb `/auth/login`. Si el compte ja en té, respon 409: un access token sol no pot canviar una contrasenya.
- `POST /auth/password/forgot` (`{ "email": "...", "language": "ca" }`) envia un correu amb un enllaç per posar una contrasenya nova, i `POST /auth/password/reset` (`{ "token": "...", "password": "..." }`) la canvia (vegeu [Recuperar la contrasenya](#recuperar-la-contrasenya)).
- Cada refresh token només serveix un cop. Si se'n presenta un de ja usat, es revoquen tots els tokens d'aquell login. Es guarden hashejats a `refresh_tokens` i `refresh_token_families`.
- Les contrasenyes es guarden amb scrypt a `password_seed` i `password_hash`, que són nul·les als comptes que només entren amb Google. Els comptes externs es guarden a `user_identities`, identificats pel proveïdor i el `subject` (l'identificador estable del compte de Google, el `sub` del token), mai per l'email, que pot canviar.
- Les rutes són públiques si no porten `@Auth()`. Amb `@Auth()`, sense un access token vàlid (`Authorization: Bearer <token>`) responen 401. `@Auth({ optional: true })` deixa passar els anònims.
- `@AuthUser()` dona l'usuari de la petició; `@AuthUser('userId')`, només un atribut; `@AuthUser('nickname', 'email')`, un objecte amb només aquests atributs.

```ts
@Get('favourites')
@Auth()
findFavourites(@AuthUser('userId') userId: string) { ... }
```

Cada compte té un rol (`users.role`): `USER` (per defecte) o `ADMIN`. `@AuthRoles(TRole.ADMIN)` és com `@Auth()` però només deixa passar aquest rol: sense token respon 401 i amb el token d'un altre rol, 403. El rol es llegeix de la BD a cada petició, així que treure'l té efecte a l'instant.

El rol no es pot canviar per l'API, ni s'assigna per l'email en registrar-se (el registre no el verifica). Es dona a un compte que ja existeix, des del servidor:

```bash
npm run user:role -- <nickname o email> ADMIN                                # o USER, per treure'l
docker compose exec api npm run user:role -- <nickname o email> ADMIN        # amb Docker
node dist/scripts/set-role.js <nickname o email> ADMIN                       # a producció
```

El compte propi és a `/me` (mòdul `src/modules/users/`):

- `GET /me` el retorna, amb la reputació (vegeu més avall). `PATCH /me` canvia només els camps enviats: `nickname`, `email`, `preferredName`, `bio` (fins a 160 caràcters) i `birthDate` (`YYYY-MM-DD`, de l'1-1-1900 fins avui). Amb `null`, la `bio` i la `birthDate` s'esborren. Un `nickname` o un `email` que ja té un altre compte respon 409. Les velocitats (`walkingSpeed`, `bikingSpeed`) també es retornen, però es canvien amb `PATCH /me/preferences`.
- `GET /me/preferences` i `PATCH /me/preferences` (mòdul `src/modules/preferences/`) són les preferències del compte: idioma, avisos, velocitats i preferències de ruta. Les de ruta es diuen com els paràmetres de `GET /routes` (`routingPreference`, `transitModes` i `wheelchair`), i `useOwnBike` i `useBikeShare` diuen si a `modes` hi va `BIKE` i `BIKE_SHARE`. `GET /routes` és públic i no les llegeix: l'app les envia a cada cerca.
- `GET /users/{userId}` és el perfil públic d'un altre usuari: nom, `nickname`, `bio`, `birthDate` i reputació. Mai l'email ni la configuració.
- `PUT /me/avatar` desa la foto de perfil. El cos és la imatge mateixa, no un formulari, amb `Content-Type` `image/jpeg`, `image/png` o `image/webp` i fins a 1 MiB. L'API en comprova els primers bytes: si no és una imatge d'aquest tipus respon 400, si és un altre tipus 415 i si és massa gran 413. `DELETE /me/avatar` l'esborra. Qualsevol usuari identificat la veu a `GET /users/{userId}/avatar` (404 si no en té). Es guarda a `user_avatars` i no a `users`, perquè carregar un usuari no llegeixi mai la imatge.
- `DELETE /me` el dona de baixa. És un soft delete (`users.deleted_at`): esborra les identitats externes, els device tokens, la foto i l'historial de trajectes, revoca els refresh tokens i deixa lliures el `nickname` i l'`email`.
- `GET /me/export-data` retorna en JSON totes les seves dades personals, amb la foto en base64 i sense contrasenyes ni tokens.

La reputació (`reputation`, a `GET /me` i `PATCH /me`) surt dels vots que han rebut les incidències de l'usuari: 2 punts per cada vot útil i -1 per cada vot no útil, mai per sota de 0. Els vots de les incidències que un administrador ha descartat no compten. Els valors són a `src/modules/users/users.constants.ts`. No es desa enlloc: es calcula a cada petició.

També suma 1 punt per cada report d'arribada validat (US #261, #348), fins a 5 per dia de servei. Un report es valida quan 2 persones han reportat el mateix vehicle a la mateixa parada: s'entén que és el mateix si cada avís arriba com a molt 3 minuts després de l'anterior (`SAME_BUS_WINDOW_MS`). Si algun dels avisos és ambigu, no es valida cap. Que ningú confirmi un report no resta punts. `arrivalReportsValidated` és el total de validats. No té a veure amb `ARRIVAL_REPORTS_MIN_REPORTS`, que diu quan es publica un avís.

Els vots es fan amb `PUT /incidents/{incidentId}/vote` (`{"vote": "USEFUL"}` o `"NOT_USEFUL"`; tornar a votar canvia el vot) i es treuen amb `DELETE` a la mateixa ruta. Totes dues responen el recompte nou (`useful`, `notUseful`, `myVote`), que també és al camp `votes` de cada incidència. No es poden votar ni les incidències pròpies ni les oficials (403).

`GET /users/{userId}` retorna el perfil públic d'un altre usuari (`userId`, `nickname` i `preferredName`, mai l'email).

Tots els mètodes de login acaben a `AuthService.signIn(user, method)`. Per afegir-ne un altre d'extern (p. ex. Apple), cal un valor nou a `AuthMethod` i a `TIdentityProvider`, un servei que verifiqui els seus tokens (com `GoogleIdTokenService`) i una ruta que trobi o creï l'usuari i cridi `signIn()` (com `AuthService.loginWithGoogle()`).

#### Recuperar la contrasenya

1. L'app crida `POST /auth/password/forgot`. Sempre respon 204, tingui compte o no aquell email, i el correu s'envia en segon pla, perquè ni la resposta ni el temps que triga no revelin qui té compte. Si el correu no es pot enviar, només surt un error al log. Hi ha un límit per email d'1 petició per minut i 5 per hora (`429`).
2. El correu porta l'enllaç `APP_URL/reset-password?token=...`. A Android obre l'app; a la resta, la web. Caduca al cap d'1 hora.
3. L'app crida `POST /auth/password/reset`. Si l'enllaç no és vàlid, ha caducat o ja s'ha fet servir, respon 401. Si va bé, tanca la sessió a tots els dispositius i cal entrar amb la contrasenya nova.

El token no es guarda enlloc: va signat (HMAC, amb una clau derivada de `JWT_ACCESS_SECRET`) juntament amb l'email i el hash de la contrasenya actual. Per això, en canviar la contrasenya o l'email, tots els enllaços anteriors deixen de funcionar. També serveix per als comptes que només entren amb Google.

Els correus s'envien amb [Resend](https://resend.com/) (`src/modules/mail/`). El domini d'`EMAIL_FROM` ha d'estar verificat a Resend. A producció, afegeix `RESEND_API_KEY=...` al secret `ENV_FILE` del repositori. Sense la clau, `POST /auth/password/forgot` respon 503.

#### Configurar el login amb Google

L'API comprova cada ID token amb les claus públiques de Google: que el signi Google, que no hagi caducat i que sigui per a un dels client IDs de `GOOGLE_CLIENT_IDS`. No necessita cap client secret. Sense `GOOGLE_CLIENT_IDS`, `POST /auth/google` respon 503.

Cal fer-ho un cop per a tot l'equip, a la [Google Cloud Console](https://console.cloud.google.com/):

1. A la pantalla de consentiment (**Google Auth Platform**), tria el tipus _External_ en mode _Testing_ i afegeix-hi els membres de l'equip (i els professors) com a _test users_. Els scopes `openid`, `email` i `profile` no necessiten cap revisió de Google.
2. Crea aquests clients OAuth:
   - **Web application**: el seu client ID va a `GOOGLE_CLIENT_IDS` i és el `serverClientId` de l'app Flutter, així que és l'`aud` dels tokens tant a Android com a iOS.
   - **Android**: el nom del paquet i el SHA-1 de la clau de debug de cada membre de l'equip (`./gradlew signingReport` dins d'`android/`) i de la clau de release. Sense això, el login falla al mòbil.
   - **iOS** (només si es compila per a iOS): el bundle ID.
3. A producció, afegeix `GOOGLE_CLIENT_IDS=...` al secret `ENV_FILE` del repositori, que és el `.env` que escriu `deploy.yml`.

A l'app Flutter (`google_sign_in` 7.x):

```dart
await GoogleSignIn.instance.initialize(serverClientId: '<WEB_CLIENT_ID>');
final account = await GoogleSignIn.instance.authenticate();
final idToken = account.authentication.idToken; // POST /auth/google { idToken }
```

En fer logout, l'app ha de cridar `POST /auth/logout` i `GoogleSignIn.instance.signOut()`.

Per provar-ho sense l'app:

1. Afegeix `https://developers.google.com/oauthplayground` com a _Authorized redirect URI_ del client web.
2. A l'[OAuth 2.0 Playground](https://developers.google.com/oauthplayground), obre ⚙ → _Use your own OAuth credentials_ i posa-hi el client ID i el secret del client web. El secret només serveix per al Playground: l'API no el fa servir.
3. Demana els scopes `openid email profile`, intercanvia el codi per tokens i envia l'`id_token` a `POST /auth/google` des de Swagger.

### Xat de les línies

Cada línia té un xat públic (`src/modules/chat/`). L'historial es llegeix per REST i els missatges nous arriben per [socket.io](https://socket.io/), al namespace `/chat` del mateix port que l'API. Qualsevol el pot llegir; per escriure-hi cal haver iniciat sessió. Les parades no tenen xat.

- `GET /chat/messages?routeId=<uuid>` retorna els últims missatges (30, o `limit` fins a 100), del més nou al més antic, i un `nextCursor`. Per carregar els anteriors, s'envia `nextCursor` com a `before`; és `null` quan no n'hi ha més. Els missatges no caduquen.
- `DELETE /chat/messages/:messageId` (`@Auth()`) esborra un missatge propi i respon 204, o 403 si és d'un altre usuari. És un soft delete: el missatge desapareix del xat, però la fila es queda a la BD amb `deleted_at` per a la moderació i l'exportació de dades.
- L'autor d'un missatge només mostra `userId` i `preferredName`, mai el `nickname` ni l'email. És `null` si el compte s'ha esborrat.

Cada event del socket s'envia amb ack, que respon `{ ok: true, ... }` o `{ ok: false, error: { statusCode, errorCode, message } }`:

| Event          | Payload                                  | Ack                     |
| -------------- | ---------------------------------------- | ----------------------- |
| `room:join`    | `{ routeId }`                            | `{ ok: true, room }`    |
| `room:leave`   | `{ routeId }`                            | `{ ok: true }`          |
| `message:send` | `{ routeId, content }` (1–500 caràcters) | `{ ok: true, message }` |

El servidor emet `message:new` amb el missatge a la resta de la sala (qui l'envia el rep a l'ack) i `message:deleted` amb `{ messageId, routeId }` a tota la sala.

| statusCode | errorCode           | Quan                                                                                  |
| ---------- | ------------------- | ------------------------------------------------------------------------------------- |
| 400        | `invalid_payload`   | El payload no és vàlid (`message` és la llista d'errors, com per HTTP)                |
| 401        | (de l'autenticació) | `message:send` sense token o amb un token caducat                                     |
| 403        | `not_in_room`       | `message:send` a un xat on el socket no ha fet `room:join`                            |
| 403        | `account_blocked`   | El compte està bloquejat. L'error porta la `restriction` (motiu i dates)              |
| 404        | `chat_not_found`    | La línia no existeix                                                                  |
| 409        | `duplicate_message` | El mateix text que l'últim missatge de l'usuari en aquest xat, fa menys de 60 s       |
| 429        | `rate_limited`      | Més de 5 missatges en 10 s o de 20 en un minut. `retryAfterMs` diu quan es pot tornar |
| 429        | `too_many_rooms`    | El socket ja és a 5 xats                                                              |

```dart
final socket = io('$apiUrl/chat', OptionBuilder()
    .setTransports(['websocket'])
    .setAuth({'token': accessToken}) // opcional: sense token, només lectura
    .build());
```

- El token es comprova en connectar i a cada `message:send`. Quan caduca (`JWT_ACCESS_EXPIRES_IN`), `message:send` respon 401: l'app ha de fer `POST /auth/refresh`, posar el token nou a `socket.auth`, reconnectar, tornar a fer `room:join` i reenviar el missatge.
- Els límits es compten en memòria, que n'hi ha prou mentre l'API sigui una sola instància. Amb més d'una, els comptadors haurien d'anar a Redis i socket.io hauria de fer servir `@socket.io/redis-adapter`.
- El socket accepta els mateixos orígens que la resta de l'API (`CORS_ORIGINS`).

### Denúncies i comptes bloquejats

El mòdul `src/modules/moderation/` (US #276):

- `POST /reports` (`{ targetType, targetId, reason, comment? }`) denuncia un missatge del xat (`CHAT_MESSAGE`) o una incidència (`INCIDENT`). Respon 404 si el contingut no existeix, 403 si és propi i 409 si ja l'havia denunciat. La denúncia guarda una còpia del text, per si l'autor l'esborra abans que algú la revisi.
- `GET /me/moderation` diu si el compte està bloquejat (`restriction`: motiu, des de quan i fins quan) i la darrera sol·licitud per treure el bloqueig (`blockAppeal`).
- `POST /me/block-appeal` (`{ message }`) demana que el treguin. Només n'hi pot haver una de pendent.

Un compte bloquejat no pot publicar res: ni missatges al xat, ni incidències, ni denúncies, i tampoc no pot votar incidències. La resta de l'API li funciona igual, i pot esborrar el que havia escrit. Aquestes rutes porten `@AuthParticipant()` en lloc de `@Auth()` i responen 403 amb `errorCode: "account_blocked"` i la `restriction`; `message:send` respon el mateix a l'ack. El bloqueig es comprova a cada petició i a cada missatge, també als sockets que ja eren oberts.

### Notificacions push

El mòdul `src/modules/notifications/` les envia amb Firebase Cloud Messaging (FCM):

- `PUT /me/devices/{token}` (`{ platform }`: `ANDROID`, `IOS` o `WEB`) registra el token FCM del dispositiu. L'app l'ha de cridar en iniciar sessió i cada cop que Firebase el canviï. Un dispositiu és de l'últim compte que l'ha registrat.
- `DELETE /me/devices/{token}` l'esborra. L'app l'ha de cridar abans de tancar la sessió.

Els tokens de les apps desinstal·lades s'esborren sols quan Firebase ho diu. Per enviar-ne des d'un altre mòdul, importa `NotificationsModule` i crida `PushService.send()`, que tradueix el text a l'idioma de cada usuari.

Quan es denuncia un contingut, s'avisa l'autor i tots els administradors, en segon pla: si falla, la denúncia es desa igual. Només avisa la primera denúncia pendent de cada contingut, i l'avís no diu ni qui l'ha denunciat ni què hi deia. El camp `data` porta `type` (`CONTENT_REPORTED` per a l'autor i `REPORT_TO_REVIEW` per als administradors), `targetType`, `targetId` i `routeId`, la línia del xat o de la incidència. Si el contingut no té línia, `routeId` no hi és.

Per activar-les, a la [consola de Firebase](https://console.firebase.google.com/), al mateix projecte que l'app: **Configuració del projecte → Comptes de servei → Genera una clau privada nova**. Passa el fitxer a base64 i posa'l a `FIREBASE_SERVICE_ACCOUNT_BASE64`:

```bash
node -p "fs.readFileSync('key.json').toString('base64')"
```

La clau dona accés al projecte de Firebase: no la pugis mai a git i esborra el fitxer quan l'hagis copiat.

### Rutes desades

El mòdul `src/modules/favourite-routes/` desa les rutes de cada usuari, amb els dies i l'hora en què les fa.

- `POST /me/favourite-routes` en desa una amb els trams d'una ruta de `GET /routes`: el mitjà (`mode`), les hores i, de cada extrem, el punt i el `stopId` o el `stationId`. Un tram de transport públic guarda la línia (`routeId`) i les dues parades, com una parada desada, no el viatge d'aquell dia.
- `GET /me/favourite-routes` les retorna per nom; `PATCH` i `DELETE /me/favourite-routes/{id}` en canvien els camps enviats o l'esborren.

### Trajectes programats

El mòdul `src/modules/scheduled-trips/` (US #269) desa el calendari de trajectes de cada usuari. Cadascú només veu i canvia els seus: amb els dels altres respon 404.

- `GET /me/scheduled-trips` els retorna per data d'inici i hora.
- `POST /me/scheduled-trips` en crea un. `recurrence` és `ONCE` (només el dia `startDate`) o `WEEKLY` (cada setmana els `weekdays`, a partir de `startDate`; en cal almenys un).
- `PATCH /me/scheduled-trips/{id}` canvia només els camps enviats. Amb `null`, s'esborren `alertMinutesBefore`, `durationMinutes` i `favouriteRouteId`.
- `DELETE /me/scheduled-trips/{id}` l'esborra.

L'API desa la regla, no els dies: els calcula l'app, que també programa els avisos. Les dates i hores són locals (Europe/Madrid). Si s'esborra la ruta desada d'on ve un trajecte, el trajecte es manté amb `favouriteRouteId` a `null`.

#### Google Calendar

El mòdul `src/modules/google-calendar/` copia els trajectes amb `syncToGoogle: true` al calendari principal del compte de Google de l'usuari. Només en aquest sentit: el que es canvia a Google no arriba a MobiliCat.

- `GET /me/google-calendar` diu si el servidor ho té configurat (`available`), si l'usuari hi està connectat (`connected`) i amb quin compte (`account`).
- `PUT /me/google-calendar` el connecta amb `{ code, platform }`: el codi d'autorització que Google dona a l'app i on s'ha demanat (`ANDROID`, `IOS` o `WEB`). També copia els trajectes que ja esperaven.
- `DELETE /me/google-calendar` el desconnecta: esborra el permís, aquí i a Google, i posa `syncToGoogle` a `false` a tots els trajectes. Els esdeveniments que ja són a Google s'hi queden.

Cada trajecte és un sol esdeveniment, que es repeteix si és `WEEKLY`, i es crea, s'edita i s'esborra amb el trajecte. Sense `durationMinutes` dura 30 minuts. Si Google falla, el trajecte es desa igualment i queda amb `googleEventId` a `null`; es torna a provar quan s'edita el trajecte o es torna a connectar el compte. Si l'usuari ens treu el permís des de Google, `connected` torna a ser `false`.

Per activar-ho:

1. Al projecte de [Google Cloud](https://console.cloud.google.com/), activa la **Google Calendar API** i afegeix l'scope `https://www.googleapis.com/auth/calendar.events` a la pantalla de consentiment. Mentre l'app estigui en mode _Testing_, només hi poden entrar els _test users_ i el permís caduca al cap de 7 dies.
2. Posa a `GOOGLE_CLIENT_SECRET` el secret del client **Web**, que ha de ser el primer de `GOOGLE_CLIENT_IDS`.
3. Genera `GOOGLE_TOKENS_KEY` amb `openssl rand -hex 32`. Xifra els permisos a la base de dades: si canvia, tothom s'ha de tornar a connectar.

### Panell d'administració

El mòdul `src/modules/admin/` (US #283) és l'API del panell web de l'app (`/admin`). Totes les rutes porten `@AuthRoles(TRole.ADMIN)`: vegeu [Autenticació](#autenticació) per donar el rol a un compte. Les llistes es paginen amb `page` i `limit` (20 per defecte, fins a 100) i retornen `{ items, total }`.

| Ruta                                               | Què fa                                                                                                    |
| -------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `GET /admin/summary`                               | Quantes denúncies i sol·licituds hi ha pendents, comptes bloquejats i incidències actives                 |
| `GET /admin/reports?status=`                       | Continguts denunciats (`PENDING` per defecte). Cada contingut surt un cop, amb totes les seves denúncies  |
| `POST /admin/reports/resolve`                      | Decideix totes les denúncies pendents d'un contingut: `REMOVE` l'esborra i `KEEP` el deixa                |
| `GET /admin/users?search=&blocked=`                | Comptes, amb el bloqueig vigent i quants continguts se'ls han esborrat                                    |
| `POST /admin/users/:userId/block`                  | Bloqueja un compte, amb `reason` i `blockedUntil` opcionals. 403 si és administrador, 409 si ja ho estava |
| `DELETE /admin/users/:userId/block`                | El desbloqueja i accepta la sol·licitud pendent, si en té                                                 |
| `GET /admin/appeals?status=`                       | Sol·licituds per treure un bloqueig (`PENDING` per defecte, les més antigues primer)                      |
| `POST /admin/appeals/:id/resolve`                  | Les respon (`{ accept, resolution? }`). Acceptar-la desbloqueja el compte                                 |
| `GET /admin/incidents?status=&validation=&search=` | Incidències (`ACTIVE` per defecte) amb qui les ha informat                                                |
| `POST /admin/incidents/:id/close`                  | Acaba ara una incidència activa; queda a l'historial                                                      |
| `POST /admin/incidents/:id/validation`             | Confirma (`CONFIRMED`) o descarta (`DISMISSED`) la d'un usuari i decideix les seves denúncies             |
| `DELETE /admin/incidents/:id`                      | L'esborra del tot i tanca les seves denúncies                                                             |

Quan s'esborra un missatge del xat, desapareix també de les pantalles que el tenen obert (`message:deleted`).

## Scripts disponibles

| Script                       | Què fa                                                                           |
| ---------------------------- | -------------------------------------------------------------------------------- |
| `npm run start`              | Arrenca l'API (sense recàrrega)                                                  |
| `npm run start:dev`          | Arrenca l'API amb recàrrega automàtica                                           |
| `npm run start:debug`        | Com `start:dev`, amb el depurador activat                                        |
| `npm run start:prod`         | Arrenca la versió compilada (`dist/main.js`)                                     |
| `npm run build`              | Compila TypeScript a `dist/`                                                     |
| `npm run lint`               | Passa el linter (oxlint) i corregeix el que pot                                  |
| `npm run lint:check`         | Passa el linter sense corregir res; falla amb qualsevol avís (per a la CI)       |
| `npm run format`             | Formata tots els fitxers amb Prettier                                            |
| `npm run format:check`       | Comprova el format sense modificar res (per a la CI)                             |
| `npm run typecheck`          | Comprova els tipus de TypeScript (`tsc --noEmit`)                                |
| `npm test`                   | Executa els tests unitaris                                                       |
| `npm run test:watch`         | Tests unitaris en mode watch                                                     |
| `npm run test:cov`           | Tests unitaris amb informe de cobertura (`coverage/`)                            |
| `npm run test:debug`         | Tests unitaris amb el depurador activat                                          |
| `npm run test:e2e`           | Tests end-to-end contra la BD real                                               |
| `npm run user:role`          | Canvia el rol d'un compte (`-- <nickname o email> ADMIN`); cal haver compilat    |
| `npm run typeorm`            | CLI de TypeORM amb el `data-source` del projecte                                 |
| `npm run migration:generate` | Genera una migració a partir dels canvis a les entitats                          |
| `npm run migration:create`   | Crea una migració buida                                                          |
| `npm run migration:run`      | Executa les migracions pendents                                                  |
| `npm run migration:revert`   | Desfà l'última migració executada                                                |
| `npm run migration:show`     | Llista les migracions i si s'han executat (`[X]`) o no (`[ ]`)                   |
| `npm run deploy`             | `nest deploy` (generat per Nest per a Mau, la seva plataforma; no el fem servir) |

En cada commit, el hook de pre-commit (Husky + lint-staged) passa oxlint i Prettier pels fitxers que hi ha a l'stage. Si troba errors que no pot corregir, el commit es cancel·la.

## Migracions

L'esquema de la BD es gestiona **només amb migracions**: `synchronize` està desactivat sempre. Les migracions són a `src/database/migrations/`. La primera (`EnablePostgis`) activa l'extensió PostGIS.

Totes aquestes comandes necessiten la BD aixecada. Des de l'ordinador fan servir el `.env` (`DATABASE_HOST=localhost`). Dins de Docker, posa-hi davant `docker compose exec api`.

```bash
# Genera una migració comparant les entitats (*.entity.ts) amb l'esquema actual de la BD
npm run migration:generate -- src/database/migrations/AddStops

# Crea una migració buida per escriure-la a mà
npm run migration:create -- src/database/migrations/AddStopsIndex

# Executa les migracions pendents
npm run migration:run

# Desfà l'última migració executada (repeteix-ho per desfer-ne més)
npm run migration:revert

# Mostra l'estat de les migracions
npm run migration:show
```

- El nom del fitxer (p. ex. `AddStops`) ha d'estar en PascalCase i descriure el canvi. TypeORM hi afegeix un timestamp davant.
- Revisa sempre la migració generada abans de pujar-la, i no modifiquis una migració que ja s'ha fusionat a `development`: crea'n una de nova.
- Amb `DATABASE_RUN_MIGRATIONS=true` (per defecte), l'API executa les migracions pendents en arrencar, també a producció.
- Revertir la primera migració (`EnablePostgis`) falla a la BD del compose, i és normal. La imatge `postgis/postgis` hi instal·la també `postgis_topology` i `postgis_tiger_geocoder`, que depenen de `postgis`. PostgreSQL cancel·la l'operació sense tocar res. Si vols tornar a començar de zero, fes `docker compose down -v`.

## Tests

```bash
npm test                   # tests unitaris (*.spec.ts, al costat del codi)
npm run test:cov           # amb informe de cobertura
```

Els tests **end-to-end** (`test/*.e2e-spec.ts`) aixequen l'aplicació sencera contra una BD PostGIS real:

```bash
docker compose up -d db    # cal la BD en marxa
npm run test:e2e
```

La connexió es llegeix de les variables d'entorn `DATABASE_*`, amb el `.env` com a valor per defecte. Per apuntar-los a una altra BD (per exemple, un servei de la CI), defineix les variables abans d'executar-los:

```bash
DATABASE_HOST=127.0.0.1 DATABASE_PORT=5433 npm run test:e2e
```

## Estructura del projecte

```text
src/
├── main.ts                  # punt d'entrada: arrenca l'API
├── app.module.ts            # mòdul arrel
├── config/                  # validació de les variables d'entorn (Joi)
├── database/                # connexió TypeORM, data-source.ts (CLI) i migrations/
├── common/                  # codi compartit (configuració global de l'app: CORS, validació, Swagger...)
└── modules/
    ├── admin/               # API del panell d'administració (/admin)
    ├── chat/                # xat de les línies (GET i DELETE /chat/messages, socket.io a /chat)
    ├── health/              # GET /health (PostgreSQL + PostGIS)
    ├── moderation/          # denúncies i comptes bloquejats
    ├── otp/                 # client HTTP d'OpenTripPlanner (GraphQL)
    ├── providers/           # GET /providers (agències)
    ├── recommendations/     # trajectes habituals recomanats (/users/me/recommendations)
    ├── scheduled-trips/     # calendari de trajectes programats (/me/scheduled-trips)
    ├── stops/               # GET /stops (parades, amb filtre per proximitat)
    ├── sync/                # tasques programades que copien dades d'OTP a la BD
    ├── tram-realtime/       # reenvia el GTFS-RT de TRAM a OTP (/gtfs-rt/tram/...)
    └── trip-history/        # trajectes cercats i iniciats (POST /me/trip-history)
test/                        # tests end-to-end
Dockerfile                   # imatges development, build i production
compose.yml                  # entorn de desenvolupament
compose.prod.yml             # desplegament a la VM
```

Cada funcionalitat nova va al seu propi mòdul dins de `src/modules/`. Les entitats s'han d'anomenar `*.entity.ts` perquè TypeORM les trobi.

## Desplegament

A la VM es fa servir `compose.prod.yml`, amb la imatge `production` (només dependències de producció i `dist/`, executada amb l'usuari `node`). L'API escolta al port `8080` sense publicar-lo: s'hi arriba pel túnel de Cloudflare a través de la xarxa Docker externa `mobilicat`.

```bash
docker network create mobilicat                   # només el primer cop
cp .env.example .env                              # i posa-hi valors de producció
docker compose -f compose.prod.yml up -d --build
```

Al `.env` de producció, posa com a mínim `NODE_ENV=production`, una contrasenya forta a `DATABASE_PASSWORD`, els orígens reals a `CORS_ORIGINS` i `SWAGGER_ENABLED=false` si no vols exposar la documentació.

## Estratègia de branques

```text
feature/*  ──PR──▶  development  ──PR──▶  main
```

- **`main`**: el codi desplegat. Només rep canvis per PR des de `development`.
- **`development`**: la branca d'integració. Totes les funcionalitats s'hi fusionen abans de passar a `main`.
- **`feature/*`**: una branca per a cada història de Taiga, creada a partir de `development`. Per exemple, `feature/TG-12-health-check`.

Normes:

1. No es fa mai push directe a `development` ni a `main`: tots els canvis hi entren amb una **Pull Request**.
2. Cada PR ha de referenciar la història de Taiga amb **`TG-XX`** (al títol i al nom de la branca), per exemple: `TG-12: Endpoint de health`.
3. Abans d'obrir la PR, comprova que passa tot:

   ```bash
   npm run lint:check && npm run format:check && npm run typecheck && npm test
   ```

4. Manté la branca al dia amb `development` i resol els conflictes abans de fusionar.
