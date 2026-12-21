<p align="center">
  <a href="https://tripiary.yadiqi2.workers.dev"><img src="public/favicon.svg" width="84" alt="Tripiary globe logo"></a>
</p>

<h1 align="center">Tripiary</h1>

<p align="center"><strong>A travel journal you can explore on a globe.</strong></p>

<p align="center"><a href="https://tripiary.yadiqi2.workers.dev"><strong>Explore Tripiary — Live Demo</strong></a></p>

Tripiary is an interactive travel atlas and personal journal that lets you explore the world, map your travels, and preserve memories by place and date.

**236 country and territory maps · 8,342 travel regions · English and Simplified Chinese**

## Features

- Interactive globe with regional maps, zoom, and day/night themes.
- Travel check-ins, first-visit dates, and personalized travel statistics.
- Multiple journal entries per region, organized by date or location.
- Bilingual geographic search and city aliases.
- Cloud accounts with passkey authentication and persistent travel records.
- Personal data export in JSON format.

Photo uploads are available in local mode; cloud photo storage is not yet enabled.

## Technology Stack

| Layer | Technology |
| --- | --- |
| Frontend | React, TypeScript, Vite |
| Geographic rendering | Canvas 2D, orthographic projection, vector geometry |
| Cloud backend | Cloudflare Workers, D1, WebAuthn |
| Local backend | Node.js, SQLite |
| Deployment | GitHub, Cloudflare Workers |

## Local Development

Requires Node.js 24 and npm.

```bash
npm ci
npm run dev
```

Open [localhost:5173](http://localhost:5173). Local accounts use SQLite; the public site uses D1. Guest sessions are temporary. Local and cloud accounts are separate.

```bash
npm test
npm run typecheck
npm run build
```

Production deployments are triggered by pushes to `main`. For a fork, configure your own D1 database and Cloudflare deployment settings before deploying.

## Project Structure

| Directory | Purpose |
| --- | --- |
| `src/globe/` | Globe rendering and geographic projection |
| `src/atlas/` | Regional maps and check-in interactions |
| `src/journal/` | Travel records and journal management |
| `src/account/` | Authentication and account settings |
| `src/onboarding/` | Interactive walkthrough |
| `server/` | Local account API |
| `cloud/`, `migrations/` | Cloud API and database schema |
| `public/` | Geographic data and visual assets |
| `tests/` | Automated tests |

## Geographic Coverage

Travel regions reflect local geographic and administrative standards, including US counties, Japanese prefectures, Chinese prefecture-level divisions, Australian statistical areas, and German NUTS 2 regions. Boundaries are simplified for visualization and may reflect different source years. Tripiary is intended for personal travel recording, not legal or surveying purposes.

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

## Changelog

### v0.5 — Public deployment and refinements

- Refined interface copy and changed onboarding to appear only for first-time, signed-out visitors in the same browser.
- Connected Cloudflare Workers and D1, introduced cloud passkey authentication, and enabled automatic deployment from GitHub.
- Refined guest check-in behavior, account validation, profile indicators, and geographic division labels.
- Reorganized the application, introduced local SQLite accounts, and replaced the demo with an isolated interactive walkthrough.

### v0.4 — Initial GitHub release

- Published the initial repository with interactive globe and regional maps, 236 country and territory maps, and 8,342 travel regions.
- Included travel check-ins, journals, bilingual search, day/night themes, and local photo support.

[Full commit history](https://github.com/ZeleniaQ/Tripiary/commits/main/)
