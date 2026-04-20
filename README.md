# SCDE District Financial Longitudinal Dashboard

A prototype dashboard that turns the most recent three years of South Carolina Department of Education (SCDE) district-level Revenue and Expenditure statements into a longitudinal, projected view of district finances. Five pilot districts are wired end-to-end today; the architecture scales to all 111 statewide. (FY2021-22 data is retained in the repo but excluded from the active dataset — see `docs/discovery/requirements.md`.)

## Features

- **Pilot district coverage** — Greenville 01, Charleston 01, Richland 01, Abbeville 60, and SC Public Charter School District across FY2022-23 through FY2024-25.
- **Longitudinal view** — Revenue and expenditure history aligned on one timeline, with the most recent year clearly distinguished from prior actuals.
- **3-year projection** — FY2025-26, FY2026-27, FY2027-28 with 80% confidence bands. Projection method (linear / CAGR / exp-smoothing) is auto-selected per series via leave-last-out MAPE; band widens with horizon year; partial-FY series get a 25% band pad.
- **Tiered views** — Public view (plain-language labels, jargon in tooltips) and an analyst toggle that exposes raw object/function codes, per-series method, and backtest MAPE.
- **Exports** — Client-side PDF snapshot, print-optimized stylesheet, and PNG/SVG chart download. No CSV.
- **Known-data affordances** — Partial-FY badge, insufficient-data gap treatment, per-series method labels.

![Longitudinal desktop screenshot](docs/screenshots/longitudinal-desktop.svg)

## Quickstart

```bash
git clone <this-repo>
cd Finance
npm install --prefix dashboard
npm run dev --prefix dashboard
# open http://localhost:5173/longitudinal
```

The dev server serves the prebuilt longitudinal data from `dashboard/public/data/`, so the dashboard works without re-running the Python pipeline.

## Data pipeline (one-liner)

```bash
python scripts/extract_longitudinal.py && python scripts/run_projections.py
```

The first script extracts the 8 SCDE workbooks under `Auditing/Statements/` into `data/processed/districts_longitudinal.json` plus reconciliation artifacts. The second fits and projects every (district, statement_type, code) series and writes `data/processed/projections_FY2025-26.json`. Copy the two outputs to `dashboard/public/data/` to refresh the UI.

## Documentation

- [User guide](docs/user-guide.md) — how to use the dashboard (public + analyst audiences).
- [Architecture](docs/architecture.md) — component tree, data flow, design-token flow.
- [Data pipeline](docs/data-pipeline.md) — inputs, commands, schema, reconciliation, known issues.
- [Modeling](docs/modeling.md) — candidates, auto-selection rule, 80% bands, partial-FY rule, backtest protocol.
- [Contributing](docs/contributing.md) — dev onboarding, layout, commands, branching.
- [Glossary](docs/discovery/glossary.md) — SCDE and project terminology.

## Disclaimer

This is a **prototype**. It operates on **district-level aggregates only** — no student, staff, or school-level records are ingested or displayed, and there is no PII in any of the processed artifacts. Projections are point estimates with an 80% band; they are not budget guidance and should not be treated as an official SCDE forecast.
