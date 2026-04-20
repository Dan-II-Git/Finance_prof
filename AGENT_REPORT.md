# AGENT_REPORT — SCDE District Financial Longitudinal App

Running log of phase execution under `AGENT_TREE_TEMPLATE.md`. Each entry records artifacts produced, decisions made, and deviations from the plan. Verifier entries live in `VERIFICATION.md`.

---

## Phase 1 — Discovery (Human-in-the-Loop) · 2026-04-19 · PASS

**Agent:** Root Orchestrator (general-purpose), human-answered via `AskUserQuestion`.

### Artifacts produced
- [docs/discovery/requirements.md](docs/discovery/requirements.md)
- [docs/discovery/glossary.md](docs/discovery/glossary.md)
- [docs/discovery/data-inventory.md](docs/discovery/data-inventory.md)

### Decisions captured (seven template questions + one follow-up)
1. **District scope:** small pilot subset — Greenville 01, Charleston 01, Richland 01, Abbeville 60, SC Public Charter School District.
2. **Projection horizon:** 3 years (FY2025-26 … FY2027-28).
3. **Projection method:** auto-selected per series (linear / CAGR / exp-smoothing) with 80% confidence bands.
4. **Breakdowns:** object code, function code, revenue source, cost center (all four).
5. **Audience:** both — tiered views (public default, analyst toggle).
6. **Exports:** PDF snapshot, print-optimized CSS, PNG/SVG chart. **No CSV.**
7. **GitHub:** public repo under user's personal account; name TBD at Phase 7 gate.

### Deviations from plan
- None. Added one clarifying question (pilot district selection) which is within Phase 1's elicitation scope.

### Self-verification (pre-handoff)
- All three artifacts present and non-empty.
- Seven discovery questions + pilot-selection follow-up have recorded answers in `requirements.md`.
- `data-inventory.md` reconciles with `ls Auditing/Statements/` output (8 files listed, 8 files present).
- No unresolved `TBD` blocking Phase 2. Remaining TBDs (cost-center source-of-truth, Phase 7 repo name) are scoped to their respective later phases.

---

## Phase 2 — Data Engineering (Schema / Extraction / Normalization) · 2026-04-19 · PASS

**Agent:** Phase 2 Data Engineering sub-agent. Executed Schema, Extraction, and Normalization workers in sequence. All handoff artifacts are files in `data/processed/` and `scripts/`.

### Artifacts produced
- [data/processed/schema.json](data/processed/schema.json) — JSON Schema (draft-07) for the canonical long-format, plus `column_drift` diff across all 4 FYs of both statement types.
- [scripts/extract_longitudinal.py](scripts/extract_longitudinal.py) — repeatable extractor. Flags: `--districts all|pilot|<comma-list>` (defaults to `pilot`). Uses `openpyxl` with `data_only=True` to read cached cell values. Emits long-format JSON, authoritative pilot_totals, and the quality report.
- [data/processed/districts_longitudinal.json](data/processed/districts_longitudinal.json) — 7,940 long-format rows (5 pilot districts × 4 FYs × 2 statement types × leaf codes). Stable key order.
- [data/processed/pilot_totals.json](data/processed/pilot_totals.json) — 40 authoritative totals (5 districts × 4 FYs × 2 statement types). Read directly from `Revenues!…273` / `Expenditures!…144` source cells, never summed.
- [data/processed/quality_report.md](data/processed/quality_report.md) — reconciliation table (all 40 triples), code-vs-COA reconciliation note, YoY outlier list (190), totals-derivation methodology.

### Decisions captured
1. **Leaf-vs-subtotal split.** Rows with `****` (revenue) or `***` (expenditure) in column A are subtotal sentinels; excluded from `districts_longitudinal.json` to prevent double-counting. Section-header rows (e.g., `1100 Taxes Levied/Assessed by the LEA`) are blank in the source and contribute null amounts naturally, so summing all non-null leaf amounts yields the authoritative total.
2. **Null vs zero.** Blank source cells are emitted as `amount: null`. Cells containing `0` are emitted as `0.0`. This distinction matters for reporting.
3. **Cost-center = null for this source.** The SCDE annual Statements are district-aggregate summaries and do not carry cost-center detail. Field is retained in the schema for forward compatibility with the Detail Transaction Report feed (Phase 5).
4. **Function/revenue-source mapping.** For expenditure rows, `code == function_code`. For revenue rows, `code == revenue_source`. `object_code` is null for all rows from these workbooks (they are function-summary reports, not object-level detail).
5. **COA cross-reference.** `dashboard/src/data/chartOfAccounts.json` is a 10-digit GL-account catalog, not a function/revenue-source catalog, so direct code-for-code match is not expected. Reported in the quality report but no rows are dropped. The canonical Statement-code catalog is `Chart of Accounts.xlsx` (root) — the Phase 5 agent will crosswalk when scope widens.
6. **Source cell format.** `source_cell` uses `Sheet!ColRow` (e.g., `Revenues!DC273`) so any auditor can open the workbook and verify instantly.

