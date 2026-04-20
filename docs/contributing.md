# Contributing

How to get a local dev environment running, run the pipeline end-to-end, and contribute changes back.

## Repo layout

```
Finance/
├── README.md                            Project overview
├── LICENSE                              MIT
├── AGENT_TREE_TEMPLATE.md               Phase plan for the build (orchestration history)
├── AGENT_REPORT.md                      Per-phase execution log
├── VERIFICATION.md                      Per-phase verifier record
│
├── Auditing/                            Raw SCDE workbooks (input)
│   └── Statements/                        8 xlsx files: 4 FYs × {Revenue, Expenditure} (FY21-22 retained on disk, excluded from active dataset)
├── Chart of Accounts.xlsx               Authoritative accounting code catalog
├── SC_Accounting_Codes_FY2526.xlsx      FY25-26 accounting codes
├── SCDE Brand Guidelines (1).pdf        Brand reference for design tokens
│
├── scripts/                             Data-pipeline entry points
│   ├── extract_longitudinal.py            xlsx → long-format JSON
│   ├── run_projections.py                 long-format → projections JSON
│   └── backtest.py                        held-out backtest → markdown report
├── models/
│   └── projection.py                    Pure-NumPy candidates + auto-selection
├── data/processed/                      Processed artifacts (checked in)
│   ├── schema.json                        JSON Schema (draft-07) for the long format
│   ├── districts_longitudinal.json        7,940 rows
│   ├── pilot_totals.json                  40 authoritative totals
│   ├── projections_FY2025-26.json         1,980 series × 3 horizon years
│   └── quality_report.md                  Reconciliation + YoY outliers
│
├── design/                              Design system (source of truth)
│   ├── tokens.json                        Brand/semantic/categorical/projection tokens
│   ├── style-guide.md                     Palette, typography, data-viz rules
│   ├── contrast-audit.md                  WCAG 2.1 AA contrast calculations
│   └── mockups/                           ASCII wireframes (01-landing … 05-audience-toggle)
│
├── dashboard/                           Vite + React 19 + Recharts UI
│   ├── index.html
│   ├── package.json
│   ├── vite.config.js
│   ├── public/
│   │   └── data/                          longitudinal.json, projections.json, pilot_totals.json
│   └── src/
│       ├── main.jsx, App.jsx
│       ├── styles/                        tokens.css, print.css
│       ├── lib/                           districtData.js, formatters.js
│       ├── components/                    existing dashboard views
│       │   └── longitudinal/              LongitudinalApp, chart, selectors, drilldown, exports
│       └── data/                          precomputed JSON for the existing dashboard
│
└── docs/
    ├── user-guide.md
    ├── architecture.md
    ├── data-pipeline.md
    ├── modeling.md
    ├── contributing.md
    ├── discovery/                       Phase 1 outputs (requirements, glossary, data-inventory)
    ├── modeling/                        Phase 3 outputs (backtest_report.md)
    └── screenshots/                     longitudinal-desktop.svg, longitudinal-drilldown.svg
```

## Prerequisites

- **Node 18+** (the dashboard is ESM-native and uses Vite 8 / React 19).
- **Python 3.10+** (type hints and pattern-matching are used in `scripts/`).
- Python packages: `pip install openpyxl jsonschema` (the pipeline deliberately avoids pandas; all data manipulation is stdlib + `openpyxl`). `numpy` is required for the projection module.

## End-to-end pipeline

From the repo root:

```bash
# install UI deps (one-time)
npm install --prefix dashboard

# data pipeline (rerun whenever Auditing/Statements/ changes)
python scripts/extract_longitudinal.py
python scripts/run_projections.py
python scripts/backtest.py          # optional; regenerates docs/modeling/backtest_report.md

# refresh UI data (copy the regenerated files)
cp data/processed/districts_longitudinal.json dashboard/public/data/longitudinal.json
cp data/processed/projections_FY2025-26.json   dashboard/public/data/projections.json
cp data/processed/pilot_totals.json            dashboard/public/data/pilot_totals.json

# run the UI
npm run dev --prefix dashboard
# open http://localhost:5173/longitudinal
```

## Lint and build

```bash
npm run lint  --prefix dashboard    # ESLint (flat config in eslint.config.js)
npm run build --prefix dashboard    # production build → dashboard/dist/
```

There is no separate Python lint/test harness today; changes to `scripts/` and `models/` should at minimum regenerate `data/processed/*.json` cleanly and not break the reconciliation in `quality_report.md`.

## Branching model

- **Trunk-based on `main`.**
- Small, single-commit changes can go directly to `main` (with local tests).
- Multi-commit work gets a **feature branch** named `feature/<short-name>` or `fix/<short-name>`; merge back via a PR once the reconciliation artifacts still pass.

## Commit message conventions

- Short, imperative mood: `Add partial-FY badge to longitudinal chart`.
- Reference the phase from `AGENT_TREE_TEMPLATE.md` when the change is phase-scoped: `Phase 6: add user-guide FAQ section`.
- Keep the subject under 72 characters; expand in a body paragraph if context is useful.
- One commit = one logical change. Don't bundle a pipeline refactor with a UI change.

## Adding a new district to the pilot set

1. Confirm the district name exactly matches the row-3 header in all 8 workbooks under `Auditing/Statements/` — spelling, casing, and spacing. The extractor matches verbatim.
2. Open `scripts/extract_longitudinal.py` and add the district to the pilot list (search for `PILOT_DISTRICTS`).
3. Rerun the pipeline:
   ```bash
   python scripts/extract_longitudinal.py
   python scripts/run_projections.py
   ```
4. Verify reconciliation: open `data/processed/quality_report.md` and confirm the four new (district, FY, statement_type) triples all show `0.000000%` delta.
5. Copy the regenerated JSON files to `dashboard/public/data/` (see pipeline section).
6. In `dashboard/src/components/longitudinal/DistrictSelector.jsx`, confirm the dropdown is sourced from `listDistricts()` in `lib/districtData.js` — no UI edit should be needed; the new district appears automatically.

For all-111-district coverage, pass `--districts all` to the extractor instead.
