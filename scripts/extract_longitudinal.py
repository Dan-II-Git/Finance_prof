#!/usr/bin/env python3
"""extract_longitudinal.py

Phase 2 Data Engineering worker (Extraction + Normalization).

Reads the eight SCDE statement workbooks in Auditing/Statements/ and emits
canonical long-format JSON plus a compact pilot-totals aggregate.

Usage:
    python scripts/extract_longitudinal.py
    python scripts/extract_longitudinal.py --districts all
    python scripts/extract_longitudinal.py --districts pilot
    python scripts/extract_longitudinal.py --districts "Greenville 01,Charleston 01"
    python scripts/extract_longitudinal.py --exclude-fy FY2021-22
    python scripts/extract_longitudinal.py --exclude-fy FY2021-22 --exclude-fy FY2022-23

Outputs (relative to repo root):
    data/processed/districts_longitudinal.json
    data/processed/pilot_totals.json
    data/processed/quality_report.md

See data/processed/schema.json for the canonical field contract.
"""
from __future__ import annotations

import argparse
import json
import os
import sys
from collections import defaultdict
from openpyxl.utils import get_column_letter
import openpyxl

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

PILOT_DISTRICTS = [
    "Greenville 01",
    "Charleston 01",
    "Richland 01",
    "Abbeville 60",
    "SC Public Charter School District",
]

# (relative_path, sheet_name, statement_type, fiscal_year, total_row)
#   total_row = 1-indexed row where "TOTAL (REVENUE|EXPENDITURES)" lives for
#   reconciliation. These sheet layouts are stable across all 4 FYs.
WORKBOOKS = [
    ("Auditing/Statements/Revenue FY2021-22.xlsx",     "Revenues",     "revenue",     "FY2021-22", 273),
    ("Auditing/Statements/Revenue FY2022-23.xlsx",     "Revenues",     "revenue",     "FY2022-23", 273),
    ("Auditing/Statements/Revenue FY2023-24.xlsx",     "Revenues",     "revenue",     "FY2023-24", 273),
    ("Auditing/Statements/Revenue FY2024-25.xlsx",     "Revenues",     "revenue",     "FY2024-25", 273),
    ("Auditing/Statements/Expenditure FY2021-22.xlsx", "Expenditures", "expenditure", "FY2021-22", 144),
    ("Auditing/Statements/Expenditure FY2022-23.xlsx", "Expenditures", "expenditure", "FY2022-23", 144),
    ("Auditing/Statements/Expenditure FY2023-24.xlsx", "Expenditures", "expenditure", "FY2023-24", 144),
    ("Auditing/Statements/Expenditure FY2024-25.xlsx", "Expenditures", "expenditure", "FY2024-25", 144),
]

SUBTOTAL_SENTINELS = {"****", "***"}
HEADER_ROW = 3
FIRST_DISTRICT_COL = 3   # col C
FIRST_DATA_ROW = 4


def resolve_districts(arg: str, all_headers: list[str]) -> list[str]:
    if arg == "all":
        return all_headers
    if arg == "pilot":
        return PILOT_DISTRICTS
    # comma list
    wanted = [d.strip() for d in arg.split(",") if d.strip()]
    missing = [d for d in wanted if d not in all_headers]
    if missing:
        sys.stderr.write(
            f"WARN: requested districts not in header row: {missing}\n"
        )
    return [d for d in wanted if d in all_headers]


