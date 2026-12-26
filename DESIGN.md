# Design System: Seattle Housing Permits Information

## Visual Identity (Civic Broadsheet Version A)

Seattle Housing Permits Information uses a warm archival civic broadsheet aesthetic paired with an orthographic 3D isometric architectural map of Seattle. Every surface balances editorial readability with tactile cartographic precision.

## Color Tokens

- **Archival Paper Ground (`--paper` / `--atlas-paper`):** `#faf7f2`
- **Elevated Surface (`--paper-elevated` / `--atlas-elevated`):** `#fffdf9`
- **Tinted Panel Surface (`--paper-tint` / `--atlas-tint`):** `#f2ece1`
- **Primary Ink (`--ink` / `--atlas-ink`):** `#171614`
- **Secondary Ink (`--ink-secondary` / `--atlas-ink-2`):** `#38352f`
- **Muted Ink (`--ink-muted` / `--atlas-muted`):** `#565149`
- **Hairline Rule (`--rule` / `--atlas-rule`):** `#d5cdc0`
- **Puget Sound Water (`--atlas-water`):** `#558899`
- **Douglas Fir Pine (`--pine` / `--atlas-pine`):** `#1b4d3e` (Issued / under construction, primary active navigation)
- **Puget Marine (`--marine` / `--atlas-marine`):** `#234e70` (Ready / occupy, Link 2 Line, reference norms)
- **Cedar Ochre (`--ochre` / `--atlas-ochre`):** `#96520e` / `#c46c19` (In review / corrections required)
- **Editorial Vermilion (`--vermilion` / `--atlas-vermilion`):** `#b23225` (High untapped zoning capacity, negative deltas, active selection ring)
- **Pacific Northwest Park Sage:** `#c5d4bd` (Major Seattle parks and UW campus)

## Typography

- **Editorial Display & Headings (`--font-serif`):** `Newsreader` (500, 600, 700), roman bold for primary headlines, italic reserved for cartographic water labels (`Puget Sound`, `Lake Washington`).
- **Interface & Body (`--font-sans`):** `Public Sans` (400, 500, 600, 700), body measure kept concise inside panels, all functional UI text kept at `>= 11.5px` (`0.72rem`).
- **Data, Metrics, & Codes (`--font-mono`):** `IBM Plex Mono` (400, 500, 600) with `font-variant-numeric: tabular-nums` across all permit counts, timelines, percentages, and chart labels.

## Elevation & Panel Architecture

- **Floating Vellum Panels (Homepage `/`):** Warm translucent paper (`rgba(250, 247, 242, 0.96)`), crisp `1px solid rgba(23, 22, 20, 0.24)` architectural borders, `4px` radius, and soft layered elevation shadows (`0 14px 36px rgba(20, 26, 28, 0.16), 0 2px 6px rgba(20, 26, 28, 0.08)`). No neobrutalist hard-offset block shadows and no eyebrow kickers above headings.
- **Ruled Civic Ledgers:** Headline figures sit inside hairline-ruled 2x2 grids rather than floating nested cards.
- **Responsive Breakpoints:**
  - Desktop (`> 920px`): Full-viewport `100dvh` 3D map framed by dockable `312px` Left and `368px` Right panels with a dynamically centered bottom neighborhood jump bar.
  - Mobile (`<= 920px`): Both side panels start collapsed behind a clean 2-button bottom dock (`Map Controls` / `City Data`) so the 3D Seattle map leads immediately on arrival, with the neighborhood bar tucked at the top of the canvas.

## Performance & Interaction Principles

- **On-Demand WebGL Rendering:** The Three.js scene renders only on camera interaction, layer toggle, buildout slider change, or explicit train animation opt-in (`0%` idle GPU).
- **Bidirectional Map-Panel Sync:** Selecting any project in the `Pipeline` tab flies the 3D camera directly to that tower, places an ink-vermilion selection ring at its base, and opens its record in `Inspector`.
- **Accessibility & Copy Rules:** Keyboard-accessible chart bars, tabs, and map shortcuts (`1`, `2`, `3`, `R`); WCAG AA contrast; zero em-dashes anywhere in copy or code.
