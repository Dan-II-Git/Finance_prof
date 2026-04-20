"""
Process Excel finance data into JSON for the React dashboard.
Reads transaction detail and accounting codes, enriches and aggregates.
"""
import json
import openpyxl
from collections import defaultdict
from datetime import datetime

BASE = "."
TRANSACTION_FILE = f"{BASE}/Detail Transaction Report.xlsx"
YTD_TRANSACTION_FILE = f"{BASE}/Detail Transaction Report SCDE YTD 4-16-26.xlsx"
CODES_FILE = f"{BASE}/SC_Accounting_Codes_FY2526.xlsx"
OUTPUT_DIR = f"{BASE}/dashboard/src/data"
PUBLIC_DIR = f"{BASE}/dashboard/public"

def load_accounting_codes():
    wb = openpyxl.load_workbook(CODES_FILE, read_only=True)

    object_codes = {}
    ws = wb["Object Codes"]
    for row in list(ws.iter_rows(min_row=3, values_only=True)):
        code, typ, full_name, display_name, short_desc, full_desc = row
        if code:
            object_codes[str(code)] = {
                "code": str(code),
                "name": display_name or full_name,
                "fullName": full_name,
                "description": short_desc or "",
            }

    function_codes = {}
    ws = wb["Function Codes"]
    for row in list(ws.iter_rows(min_row=3, values_only=True)):
        code, typ, full_name, display_name, short_desc, full_desc = row
        if code:
            function_codes[str(code)] = {
                "code": str(code),
                "name": display_name or full_name,
                "fullName": full_name,
                "description": short_desc or "",
            }

    revenue_codes = {}
    ws = wb["Revenue Codes"]
    for row in list(ws.iter_rows(min_row=3, values_only=True)):
        code, typ, full_name, display_name, short_desc, full_desc = row
        if code:
            revenue_codes[str(code)] = {
                "code": str(code),
                "name": display_name or full_name,
                "fullName": full_name,
                "description": short_desc or "",
            }

    wb.close()
    return object_codes, function_codes, revenue_codes


def gl_to_object_category(gl_str):
    """Map 10-digit GL account to top-level object code category.
    GL 501x -> Object 100 (Salaries)
    GL 502x -> Object 200 (Benefits)
    GL 503x -> Object 300 (Purchased Services)
    etc.
    """
    if not gl_str.startswith("5"):
        return None
    try:
        category = int(gl_str[1:3]) * 100
        return str(category)
    except (ValueError, IndexError):
        return None


def gl_to_object_detail(gl_str):
    """Map 10-digit GL to more detailed object code (3-digit level).
    GL 5010xx -> 110 (Regular Salaries) via digits [1:4] -> 010 -> 110
    GL 5021xx -> 210 (Group Health) via digits [1:4] -> 021 -> 210
    """
    if not gl_str.startswith("5"):
        return None
    try:
        raw = gl_str[1:4]
        hundreds = int(raw[0]) * 100
        tens = int(raw[1]) * 10
        ones = int(raw[2])
        return str(hundreds + tens + ones)
    except (ValueError, IndexError):
        return None


def load_doc_types():
    wb = openpyxl.load_workbook(TRANSACTION_FILE, read_only=True)
    ws = wb["Doc Type Description"]
    doc_types = {}
    for row in list(ws.iter_rows(min_row=2, values_only=True)):
        if row[0]:
            doc_types[str(row[0])] = str(row[1]) if row[1] else ""
    wb.close()
    return doc_types


def _normalize_date(posting_date):
    """Handle both datetime objects and string dates (M/D/YYYY)."""
    if isinstance(posting_date, datetime):
        return posting_date.strftime("%Y-%m-%d")
    if isinstance(posting_date, str) and posting_date.strip():
        # Try M/D/YYYY format
        try:
            dt = datetime.strptime(posting_date.strip(), "%m/%d/%Y")
            return dt.strftime("%Y-%m-%d")
        except ValueError:
            pass
        # Try M/D/YY format
        try:
            dt = datetime.strptime(posting_date.strip(), "%m/%d/%y")
            return dt.strftime("%Y-%m-%d")
        except ValueError:
            pass
    return ""