def extract_workbook(rel_path, sheet_name, stmt_type, fy, total_row,
                     wanted_districts):
    """Yield long-format dicts plus a totals dict for this workbook."""
    full = os.path.join(REPO_ROOT, rel_path)
    wb = openpyxl.load_workbook(full, data_only=True, read_only=False)
    ws = wb[sheet_name]

    # Build header map: district name -> column index (1-indexed)
    headers = {}
    for c in range(FIRST_DISTRICT_COL, ws.max_column + 1):
        name = ws.cell(HEADER_ROW, c).value
        if name is None:
            continue
        headers[str(name).strip()] = c

    # Filter to wanted
    selected = [(d, headers[d]) for d in wanted_districts if d in headers]
    missing = [d for d in wanted_districts if d not in headers]

    long_rows = []
    totals = []  # (district, fiscal_year, statement_type, total_from_sheet)
    sum_of_roots = {}  # (district) -> sum for reconciliation

    # Build a list of data rows (skip totals rows)
    data_row_indices = []
    for r in range(FIRST_DATA_ROW, ws.max_row + 1):
        code = ws.cell(r, 1).value
        desc = ws.cell(r, 2).value
        if code is None and desc is None:
            continue
        code_str = str(code).strip() if code is not None else ""
        if code_str in SUBTOTAL_SENTINELS:
            continue
        data_row_indices.append((r, code_str, str(desc).strip() if desc else ""))

    for district, col in selected:
        col_letter = get_column_letter(col)
        root_sum = 0
        for r, code_str, desc in data_row_indices:
            raw = ws.cell(r, col).value
            if raw is None or raw == "":
                amount = None
            else:
                try:
                    amount = float(raw)
                except (TypeError, ValueError):
                    amount = None

            row = {
                "district": district,
                "fiscal_year": fy,
                "statement_type": stmt_type,
                "code": code_str,
                "code_description": desc,
                "object_code": None,
                "function_code": code_str if stmt_type == "expenditure" else None,
                "revenue_source": code_str if stmt_type == "revenue" else None,
                "cost_center": None,
                "amount": amount,
                "source_file": rel_path.replace("\\", "/"),
                "source_sheet": sheet_name,
                "source_cell": f"{sheet_name}!{col_letter}{r}",
            }
            long_rows.append(row)

            # For the root-level-sum reconciliation: sum ONLY top-level codes
            # (revenue: 1000,2000,3000,4000,5000 series roots); for expenditure
            # summary, the single "TOTAL" row is the authoritative total.
            # We just record all non-null amounts; actual reconciliation is
            # against the sheet's explicit TOTAL row.

        # Pull authoritative total from the total row
        total_val = ws.cell(total_row, col).value
        try:
            total_val = float(total_val) if total_val is not None else None
        except (TypeError, ValueError):
            total_val = None

        totals.append({
            "district": district,
            "fiscal_year": fy,
            "statement_type": stmt_type,
            "total": total_val,
            "total_source_cell": f"{sheet_name}!{col_letter}{total_row}",
        })

    return long_rows, totals, missing


def compute_reconciliation(long_rows, totals):
    """For each (district, fy, stmt) triple, compare sum-of-root-codes to
    the authoritative TOTAL row.

    Revenue root codes (non-subtotal, top-level): 1000, 2000, 3000, 4000,
    5100, 5200, 5300, 5400, 5500, 5600, 5900, 5999. These appear as
    section headers but each has a corresponding subtotal row with '****'
    which we exclude. However the TOTAL REVENUE ALL SOURCES row (273) is
    the authoritative reconcile target, and the non-subtotal rows contain
    only leaf codes, NOT section headers (section-header rows like 1000
    have no data — amount is null).

    So we reconcile using only leaf rows: sum(amount) over leaf codes
    (the section-header rows have null amounts and drop out naturally).
    But we must avoid summing intermediate-level rows that roll up leaves.

    Simpler and correct: the section-HEADER rows (e.g. 1100 'Taxes
    Levied/Assessed by the LEA') have null amounts in the source and
    therefore contribute 0 to the sum. Only LEAF codes (like 1110) carry
    values. So sum(all non-null amounts) equals TOTAL for each triple
    assuming the source is consistent. We verify this empirically.
    """
    totals_map = {(t["district"], t["fiscal_year"], t["statement_type"]): t for t in totals}
    sums = defaultdict(float)
    for r in long_rows:
        if r["amount"] is not None:
            sums[(r["district"], r["fiscal_year"], r["statement_type"])] += r["amount"]

    recon = []
    for key, t in totals_map.items():
        computed = sums.get(key, 0.0)
        source = t["total"]
        if source is None or source == 0:
            pct_err = None
        else:
            pct_err = abs(computed - source) / abs(source) * 100.0
        recon.append({
            "district": key[0],
            "fiscal_year": key[1],
            "statement_type": key[2],
            "computed_sum": computed,
            "source_total": source,
            "delta": (computed - source) if source is not None else None,
            "pct_error": pct_err,
            "source_cell": t["total_source_cell"],
        })
    return recon


