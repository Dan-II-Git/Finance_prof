# Phase 1 — Discovery: Requirements

**Source:** Executed under `AGENT_TREE_TEMPLATE.md`, Phase 1.
**Elicitation method:** `AskUserQuestion` in the orchestrator session.
**Date captured:** 2026-04-19.

## 1. District Scope

- **Answer:** Small pilot subset.
- **Pilot selection (confirmed, "Mixed profile" option):**
  1. Greenville 01 — large urban
  2. Charleston 01 — coastal urban
  3. Richland 01 — capital region
  4. Abbeville 60 — small rural
  5. SC Public Charter School District — charter representative
- **Downstream impact:** Data-engineering and modeling phases operate on these five district columns only. UI district selector is pre-scoped to this list; architecture must allow expansion to all 111 without refactor.

## 2. Projection Horizon

- **Answer:** 3-year horizon.
- **Target years:** FY2025-26, FY2026-27, FY2027-28.
- **Downstream impact:** Projection module must emit three forward years per (district, line item). Confidence bands widen by year — Phase 3 must document band expansion policy.

## 3. Projection Method

- **Answer:** Auto-selected with confidence bands (recommended default).
- **Mechanics:** Per (district, line item) series, fit candidate models (linear OLS, CAGR, simple exponential smoothing), pick by leave-last-out MAPE on 4 FYs of history, report **80% confidence band**. Record the chosen method per series in the output for audit.
- **Downstream impact:** Backtest worker holds out FY2024-25. Model module is pluggable so ARIMA/Prophet can be added later without API change.

## 4. UI Breakdowns

- **Answer:** All four — Object code, Function code, Revenue source, Cost center.
- **Constraint:** Cost-center availability depends on upstream data. If cost-center mapping is absent for a given district/year, the UI must gracefully disable that breakdown for that slice (not crash).
- **Downstream impact:** Canonical schema must carry all four dimensions. Chart/data-layer workers must support filters on each.

## 5. Audience

- **Answer:** Both — tiered views.
- **Default view:** Public-facing. Plain-language labels, jargon hidden behind tooltips, WCAG AA contrast & keyboard navigation.
- **Analyst toggle:** Switches labels to raw object/function codes, exposes tabular drilldowns, shows chosen projection method per series.
- **Downstream impact:** Design tokens must include both label dictionaries. Component API should accept an `audience: 'public' | 'analyst'` prop or context.

## 6. Export Formats

- **Answer:** PDF report snapshot, print-optimized CSS, PNG/SVG chart export. **CSV explicitly not required.**
- **Downstream impact:**
  - PDF: client-side render (e.g. `html2pdf.js` or `jspdf` + `html2canvas`) of the current dashboard state.
  - Print: dedicated `@media print` stylesheet.
  - PNG/SVG: per-chart "Download image" action.
  - No row-level CSV export endpoint.

## 7. GitHub Target

- **Answer:** Public repo under the user's personal account.
- **Org/repo name:** TBD — will be confirmed at Phase 7.
- **Branching:** Trunk-based on `main`; feature branches only if multi-commit work warrants it.
- **Gate:** Phase 7 may not `git push` without explicit chat approval at that time.

## Open Items / TBD

- **Cost-center source-of-truth:** The Revenue/Expenditure workbooks key on object+function codes; cost-center mapping may need to come from `Chart of Accounts.xlsx` or the existing `dashboard/src/data/coaCombinations.json`. Phase 2 Schema Worker to resolve.
- **Exact repo name** for Phase 7 — deferred to Phase 7 gate.

## Post-Discovery Decisions

### 2026-04-19 — Exclude FY2021-22 from the active dataset

- **Decision:** The pipeline and app run on FY2022-23, FY2023-24, FY2024-25 only. FY2021-22 workbooks remain on disk in `Auditing/Statements/` for auditability and future re-enablement, but are skipped by the extractor via `--exclude-fy FY2021-22` by default.
- **Rationale:** User directive (no reason recorded in this rerun). Orchestrator proceeded without further reason-gathering to respect a terse directive.
- **Impact:**
  - Long-format row count: 7,940 → **5,955**.
  - Pilot-totals records: 40 → **30**.
  - Backtest training window (non-partial series): FY2022-23..FY2023-24 only — 2 points, which means **exp-smoothing is no longer eligible in the backtest window** (needs ≥3). Linear and CAGR only.
  - Method mix shifted: CAGR competitiveness up; exp-smoothing share down.
  - Headline backtest error metrics changed (see `docs/modeling/backtest_report.md`). The MAPE caveat still applies.
- **Reversibility:** Drop the `--exclude-fy FY2021-22` flag from the recipe in `docs/data-pipeline.md` and re-run the pipeline. No schema change required.

## Non-Goals (for the prototype)

- Individual-student or school-level data. District-level aggregates only.
- Write-back to source systems.
- Authentication / user accounts.
- Real-time data ingestion (annual-report cadence is sufficient).
