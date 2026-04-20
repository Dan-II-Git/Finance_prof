"""
Generate a Chart of Accounts by combining:
  1. Detail Transaction Report.xlsx — GL accounts actually in use
  2. SC_Accounting_Codes_FY2526.xlsx — Object/Function/Revenue code definitions
  3. Agency Master Data.XLSX — Cost center names, FA descriptions, program mappings

Outputs:
  - Chart of Accounts.xlsx (Sheet 1: GL Master, Sheet 2: Full Combinations)
  - dashboard/src/data/chartOfAccounts.json
  - dashboard/src/data/coaCombinations.json
"""
import json
import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter
from collections import defaultdict
from datetime import datetime

BASE = "."
TRANSACTION_FILE = f"{BASE}/Detail Transaction Report.xlsx"
YTD_TRANSACTION_FILE = f"{BASE}/Detail Transaction Report SCDE YTD 4-16-26.xlsx"
CODES_FILE = f"{BASE}/SC_Accounting_Codes_FY2526.xlsx"
AGENCY_FILE = f"{BASE}/Agency Master Data.XLSX"
OUTPUT_XLSX = f"{BASE}/Chart of Accounts.xlsx"
OUTPUT_DIR = f"{BASE}/dashboard/src/data"


def load_object_codes():
    wb = openpyxl.load_workbook(CODES_FILE, read_only=True)
    codes = {}
    for row in list(wb["Object Codes"].iter_rows(min_row=3, values_only=True)):
        if row[0]:
            codes[str(row[0])] = {
                "name": str(row[3] or row[2] or ""),
                "fullName": str(row[2] or ""),
                "description": str(row[4] or ""),
            }
    wb.close()
    return codes


def load_agency_master():
    wb = openpyxl.load_workbook(AGENCY_FILE, read_only=True)
    cc_names = {}
    fa_info = {}

    for row in list(wb["Agency"].iter_rows(min_row=2, values_only=True)):
        cc, name, fa, fa_desc, mini, state_prog, agy_prog, agy_name, valid_from, valid_to = row
        cc_key = str(cc) if cc else ""
        fa_key = str(fa) if fa else ""

        if cc_key and cc_key not in cc_names:
            cc_names[cc_key] = str(name) if name else ""

        if fa_key:
            # Keep the most recent / active record for each FA+CC combo
            combo_key = (fa_key, cc_key)
            is_active = valid_to and (not isinstance(valid_to, datetime) or valid_to > datetime(2025, 12, 1))
            existing = fa_info.get(combo_key)
            if not existing or is_active:
                fa_info[combo_key] = {
                    "description": str(fa_desc) if fa_desc else "",
                    "miniCode": str(mini) if mini else "",
                    "stateProgram": str(state_prog) if state_prog else "",
                    "agyProgram": str(agy_prog) if agy_prog else "",
                    "active": bool(is_active),
                }

    wb.close()
    return cc_names, fa_info


def classify_gl(gl_str):
    """Determine account type and normal balance from GL prefix."""
    if gl_str.startswith("5"):
        return "Expenditure", "Debit"
    elif gl_str.startswith("1"):
        return "Asset / Revenue", "Debit"
    elif gl_str.startswith("2"):
        return "Liability", "Credit"
    elif gl_str.startswith("3"):
        return "Fund Balance", "Credit"
    return "Other", "Debit"


def gl_to_object_codes(gl_str, object_codes):
    """Map a 10-digit GL to object category and detail codes."""
    if not gl_str.startswith("5"):
        return "", "", "", ""
    try:
        cat_code = str(int(gl_str[1:3]) * 100)
        detail_code = str(int(gl_str[1:4]))
        cat_name = object_codes.get(cat_code, {}).get("name", "")
        detail_name = object_codes.get(detail_code, {}).get("name", "")
        return cat_code, cat_name, detail_code, detail_name
    except (ValueError, IndexError):
        return "", "", "", ""


def derive_account_name(gl_str, obj_cat_name, account_type):
    """Derive a readable account name from GL number and mappings."""
    if obj_cat_name:
        return obj_cat_name
    prefix_names = {
        "1000": "Cash & Cash Equivalents",
        "1011": "Receivables - Intergovernmental",
        "1801": "Due From Other Funds (Current)",
        "1802": "Due From Other Funds (Prior)",
        "1803": "Due From Other Funds (Other)",
        "2000": "Accounts Payable",
        "2010": "Accrued Liabilities",
        "3002": "Fund Balance",
    }
    prefix4 = gl_str[:4]
    if prefix4 in prefix_names:
        return prefix_names[prefix4]
    return account_type