def _normalize_int(val):
    """Convert '1' or 1 to int 1, or 0 if empty."""
    if val is None or val == "":
        return 0
    try:
        return int(val)
    except (ValueError, TypeError):
        return 0


def _row_to_transaction(row, object_codes, doc_types):
    """Convert a raw Excel row to a transaction dict."""
    (biz_area, fund, cost_center, grant, state_approp, agency_approp,
     func_area, cost_element, posting_period, fiscal_year, posting_date,
     doc_type, doc_number, doc_item, ref_doc_number, ref_doc_item,
     gl_account, posting_key, debit_credit_ind, amount) = row

    if biz_area is None:
        return None

    gl_str = str(gl_account) if gl_account else ""
    amount_val = float(amount) if amount not in (None, "") else 0.0

    # Map to object code category
    obj_cat_code = gl_to_object_category(gl_str)
    obj_cat_name = ""
    if obj_cat_code and obj_cat_code in object_codes:
        obj_cat_name = object_codes[obj_cat_code]["name"]

    # More detailed object code
    obj_detail_code = gl_to_object_detail(gl_str)
    obj_detail_name = ""
    if obj_detail_code and obj_detail_code in object_codes:
        obj_detail_name = object_codes[obj_detail_code]["name"]

    # Determine account type from GL prefix
    account_type = "Other"
    if gl_str.startswith("5"):
        account_type = "Expenditure"
    elif gl_str.startswith("1") or gl_str.startswith("4"):
        account_type = "Revenue"
    elif gl_str.startswith("2") or gl_str.startswith("3"):
        account_type = "Balance Sheet"

    date_str = _normalize_date(posting_date)

    # Minimal schema — names/descriptions looked up at render time
    # from docTypes.json, objectCodes.json, chartOfAccounts.json
    return {
        "costCenter": str(cost_center) if cost_center else "",
        "functionalArea": str(func_area) if func_area else "",
        "glAccount": gl_str,
        "amount": amount_val,
        "debitCredit": str(debit_credit_ind) if debit_credit_ind else "",
        "postingDate": date_str,
        "postingPeriod": _normalize_int(posting_period),
        "docType": str(doc_type) if doc_type else "",
        "docNumber": str(doc_number) if doc_number else "",
        "docItem": str(doc_item) if doc_item else "",
        "objectCategory": obj_cat_code or "",
        "accountType": account_type,
        "grant": str(grant) if grant and grant != "NOT RELEVANT" else "",
    }


def _dedup_key(t):
    """Build a unique key for deduplication."""
    return (t["docNumber"], t["docItem"], t["glAccount"],
            t["postingDate"], round(t["amount"], 2), t["debitCredit"])


def load_transactions(object_codes, function_codes, doc_types):
    """Load from both the YTD file (Jul-Apr) and the original Dec file, deduping."""
    transactions = []
    seen = set()

    # Load YTD file first (10 monthly tabs)
    print("  Loading YTD workbook (Jul 2025 - Apr 2026)...")
    wb = openpyxl.load_workbook(YTD_TRANSACTION_FILE, read_only=True)
    for sheet_name in wb.sheetnames:
        ws = wb[sheet_name]
        sheet_count = 0
        for row in ws.iter_rows(min_row=2, values_only=True):
            t = _row_to_transaction(row, object_codes, doc_types)
            if t is None:
                continue
            k = _dedup_key(t)
            if k in seen:
                continue
            seen.add(k)
            transactions.append(t)
            sheet_count += 1
        print(f"    {sheet_name}: {sheet_count} rows")
    wb.close()

    # Load original file and add non-duplicates
    print("  Loading original Dec file and deduping...")
    wb = openpyxl.load_workbook(TRANSACTION_FILE, read_only=True)
    ws = wb["Detail GL Transaction Report"]
    added = 0
    skipped = 0
    for row in ws.iter_rows(min_row=2, values_only=True):
        t = _row_to_transaction(row, object_codes, doc_types)
        if t is None:
            continue
        k = _dedup_key(t)
        if k in seen:
            skipped += 1
            continue
        seen.add(k)
        transactions.append(t)
        added += 1
    print(f"    Added {added} new, skipped {skipped} duplicates")
    wb.close()

    return transactions