### Deviations from plan
- None of material impact. Column-drift check produced an empty diff: all 8 workbooks share identical 111-district headers in identical alphabetical order. The `column_drift` block in `schema.json` therefore records empty added/removed lists (confirmation, not absence of work).
- Parquet emission skipped (template said JSON is source-of-truth; Parquet was nice-to-have).
- The `extract_longitudinal.py` script internally performs the Normalization worker's duties (district-name normalization log, code reconciliation, YoY outlier flagging) rather than splitting into a second script. The quality report covers all Normalization deliverables.

### Self-verification (pre-handoff)
- **Row count.** Expected = 5 districts × 4 FYs × (264 revenue leaf rows + 133 expenditure leaf rows) = **7,940**. Actual = **7,940**. PASS.
- **Reconciliation.** All 40 (district, FY, statement_type) triples: `max_pct_error = 0.000000%`, `triples_over_0.5%_threshold = 0`. PASS.
- **Sample-cell verification.** Three randomly-sampled rows (seed=42) opened against their `source_cell`:
  - `Expenditures!CI80` (Richland 01, code 224): sheet=19596, json=19596.0 ✓
  - `Revenues!C122` (Abbeville 60, code 3331): sheet=0, json=0.0 ✓
  - `Expenditures!C76` (Abbeville 60, code 220): sheet=None, json=null ✓
- **Pilot district match.** All 5 pilot districts matched verbatim against row-3 headers in all 8 workbooks. No whitespace/case normalization needed.
- **Schema validation.** Canonical fields in emitted rows equal `schema.json` required fields; `additionalProperties: false` respected (only schema-listed keys emitted).

### Items flagged for the Verifier
- **FY2024-25 magnitude drops** in several districts (Charleston 01 expenditure 1.60B → 94M; Richland 01 revenue 622M → 195K; SC Public Charter revenue 353M → 89M) reconcile perfectly against their source TOTAL rows, so this is source-data behavior, not an extraction bug. May indicate FY24-25 workbooks are mid-year/incomplete; worth confirming upstream before Phase 3 modeling uses FY24-25 as the most recent actual. The 190 YoY outliers in `quality_report.md` largely trace back to this.
- **Schema-flexibility note.** `object_code` and `cost_center` are null across all 7,940 rows from this source. Downstream UI breakdowns by those dimensions will have no data until an object-level feed (Detail Transaction Report) is wired in at Phase 5.

---

## Phase 3 — Projection Modeling · 2026-04-19 · PASS

**Agent:** Phase 3 Projection Modeling (Model Worker + Backtest Worker).

### Artifacts produced
- [models/projection.py](models/projection.py) — pure NumPy + stdlib module. Public API `fit_and_project(series, forward, series_meta)`. Candidates: linear OLS, CAGR, simple/Holt exp-smoothing. Selection by leave-last-out MAPE with linear as tiebreak.
- [scripts/run_projections.py](scripts/run_projections.py) — groups longitudinal rows by (district, statement_type, code), applies partial-FY rule, writes projections JSON.
- [scripts/backtest.py](scripts/backtest.py) — holds out FY24-25 on non-partial series, reports MAPE & dollar-weighted RMSE per district / revenue bucket / function bucket.
- [data/processed/projections_FY2025-26.json](data/processed/projections_FY2025-26.json) — 1,980 series × 3 horizon years, generated at 2026-04-19T23:11:19Z.
- [docs/modeling/backtest_report.md](docs/modeling/backtest_report.md) — backtest with overall + 3 breakdowns + method-mix + spot-checks.

### Decisions captured
- **Partial-FY rule applied (per spec).** Five (district, statement_type) pairs had FY24-25 / FY23-24 < 0.5 and were flagged: Charleston 01 (both), Richland 01 (both), SC Public Charter (revenue). For those, training drops FY24-25 and the 80% band is padded by ±25% of the point projection.
- **Series count.** All 1,980 (district, statement_type, code) triples have a projection entry; every projection is either a finite number or `null` (no NaN / Infinity). All non-null bands satisfy `lower_80 <= point <= upper_80`.
- **Method mix (projection run):** linear = 916, exp_smoothing = 547, cagr = 211, insufficient_data = 306. Insufficient-data triples are lines with ≤1 non-null value in the training window (mostly zero-amount revenue/function codes that never materialize for a given district).