def _process_row(row, gl_agg, combo_agg, seen):
    """Process a single Excel row with dedup. Returns True if added."""
    if row[0] is None:
        return False
    gl = str(row[16]) if row[16] else ""
    cc = str(row[2]) if row[2] else ""
    fa = str(row[6]) if row[6] else ""
    amount = float(row[19]) if row[19] not in (None, "") else 0.0
    dc = str(row[18]) if row[18] else ""
    doc_num = str(row[12]) if row[12] else ""
    doc_item = str(row[13]) if row[13] else ""

    if not gl:
        return False

    # Normalize posting date for dedup key
    from datetime import datetime as _dt
    posting_date = row[10]
    if isinstance(posting_date, _dt):
        date_key = posting_date.strftime("%Y-%m-%d")
    elif isinstance(posting_date, str) and posting_date.strip():
        try:
            date_key = _dt.strptime(posting_date.strip(), "%m/%d/%Y").strftime("%Y-%m-%d")
        except ValueError:
            date_key = posting_date
    else:
        date_key = ""

    key = (doc_num, doc_item, gl, date_key, round(amount, 2), dc)
    if key in seen:
        return False
    seen.add(key)

    gl_agg[gl]["count"] += 1
    combo_agg[(gl, cc, fa)]["count"] += 1

    if dc == "S":
        gl_agg[gl]["debits"] += amount
        combo_agg[(gl, cc, fa)]["debits"] += amount
    else:
        gl_agg[gl]["credits"] += amount
        combo_agg[(gl, cc, fa)]["credits"] += amount
    return True


def load_transactions(object_codes):
    """Load transactions from YTD file + original, dedupe, aggregate."""
    gl_agg = defaultdict(lambda: {"count": 0, "debits": 0.0, "credits": 0.0})
    combo_agg = defaultdict(lambda: {"count": 0, "debits": 0.0, "credits": 0.0})
    seen = set()

    # YTD workbook: 10 monthly tabs
    print("  Loading YTD workbook (Jul 2025 - Apr 2026)...")
    wb = openpyxl.load_workbook(YTD_TRANSACTION_FILE, read_only=True)
    for sheet_name in wb.sheetnames:
        ws = wb[sheet_name]
        n = 0
        for row in ws.iter_rows(min_row=2, values_only=True):
            if _process_row(row, gl_agg, combo_agg, seen):
                n += 1
        print(f"    {sheet_name}: {n} rows")
    wb.close()

    # Original Dec file (dedupe against YTD)
    print("  Loading original Dec file and deduping...")
    wb = openpyxl.load_workbook(TRANSACTION_FILE, read_only=True)
    ws = wb["Detail GL Transaction Report"]
    added = 0
    for row in ws.iter_rows(min_row=2, values_only=True):
        if _process_row(row, gl_agg, combo_agg, seen):
            added += 1
    print(f"    Added {added} new (rest were duplicates)")
    wb.close()

    return gl_agg, combo_agg


def build_gl_master(gl_agg, object_codes):
    """Build Sheet 1: one row per GL account."""
    rows = []
    for gl in sorted(gl_agg.keys()):
        agg = gl_agg[gl]
        acct_type, normal_bal = classify_gl(gl)
        cat_code, cat_name, detail_code, detail_name = gl_to_object_codes(gl, object_codes)
        acct_name = derive_account_name(gl, cat_name, acct_type)

        rows.append({
            "glAccount": gl,
            "accountName": acct_name,
            "accountType": acct_type,
            "normalBalance": normal_bal,
            "objectCategoryCode": cat_code,
            "objectCategoryName": cat_name,
            "objectDetailCode": detail_code,
            "objectDetailName": detail_name,
            "transactionCount": agg["count"],
            "totalDebits": round(agg["debits"], 2),
            "totalCredits": round(agg["credits"], 2),
            "netAmount": round(agg["debits"] + agg["credits"], 2),
            "status": "Active",
        })
    return rows


