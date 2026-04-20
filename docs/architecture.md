# Architecture

System-level overview of the SCDE District Financial Longitudinal Dashboard: how data flows from raw SCDE workbooks to the rendered UI, what the front-end component tree looks like, and how design tokens propagate.

## Component tree

The Vite + React 19 application lives under `dashboard/`. The longitudinal feature is rooted at `/longitudinal`, above the existing `<Layout>` so it can use the full viewport.

```
dashboard/src/App.jsx
├── existing routes (inside <Layout>: /spending, /budget-vs-actual, /subledger, ...)
└── /longitudinal
    └── components/longitudinal/LongitudinalApp.jsx
        ├── DistrictSelector.jsx       (5-pilot dropdown)
        ├── AudienceToggle.jsx         (public | analyst; persisted in localStorage)
        ├── ExportControls.jsx         (PDF / Print / PNG)
        ├── KpiStrip.jsx               (4 cards: revenue, expenditure, net, projected FY25-26)
        ├── LongitudinalChart.jsx      (Recharts ComposedChart; historical + projected + 80% CI band)
        │   └── ProjectionMethodTooltip.jsx
        ├── InsufficientDataState.jsx  (hatch + "No projection" treatment)
        └── LineItemDrilldown.jsx      (top-40 table; Code/Method/MAPE columns analyst-only)
```

Existing dashboard components (`BudgetVsActual.jsx`, `Subledger.jsx`, `TransactionTable.jsx`, etc.) are untouched; the longitudinal feature is additive.

## Data flow

```
Auditing/Statements/*.xlsx   (8 workbooks)
Chart of Accounts.xlsx
        │
        ▼
scripts/extract_longitudinal.py
        │  (openpyxl, data_only=True; excludes **** / *** sentinels)
        ▼
data/processed/districts_longitudinal.json   (7,940 long-format rows)
data/processed/pilot_totals.json             (40 authoritative totals)
data/processed/quality_report.md             (reconciliation + YoY outliers)
        │
        ▼
scripts/run_projections.py
        │  (models/projection.py; linear / CAGR / exp-smoothing + 80% band)
        ▼
data/processed/projections_FY2025-26.json    (1,980 series × 3 horizon years)
        │
        │  (copy to dashboard/public/data/)
        ▼
dashboard/public/data/{longitudinal,projections,pilot_totals}.json
        │
        │  (fetched at runtime, not bundled)
        ▼
dashboard/src/lib/districtData.js  (loadAll, getSeries, listDistricts, ...)
dashboard/src/lib/formatters.js    (formatCurrencyCompact, formatFy, ...)
        │
        ▼
components/longitudinal/*.jsx  (render)
```

Two things to note:

1. **Public-folder delivery, not bundled import.** The ~6MB of processed JSON is served from `dashboard/public/data/`, fetched at runtime. Importing via `import` would bloat the main bundle; fetching mirrors what a real API backend will look like eventually.
2. **Authoritative totals are read, not summed.** `pilot_totals.json` reads the source TOTAL cell (`Revenues!…273`, `Expenditures!…144`) directly; leaf rows are never re-summed for totals. This avoids double-counting subtotal sentinel rows.

## Design-token flow

```
design/tokens.json
        │  (brand, semantic, categorical, projection, type, space, radius, shadow)
        ▼
dashboard/src/styles/tokens.css   (CSS custom properties, hand-kept in sync)
dashboard/src/theme.js            (JS module for Recharts; same values)
        │
        ▼
components/longitudinal/*.jsx  (consume var(--color-brand-primary), theme.colors.border, etc.)
dashboard/src/styles/print.css (consumes tokens for print-only overrides)
```

`design/tokens.json` is the source of truth. `tokens.css` exposes the tokens as CSS custom properties; `theme.js` exposes them as a JS object for Recharts (which needs hex strings, not CSS variables). Any token drift between the two is caught at review time.

See [../design/style-guide.md](../design/style-guide.md) for usage rules and [../design/contrast-audit.md](../design/contrast-audit.md) for WCAG 2.1 AA contrast calculations.

## Routing

- Existing dashboard routes remain under `<Layout>` (sidebar navigation, header): `/` (spending), `/budget-vs-actual`, `/revenue-vs-expenditure`, `/subledger`, `/trends`, `/cost-centers/:id`, etc. See `dashboard/src/App.jsx` for the authoritative list.
- **New `/longitudinal` route** is declared at the top of the router, outside `<Layout>`. This lets the longitudinal view use a full-bleed layout without inheriting sidebar padding/widths. `Layout.jsx` adds a "Longitudinal" link so users still land on it from the sidebar.

## Deployment notes

- **Build:** `npm run build --prefix dashboard` produces a static bundle in `dashboard/dist/`.
- **Serve:** Any static file host (Netlify, GitHub Pages, nginx, an S3 bucket + CloudFront, or `npx serve`) works. The three processed-data files live under `/data/` in the built output because they were in `public/data/` at build time.
- **Config:** No runtime environment variables are required. The app is 100% static; there is no backend server, no authentication, no database.
- **Refresh data without rebuilding UI:** Replace the three JSON files under `dashboard/public/data/` (or the equivalent path on the host) and hard-reload.