def compute_yoy_outliers(long_rows, threshold_pct=100.0):
    """Flag |YoY %| > threshold_pct for each (district, statement, code) across the FYs present."""
    series = defaultdict(dict)
    present_fys = set()
    for r in long_rows:
        key = (r["district"], r["statement_type"], r["code"], r["code_description"])
        series[key][r["fiscal_year"]] = r["amount"]
        present_fys.add(r["fiscal_year"])

    fys = sorted(present_fys)
    outliers = []
    for key, by_fy in series.items():
        for i in range(1, len(fys)):
            prev = by_fy.get(fys[i - 1])
            cur = by_fy.get(fys[i])
            if prev in (None, 0) or cur is None:
                continue
            yoy = (cur - prev) / abs(prev) * 100.0
            if abs(yoy) > threshold_pct:
                outliers.append({
                    "district": key[0],
                    "statement_type": key[1],
                    "code": key[2],
                    "code_description": key[3],
                    "from_fy": fys[i - 1],
                    "to_fy": fys[i],
                    "from_amount": prev,
                    "to_amount": cur,
                    "yoy_pct": yoy,
                })
    return outliers


def unknown_codes(long_rows):
    """Compare row codes to dashboard chartOfAccounts.json GL accounts.
    The COA is GL-based (10-digit account numbers) while Statements codes
    are 3-4-digit function/source codes. We report this mismatch explicitly
    rather than flagging every row as unknown.
    """
    coa_path = os.path.join(REPO_ROOT, "dashboard", "src", "data", "chartOfAccounts.json")
    try:
        with open(coa_path, "r", encoding="utf-8") as f:
            coa = json.load(f)
    except Exception as e:
        return {"error": str(e), "matched": 0, "unmatched_unique_codes": []}
    coa_codes = set()
    for rec in coa:
        gl = rec.get("glAccount")
        if gl:
            coa_codes.add(str(gl))
    stmt_codes = {(r["statement_type"], r["code"]) for r in long_rows}
    matched = sum(1 for _, c in stmt_codes if c in coa_codes)
    unmatched = sorted({c for _, c in stmt_codes if c not in coa_codes})
    return {
        "coa_source": "dashboard/src/data/chartOfAccounts.json",
        "coa_type": "GL account (10-digit) — not function/source codes",
        "stmt_unique_codes": len(stmt_codes),
        "matched_in_coa": matched,
        "unmatched_unique_codes_count": len(unmatched),
        "note": ("Statements workbooks key on 3-4 digit revenue-source and "
                 "expenditure-function codes. dashboard/src/data/chartOfAccounts.json "
                 "is a GL-account catalog (10-digit glAccount numbers) and therefore "
                 "does not directly reconcile code-for-code with Statement codes. "
                 "No rows are dropped. A richer crosswalk must come from "
                 "'Chart of Accounts.xlsx' or the FY25-26 Financial Accounting "
                 "Handbook when Phase 5 widens scope."),
    }


