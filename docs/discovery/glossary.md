# Phase 1 — Discovery: Glossary

Terminology used across the SCDE (South Carolina Department of Education) financial data, this project, and the agent tree.

## Entities

- **SCDE** — South Carolina Department of Education. The state agency that publishes annual district financial reports.
- **LEA** — Local Education Agency. A district-level entity responsible for operating public schools.
- **District** — A column in the Revenue/Expenditure workbooks. Includes traditional districts (e.g. *Greenville 01*), charter authorizers (e.g. *SC Public Charter School District*), and special entities (e.g. *Palmetto Unified*, *SC Gov Sch Arts & Humanities*).
- **Fiscal Year (FY)** — SCDE fiscal year ends June 30. "FY2024-25" means the year ending June 30, 2025.

## Financial Statement Structure

- **Revenue workbook** — Per-FY file (`Revenue FY20XX-YY.xlsx`) keyed on four-digit revenue source codes (1000–5000 series).
- **Expenditure workbook** — Per-FY file (`Expenditure FY20XX-YY.xlsx`) keyed on function + object code combinations.
- **Object code** — What the money was spent on: salaries (100), employee benefits (200), purchased services (300), supplies (400), capital outlay (500), other (600), debt service (700).
- **Function code** — What the money was spent *for*: instruction (100s), support services (200s), operation of plant (250s), transportation (255), food service (256), community services (260), debt service (500s), etc.
- **Revenue source** — 1000 (local), 2000 (intermediate), 3000 (state), 4000 (federal), 5000 (other).
- **Cost center** — Organizational unit within the LEA (e.g. a specific school or department). Availability varies by district/year.
- **Line item** — A single (fiscal year, district, code) cell in the source workbook.

## Dataset Shape

- **Source shape:** Wide. Rows = line-item codes; columns = districts; one workbook per (statement type × FY).
- **Canonical shape:** Long. Each row = `{district, fiscal_year, statement_type, object_code, function_code, revenue_source, cost_center, amount}`.

## Modeling Terms

- **Longitudinal** — Time-series view across multiple fiscal years for the same series.
- **Backtest** — Train on FY21–FY23, predict FY24–FY25, compare to actuals, report MAPE/RMSE.
- **MAPE** — Mean Absolute Percentage Error. Primary accuracy metric for auto-selection.
- **RMSE** — Root Mean Square Error. Reported alongside MAPE as a scale-sensitive secondary metric.
- **Confidence band** — 80% prediction interval around the point projection. Bands widen with horizon.
- **Auto-selected model** — Per series, the candidate (linear / CAGR / exp-smoothing) with the lowest leave-last-out MAPE.

## UI Terms

- **Public view** — Default audience mode: plain-language labels, jargon hidden.
- **Analyst view** — Toggled mode: raw codes visible, projection method per series exposed, drilldown tables.
- **Projection overlay** — Visual treatment on longitudinal charts distinguishing historical (solid line, solid points) from projected (dashed line, hollow points) values, with a shaded confidence band.
