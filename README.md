# Tripiary

**A travel journal you can explore on a globe.**

Spin the globe, choose a country, and drop a pin to light up a region. A place holds one first-visit date and as many journal entries as you like. If all you remember is the month, leave the day blank.

## Try it locally

Use Node.js 24 and npm. Run these commands in the repository root.

```sh
npm ci
npm run dev
```

Open [localhost:5173](http://localhost:5173). Each page load starts a short practice session. Visit Beijing, choose a date, and preview a journal entry, or select **Skip** at any time. Practice entries live only in memory.

Switch to English with the language button. Open the profile icon. In **Settings**, choose **Create a local account** or keep using the guest map. No external map keys, email provider, or hosted database are required.

## Features

- Rotate the globe, zoom with a wheel or pinch gesture, and select a country to open its regional map. Switch between day and night themes.
- Search in English or Simplified Chinese. Supported city aliases lead to the corresponding travel region.
- Track distinct places, countries or territories, and continents. Reopen a highlighted region to write a note. Local mode also supports photos.
- Browse the journal by date or visited place. Each entry has a location and an independent date.
- Export a personal JSON archive with available photos from Settings. Keep this private. The app currently has no import screen.

## Where data lives

| Mode | Storage | Scope |
| --- | --- | --- |
| Practice | React state | Discarded on exit or reload |
| Guest | Page memory for new visits, notes and photos | Until reload, closing the page or signing in |
| Cloud account | Cloudflare D1 | Visits and text entries available after sign-in on the same site |
| Local account | SQLite in `~/.tripiary/journal.sqlite` | Log in from browsers using the same local service |

When you select an unvisited region as a guest, you can sign in and resume at the same destination or continue temporarily. Export before leaving if you want a copy. Changes made as a guest are temporary, including edits to legacy records. Previously saved guest records remain available in their original browser and origin.

In local mode, new usernames accept 1–20 characters including letters, digits and symbols without whitespace. Logins are case insensitive. New passwords accept 6–30 characters. Use a long, unique password. Existing v0.5 credentials still work.

Local accounts support registration, sign-in, display names, password changes, and sign-out. Passwords use salted scrypt hashes. Sessions expire after seven days. Changing a password ends existing sessions. There is no password recovery service yet. Journal content and photos are stored unencrypted on disk. Keep database backups private and stop the server before copying the database.

## Deploy to Cloudflare Workers

The production build serves the map and the account API on one HTTPS origin. GitHub stores source code. A Cloudflare D1 database stores account identifiers, passkey public keys, sessions and journals. No R2 bucket is needed. The cloud editor requires text and disables photo uploads. Local SQLite accounts and their photos stay on the original computer.

1. Use Node 24 and run `npm ci`. To test against disposable local D1 storage, run `npm run preview:cloud` and open the localhost URL. Local Worker state lives in `.wrangler/`.
2. Check the D1 binding in `wrangler.jsonc`. This repository targets `tripiary-db`. For a fork, create your own D1 database and replace the database ID. Never commit tokens or database exports.
3. In Cloudflare Workers & Pages, import the GitHub repository as a Worker named `tripiary`. Select `main`, use the repository root, set `NODE_VERSION=24`, and disable preview builds. Set the build command to `npm run build:cloud` and the deploy command to `npm run deploy:cloud`. The deployment token needs permission to deploy the Worker and apply D1 migrations.
4. Deploy. Each production deployment applies pending SQL migrations before publishing. The first migration creates empty tables. Use the stable workers.dev URL for registration. Subsequent pushes to main trigger deployments.

For a manual deployment from the repository root, run `npx wrangler login`, then `npm run build:cloud && npm run deploy:cloud`. This writes to the remote database and publishes the Worker. For a bundle check only, run `npm run build:cloud && npx wrangler deploy --dry-run`.

Cloud sign-in uses a passkey. Choose a username and save the passkey in a synced password manager. Use the same hostname and passkey on other devices. Changing domains requires planning a sign-in migration. There is currently one passkey per account and no recovery flow. Sessions last seven days. Reload to fetch changes made elsewhere. If a save conflicts, copy your draft before reloading. Each save sends the full journal, capped at 700,000 bytes per request. Export regularly and keep backups private.

## Architecture

| Module | Responsibility |
| --- | --- |
| `src/main.tsx`, `src/App.tsx` | React entry point, session state, search, and check-in flow |
| `src/globe/` | Canvas terrain rendering, orthographic projection and its inverse |
| `src/atlas/` | On-demand regional maps, polygon hit testing, water masks, gestures and pin animation |
| `src/onboarding/` | Isolated practice map and journal walkthrough |
| `src/journal/` | Visit migration, timeline sorting, date selection and image compression |
| `src/account/`, `server/api.mjs` | Local account forms, HTTP client, sessions and SQLite transactions |
| `cloud/worker.mjs`, `migrations/` | Passkey verification, sessions, revision checks and D1 schema |
| `src/styles/`, `public/` | Themes, geographic data and terrain resources |
| `tests/` | Geometry, data compatibility, journal and account tests |

Map captions describe the bundled boundary layer. Some sources predate administrative reforms. Disconnected areas can belong to one unit, including Kuitun in Ili and Tanggula Town in Haixi.

The renderer converts each pointer position back to geographic coordinates. On the regional map it tests lake polygons before land polygons, keeping the Great Lakes out of check-ins. Stable region IDs and a remapping table let older visits survive boundary updates.

## Development

| Command | Purpose |
| --- | --- |
| `npm test` | Run Node tests. Account tests use a disposable in-memory database. |
| `npm run typecheck` | Check TypeScript without emitting files. |
| `npm run build` | Type-check and build the static client into `dist/`. |
| `npm run preview` | Preview the build with the local account service. |

The local account API is restricted to localhost for development. Static hosting such as GitHub Pages supports guest mode only. Do not expose the Vite server to the internet.

## Geographic Coverage

The 8,342 travel regions across 236 maps use different geographic standards to reflect local administrative structures and provide meaningful travel units.

| Country or region | Travel division |
| --- | --- |
| China | Prefecture-level cities and equivalent regions, with selected local exceptions |
| United States | Counties and county equivalents |
| Japan | Prefectures |
| South Korea | Municipal and grouped regional boundaries |
| Australia | Statistical areas based on SA4 and SA3 |
| Canada | Economic regions |
| Brazil | Intermediate geographic regions |
| Germany | NUTS 2 statistical regions |
| South Africa | Districts and metropolitan municipalities |
| Antarctica | Approximate geographic sectors |

Boundaries are simplified for visualization and may reflect different source years. Travel regions do not always correspond exactly to municipal limits. The map is intended for personal travel recording rather than legal or surveying purposes.

## Data and Attribution

City data is a subset of [GeoNames](https://www.geonames.org/) via [geonamescache](https://github.com/yaph/geonamescache), used under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The data is sorted, simplified and rounded, with selected Chinese names. Names and coverage vary by region.

The globe uses generated terrain shading based on the [three-globe elevation texture](https://github.com/vasturiano/three-globe/tree/master/example/img) (earth-topology.png) and the local vector data.

### Map data

- [Natural Earth](https://www.naturalearthdata.com/downloads/10m-cultural-vectors/) 1:10m populated places, countries and admin-1 boundaries. Converted to simplified rings and bilingual travel regions.
- [DataV Atlas](https://datav.aliyun.com/portal/school/atlas/area_selector) areas_v3 provincial boundary files for China, with [AreaCity](https://github.com/xiangyuecn/AreaCity-JsSpider-StatsGov) for matching and romanization.
- [U.S. Census Bureau](https://www2.census.gov/geo/tiger/GENZ2023/shp/cb_2023_us_county_500k.zip) 2023 county boundaries at 1:500,000. Counties and county equivalents, simplified for display. City aliases lead to their assigned county.
- [KOSTAT 2013 municipalities via southkorea-maps](https://github.com/southkorea/southkorea-maps/tree/master/kostat/2013). Districts are grouped into city and rural travel regions.
- [Natural Earth 1:10m physical vectors](https://www.naturalearthdata.com/downloads/10m-physical-vectors/) for selected lakes, reservoirs and river lines. Names and display priorities have been adapted.
- Australian Bureau of Statistics, [ASGS Edition 3 digital boundaries](https://www.abs.gov.au/statistics/standards/australian-statistical-geography-standard-asgs/edition-3-july-2021-june-2026/access-and-downloads/digital-boundary-files), 2021 SA4 and SA3. Selected metropolitan areas grouped and outback areas subdivided along statistical boundaries. [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- Brazilian Institute of Geography and Statistics (IBGE), [intermediate geographic regions](https://servicodados.ibge.gov.br/api/v3/malhas/paises/BR?intrarregiao=regiao-intermediaria&formato=application/vnd.geo+json&qualidade=intermediaria), IBGE administrative names and boundaries.
- [geoBoundaries gbOpen](https://www.geoboundaries.org/) (Runfola et al., 2020), selected ADM2 boundaries, simplified and relabeled. Canada uses [Statistics Canada 2022](https://open.canada.ca/data/en/dataset/ef70dc3b-1069-4037-9bce-61f47e628a1d) under the [Statistics Canada Open Licence](https://www.statcan.gc.ca/en/reference/licence). Germany uses BKG (Federal Agency for Cartography and Geodesy) 2021 NUTS250 under [dl-de/by-2-0](https://www.govdata.de/dl-de/by-2-0). South Africa uses [OCHA ROSEA and the Municipal Demarcation Board, 2020](https://data.humdata.org/dataset/south-africa-admin-level-1-boundaries), [CC BY 3.0 IGO](https://creativecommons.org/licenses/by/3.0/igo/).
- Check source terms before redistribution. Some travel regions are aggregates or geographic approximations.