def build_combinations(combo_agg, object_codes, cc_names, fa_info):
    """Build Sheet 2: one row per GL + Cost Center + Functional Area."""
    rows = []
    for (gl, cc, fa), agg in sorted(combo_agg.items()):
        acct_type, normal_bal = classify_gl(gl)
        cat_code, cat_name, detail_code, detail_name = gl_to_object_codes(gl, object_codes)
        acct_name = derive_account_name(gl, cat_name, acct_type)

        cc_name = cc_names.get(cc, "")
        fi = fa_info.get((fa, cc), {})
        fa_desc = fi.get("description", "")
        mini_code = fi.get("miniCode", "")
        state_prog = fi.get("stateProgram", "")
        agy_prog = fi.get("agyProgram", "")

        # If exact (fa, cc) combo not found, try fa with any cc
        if not fa_desc:
            for (f, c), info in fa_info.items():
                if f == fa:
                    fa_desc = info.get("description", "")
                    mini_code = mini_code or info.get("miniCode", "")
                    state_prog = state_prog or info.get("stateProgram", "")
                    agy_prog = agy_prog or info.get("agyProgram", "")
                    break

        rows.append({
            "glAccount": gl,
            "accountName": acct_name,
            "accountType": acct_type,
            "costCenter": cc,
            "costCenterName": cc_name,
            "functionalArea": fa,
            "faDescription": fa_desc,
            "miniCode": mini_code,
            "stateFundedProgram": state_prog,
            "agyFundedProgram": agy_prog,
            "objectCategoryCode": cat_code,
            "objectCategoryName": cat_name,
            "objectDetailCode": detail_code,
            "objectDetailName": detail_name,
            "transactionCount": agg["count"],
            "totalDebits": round(agg["debits"], 2),
            "totalCredits": round(agg["credits"], 2),
            "netAmount": round(agg["debits"] + agg["credits"], 2),
        })
    return rows