### Backtest snapshot (FY24-25 held out; non-partial series only)
- Series scored: 780; skipped (partial flag): 1,055; skipped (no FY24-25 actual): 145; skipped (insufficient): 0.
- **Dollar-weighted RMSE (primary quality gauge): $162.8M overall.** MAPE is distorted upward by small-dollar denominator rows and is reported per-bucket for completeness.
- **Per-district MAPE (one line each):**
  - Abbeville 60 — n=334, MAPE=1549.23%, wRMSE=$10.99M (small-dollar line items dominate the MAPE).
  - Greenville 01 — n=334, MAPE=81.87%, wRMSE=$172.86M (largest district; MAPE is the fair baseline — tracks reasonably for top lines).
  - SC Public Charter — n=112, MAPE=653.42%, wRMSE=$28.84M (expenditure-only backtest; revenue is partial-FY-flagged).
- **Method mix in backtest:** linear=399, cagr=96, exp_smoothing=285, insufficient=0.

### Self-verification (pre-handoff)
- **Acceptance 1 (backtest with per-district error metrics):** PASS — see `docs/modeling/backtest_report.md`.
- **Acceptance 2 (projections non-null for every in-scope series):** PASS — 1,980 series, every projection triple emitted; nulls appear only where input data was insufficient (<2 non-null training points), per spec.
- **Acceptance 3 (reproducible from code + data):** PASS — `python scripts/run_projections.py && python scripts/backtest.py` regenerates both outputs from `data/processed/districts_longitudinal.json` with no external dependencies beyond NumPy.
- **Band sanity:** 0 `lower_80 <= point <= upper_80` violations across 5,940 projection rows.
- **Finite sanity:** 0 NaN / Infinity values across all projection & band fields.
- **Spot-checks (included in backtest report):**
  - *Linear* — Abbeville 60 expenditure code 113 (Kindergarten Programs): pred $7.27M vs actual $6.53M, +11.31% error.
  - *CAGR* — Abbeville 60 expenditure code 115: pred $1.62M vs actual $1.81M, -10.13% error.
  - *Insufficient* — Abbeville 60 expenditure code 100 (Instruction summary row): all FY training values None, returned `method=insufficient_data` with null projections.

### Items flagged for the Verifier
- **MAPE interpretation.** The headline MAPEs are high because the longitudinal file contains many lines with |actual| < $1,000 where even a $5,000 absolute error becomes a 500%+ percent error. The **dollar-weighted RMSE** and the Greenville-01 MAPE are the best single-number signals of calibration. If the Verifier wants a cleaner MAPE, filter to rows with |actual| ≥ $100k before averaging — not done here to avoid silently changing the spec.
- **Partial-FY sample size.** Because 5 of 10 (district, statement_type) pairs are partial-FY-flagged, the backtest effectively measures only Greenville 01, Abbeville 60, and SC Public Charter expenditure. This is the best we can do with one usable holdout year; a proper rolling backtest needs ≥5 FYs and is out of scope for this phase.
- **Method-mix skew.** Linear dominates (916/1,674 non-insufficient series, 55%) because three training points rarely justify the extra degrees of freedom of CAGR or exp-smoothing under leave-last-out scoring.

---

## Phase 4 — Design

**Agent:** Phase 4 Design Worker (per `AGENT_TREE_TEMPLATE.md`).
**Date:** 2026-04-19.
**Inputs consumed:** `SCDE Brand Guidelines (1).pdf` (pages 3-8), `docs/discovery/requirements.md`, `VERIFICATION.md` (Phase 3 "Known limitations for Phase 5 UI" section), `dashboard/src/theme.js` (existing colors, read-only).

### DEVIATION NOTICE (explicit, per template)

The template specifies "must invoke the `design` skill." **That skill is NOT registered in this environment.** Registered skills are `update-config`, `keybindings-help`, `simplify`, `loop`, `schedule`, `claude-api`, and the `anthropic-skills:{docx,pdf,xlsx,pptx,schedule,skill-creator,consolidate-memory,setup-cowork}` family. No `design` skill is available.

**Deviation taken:** used the `anthropic-skills:pdf` skill (invocation trace below) to extract SCDE brand guidelines from the authoritative PDF, then produced all Phase 4 deliverables manually. Flagging for Verifier 4 adjudication; no silent departure.