def write_quality_report(path, recon, outliers, unknown, district_scope,
                         workbook_count, row_count, missing_by_wb):
    max_err = max((r["pct_error"] for r in recon if r["pct_error"] is not None), default=0)
    failing = [r for r in recon if r["pct_error"] is not None and r["pct_error"] > 0.5]
    lines = [
        "# Phase 2 Quality Report",
        "",
        f"**Generated by:** `scripts/extract_longitudinal.py`",
        f"**Districts in scope:** {len(district_scope)} ({', '.join(district_scope)})",
        f"**Workbooks processed:** {workbook_count}",
        f"**Long-format rows emitted:** {row_count}",
        "",
        "## 1. Reconciliation (sum of leaf amounts vs. sheet TOTAL row)",
        "",
        "For each (district, fiscal_year, statement_type) triple we sum all non-null",
        "amounts in the long-format emission and compare to the authoritative",
        "'TOTAL REVENUE ALL SOURCES' (Revenues!…273) or 'TOTAL EXPENDITURES'",
        "(Expenditures!…144) cell in the source workbook. Acceptance threshold: 0.5%.",
        "",
        "Derivation note: Section-header rows in the Statements (e.g., '1000 Revenue from",
        "Local Sources', '1100 Taxes Levied/Assessed by the LEA') have null values in the",
        "source (the populated rollup sits in adjacent '****' subtotal rows which we",
        "excluded). So summing all non-null amounts across non-sentinel leaf rows yields",
        "the authoritative total without double-counting.",
        "",
        f"**Max pct_error observed:** {max_err:.6f}%",
        f"**Triples exceeding 0.5% threshold:** {len(failing)}",
        f"**Overall status:** {'PASS' if len(failing) == 0 else 'FAIL'}",
        "",
        "| District | FY | Stmt | Computed | Source TOTAL | Delta | % err |",
        "|---|---|---|---:|---:|---:|---:|",
    ]
    for r in sorted(recon, key=lambda x: (x["district"], x["statement_type"], x["fiscal_year"])):
        src = f"{r['source_total']:,.0f}" if r["source_total"] is not None else "null"
        comp = f"{r['computed_sum']:,.2f}"
        delta = f"{r['delta']:,.2f}" if r["delta"] is not None else "n/a"
        pct = f"{r['pct_error']:.6f}%" if r["pct_error"] is not None else "n/a"
        lines.append(f"| {r['district']} | {r['fiscal_year']} | {r['statement_type']} | "
                     f"{comp} | {src} | {delta} | {pct} |")

    lines += [
        "",
        "## 2. District-name normalization",
        "",
        "Pilot districts were matched verbatim against row-3 headers in all 8 workbooks.",
        "No whitespace, casing, or spelling variants required normalization. Missing-per-workbook:",
    ]
    if any(missing_by_wb.values()):
        for wb, miss in missing_by_wb.items():
            if miss:
                lines.append(f"- {wb}: {miss}")
    else:
        lines.append("- (none — all pilot districts present in all 8 workbooks)")

    lines += [
        "",
        "## 3. Code reconciliation vs. chartOfAccounts.json",
        "",
        f"- COA source: `{unknown['coa_source']}`",
        f"- COA type: {unknown['coa_type']}",
        f"- Unique Statement codes encountered: {unknown['stmt_unique_codes']}",
        f"- Matched in COA: {unknown['matched_in_coa']}",
        f"- Unmatched: {unknown['unmatched_unique_codes_count']}",
        "",
        f"> {unknown['note']}",
        "",
        "## 4. Year-over-year outliers (|YoY %| > 100%)",
        "",
        f"**Count:** {len(outliers)}",
        "",
        "| District | Stmt | Code | Description | From FY | To FY | From $ | To $ | YoY % |",
        "|---|---|---|---|---|---|---:|---:|---:|",
    ]
    for o in sorted(outliers, key=lambda x: (-abs(x["yoy_pct"]), x["district"], x["code"]))[:200]:
        lines.append(f"| {o['district']} | {o['statement_type']} | {o['code']} | "
                     f"{o['code_description'][:60]} | {o['from_fy']} | {o['to_fy']} | "
                     f"{o['from_amount']:,.0f} | {o['to_amount']:,.0f} | {o['yoy_pct']:+.1f}% |")
    if len(outliers) > 200:
        lines.append(f"| … | | | | | | | | ({len(outliers)-200} more rows omitted) |")

    lines += [
        "",
        "## 5. Totals-derivation methodology",
        "",
        "- `pilot_totals.json` contains one record per (district, FY, statement_type)",
        "  quadruple. The `total` field is read directly from the authoritative",
        "  source-cell (Revenues!…273 or Expenditures!…144) — NOT summed from rows.",
        "  This avoids any risk of double-counting section subtotals.",
        "- `districts_longitudinal.json` excludes rows where column A equals '****' or",
        "  '***' (sentinel subtotal markers) for the same reason.",
        "- Blank cells are emitted as `amount: null` (not 0) to preserve the source's",
        "  accounting distinction between 'not reported' and 'reported as zero'.",
        "",
    ]
    with open(path, "w", encoding="utf-8") as f:
        f.write("\n".join(lines))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument(
        "--districts",
        default="pilot",
        help='"all" | "pilot" | comma-separated district names',
    )
    ap.add_argument(
        "--exclude-fy",
        action="append",
        default=[],
        help='Fiscal year to exclude (e.g. "FY2021-22"). Repeat for multiple.',
    )
    args = ap.parse_args()

    excluded = set(args.exclude_fy or [])
    active_workbooks = [w for w in WORKBOOKS if w[3] not in excluded]
    if excluded:
        print(f"[extract] Excluding FYs: {sorted(excluded)}")
        print(f"[extract] Active workbooks: {len(active_workbooks)} (of {len(WORKBOOKS)})")

    # Pre-scan headers across all active workbooks to build master district list
    master_headers = []
    for rel, sheet, *_ in active_workbooks:
        full = os.path.join(REPO_ROOT, rel)
        wb = openpyxl.load_workbook(full, data_only=True, read_only=True)
        ws = wb[sheet]
        for c in range(FIRST_DISTRICT_COL, ws.max_column + 1):
            v = ws.cell(HEADER_ROW, c).value
            if v and str(v).strip() not in master_headers:
                master_headers.append(str(v).strip())
        wb.close()

    district_scope = resolve_districts(args.districts, master_headers)
    if not district_scope:
        sys.stderr.write("ERROR: no districts resolved; aborting.\n")
        sys.exit(2)
    print(f"[extract] District scope ({len(district_scope)}): {district_scope}")

    all_long_rows = []
    all_totals = []
    missing_by_wb = {}
    for rel, sheet, stmt, fy, trow in active_workbooks:
        print(f"[extract] {rel} ...")
        rows, totals, missing = extract_workbook(
            rel, sheet, stmt, fy, trow, district_scope
        )
        all_long_rows.extend(rows)
        all_totals.extend(totals)
        missing_by_wb[rel] = missing

    out_dir = os.path.join(REPO_ROOT, "data", "processed")
    os.makedirs(out_dir, exist_ok=True)

    long_path = os.path.join(out_dir, "districts_longitudinal.json")
    totals_path = os.path.join(out_dir, "pilot_totals.json")
    report_path = os.path.join(out_dir, "quality_report.md")

    # Sort for stable key order: district, stmt, fy, code
    all_long_rows.sort(key=lambda r: (
        r["district"], r["statement_type"], r["fiscal_year"], r["code"]
    ))
    with open(long_path, "w", encoding="utf-8") as f:
        json.dump(all_long_rows, f, indent=2, sort_keys=True)
    print(f"[extract] wrote {long_path}: {len(all_long_rows)} rows")

    all_totals.sort(key=lambda t: (
        t["district"], t["statement_type"], t["fiscal_year"]
    ))
    with open(totals_path, "w", encoding="utf-8") as f:
        json.dump(all_totals, f, indent=2, sort_keys=True)
    print(f"[extract] wrote {totals_path}: {len(all_totals)} totals")

    recon = compute_reconciliation(all_long_rows, all_totals)
    outliers = compute_yoy_outliers(all_long_rows, 100.0)
    unknown = unknown_codes(all_long_rows)
    write_quality_report(
        report_path, recon, outliers, unknown,
        district_scope, len(active_workbooks), len(all_long_rows), missing_by_wb,
    )
    print(f"[extract] wrote {report_path}")

    # Self-verification summary
    max_err = max((r["pct_error"] for r in recon if r["pct_error"] is not None), default=0)
    failing = [r for r in recon if r["pct_error"] is not None and r["pct_error"] > 0.5]
    print("\n[verify] Reconciliation:")
    print(f"[verify]   max_pct_error = {max_err:.6f}%")
    print(f"[verify]   triples_over_0.5pct = {len(failing)}")
    print(f"[verify]   STATUS = {'PASS' if not failing else 'FAIL'}")
    print(f"[verify] YoY outliers (|%|>100): {len(outliers)}")
    print(f"[verify] Unmatched codes vs dashboard COA: {unknown['unmatched_unique_codes_count']}")


if __name__ == "__main__":
    main()
