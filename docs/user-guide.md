# User Guide

This dashboard shows how a South Carolina public school district's **revenue** and **expenditure** totals have changed over the past three fiscal years (FY2022-23 – FY2024-25) and projects them three fiscal years forward with a confidence band. It is aimed at two audiences: the general public (default) and budget/finance analysts (via a toggle).

If you're a member of the public: you can safely ignore the analyst toggle. Everything you need is visible on the default view.

## What the dashboard shows

- **Today:** Revenue and expenditure totals for five pilot districts (Greenville 01, Charleston 01, Richland 01, Abbeville 60, SC Public Charter School District) across FY2022-23 through FY2024-25, plus a 3-year projection (FY2025-26, FY2026-27, FY2027-28). FY2021-22 workbooks remain on disk but are excluded from the active dataset.
- **Eventually:** Same treatment for all 111 SC districts. The pipeline supports this already — see [data-pipeline.md](data-pipeline.md).

## Picking a district

Use the district selector at the top of the page. Only the five pilot districts are listed today. When you change the selection, the KPI strip, longitudinal chart, and drilldown table all refresh together.

## Reading the longitudinal chart

The chart plots a single numeric series (revenue or expenditure total) across fiscal years. Visual conventions:

- **Solid line, filled markers** — historical actuals reported by SCDE.
- **Dashed line, hollow markers** — projected values for FY2025-26, FY2026-27, FY2027-28.
- **Shaded band** — 80% confidence interval around the projection. Wider = more uncertainty. The band widens with each horizon year by design.
- **Gold band + "Partial-FY" badge** — the most recent fiscal year is a partial or mixed-reporting snapshot (see FAQ below). The projection still renders, but the band is padded by 25% and training drops the partial year.
- **Insufficient-data gap** — a hatched/empty section with a "No projection" note means the series did not have at least two non-null training points (most common for accounting codes that never materialized for a district).

## Switching audiences (public ↔ analyst)

A two-state toggle in the page header switches between views. Your choice is remembered in the browser (localStorage key `scde:audience`).

**Public view (default):**
- Plain-language labels (e.g., "Salaries & wages" rather than "object 100").
- Technical terms are available via hover tooltips.
- Drilldown table hides the Code, Method, and MAPE columns.

**Analyst view adds:**
- Raw object/function/revenue codes alongside descriptions.
- Per-series chosen projection **method** (`linear`, `cagr`, `exp_smoothing`, or `insufficient_data`).
- Per-series backtest **MAPE** with a `[?]` caveat tooltip linking to the backtest report.
- A narrow "Analyst view" banner across the top so the view mode is never ambiguous.

## Exporting

Three export options, all client-side. Exports always require a click — nothing is downloaded automatically.

- **Download PDF** — client-side snapshot of the current dashboard state via `html2pdf.js`. Page breaks are applied so the KPIs, chart, and drilldown land cleanly.
- **Print** — triggers the browser print dialog. A dedicated `@media print` stylesheet hides toggles/exports/sidebar and forces a white background.
- **Download image (PNG / SVG)** — per-chart export of the longitudinal chart. SVG preserves vector fidelity; PNG is rasterized at the displayed size.

CSV export is intentionally not provided (see Phase 1 scope in [requirements.md](discovery/requirements.md)).

## Glossary

For SCDE and project-specific terminology, see [discovery/glossary.md](discovery/glossary.md).

## FAQ

**Why does Richland 01 look flat for FY2024-25?**
The FY2024-25 SCDE Statements include a **partial reporting** snapshot for some districts — Richland 01 revenue, in particular, drops from $621M (FY2023-24) to $195K (FY2024-25). That's not a data error; it reconciles perfectly against the source TOTAL cell. The underlying workbook appears to have been captured mid-year. The dashboard flags these with a partial-FY badge and excludes the partial year from projection training (it also pads the 80% band by 25%). Five (district, statement_type) pairs are flagged today: Charleston 01 (both revenue and expenditure), Richland 01 (both), and SC Public Charter School District (revenue).

**Why is there no projection for code X?**
Only series with at least two non-null historical values can be projected. For (district, code) pairs where fewer than two historical years have any dollar amount, the chart renders an insufficient-data gap rather than an invented line. Per the Phase 3 run, 306 of 1,980 series fall into this bucket — mostly accounting codes that never materialized for a given district.

**What is MAPE?**
Mean Absolute Percentage Error — the average of `|actual − predicted| / |actual|` across a set of held-out predictions. It's useful as a tail-risk diagnostic but is **inflated** on small-dollar line items: a $5,000 error on a $500 actual is a 1000% MAPE, even though the dollar exposure is tiny. For this project, **dollar-weighted RMSE** is the primary quality gauge; MAPE is reported per-bucket for completeness. See [modeling/backtest_report.md](modeling/backtest_report.md) for the full discussion, including the per-district table and the caveat on small-denominator inflation.
