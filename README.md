# LumaTerra

**A personal travel atlas for discovering the world, marking the places you have visited, and preserving the memories you made along the way.**

LumaTerra is an interactive web application that combines a rotatable globe, geographically defined travel regions, and a personal travel journal. Explore the world at a global scale, zoom into individual countries and regions, and gradually illuminate your own map through travel.

The standalone web edition runs entirely in the browser, with no required account, paid map API, or backend service.

## Features

- **Interactive globe** — Rotate and zoom a terrain-shaded globe with country boundaries, zoom-dependent labels, and animated transitions between the globe and regional maps.
- **Global travel map** — Explore 8,342 selectable travel regions across 236 country and territory maps. Regional divisions follow local administrative or statistical geography where practical.
- **Travel check-ins** — Mark visited regions with an animated pin and persistent map highlighting. Record a full visit date or just the year and month.
- **Personal travel journal** — Create multiple dated entries for each visited region using text, photos, or both. Journal dates are independent of the original check-in date, and entries can be browsed chronologically.
- **Travel statistics** — Track the number of visited places, countries or territories, and continents.
- **Bilingual search and interface** — Search for destinations in English or Simplified Chinese, including supported alternative place names.
- **Geographic detail** — View regional boundaries, major rivers, and lakes. Covered lake and reservoir surfaces are excluded from check-ins.
- **Personalized experience** — Switch between light and dark themes, explore sample travels, and use the application with mouse or touch controls.
- **Local data and export** — Save visits and journal text in browser storage, store compressed photos in IndexedDB, and export personal records as JSON.

## Technical Design

LumaTerra uses a custom Canvas 2D geographic renderer with orthographic projection to produce an interactive three-dimensional globe appearance. Forward and inverse coordinate transforms connect geographic coordinates to screen coordinates, while polygon hit-testing enables direct selection of map regions.

Map data is bundled locally and loaded by country or territory as needed. Travel records use stable region identifiers, with a remapping mechanism that preserves previous check-ins when geographic divisions change.

| Technology | Purpose |
| --- | --- |
| React and TypeScript | Application state, user interface, and typed application logic |
| Canvas 2D API | Globe projection, terrain shading, map rendering, and animations |
| Vite | Local development and static production builds |
| CSS | Responsive layouts, themes, and transitions |
| LocalStorage and IndexedDB | Local travel records, user preferences, and journal photos |
| Node.js test runner | Geographic, data migration, and journal tests |

## Geographic Coverage

Travel regions use different geographic standards to reflect local administrative structures and provide meaningful travel units.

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

## Getting Started

Install Node.js 24 and npm. Clone or download the repository, open the project directory in your editor, and run

```bash
npm ci
npm run dev
```

Open http://localhost:5173/ or the address printed in the terminal.

The default web edition requires no API keys or database configuration.

### Build and test

```bash
npm run typecheck
node --test tests/*.mjs
npm run build
npm run preview
```

The production build is generated in `demo-dist/` and can be deployed to a static hosting service such as GitHub Pages. Publish the build output, rather than the source directory.

## Project Structure

| Path | Responsibility |
| --- | --- |
| `app/page.tsx` | Main interface, search, check-ins, and journal workflow |
| `app/atlas.tsx` | Globe and regional map rendering, gestures, and transitions |
| `app/earth.ts` | Orthographic projection, inverse projection, and terrain shading |
| `app/geo.ts` | Geographic geometry, region selection utilities, and pin animation |
| `app/journal.ts` | Journal entries, chronology, and legacy record migration |
| `app/memories.tsx` | Date selection, photo processing, and local photo storage |
| `app/globals.css` | Responsive interface and visual themes |
| `public/` | Geographic datasets, region boundaries, hydrography, and textures |
| `tests/` | Automated geographic and journal tests |
| `demo.tsx` | Standalone web application entry point |
| `vite.demo.ts` | Standalone build configuration |

The repository also retains an optional hosted integration under `app/api/`, `db/`, and `drizzle/`. Its full build requires the corresponding hosting environment, trusted authentication, and a Cloudflare D1 database binding. These services are not required to run or deploy the standalone web edition.

## Current Status and Roadmap

**Version 0.4.0** provides the interactive map, local check-ins, journal, photo storage, and data export.

Records and photos in the standalone edition are specific to the current browser and site address. Export important memories before clearing browser data. JSON import and cross-device synchronization are not currently available in the standalone edition.

Planned development includes:

- Independent user accounts and cross-device synchronization
- Mobile application support
- Optional location-based check-ins
- Selective sharing of travel maps and journal entries
- Continued refinement of geographic coverage and multilingual place names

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
- Check source terms before redistribution. Some travel regions are aggregates or geographic approximations. See [the v0.4 release notes (Chinese)](UPDATE-CN.md) for the regional mapping rules, migration behavior and accuracy limitations.