def aggregate_data(transactions, object_codes, function_codes):
    # --- Summary by Object Code Category (expenditures only, debits) ---
    by_object = defaultdict(lambda: {"debits": 0, "credits": 0, "net": 0, "count": 0})
    for t in transactions:
        if t["accountType"] == "Expenditure" and t["objectCategory"]:
            key = t["objectCategory"]
            if t["debitCredit"] == "S":
                by_object[key]["debits"] += t["amount"]
            else:
                by_object[key]["credits"] += t["amount"]
            by_object[key]["net"] += t["amount"]
            by_object[key]["count"] += 1

    summary_by_object = []
    for code, vals in sorted(by_object.items()):
        name = object_codes.get(code, {}).get("name", f"Object {code}")
        summary_by_object.append({
            "code": code,
            "name": name,
            "debits": round(vals["debits"], 2),
            "credits": round(vals["credits"], 2),
            "net": round(vals["net"], 2),
            "count": vals["count"],
        })

    # --- Summary by Functional Area ---
    by_func = defaultdict(lambda: {"debits": 0, "credits": 0, "net": 0, "count": 0})
    for t in transactions:
        if t["accountType"] == "Expenditure" and t["functionalArea"]:
            key = t["functionalArea"]
            if t["debitCredit"] == "S":
                by_func[key]["debits"] += t["amount"]
            else:
                by_func[key]["credits"] += t["amount"]
            by_func[key]["net"] += t["amount"]
            by_func[key]["count"] += 1

    summary_by_function = []
    for area, vals in sorted(by_func.items(), key=lambda x: x[1]["debits"], reverse=True):
        summary_by_function.append({
            "functionalArea": area,
            "debits": round(vals["debits"], 2),
            "credits": round(vals["credits"], 2),
            "net": round(vals["net"], 2),
            "count": vals["count"],
        })

    # --- Summary by Cost Center ---
    by_cc = defaultdict(lambda: {"debits": 0, "credits": 0, "net": 0, "count": 0, "objectBreakdown": defaultdict(float)})
    for t in transactions:
        if t["accountType"] == "Expenditure" and t["costCenter"]:
            key = t["costCenter"]
            if t["debitCredit"] == "S":
                by_cc[key]["debits"] += t["amount"]
            else:
                by_cc[key]["credits"] += t["amount"]
            by_cc[key]["net"] += t["amount"]
            by_cc[key]["count"] += 1
            if t["objectCategory"]:
                by_cc[key]["objectBreakdown"][t["objectCategory"]] += t["amount"]

    summary_by_cost_center = []
    for cc, vals in sorted(by_cc.items(), key=lambda x: x[1]["debits"], reverse=True):
        obj_breakdown = []
        for code, amt in sorted(vals["objectBreakdown"].items()):
            name = object_codes.get(code, {}).get("name", f"Object {code}")
            obj_breakdown.append({"code": code, "name": name, "amount": round(amt, 2)})
        summary_by_cost_center.append({
            "costCenter": cc,
            "debits": round(vals["debits"], 2),
            "credits": round(vals["credits"], 2),
            "net": round(vals["net"], 2),
            "count": vals["count"],
            "objectBreakdown": obj_breakdown,
        })

    # --- Summary by Posting Date (trend) ---
    by_date = defaultdict(lambda: {"debits": 0, "credits": 0, "net": 0, "count": 0})
    for t in transactions:
        if t["accountType"] == "Expenditure" and t["postingDate"]:
            key = t["postingDate"]
            if t["debitCredit"] == "S":
                by_date[key]["debits"] += t["amount"]
            else:
                by_date[key]["credits"] += t["amount"]
            by_date[key]["net"] += t["amount"]
            by_date[key]["count"] += 1

    summary_by_period = []
    for date, vals in sorted(by_date.items()):
        summary_by_period.append({
            "date": date,
            "debits": round(vals["debits"], 2),
            "credits": round(vals["credits"], 2),
            "net": round(vals["net"], 2),
            "count": vals["count"],
        })

    # --- Revenue vs Expenditure ---
    rev_total = {"debits": 0, "credits": 0}
    exp_total = {"debits": 0, "credits": 0}
    for t in transactions:
        if t["accountType"] == "Revenue":
            if t["debitCredit"] == "S":
                rev_total["debits"] += t["amount"]
            else:
                rev_total["credits"] += t["amount"]
        elif t["accountType"] == "Expenditure":
            if t["debitCredit"] == "S":
                exp_total["debits"] += t["amount"]
            else:
                exp_total["credits"] += t["amount"]

    revenue_vs_expenditure = {
        "revenue": {
            "debits": round(rev_total["debits"], 2),
            "credits": round(abs(rev_total["credits"]), 2),
            "net": round(abs(rev_total["credits"]) - rev_total["debits"], 2),
        },
        "expenditure": {
            "debits": round(exp_total["debits"], 2),
            "credits": round(abs(exp_total["credits"]), 2),
            "net": round(exp_total["debits"] - abs(exp_total["credits"]), 2),
        },
        "netPosition": round(
            (abs(rev_total["credits"]) - rev_total["debits"]) -
            (exp_total["debits"] - abs(exp_total["credits"])), 2
        ),
    }

    return (summary_by_object, summary_by_function, summary_by_cost_center,
            summary_by_period, revenue_vs_expenditure)