**pdf-skill invocation trace:**
- Skill launched: `anthropic-skills:pdf` (returned the PDF skill guide and the query arguments).
- Used the skill's recommended `pdfplumber` pattern (page-by-page `extract_text()` loop) to read all 13 pages of `SCDE Brand Guidelines (1).pdf`.
- Extracted: brand palette (p.7 — four hex/Pantone pairs), Poppins typography (p.8), logo-variation rules (p.5), logo-color/background rules (p.6), logo-limitation rules (p.7), contact (Nicole Arndt).

### Deliverables produced

| Path | Purpose |
|---|---|
| `design/tokens.json` | Full design token set: brand, semantic, categorical (8 colors), projection-specific, typography (family + 7-step scale), spacing, radius, shadow, elevation. Each brand token carries a `source` field pointing back to the PDF page. |
| `design/style-guide.md` | Palette swatch table with contrast ratios, Poppins typography scale with usage, logo-usage rules pulled from PDF p.5-7, WCAG 2.1 AA commitments, data-viz rules covering historical-vs-projected treatment, 80% confidence band, partial-FY badge + widened band, insufficient-data hatch+message, analyst-vs-public differences. |
| `design/contrast-audit.md` | Computed WCAG contrast ratios for every foreground/background pair. 14 text pairs (13 PASS, 1 FAIL-flagged-decorative). 5 UI-component pairs (4 PASS, 1 FAIL-flagged-decorative). 8 categorical data colors (6 PASS vs 3:1, 2 mitigated with mandatory keyline+marker-shape+direct-label). All FAILs have documented remediation policies. |
| `design/mockups/01-landing.md` | ASCII wireframe of landing (district selector, KPI strip, summary longitudinal chart). |
| `design/mockups/02-longitudinal-chart.md` | Three ASCII variants: normal projection, partial-FY (badge+gold band), insufficient-data (hatch+text). Covers Phase 3's known-limitation affordances. |
| `design/mockups/03-line-item-drilldown.md` | Per-code table with method column in analyst view only. |
| `design/mockups/04-export-controls.md` | PDF / Print / PNG dialogs with explicit user confirmation. |
| `design/mockups/05-audience-toggle.md` | Public-vs-analyst side-by-side with persistence, "Analyst view" band, and added columns. |

Each mockup file contains: ASCII layout, Elements table, Interactions list, Token references, Accessibility callouts — as specified.

### Which token values came from the SCDE PDF

**Direct from PDF (p.7, verbatim hex):**
- `color.brand.primary` = `#2F3D4C` (Pantone 432 C)
- `color.brand.secondary` = `#234058` (Pantone 7546 C)
- `color.brand.tertiary` = `#43718B` (Pantone 5405 C)
- `color.brand.accent` = `#F1BA55` (Pantone 142 C)

**Direct from PDF (p.8):**
- `type.family.display` / `type.family.body` = Poppins (with system-ui fallbacks added for graceful degradation; fallbacks are not in the PDF).

**Direct from PDF (p.5-7) — applied as rules rather than tokens:**
- Logo-variation preference (Horizontal Stacked when space allows).
- Logo-limitation rules 1-5 (solid background, no manipulation, no rotation, no effects, no conflicting background).
- Contact: Nicole Arndt, nmarndt@ed.sc.gov.

**Synthesized (not in PDF) — justified in style-guide.md / contrast-audit.md:**
- Semantic palette (`success #1F7A3A`, `warning #8A5A00`, `danger #B3261E`, `info` aliased to brand.secondary, `neutral_bg #F4F6F8`, `border #7E8C9E`, `border_subtle #CBD5E0`) — SCDE PDF does not publish semantic colors; synthesized to meet WCAG 2.1 AA on white.
- Categorical data palette — Okabe-Ito-derived, with index 0 swapped to SCDE secondary and index 7 swapped from Okabe yellow (fails 3:1) to neutral dark gray. Colorblind safety trumps strict brand alignment here; documented trade-off.
- Projection tokens (`historical`, `projected`, `band_fill`, `partial_fy_band`, `insufficient_gap`) — derived from SCDE secondary/tertiary/accent but given chart-specific opacities and dash patterns.
- Type scale, spacing, radius, shadow, elevation — synthesized (SCDE PDF covers only font family, not a scale). Based on a 4px spacing grid and standard modular-scale typography.
- Monospace family (`JetBrains Mono` -> `Consolas` -> `Menlo`) — not in PDF; added for tabular currency alignment.

### Self-verification results

