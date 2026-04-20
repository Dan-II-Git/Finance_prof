# Phase 1 — Discovery: Data Inventory

Snapshot of files considered input to this project. Captured 2026-04-19.

## Primary source — `Auditing/Statements/`

Eight workbooks covering four fiscal years × two statement types. Shape is consistent across years (111 district columns; 144 expenditure rows; 274 revenue rows). Each workbook has two sheets: a detail sheet keyed on district, and a `… - Districts` summary sheet with Regular / Special / State totals (used for reconciliation).

> **Active dataset scope (updated 2026-04-19):** FY2021-22 workbooks are retained on disk for auditability but **excluded** from the active extract. The pipeline runs on FY2022-23, FY2023-24, FY2024-25 only. See the decision record in [requirements.md](requirements.md).

| File                                    | Sheets                                  | Districts | Rows |
|-----------------------------------------|-----------------------------------------|-----------|------|
| `Revenue FY2021-22.xlsx`                | `Revenues`, `Revenues - Districts`      | 111       | 274  |
| `Revenue FY2022-23.xlsx`                | `Revenues`, `Revenues - Districts`      | 111       | 274  |
| `Revenue FY2023-24.xlsx`                | `Revenues`, `Revenues - Districts`      | 111       | 274  |
| `Revenue FY2024-25.xlsx`                | `Revenues`, `Revenues - Districts`      | 111       | 274  |
| `Expenditure FY2021-22.xlsx`            | `Expenditures`, `Expenditures - Districts` | 111    | 144  |
| `Expenditure FY2022-23.xlsx`            | `Expenditures`, `Expenditures - Districts` | 111    | 144  |
| `Expenditure FY2023-24.xlsx`            | `Expenditures`, `Expenditures - Districts` | 111    | 144  |
| `Expenditure FY2024-25.xlsx`            | `Expenditures`, `Expenditures - Districts` | 111    | 144  |

Row-3 header confirmed identical across FYs on spot-check: `Abbeville 60, Aiken 01, Allendale 01, Anderson County Board, Anderson 01, Anderson 02, Anderson 03, Anderson 04, Anderson 05, Anderson Alternative, …` — Phase 2 Schema Worker must still formally diff all four FY headers to detect column drift.

## Primary source — `Auditing/*.zip`

Raw-report archives (`FY2021-22_Reports.zip` … `FY2024-25_Reports.zip`) — contents not extracted for Phase 1. Treat as out-of-scope unless Phase 2 needs cell-level traceability.

## Supporting references (repo root)

- `Chart of Accounts.xlsx` — Canonical SCDE object/function/revenue source/cost-center catalog.
- `SC_Accounting_Codes_FY2526.xlsx` — FY2025-26 accounting code list (useful for projection-year labels).
- `FY 2025-26 Financial Accounting Handbook Definitions.docx` — Authoritative definitions for glossary/public-view tooltips.
- `SCDE Brand Guidelines (1).pdf` — **Required input for Phase 4 design tokens.**
- `Agency Master Data.XLSX`, `4-3 FMEDDW.xlsx`, `Detail Transaction Report*.xlsx`, `SCEIS Extracts/` — Related SCDE financial artifacts; not required for the longitudinal prototype, but flagged for possible future use.
- `Accounting Primer.zip` — Reference material, unopened.

## Existing application scaffold

- `dashboard/` — Vite + React app with Recharts. Components already present:
  `BudgetVsActual`, `ChartOfAccounts`, `CostCenterDetail`, `Layout`, `RevenueVsExpenditure`, `SpendingOverview`, `Subledger`, `TransactionTable`, `TrendAnalysis`.
- `dashboard/src/data/*.json` — Precomputed aggregates from earlier work (budget, summaries, COA). Phase 5 extends this app rather than starting over.
- `dashboard/src/theme.js` — Existing theme (to be reconciled with Phase 4 tokens).
- `generate_coa.py`, `process_budget.py`, `process_data.py` — Python pipelines for prior dashboard work; Phase 2 may reuse patterns.

## Pilot-district resolution

The five pilot districts confirmed in Phase 1 all appear in the 111-column header of every FY workbook:

| Pilot district                         | Profile              | Present in all FYs |
|----------------------------------------|----------------------|--------------------|
| Greenville 01                          | Large urban          | ✓                  |
| Charleston 01                          | Coastal urban        | ✓                  |
| Richland 01                            | Capital region       | ✓                  |
| Abbeville 60                           | Small rural          | ✓                  |
| SC Public Charter School District      | Charter authorizer   | ✓                  |

(Presence in all FYs is a spot-check assertion; Phase 2 Extraction Worker will formally confirm before freezing the processed dataset.)

## Sensitivity / PII Scan

Source data is district-level aggregates only. No student, staff, or individually identifiable records observed in inventory. Phase 7 publication scan must reconfirm before `git push`.