def write_excel(gl_master, combinations):
    """Write the Chart of Accounts Excel workbook."""
    wb = openpyxl.Workbook()

    # Styles
    header_font = Font(name="Poppins", bold=True, color="FFFFFF", size=11)
    header_fill = PatternFill(start_color="2F3D4C", end_color="2F3D4C", fill_type="solid")
    header_align = Alignment(horizontal="center", vertical="center", wrap_text=True)
    thin_border = Border(
        bottom=Side(style="thin", color="E2E8F0"),
    )
    currency_fmt = '#,##0.00'
    number_fmt = '#,##0'

    # --- Sheet 1: GL Account Master ---
    ws1 = wb.active
    ws1.title = "GL Account Master"
    headers1 = [
        "GL Account", "Account Name", "Account Type", "Normal Balance",
        "Object Category Code", "Object Category Name",
        "Object Detail Code", "Object Detail Name",
        "Transaction Count", "Total Debits", "Total Credits", "Net Amount", "Status",
    ]
    for col, h in enumerate(headers1, 1):
        cell = ws1.cell(row=1, column=col, value=h)
        cell.font = header_font
        cell.fill = header_fill
        cell.alignment = header_align

    for i, row in enumerate(gl_master, 2):
        ws1.cell(row=i, column=1, value=row["glAccount"])
        ws1.cell(row=i, column=2, value=row["accountName"])
        ws1.cell(row=i, column=3, value=row["accountType"])
        ws1.cell(row=i, column=4, value=row["normalBalance"])
        ws1.cell(row=i, column=5, value=row["objectCategoryCode"])
        ws1.cell(row=i, column=6, value=row["objectCategoryName"])
        ws1.cell(row=i, column=7, value=row["objectDetailCode"])
        ws1.cell(row=i, column=8, value=row["objectDetailName"])
        c = ws1.cell(row=i, column=9, value=row["transactionCount"])
        c.number_format = number_fmt
        c = ws1.cell(row=i, column=10, value=row["totalDebits"])
        c.number_format = currency_fmt
        c = ws1.cell(row=i, column=11, value=row["totalCredits"])
        c.number_format = currency_fmt
        c = ws1.cell(row=i, column=12, value=row["netAmount"])
        c.number_format = currency_fmt
        ws1.cell(row=i, column=13, value=row["status"])
        for col in range(1, len(headers1) + 1):
            ws1.cell(row=i, column=col).border = thin_border

    # Auto-fit column widths
    for col in range(1, len(headers1) + 1):
        max_len = len(str(headers1[col - 1]))
        for row in range(2, min(len(gl_master) + 2, 50)):
            val = ws1.cell(row=row, column=col).value
            if val:
                max_len = max(max_len, len(str(val)))
        ws1.column_dimensions[get_column_letter(col)].width = min(max_len + 3, 30)

    ws1.freeze_panes = "A2"
    ws1.auto_filter.ref = f"A1:{get_column_letter(len(headers1))}{len(gl_master) + 1}"

    # --- Sheet 2: Full Combinations ---
    ws2 = wb.create_sheet("Account Combinations")
    headers2 = [
        "GL Account", "Account Name", "Account Type",
        "Cost Center", "Cost Center Name",
        "Functional Area", "FA Description",
        "Mini Code", "State Funded Program", "AGY Funded Program",
        "Object Category Code", "Object Category Name",
        "Object Detail Code", "Object Detail Name",
        "Transaction Count", "Total Debits", "Total Credits", "Net Amount",
    ]
    for col, h in enumerate(headers2, 1):
        cell = ws2.cell(row=1, column=col, value=h)
        cell.font = header_font
        cell.fill = header_fill
        cell.alignment = header_align

    for i, row in enumerate(combinations, 2):
        ws2.cell(row=i, column=1, value=row["glAccount"])
        ws2.cell(row=i, column=2, value=row["accountName"])
        ws2.cell(row=i, column=3, value=row["accountType"])
        ws2.cell(row=i, column=4, value=row["costCenter"])
        ws2.cell(row=i, column=5, value=row["costCenterName"])
        ws2.cell(row=i, column=6, value=row["functionalArea"])
        ws2.cell(row=i, column=7, value=row["faDescription"])
        ws2.cell(row=i, column=8, value=row["miniCode"])
        ws2.cell(row=i, column=9, value=row["stateFundedProgram"])
        ws2.cell(row=i, column=10, value=row["agyFundedProgram"])
        ws2.cell(row=i, column=11, value=row["objectCategoryCode"])
        ws2.cell(row=i, column=12, value=row["objectCategoryName"])
        ws2.cell(row=i, column=13, value=row["objectDetailCode"])
        ws2.cell(row=i, column=14, value=row["objectDetailName"])
        c = ws2.cell(row=i, column=15, value=row["transactionCount"])
        c.number_format = number_fmt
        c = ws2.cell(row=i, column=16, value=row["totalDebits"])
        c.number_format = currency_fmt
        c = ws2.cell(row=i, column=17, value=row["totalCredits"])
        c.number_format = currency_fmt
        c = ws2.cell(row=i, column=18, value=row["netAmount"])
        c.number_format = currency_fmt
        for col in range(1, len(headers2) + 1):
            ws2.cell(row=i, column=col).border = thin_border

    for col in range(1, len(headers2) + 1):
        max_len = len(str(headers2[col - 1]))
        for row in range(2, min(len(combinations) + 2, 50)):
            val = ws2.cell(row=row, column=col).value
            if val:
                max_len = max(max_len, len(str(val)))
        ws2.column_dimensions[get_column_letter(col)].width = min(max_len + 3, 30)

    ws2.freeze_panes = "A2"
    ws2.auto_filter.ref = f"A1:{get_column_letter(len(headers2))}{len(combinations) + 1}"

    wb.save(OUTPUT_XLSX)
    print(f"  Wrote {OUTPUT_XLSX}")


def write_json(filename, data):
    import os
    os.makedirs(OUTPUT_DIR, exist_ok=True)
    path = f"{OUTPUT_DIR}/{filename}"
    with open(path, "w") as f:
        json.dump(data, f, indent=2)
    print(f"  Wrote {path}")


def main():
    print("Loading object codes...")
    object_codes = load_object_codes()

    print("Loading agency master data...")
    cc_names, fa_info = load_agency_master()

    print("Loading and aggregating transactions...")
    gl_agg, combo_agg = load_transactions(object_codes)

    print(f"  {len(gl_agg)} unique GL accounts")
    print(f"  {len(combo_agg)} unique GL+CC+FA combinations")

    print("Building GL Account Master...")
    gl_master = build_gl_master(gl_agg, object_codes)

    print("Building Account Combinations...")
    combinations = build_combinations(combo_agg, object_codes, cc_names, fa_info)

    print("Writing Excel...")
    write_excel(gl_master, combinations)

    print("Writing JSON...")
    write_json("chartOfAccounts.json", gl_master)
    write_json("coaCombinations.json", combinations)

    print(f"\nDone! GL Master: {len(gl_master)} rows, Combinations: {len(combinations)} rows")


if __name__ == "__main__":
    main()