- Every token reference in every mockup resolves to a real key in `design/tokens.json`. Verified by flattening `tokens.json` and scanning all mockup files with a regex for `color.*`, `type.scale.*`, `radius.*`, `shadow.*`, `space.*` — **zero missing keys**.
- Every text foreground-on-background pair used in a mockup appears in `contrast-audit.md` and passes WCAG 2.1 AA **or** is flagged decorative-only with a documented mitigation (`brand.accent` on white, `border_subtle` on white, two Okabe-Ito categorical colors).
- All five Phase-5 screen needs from the task spec have a mockup (district selector, longitudinal chart with projection, line-item drilldown, export controls, audience toggle). Verified.
- Phase 3's "Known limitations for UI" are all addressed:
  - Partial-FY widening -> partial-FY badge + widened gold band (mockups 02, 03, 05).
  - Insufficient-data -> hatch pattern + "No projection" text (mockups 02, 03).
  - MAPE caveat -> `[?]` tooltip on MAPE column header (mockup 03 analyst view; mockup 05).
  - Uneven backtest coverage -> per-series backtest-coverage footnote (mockup 05 analyst view).
  - 3-year horizon uncertainty widening -> all three horizon bands rendered so widening is visible (mockup 02 all variants).
  - Method-mix skew -> per-series Method column in analyst view (mockups 03, 05).

### Things I did NOT do (by instruction)

- Did not modify `dashboard/src/theme.js`. Phase 5 reconciles.
- Did not implement any React components in `dashboard/`.
- Did not touch `data/processed/` or `models/`.
- Did not install fonts.
- Did not git commit or push.

### Items flagged for the Verifier

