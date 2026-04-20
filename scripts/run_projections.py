"""
Phase 3 — run projections
=========================

Reads ``data/processed/districts_longitudinal.json``, groups by
(district, statement_type, code), invokes ``models.projection.fit_and_project``
on each series, and writes ``data/processed/projections_FY2025-26.json``.

CLI
---
    python scripts/run_projections.py
"""

from __future__ import annotations

import datetime as dt
import json
import os
import sys
from collections import defaultdict
from pathlib import Path

# Ensure the project root is importable when run as a script.
_HERE = Path(__file__).resolve().parent
_ROOT = _HERE.parent
sys.path.insert(0, str(_ROOT))

from models.projection import fit_and_project  # noqa: E402

HISTORY_FYS = ["FY2021-22", "FY2022-23", "FY2023-24", "FY2024-25"]
HORIZON_FYS = ["FY2025-26", "FY2026-27", "FY2027-28"]

INPUT = _ROOT / "data" / "processed" / "districts_longitudinal.json"
OUTPUT = _ROOT / "data" / "processed" / "projections_FY2025-26.json"


def compute_partial_fy_flags(records):
    """Return {'<district>|<statement_type>': True} for any pair where
    FY24-25 total / FY23-24 total < 0.5."""
    totals = defaultdict(lambda: defaultdict(float))
    for r in records:
        amt = r.get("amount")
        if amt is None:
            continue
        key = (r["district"], r["statement_type"])
        totals[key][r["fiscal_year"]] += float(amt)
    flags = {}
    for (district, st), fys in totals.items():
        prev = fys.get("FY2023-24", 0.0)
        cur = fys.get("FY2024-25", 0.0)
        if prev > 0:
            ratio = cur / prev
            if ratio < 0.5:
                flags[f"{district}|{st}"] = True
    return flags


def main():
    with open(INPUT, "r", encoding="utf-8") as f:
        records = json.load(f)

    partial_flags = compute_partial_fy_flags(records)

    # Group by (district, statement_type, code); also remember description.
    grouped = defaultdict(dict)  # key -> {fy: amount, '_desc': desc}
    for r in records:
        key = (r["district"], r["statement_type"], r["code"])
        grouped[key].setdefault("_desc", r.get("code_description"))
        # prefer first non-null description seen
        if not grouped[key].get("_desc") and r.get("code_description"):
            grouped[key]["_desc"] = r.get("code_description")
        grouped[key][r["fiscal_year"]] = r.get("amount")

    series_out = []
    method_counter = defaultdict(int)
    for (district, st, code), payload in sorted(grouped.items()):
        hist = [
            {"fy": fy, "amount": payload.get(fy)}
            for fy in HISTORY_FYS
        ]
        series_values = [h["amount"] for h in hist]
        partial = partial_flags.get(f"{district}|{st}", False)
        result = fit_and_project(
            series_values,
            forward=len(HORIZON_FYS),
            series_meta={
                "horizon_fys": HORIZON_FYS,
                "partial_fy_adjustment": partial,
            },
        )
        method_counter[result["method"]] += 1
        series_out.append(
            {
                "district": district,
                "statement_type": st,
                "code": code,
                "code_description": payload.get("_desc"),
                "history": hist,
                "method": result["method"],
                "in_sample_mape": result["in_sample_mape"],
                "partial_fy_adjustment": result["partial_fy_adjustment"],
                "projections": result["projections"],
            }
        )

    out = {
        "generated_at": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
        "horizon_years": HORIZON_FYS,
        "partial_fy_flags": partial_flags,
        "method_mix": dict(method_counter),
        "series_count": len(series_out),
        "series": series_out,
    }

    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    with open(OUTPUT, "w", encoding="utf-8") as f:
        json.dump(out, f, indent=2)

    # Self-verification summary to stdout
    total = len(series_out)
    null_points = sum(
        1 for s in series_out for p in s["projections"] if p["point"] is None
    )
    non_monotone = 0
    for s in series_out:
        for p in s["projections"]:
            if p["point"] is None:
                continue
            if not (p["lower_80"] <= p["point"] <= p["upper_80"]):
                non_monotone += 1
    print(f"[run_projections] wrote {OUTPUT}")
    print(f"[run_projections] series: {total}")
    print(f"[run_projections] null points: {null_points}")
    print(f"[run_projections] lower<=point<=upper violations: {non_monotone}")
    print(f"[run_projections] method mix: {dict(method_counter)}")
    print(f"[run_projections] partial flags: {partial_flags}")


if __name__ == "__main__":
    main()
