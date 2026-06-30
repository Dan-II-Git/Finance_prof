"""
Phase 3 — backtest
==================

Holds out FY2024-25 for non-partial series, trains on the pre-holdout FYs present in the active dataset (FY2022-23..FY2023-24 after FY2021-22 was excluded),
and compares the predicted FY2024-25 value to actual.

Outputs ``docs/modeling/backtest_report.md`` with per-district,
per-revenue-source, and per-top-level-function aggregations, plus a method-
mix table and a skipped count.

Metrics
-------
- MAPE: mean( |actual - predicted| / |actual| ) for rows with |actual| > 0
- RMSE: sqrt( mean( (actual - predicted)^2 ) ) weighted by |actual|
  (i.e. dollar-weighted squared error).

CLI
---
    python scripts/backtest.py
"""

from __future__ import annotations

import json
import math
import sys
from collections import defaultdict
from pathlib import Path

import numpy as np

_HERE = Path(__file__).resolve().parent
_ROOT = _HERE.parent
sys.path.insert(0, str(_ROOT))

from models.projection import fit_and_project  # noqa: E402
from scripts.run_projections import compute_partial_fy_flags  # noqa: E402

# Full history list the script is aware of. The actual active FYs are
# whatever appears in data/processed/districts_longitudinal.json —
# FY2021-22 has been excluded from the active dataset; the lookup still
# works because missing FYs just return None.
HISTORY_FYS = ["FY2021-22", "FY2022-23", "FY2023-24", "FY2024-25"]
TRAIN_FYS = HISTORY_FYS[:3]  # training window: pre-holdout years
HOLDOUT_FY = HISTORY_FYS[3]  # FY24-25

INPUT = _ROOT / "data" / "processed" / "districts_longitudinal.json"
OUTPUT = _ROOT / "docs" / "modeling" / "backtest_report.md"


