# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Primary audience: Seattle residents, urbanists, and housing policy readers who want an immediate, visual understanding of where housing permits are active right now versus where Seattle's zoning allows more housing to exist.

Secondary audiences: developers, architects, journalists, and civic researchers inspecting verified SDCI permit turnaround times, active multifamily pipelines, and live City of Seattle Open Data APIs.

## Product Purpose

Seattle Housing Permits Information (`seattlepermits.org`) makes Seattle's housing construction pipeline and zoning capacity immediately legible. Success means a first-time visitor arrives on an interactive 3D map of Seattle and grasps within seconds where active building permits are concentrated, where the largest untapped transit-oriented housing capacity sits under the 2026 One Seattle Plan and HB 1110, and how permitting volumes and review timelines are trending.

## Positioning

Unlike static PDF zoning reports or raw Socrata data tables, the site pairs a low-compute, on-demand 3D isometric model of Seattle directly with verified live SDCI permit records (`data.seattle.gov`) and adopted 2026 zoning ceilings in one responsive workspace, backed by a full broadsheet data report (`/report`), a live API feed (`/feed`), and machine-readable LLM/JSON endpoints.

## Operating Context

- Zero-build static HTML, CSS, and ES Modules hosted on Vercel (`https://seattlepermits.org/`) with automatic deployments from GitHub (`KenanES/seattle-housing-permits`).
- Direct browser-side CORS queries against City of Seattle SDCI Socrata Open Data endpoints (`76t5-zqzr` Building Permits, `ht3q-kdvx` Land Use Permits, `c87v-5hwh` Trade Permits) with a verified baseline snapshot (`data/seattle-snapshot.js`).
- Low-compute client performance is a standing requirement: the 3D scene uses on-demand WebGL rendering (0% idle GPU) and batched `InstancedMesh` geometry with zero external map-tile servers.

## Capabilities and Constraints

- Landing route (`/`): Full-viewport 3D isometric Seattle permit and density map with dockable Left (map lenses, buildout simulator, guided insights, ranked centers) and Right (Overview metrics & annual chart, Timelines, searchable Pipeline linked to 3D towers, and Permit/Zone Inspector) panels.
- Long-form broadsheet report (`/report`): Complete historical tables, clickable production and turnaround charts, 4-phase active pipeline, and 2D ZIP map.
- Live feed and API bench (`/feed`): Real-time SDCI permit stream, optional Socrata `X-App-Token`, dataset catalog, and methodology.
- Strict copy rule: never use em-dashes (U+2014) or double-hyphen dashes anywhere in prose, UI copy, comments, or metadata.

## Brand Commitments

- Site name: **Seattle Housing Permits Information** (`seattlepermits.org`).
- Confirmed visual identity: Civic Broadsheet Version A (warm archival paper `#faf7f2`, dark charcoal ink `#171614`, Douglas fir pine `#1b4d3e`, Puget marine `#234e70`, cedar ochre `#96520e`, editorial vermilion `#b23225`, paired with `Newsreader`, `Public Sans`, and `IBM Plex Mono`).
- Cartographic inspiration: `isometricseattle.fun` (orthographic isometric architectural readability, stylized Puget Sound teal water, crisp landmarks, and neighborhood navigation).