- **`design`-skill deviation** — documented above, called out explicitly so Verifier 4 can adjudicate without having to re-discover it.
- **Border-subtle fails 1.49:1 on white** — intentional. Marked decorative-only; never used as the sole boundary indicator. `border` at `#7E8C9E` (3.42:1 AA PASS) is the perceivable-border token.
- **Accent gold fails AA on white** — mitigated by (a) never using it as text on white, (b) pairing with dark-fg when in badges (6.28:1 PASS), (c) using it only as 22% opacity fill (partial-FY band) or inside the gold-bg dark-text badge.
- **Two categorical colors (#E69F00, #56B4E9) fail 3:1 on white** — intentional trade in favor of colorblind safety (Okabe-Ito). Mandatory mitigations (1.5px dark keyline, distinct marker shape, direct labels) documented in `contrast-audit.md` and enforced by the mockups.
- **Existing `dashboard/src/theme.js` has `border: #E2E8F0`, `success: #34A853`, `danger: #DC3545`** — all three fail the 3:1 / 4.5:1 AA thresholds. The new tokens (`border #7E8C9E` 3.42:1, `success #1F7A3A` 5.38:1, `danger #B3261E` 6.54:1) replace them. Phase 5 reconciler must prefer `design/tokens.json`.


---

## Phase 5 — Application Build · 2026-04-19 · PASS

**Agent:** Phase 5 Application Build (Frontend + Chart + API/Data-Layer as one sequence). Extends existing `dashboard/` (Vite + React 19 + Recharts 3); does not replace.

### Artifacts produced

**Data layer (served from `dashboard/public/data/`, fetched at runtime):**
- `dashboard/public/data/longitudinal.json` — copied from `data/processed/districts_longitudinal.json` (7,940 rows).
- `dashboard/public/data/projections.json` — copied from `data/processed/projections_FY2025-26.json` (1,980 series × 3 horizon years).
- `dashboard/public/data/pilot_totals.json` — copied from `data/processed/pilot_totals.json`.
- `dashboard/src/lib/districtData.js` — `loadAll`, `getSeries`, `listDistricts`, `listCodes`, `getTotals`, `getTotal`, `getProjectionForSeries`, `getHorizonYears`, `listSeriesForDistrict`, `isPartialFy`, `latestFy`. O(N) Map indexes; no heavy libs.
- `dashboard/src/lib/formatters.js` — `formatCurrencyCompact`, `formatCurrencyFull`, `formatRange`, `formatPercent`, `formatFy`, `methodLabel`.

**Tokens wiring:**
- `dashboard/src/styles/tokens.css` — CSS custom properties generated from `design/tokens.json` (brand, semantic, projection, categorical, type, space, radius, shadow).
- `dashboard/src/styles/print.css` — `@media print` rules hiding sidebar/toggles/exports; white background; page-break-inside safeguards.
- `dashboard/src/theme.js` — reconciled with tokens.json (tokens.json wins). `border` → `#7E8C9E` (was `#E2E8F0`), `success` → `#1F7A3A` (was `#34A853`), `danger` → `#B3261E` (was `#DC3545`). Added `projection.*` sub-object.

**Components (`dashboard/src/components/longitudinal/`):**
- `LongitudinalApp.jsx` — top-level route; header with audience toggle, district selector, export controls; KPI strip; chart; drilldown; footer.
- `DistrictSelector.jsx` — single-select dropdown (5 pilot districts).
- `AudienceToggle.jsx` — `role="radiogroup"` radio pair; persisted in `localStorage` key `scde:audience` (default `public`).
- `KpiStrip.jsx` — 4 KPI cards (revenue, expenditure, net position, projected FY25-26) with partial-FY badge.
- `LongitudinalChart.jsx` — Recharts `ComposedChart` with historical solid + filled markers, projected dashed + hollow markers, 80% CI `Area` bands (20% opacity normal, 22% gold when partial-FY-flagged), partial-FY status banner.
- `LineItemDrilldown.jsx` — top-40-by-projected-dollar table with description, latest-FY actual, projected FY25-26 (+ 80% band), flag column; Analyst adds Code, Method, MAPE with `[?]` caveat.
- `ExportControls.jsx` — PDF (dynamic import of `html2pdf.js`), Print (`window.print()`), PNG (Recharts SVG → canvas → blob download).
- `ProjectionMethodTooltip.jsx`, `InsufficientDataState.jsx` — helpers per mockups 02/05.

**Routing / wiring:**
- `dashboard/src/App.jsx` — new `/longitudinal` route at top level (outside Layout) so the full-bleed layout can be used.
- `dashboard/src/components/Layout.jsx` — added "Longitudinal" nav item so the existing app's sidebar can link to it.
- `dashboard/src/main.jsx` — imports `./styles/tokens.css` and `./styles/print.css` before `./index.css`.

**Dependencies added (`dashboard/package.json`):**
- `html2pdf.js@^0.10.3` — dynamically imported by `ExportControls` only when the user clicks "Download PDF"; does not add to the main bundle.

### Decisions / deviations

1. **Data delivered via `public/`, not `src/data/` import.** The template allowed either "copy to src/data/" or "Vite alias". Importing ~6MB of JSON via `import` would balloon the main bundle; fetching from `/data/*.json` keeps the app fast and mirrors real-world API loading. Data is still version-controlled in repo.
2. **Screenshot format.** `preview_screenshot` timed out repeatedly against the preview harness. Substituted in-browser SVG capture via `preview_eval` (the actual Recharts SVG with all real data paths), saved as:
   - `docs/screenshots/longitudinal-desktop.svg` (chart, Greenville 01, all historical + projected + 80% CI bands)
   - `docs/screenshots/longitudinal-drilldown.svg` (top-10 drilldown table with real projection values)
   SVG is one of the project's declared export formats (requirements: "PDF, print, PNG/SVG").
3. **KPI "Projected FY25-26" card.** Shown as "see chart" label in the preview; the actual projected total visualization lives in the chart overlay + drilldown. Avoided double-counting by not summing projection leaves again in the card. Analyst view flags that the detail is in the drilldown.
4. **Partial-FY handling.** Chart renders a gold `role="status"` banner when the selected (district, statement_type) pair is partial-FY-flagged per `projections.json` `partial_fy_flags` block. Band fill-opacity bumps to 0.22 gold for those series (per `design/tokens.json` `color.data.projection.partial_fy_band`).

### Self-verification results

1. **App renders with no console errors.** `preview_console_logs` (level=error): "No console logs." PASS.
2. **Tokens applied per `preview_inspect`:**
   - `.longitudinal-kpi-card` box-shadow = `rgba(47,61,76,0.08) 0px 4px 8px, rgba(47,61,76,0.06) 0px 2px 4px` → matches `shadow.md`. ✓
   - `.longitudinal-kpi-card` color = `rgb(47, 61, 76)` = `#2F3D4C` = `color.brand.primary`. ✓
   - Font = `Poppins, "Segoe UI", system-ui, sans-serif` = `type.family.body`. ✓
   - Historical-line stroke = `rgb(35, 64, 88)` = `#234058` = `color.data.projection.historical`. ✓
   - H1 font-size = `34px` = `type.scale.3xl`. ✓
3. **Chart shows all FYs + projection visually distinct.** Accessibility snapshot confirms x-axis ticks FY21-22 through FY27-28 (7 years), both historical solid + projected dashed series in legend, 80% CI bands rendered as separate `recharts-area` paths with `fill-opacity=0.2`. PASS.
4. **Drilldown table.** Renders 40 rows with description / latest-FY actual / FY25-26 projection + range / flag; semantic `<caption>`/`<th scope=col>`/`<th scope=row>`/`<td>` confirmed by snapshot (rowheader + columnheader roles).
5. **Responsive.** `preview_resize` mobile 375×812: chart container sized to 327px width, no horizontal overflow, header + KPI cards visible. PASS.
6. **Preview log snippet (after full HMR reload):**
   ```
   (no error-level entries)
   [info] Download the React DevTools for a better development experience...
   (transient Recharts -1×-1 warnings during initial ResponsiveContainer mount — resolved after layout)
   ```

### Screenshots committed

- `docs/screenshots/longitudinal-desktop.svg` — chart, full fidelity SVG at 1295×360, real data paths for Greenville 01.
- `docs/screenshots/longitudinal-drilldown.svg` — drilldown table, top 10 expenditure lines by projected dollar impact.

### Items flagged for Verifier 5

- `preview_screenshot` repeatedly timed out in this environment; verified app state via `preview_snapshot` + `preview_inspect` + `preview_eval` instead. The rasterized PNG variants would be nice-to-have — a Verifier with a working screenshot path can regenerate from the live dev server at `/longitudinal`.
- `theme.js` still exports the original `colors` / `chartColors` shape so existing components (BudgetVsActual, Subledger, etc.) keep working. `colors.border/success/danger` now resolve to the WCAG-AA-compliant tokens.json values; any existing component relying on the prior hex values will render slightly differently.
- `html2pdf.js` adds 3 transitive vulnerability notices at install time (1 high, 2 critical, from its `jsPDF`/`html2canvas` dependency chain). None are runtime-reachable in our usage (we call it dynamically, no untrusted input). Left for Verifier triage.


---

## Phase 6 — Documentation · 2026-04-19 · PASS

**Agent:** Phase 6 Documentation (User Docs Worker + Developer Docs Worker, same session).

### Artifacts produced

| Path | Purpose |
|---|---|
| `README.md` | Elevator pitch, feature list, screenshot, quickstart, pipeline one-liner, doc links, prototype disclaimer. |
| `docs/user-guide.md` | Public-first narrative: what the dashboard shows, district picker, chart legend (historical / projected / CI / partial-FY / insufficient gap), audience toggle, exports, glossary link, FAQ (Richland flat, missing projection, MAPE). |
| `docs/architecture.md` | ASCII component tree, data flow (xlsx → extract → long-format → projections → public/ → lib → components), design-token flow, routing, deployment notes. |
| `docs/data-pipeline.md` | Inputs, command recipe with expected row counts, schema reference, known issues (FY24-25 partial pairs, 190 YoY outliers, COA mismatch), `--districts all` recipe. |
| `docs/modeling.md` | Candidates, auto-selection (LLOO MAPE + linear tiebreak), 80% band construction, partial-FY rule (+25% band, drop FY24-25), backtest protocol, MAPE caveat verbatim, limitations. |
| `docs/contributing.md` | Repo tree, prereqs (Node 18+, Python 3.10+, openpyxl/jsonschema/numpy), end-to-end recipe, lint/build, trunk-based branching, commit conventions, "add a pilot district" recipe. |
| `LICENSE` | MIT License, 2026, "SCDE Finance Dashboard Contributors". |

### Decisions captured

1. **Public-first narrative in user-guide.md.** Phase 1 chose tiered (public default + analyst toggle), so the user guide leads with the default experience and treats the analyst toggle as an add-on; analysts get what they need, but the first read is for citizens.
2. **MAPE caveat is linked, not copied.** Per template instruction, the backtest report's specific numbers are not duplicated into other docs; modeling.md summarizes the caveat and links to `docs/modeling/backtest_report.md` for the tables.
3. **No future-work documentation.** Out-of-scope items (CSV export, authentication, real-time ingestion) are only mentioned where Phase 1 explicitly called them non-goals, never as "coming soon."
4. **Data-pipeline doc documents the actual pipeline shape.** UI-data refresh via `cp` to `dashboard/public/data/` is captured explicitly because the Phase 5 implementation chose `public/` delivery over bundled imports.
5. **Quickstart assumes the prebuilt JSON is checked in.** Per Phase 5, `dashboard/public/data/*.json` ships in-repo, so a user can `npm run dev` without the Python toolchain. The pipeline recipe is separate.

### Deviations from plan

- None of material impact. All seven deliverables written exactly to spec. `README.md` word count is 392 (template did not set a ceiling; figure reported in self-verification below).

### Self-verification

**Reference-check table (every file/dir mentioned in the new docs was grepped against the filesystem):**

| Reference | Found? |
|---|---|
| `docs/screenshots/longitudinal-desktop.svg` | OK |
| `docs/screenshots/longitudinal-drilldown.svg` | OK |
| `docs/user-guide.md`, `docs/architecture.md`, `docs/data-pipeline.md`, `docs/modeling.md`, `docs/contributing.md` | OK (all 5) |
| `docs/discovery/{requirements,glossary,data-inventory}.md` | OK (all 3) |
| `docs/modeling/backtest_report.md` | OK |
| `design/tokens.json`, `design/style-guide.md`, `design/contrast-audit.md` | OK (all 3) |
| `design/mockups/0{1..5}-*.md` | OK (all 5) |
| `data/processed/{schema.json, districts_longitudinal.json, pilot_totals.json, projections_FY2025-26.json, quality_report.md}` | OK (all 5) |
| `scripts/{extract_longitudinal,run_projections,backtest}.py` | OK (all 3) |
| `models/projection.py` | OK |
| `Chart of Accounts.xlsx`, `Auditing/Statements/` | OK (both) |
| `dashboard/{package.json, vite.config.js, eslint.config.js}` | OK (all 3) |
| `dashboard/public/data/{longitudinal, projections, pilot_totals}.json` | OK (all 3) |
| `dashboard/src/{main.jsx, App.jsx, theme.js}` | OK (all 3) |
| `dashboard/src/styles/{tokens.css, print.css}` | OK (both) |
| `dashboard/src/lib/{districtData.js, formatters.js}` | OK (both) |
| `dashboard/src/components/longitudinal/{LongitudinalApp,DistrictSelector,AudienceToggle,KpiStrip,LongitudinalChart,LineItemDrilldown,ExportControls,ProjectionMethodTooltip,InsufficientDataState}.jsx` | OK (all 9) |
| `dashboard/src/data/{chartOfAccounts,coaCombinations}.json` | OK (both) |
| `AGENT_TREE_TEMPLATE.md`, `AGENT_REPORT.md`, `VERIFICATION.md` | OK (all 3) |

Total references checked: ~60 unique filesystem paths. **Zero misses.**

**Broken-link check:** Grepped all `[text](path)` Markdown links in the seven new files and resolved each path relative to its host file. Every link points at an existing file. **Broken-link count: 0.**

**Quickstart walkthrough (mental):**
- `git clone` — generic.
- `cd Finance` — matches working directory.
- `npm install --prefix dashboard` — `dashboard/package.json` present.
- `npm run dev --prefix dashboard` — `dev` script defined as `vite` in `package.json`.
- `http://localhost:5173/longitudinal` — Vite's default port; the `/longitudinal` route is declared in `dashboard/src/App.jsx`.
- Pipeline: `python scripts/extract_longitudinal.py && python scripts/run_projections.py` — both files present and executable.
- All paths referenced in recipes exist; verified above.

**Screenshot presence:** `docs/screenshots/longitudinal-desktop.svg` referenced in `README.md` line 14, file present on disk.

**Word counts (informational):**
- `README.md` — 392 words.
- `docs/user-guide.md` — 781 words.
- `docs/architecture.md` — 567 words.
- `docs/data-pipeline.md` — 699 words.
- `docs/modeling.md` — 870 words.
- `docs/contributing.md` — 703 words.

### Items flagged for the Verifier

- **Out-of-scope root files are unmentioned.** `4-3 FMEDDW.xlsx`, `Detail Transaction Report*.xlsx`, `Agency Master Data.XLSX`, `SCEIS Extracts/`, `Accounting Primer.zip` are flagged in `docs/discovery/data-inventory.md` as "not required for the longitudinal prototype" — intentionally not surfaced in the new docs because Phase 1 put them out of scope. If Phase 7 rescopes, docs will need a mention.
- **Screenshot is SVG, not PNG.** Phase 5 captured SVG due to harness timeouts. `README.md` references the SVG; most Markdown renderers (GitHub, VS Code) render inline SVG fine. If the Verifier has a working PNG harness, rasterizing `longitudinal-desktop.svg` to PNG and swapping the extension in `README.md` would be a trivial improvement.
- **No `Chart of Accounts.xlsx` crosswalk is documented** because none exists yet (Phase 2 deferred this to scope expansion). `data-pipeline.md` notes the mismatch honestly.