def _revenue_source_bucket(code: str) -> str:
    """Top-level revenue bucket from a revenue code.

    The SCDE chart of accounts uses 1000/2000/3000/4000/5000 as top-level
    source categories; many codes are 4-digit sub-lines (e.g. 1130, 3310).
    Bucket by the thousands digit.
    """
    if not code:
        return "unknown"
    # pick the leading digits
    digits = ""
    for ch in code:
        if ch.isdigit():
            digits += ch
        else:
            break
    if not digits:
        return "unknown"
    try:
        n = int(digits)
    except ValueError:
        return "unknown"
    bucket = (n // 1000) * 1000
    return str(bucket) if bucket >= 1000 else "0"


def _function_bucket(code: str) -> str:
    """Top-level expenditure function bucket (hundreds).

    Function codes use a 3-digit hierarchy: 100 Instruction, 200 Support
    services, 300 Community, 400 non-programmed charges, 500 debt service,
    etc. Many detail rows are 4-digit (e.g. 1110). Bucket by the hundreds.
    """
    if not code:
        return "unknown"
    digits = ""
    for ch in code:
        if ch.isdigit():
            digits += ch
        else:
            break
    if not digits:
        return "unknown"
    try:
        n = int(digits)
    except ValueError:
        return "unknown"
    bucket = (n // 100) * 100
    return str(bucket) if bucket >= 100 else "0"


def _weighted_metrics(rows):
    """Compute MAPE (unweighted, |actual|>0) and dollar-weighted RMSE."""
    actual = np.array([r["actual"] for r in rows], dtype=float)
    pred = np.array([r["predicted"] for r in rows], dtype=float)
    # MAPE over non-zero-actual rows
    mask = np.abs(actual) > 1e-9
    if np.any(mask):
        mape = float(np.mean(np.abs((actual[mask] - pred[mask]) / actual[mask])))
    else:
        mape = float("nan")
    # Weighted RMSE by |actual|
    weights = np.abs(actual)
    if weights.sum() > 0:
        sq = (actual - pred) ** 2
        wrmse = float(math.sqrt(float(np.sum(weights * sq) / weights.sum())))
    else:
        wrmse = float("nan")
    return mape, wrmse, int(mask.sum()), len(rows)


def main():
    with open(INPUT, "r", encoding="utf-8") as f:
        records = json.load(f)

    partial_flags = compute_partial_fy_flags(records)

    # Group by (district, statement_type, code)
    grouped = defaultdict(dict)
    for r in records:
        key = (r["district"], r["statement_type"], r["code"])
        grouped[key][r["fiscal_year"]] = r.get("amount")

    scored = []  # list of dicts: district, statement_type, code, actual, predicted, method
    skipped_partial = 0
    method_counter = defaultdict(int)
    skipped_no_actual = 0
    skipped_insufficient = 0

    for (district, st, code), fy_map in grouped.items():
        if partial_flags.get(f"{district}|{st}"):
            skipped_partial += 1
            continue
        actual = fy_map.get(HOLDOUT_FY)
        if actual is None:
            skipped_no_actual += 1
            continue

        train_values = [fy_map.get(fy) for fy in TRAIN_FYS]
        # Project ONE step ahead; the horizon label doesn't matter here.
        result = fit_and_project(
            train_values,
            forward=1,
            series_meta={
                "horizon_fys": [HOLDOUT_FY],
                "partial_fy_adjustment": False,
            },
        )
        method_counter[result["method"]] += 1
        if result["method"] == "insufficient_data":
            skipped_insufficient += 1
            continue
        pred = result["projections"][0]["point"]
        if pred is None or not math.isfinite(pred):
            skipped_insufficient += 1
            continue

        scored.append(
            {
                "district": district,
                "statement_type": st,
                "code": code,
                "actual": float(actual),
                "predicted": float(pred),
                "method": result["method"],
            }
        )

    # ---- Aggregates ----
    per_district = defaultdict(list)
    per_rev_source = defaultdict(list)
    per_func = defaultdict(list)

    for row in scored:
        per_district[row["district"]].append(row)
        if row["statement_type"] == "revenue":
            per_rev_source[_revenue_source_bucket(row["code"])].append(row)
        else:
            per_func[_function_bucket(row["code"])].append(row)

    # ---- Render markdown ----
    lines = []
    lines.append("# Phase 3 Backtest Report\n")
    lines.append("Held out FY2024-25 for non-partial series; trained on "
                 "FY2022-23..FY2023-24 and projected one step ahead. "
                 "Metrics are MAPE (unweighted over |actual|>0 rows) and "
                 "dollar-weighted RMSE (weights = |actual|). With only 2 "
                 "training points exp-smoothing is ineligible (needs ≥3), "
                 "so the backtest method mix is linear + CAGR only.\n")
    lines.append(f"- Series scored: **{len(scored)}**")
    lines.append(f"- Skipped (partial-FY flag): **{skipped_partial}**")
    lines.append(f"- Skipped (no FY24-25 actual): **{skipped_no_actual}**")
    lines.append(f"- Skipped (insufficient data / non-finite): **{skipped_insufficient}**")
    lines.append("")

    # Overall
    overall_mape, overall_wrmse, n_mape, n_total = _weighted_metrics(scored)
    lines.append("## Overall\n")
    lines.append(f"- MAPE (n={n_mape}/{n_total}): **{overall_mape:.4f}**  (= {overall_mape*100:.2f}%)")
    lines.append(f"- Dollar-weighted RMSE: **${overall_wrmse:,.0f}**")
    lines.append("")
    lines.append(
        "> **Reading MAPE in this report.** MAPE divides the error by the "
        "actual value, so any series whose actual FY2024-25 amount is close "
        "to zero produces enormous percentage errors even when the dollar "
        "error is trivial. The headline MAPE is dominated by these "
        "small-denominator rows. For the cleaner accuracy signal, read the "
        "**dollar-weighted RMSE** — it answers \"how wrong, in dollars, "
        "weighted by series size.\" Per-district MAPEs should be read the "
        "same way: treat wRMSE as primary, MAPE as a tail-risk diagnostic."
    )
    lines.append("")

    # Per district
    lines.append("## Per district\n")
    lines.append("| District | n | MAPE | Weighted RMSE ($) |")
    lines.append("|---|---:|---:|---:|")
    for district, rows in sorted(per_district.items()):
        m, w, nm, nt = _weighted_metrics(rows)
        m_s = f"{m*100:.2f}%" if math.isfinite(m) else "n/a"
        w_s = f"${w:,.0f}" if math.isfinite(w) else "n/a"
        lines.append(f"| {district} | {nt} | {m_s} | {w_s} |")
    lines.append("")

    # Per revenue source (1000/2000/3000/4000/5000)
    lines.append("## Per revenue source (top-level bucket)\n")
    lines.append("| Source bucket | n | MAPE | Weighted RMSE ($) |")
    lines.append("|---|---:|---:|---:|")
    for bucket, rows in sorted(per_rev_source.items()):
        m, w, nm, nt = _weighted_metrics(rows)
        m_s = f"{m*100:.2f}%" if math.isfinite(m) else "n/a"
        w_s = f"${w:,.0f}" if math.isfinite(w) else "n/a"
        lines.append(f"| {bucket} | {nt} | {m_s} | {w_s} |")
    lines.append("")

    # Per top-level function
    lines.append("## Per expenditure function (top-level bucket)\n")
    lines.append("| Function bucket | n | MAPE | Weighted RMSE ($) |")
    lines.append("|---|---:|---:|---:|")
    for bucket, rows in sorted(per_func.items()):
        m, w, nm, nt = _weighted_metrics(rows)
        m_s = f"{m*100:.2f}%" if math.isfinite(m) else "n/a"
        w_s = f"${w:,.0f}" if math.isfinite(w) else "n/a"
        lines.append(f"| {bucket} | {nt} | {m_s} | {w_s} |")
    lines.append("")

    # Method mix
    lines.append("## Method mix (backtest)\n")
    lines.append("| Method | Count |")
    lines.append("|---|---:|")
    for name in ("linear", "cagr", "exp_smoothing", "insufficient_data"):
        lines.append(f"| {name} | {method_counter.get(name, 0)} |")
    lines.append("")

    # Spot-checks: 3 series (one linear, one CAGR, one insufficient)
    lines.append("## Spot-checks\n")
    picked = {"linear": None, "cagr": None, "insufficient": None}
    # find insufficient in full grouped set
    for (district, st, code), fy_map in grouped.items():
        vals = [fy_map.get(fy) for fy in TRAIN_FYS]
        non_null = [v for v in vals if v is not None]
        if picked["insufficient"] is None and len(non_null) < 2:
            picked["insufficient"] = {
                "district": district, "statement_type": st, "code": code,
                "train": vals, "result": None,
            }
            break
    # find first linear and first cagr from scored
    for row in scored:
        if picked["linear"] is None and row["method"] == "linear":
            picked["linear"] = row
        if picked["cagr"] is None and row["method"] == "cagr":
            picked["cagr"] = row
        if picked["linear"] and picked["cagr"]:
            break

    for label, pick in picked.items():
        lines.append(f"### Spot-check: {label}\n")
        if pick is None:
            lines.append("_no candidate found_\n")
            continue
        if label == "insufficient":
            lines.append(f"- District: `{pick['district']}`")
            lines.append(f"- Statement: `{pick['statement_type']}`")
            lines.append(f"- Code: `{pick['code']}`")
            lines.append(f"- Training values (FY22-23..FY23-24): `{pick['train']}`")
            lines.append("- Method: `insufficient_data` (fewer than 2 non-null points)")
            lines.append("")
        else:
            lines.append(f"- District: `{pick['district']}`")
            lines.append(f"- Statement: `{pick['statement_type']}`")
            lines.append(f"- Code: `{pick['code']}`")
            lines.append(f"- Actual FY24-25: `{pick['actual']:,.0f}`")
            lines.append(f"- Predicted FY24-25: `{pick['predicted']:,.2f}`")
            err = (pick['predicted'] - pick['actual'])
            if abs(pick['actual']) > 0:
                pct = err / pick['actual'] * 100
                lines.append(f"- Error: `{err:,.2f}` (`{pct:.2f}%`)")
            else:
                lines.append(f"- Error: `{err:,.2f}` (actual is zero)")
            lines.append("")

    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text("\n".join(lines), encoding="utf-8")
    print(f"[backtest] wrote {OUTPUT}")
    print(f"[backtest] scored={len(scored)} skipped_partial={skipped_partial} "
          f"skipped_no_actual={skipped_no_actual} skipped_insufficient={skipped_insufficient}")
    print(f"[backtest] overall MAPE={overall_mape*100:.2f}% wRMSE=${overall_wrmse:,.0f}")


if __name__ == "__main__":
    main()
