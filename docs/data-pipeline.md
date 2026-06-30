# Data Pipeline

How raw SCDE workbooks become the JSON artifacts the dashboard fetches. Every step is reproducible from the repo root.

## Inputs

- **Eight district financial Statements** under `Auditing/Statements/` (FY2021-22 retained on disk but **excluded** from the active dataset — see `docs/discovery/requirements.md` decision record):
  - `Revenue FY2021-22.xlsx`, `Revenue FY2022-23.xlsx`, `Revenue FY2023-24.xlsx`, `Revenue FY2024-25.xlsx`
  - `Expenditure FY2021-22.xlsx`, `Expenditure FY2022-23.xlsx`, `Expenditure FY2023-24.xlsx`, `Expenditure FY2024-25.xlsx`
  - Each workbook: 111 district columns, 144 expenditure rows (or 274 revenue rows), two sheets (`<Type>` + `<Type> - Districts` summary).
- **Active fiscal years:** FY2022-23, FY2023-24, FY2024-25 (3 years).
- **Chart of Accounts** — `Chart of Accounts.xlsx` at the repo root. Authoritative function/revenue-source catalog (used for label mapping when widening scope).

Full inventory: [discovery/data-inventory.md](discovery/data-inventory.md).

## Command recipe

```bash
# Step 1: extract workbooks into canonical long format
#         (FY2021-22 excluded from the active dataset)
python scripts/extract_longitudinal.py --exclude-fy FY2021-22
#   Writes:
#     data/processed/districts_longitudinal.json   (5,955 rows for pilot districts × 3 FYs)
#     data/processed/pilot_totals.json             (30 authoritative totals)
#     data/processed/quality_report.md             (reconciliation + YoY outliers)

# Step 2: fit and project every series
python scripts/run_projections.py
#   Reads data/processed/districts_longitudinal.json
#   Writes data/processed/projections_FY2025-26.json (1,980 series × 3 horizon years)

# Step 3 (optional): rerun the backtest
python scripts/backtest.py
#   Writes docs/modeling/backtest_report.md

# Step 4 (optional): refresh the UI data
cp data/processed/districts_longitudinal.json dashboard/public/data/longitudinal.json
cp data/processed/projections_FY2025-26.json   dashboard/public/data/projections.json
cp data/processed/pilot_totals.json            dashboard/public/data/pilot_totals.json
```

### Expected counts / reconciliation thresholds

| Artifact | Expected | Observed |
|---|---|---|
| Long-format rows (pilot, FY21-22 excluded) | 5 districts × 3 FYs × (264 revenue leaves + 133 expenditure leaves) = **5,955** | 5,955 |
| Pilot totals | 5 × 3 × 2 = **30** | 30 |
| Reconciliation max `pct_error` | ≤ 0.5% (acceptance) | 0.000000% |
| Triples above threshold | 0 | 0 |
| Projection series | 5 × 2 × (avg codes) = **1,980** | 1,980 |
| Projection horizon years | 3 | 3 |
| Band violations (`lower > point` or `point > upper`) | 0 | 0 |
| NaN / Infinity in projections | 0 | 0 |

Any deviation from the left column means a pipeline regression.

## Schema

Canonical long-format row:

```json
{
  "district": "Greenville 01",
  "fiscal_year": "FY2023-24",
  "statement_type": "expenditure",
  "code": "112",
  "code_description": "...",
  "object_code": null,
  "function_code": "112",
  "revenue_source": null,
  "cost_center": null,
  "amount": 1234567.0,
  "source_file": "Expenditure FY2023-24.xlsx",
  "source_sheet": "Expenditures",
  "source_cell": "Expenditures!E79"
}
```

Full JSON Schema (draft-07) with all field descriptions, enums, and the cross-FY column-drift check is in [`../data/processed/schema.json`](../data/processed/schema.json). Notes on intent:

- **`amount: null`** ≠ **`amount: 0.0`**. Null is "not reported"; zero is "reported as zero". The distinction matters for totals and partial-FY handling.
- **`object_code`, `cost_center`** are null across all 7,940 rows from this source — the SCDE annual Statements are function-summary reports, not object-level detail. Fields are kept in the schema for forward compatibility with the Detail Transaction Report feed.
- **Subtotal sentinels** (`****` in revenue, `***` in expenditure) are excluded from the dataset. Totals come from `pilot_totals.json`, read directly from the source TOTAL cell.

## Known data issues

- **FY2024-25 is a mixed partial-reporting snapshot.** Five (district, statement_type) pairs are **partial-FY-flagged** because the FY24-25 total is < 50% of the FY23-24 total:
  - `Charleston 01 | revenue`
  - `Charleston 01 | expenditure`
  - `Richland 01 | revenue`
  - `Richland 01 | expenditure`
  - `SC Public Charter School District | revenue`
  The reconciliation is exact — these values match the source TOTAL cell to the penny — so this is upstream source-data behavior, not an extraction bug. The projection module compensates by dropping FY24-25 from training and padding the 80% band by 25% for those series. See [modeling.md](modeling.md) for the full rule.
- **Year-over-year outliers.** 190 (district, code) pairs show |YoY Δ| > 100% somewhere in the four-year window. Many are small-denominator effects (receipts like "Insurance Proceeds" jumping from $625 to $557,728). Full list is in [`../data/processed/quality_report.md`](../data/processed/quality_report.md).
- **COA code reconciliation.** Statement codes are 3-4 digit function/revenue-source codes. `dashboard/src/data/chartOfAccounts.json` is a 10-digit GL-account catalog and does not reconcile directly. No rows are dropped; a richer crosswalk can be built from `Chart of Accounts.xlsx` if scope widens.

## Re-running for all 111 districts

The extractor accepts `--districts`:

```bash
python scripts/extract_longitudinal.py --districts all
```

The pilot subset is the default. You can also pass a comma-delimited list:

```bash
python scripts/extract_longitudinal.py --districts "Greenville 01,Aiken 01,Sumter 02"
```

Rerun `python scripts/run_projections.py` afterward; it reads whatever `districts_longitudinal.json` contains. Expect roughly 22x the row count and series count at the full-statewide scale.
