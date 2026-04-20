# Rerun Log — 2026-04-19

Scope-reduced re-execution of the agent tree. Trigger: user directive "rerun but do not use 21-22 data".

## Scope change (single)
Exclude **FY2021-22** from the active dataset. Workbooks remain on disk in `Auditing/Statements/` for audit. Active FYs are now FY2022-23, FY2023-24, FY2024-25.

## Files modified

### Scripts
- `scripts/extract_longitudinal.py` — added `--exclude-fy` (repeatable) flag; `compute_yoy_outliers` now derives FY list from the data instead of hardcoding.
- `scripts/backtest.py` — hardcoded report header + spot-check labels updated for the new training window; the MAPE-small-denominator caveat is now emitted unconditionally by the script (so it persists through reruns).

### Data (regenerated)
- `data/processed/districts_longitudinal.json` — 7,940 → **5,955** rows.
- `data/processed/pilot_totals.json` — 40 → **30** totals.
- `data/processed/projections_FY2025-26.json` — rewritten (still 1,980 series; 3 horizon years).
- `data/processed/quality_report.md` — rewritten; YoY outlier count 190 → **93**.
- `docs/modeling/backtest_report.md` — rewritten.
- `dashboard/public/data/{longitudinal,projections,pilot_totals}.json` — synced from `data/processed/`.

### Copy updates
- `README.md` — feature-list line + elevator pitch now say "past three years", FY2022-23 start, FY21-22 exclusion note.
- `docs/user-guide.md` — intro + "What the dashboard shows" bullet updated.
- `docs/data-pipeline.md` — inputs list, command recipe, expected counts table all updated (5,955 rows, 30 totals, `--exclude-fy` flag in recipe).
- `docs/modeling.md` — intro + linear-OLS training-point note updated.
- `docs/discovery/requirements.md` — added a Post-Discovery Decision record with date, rationale, impact, and reversibility instructions.
- `docs/discovery/data-inventory.md` — added "Active dataset scope" callout.
- `docs/contributing.md` — repo-layout tree annotates FY21-22 exclusion.
- `dashboard/src/components/longitudinal/InsufficientDataState.jsx` — "need 4 FYs" → "need at least 2 non-null FYs".
- `dashboard/src/components/longitudinal/LongitudinalApp.jsx` — header tagline and footer updated.

## Key metric diffs (before → after)

| Metric | Before (4 FYs) | After (3 FYs) |
|---|---:|---:|
| Long-format rows | 7,940 | 5,955 |
| Pilot totals | 40 | 30 |
| Projection series | 1,980 | 1,980 (unchanged) |
| Insufficient-data series | 306 | 306 |
| Non-partial backtest series | 780 | 780 |
| Overall backtest MAPE | 717.81% | 821.46% |
| Overall backtest wRMSE | $162,835,209 | $28,743,616 |
| Greenville 01 MAPE (backtest) | 81.87% | **51.61%** |
| Greenville 01 wRMSE | $172,858,644 | **$25,622,279** |
| Abbeville 60 MAPE | 1549.23% | 1813.57% |
| Abbeville 60 wRMSE | $10,990,245 | $84,972,622 |
| SC Public Charter MAPE | 653.42% | 770.61% |
| SC Public Charter wRMSE | $28,842,941 | $15,880,688 |
| YoY outlier count | 190 | **93** |

**Method mix (full projection run) — before → after:**
- linear: 916 → **956**
- cagr: 211 → **447** (more than doubled)
- exp_smoothing: 547 → **271** (halved; needs ≥3 training points which is now rare)
- insufficient_data: 306 → 306

**Method mix (backtest holdout) — before → after:**
- linear: dominant → **441**
- cagr: → **312**
- exp_smoothing: small → **27** (near-zero eligibility with 2-point training)

## Observations worth reviewing

1. **Greenville 01 accuracy improved** with the shorter window — MAPE fell from 82% to 52%, wRMSE from $173M to $26M. Dropping the atypical FY21-22 may remove an outlier that was degrading the fit for steady-growth series.
2. **Abbeville 60 wRMSE jumped** 8× while MAPE stayed in the "small-denominator tail" range — this is worth a closer look. May indicate that for sparse small-dollar line items, a 3-point window amplifies variance in specific big-ticket codes.
3. **CAGR share doubled** in the full projection run. CAGR is stable on 3 points where exp-smoothing (needing 3 minimum and ideally more) loses eligibility. Reasonable behavior; check that CAGR picks aren't showing implausible compounding on noisy small-dollar series.
4. The **MAPE caveat** is now a permanent part of the backtest report, not an after-the-fact edit.

## Not touched (intentionally)

- `AGENT_REPORT.md`, `VERIFICATION.md`, `AGENT_TREE_TEMPLATE.md`, `AGENT_REPORT_PHASE7.md` — frozen audit trail.
- Design tokens / mockups — no visual changes needed for this scope change.
- CI workflow — still valid; data-smoke job asserts the same coverage invariants.
- FY2021-22 xlsx files — left on disk.

## Branch state

- Branch: `rerun-exclude-fy21-22` off `main`.
- Commits: (none yet — orchestrator commits after preview verification).

## Preview verification

See AGENT_REPORT addendum entry below the signature line in a subsequent commit, or run `npm run dev --prefix dashboard` and visit `/longitudinal`. Expected:
- X-axis shows FY22-23, FY23-24, FY24-25, FY25-26, FY26-27, FY27-28 (no FY21-22 tick).
- KPI strip "Projected FY25-26 Revenue" reflects the new projection values.
- Footer text reads "Data FY2022-23 through FY2024-25…".
- Drilldown table "Method" column (analyst view) shows fewer exp_smoothing entries relative to the prior run.