def main():
    import os
    os.makedirs(OUTPUT_DIR, exist_ok=True)

    print("Loading accounting codes...")
    object_codes, function_codes, revenue_codes = load_accounting_codes()

    print("Loading document types...")
    doc_types = load_doc_types()

    print("Loading transactions...")
    transactions = load_transactions(object_codes, function_codes, doc_types)
    print(f"  Loaded {len(transactions)} transactions")

    print("Aggregating data...")
    (summary_by_object, summary_by_function, summary_by_cost_center,
     summary_by_period, revenue_vs_expenditure) = aggregate_data(
        transactions, object_codes, function_codes
    )

    # Write JSON files
    def write_json(filename, data):
        path = f"{OUTPUT_DIR}/{filename}"
        with open(path, "w") as f:
            json.dump(data, f, indent=2)
        print(f"  Wrote {path}")

    # Transactions: use compact columnar format (schema + rows as arrays)
    # and write to /public so Vite serves it as a static asset rather than
    # trying to transform/bundle the 57MB file as a JS module.
    os.makedirs(PUBLIC_DIR, exist_ok=True)
    tx_schema = [
        "costCenter", "functionalArea", "glAccount", "amount", "debitCredit",
        "postingDate", "postingPeriod", "docType", "docNumber", "docItem",
        "objectCategory", "accountType", "grant",
    ]
    tx_rows = [[t[k] for k in tx_schema] for t in transactions]
    tx_compact = {"schema": tx_schema, "rows": tx_rows}
    tx_path = f"{PUBLIC_DIR}/transactions.json"
    with open(tx_path, "w") as f:
        # No indent for transactions — keeps file small
        json.dump(tx_compact, f, separators=(",", ":"))
    print(f"  Wrote {tx_path}")
    write_json("summaryByObject.json", summary_by_object)
    write_json("summaryByFunction.json", summary_by_function)
    write_json("summaryByCostCenter.json", summary_by_cost_center)
    write_json("summaryByPeriod.json", summary_by_period)
    write_json("revenueVsExpenditure.json", revenue_vs_expenditure)
    write_json("docTypes.json", doc_types)
    write_json("objectCodes.json", object_codes)
    write_json("functionCodes.json", function_codes)

    print("Done!")


if __name__ == "__main__":
    main()
