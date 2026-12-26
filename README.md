# Seattle Housing Permits Information

Live civic analytics tracking Seattle housing production, land use Master Use Permits (MUPs), trade permits, construction timelines, and active residential pipelines from the City of Seattle Open Data Portal (`data.seattle.gov`).

**Live 3D Permit Map (Homepage):** https://seattlepermits.org/
**Full Broadsheet Report:** https://seattlepermits.org/report
**Live permit feed & API bench:** https://seattlepermits.org/feed

## What It Tracks

- **Map-First 3D Isometric Permit & Density Atlas (`/`):** Low-compute, on-demand Three.js orthographic isometric model as the centerpiece landing page, framed by dockable Left (map lenses, buildout simulator, guided insights, ranked hubs) and Right (Overview metrics & annual chart, Timelines, searchable Pipeline synced to 3D towers, and Permit/Zone Inspector) panels.

- **Active Housing Construction Pipeline:** Authorized units across `Issued` and `Phase Issued` building permits alongside open pre-issuance review phases and Seattle's largest active multifamily projects.
- **Permit Review & Construction Timelines (2016 to 2026):** Mean, median, 75th, and 90th percentile durations calculated across 72,319 issued building permits and 6,445 land use permits, broken down across Single Family Standalone + Townhomes, Multifamily / Apartment buildings, and Business buildings.
- **Historical Averages (2014 to 2026):** Annual housing units added vs removed, permit counts, and estimated project valuations compared against the 10-year historical average.
- **Interactive Seattle Map & ZIP Breakdown:** Spatial distribution of active housing sites across Seattle neighborhoods with on-demand live SDCI record inspection.
- **Live Socrata Open Data Sync:** Browser-side CORS queries against City of Seattle SODA endpoints (`76t5-zqzr`, `ht3q-kdvx`, `c87v-5hwh`).

## Machine-Readable & LLM Endpoints

- Concise LLM index: https://seattlepermits.org/llms.txt
- Full Markdown data reference: https://seattlepermits.org/llms-full.txt
- Structured JSON summary: https://seattlepermits.org/data/seattle-permits-summary.json
- XML Sitemap: https://seattlepermits.org/sitemap.xml

## Local Development

No build step required (pure HTML, CSS, and ES Modules):

```bash
python3 -m http.server 8765
```

Then open http://127.0.0.1:8765/.

## Data Source

City of Seattle Department of Construction and Inspections (SDCI) via [data.seattle.gov](https://data.seattle.gov):
- Building Permits (`76t5-zqzr`)
- Land Use Permits (`ht3q-kdvx`)
- Trade Permits (`c87v-5hwh`)
