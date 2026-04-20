"""
Process budget data from FMEDDW extract and combine with actuals
for Budget vs Actual dashboard.

Reads:
  - 4-3 FMEDDW.xlsx (budget documents)
  - dashboard/src/data/summaryByCostCenter.json (actual spending by CC)
  - dashboard/src/data/summaryByObject.json (actual spending by object code)
  - dashboard/src/data/coaCombinations.json (cost center name lookup)

Outputs:
  - dashboard/src/data/budgetByCostCenter.json
  - dashboard/src/data/budgetByObject.json
  - dashboard/src/data/budgetSummary.json
"""
import json
import openpyxl
from collections import defaultdict

BASE = "."
BUDGET_FILE = f"{BASE}/4-3 FMEDDW.xlsx"
DATA_DIR = f"{BASE}/dashboard/src/data"

OBJECT_NAMES = {
    '100': 'Salaries', '200': 'Benefits', '300': 'Purchased Services',
    '400': 'Supplies', '500': 'Capital Outlay', '600': 'Other Objects',
    '1200': 'Interfund Transfers In', '1300': 'Interfund Transfers Out',
    '1600': 'Debt Service', '1700': 'Fund Modifications',
    '1800': 'Asset/Liability', '2000': 'Liabilities',
    '2100': 'Accrued Liabilities', '6100': 'Distribution/Allocation',
}


def load_cc_names():
    """Load cost center names from coaCombinations."""
    with open(f"{DATA_DIR}/coaCombinations.json") as f:
        combos = json.load(f)
    names = {}
    for c in combos:
        if c['costCenter'] not in names:
            names[c['costCenter']] = c['costCenterName']
    return names


def load_actuals():
    """Load actual spending summaries."""
    with open(f"{DATA_DIR}/summaryByCostCenter.json") as f:
        by_cc = {d['costCenter']: d for d in json.load(f)}
    with open(f"{DATA_DIR}/summaryByObject.json") as f:
        by_obj = {d['code']: d for d in json.load(f)}
    return by_cc, by_obj


def normalize_funds_center(fc, tx_cost_centers):
    """Map budget funds center to transaction cost center."""
    if fc in tx_cost_centers:
        return fc
    # Try 8-char -> 10-char match
    if len(fc) == 8:
        matches = [cc for cc in tx_cost_centers if cc.startswith(fc)]
        if matches:
            return matches[0]
    return fc


def commitment_item_to_object(ci):
    """Map commitment item to object code category."""
    if not ci or len(ci) < 3:
        return '', ''
    try:
        if ci.startswith('5'):
            code = str(int(ci[1:3]) * 100)
            return code, OBJECT_NAMES.get(code, f'Object {code}')
        elif ci.startswith('4'):
            return 'Revenue', 'Revenue'
        elif ci.startswith('9'):
            return 'Statistical', 'Statistical'
    except (ValueError, IndexError):
        pass
    return '', ''


def process_budget():
    print("Loading budget data...")
    wb = openpyxl.load_workbook(BUDGET_FILE, read_only=True)
    ws = wb['FMEDDW']
    rows = list(ws.iter_rows(min_row=2, values_only=True))
    wb.close()
    print(f"  {len(rows)} budget lines")

    print("Loading actuals and lookups...")
    cc_names = load_cc_names()
    actual_by_cc, actual_by_obj = load_actuals()
    tx_ccs = set(actual_by_cc.keys()) | set(cc_names.keys())

    # Build FC normalization map
    fc_norm = {}
    for r in rows:
        fc = r[11]
        if fc not in fc_norm:
            fc_norm[fc] = normalize_funds_center(fc, tx_ccs)

    # Aggregate budget by cost center
    budget_cc = defaultdict(lambda: {
        'original': 0, 'revised': 0, 'byType': defaultdict(float),
        'byObject': defaultdict(float),
    })

    # Aggregate budget by object code
    budget_obj = defaultdict(lambda: {
        'original': 0, 'revised': 0, 'byType': defaultdict(float),
    })

    for r in rows:
        fc = r[11]
        ci = r[12]
        budget_type = r[9]
        amt = float(r[17] or 0)
        cc = fc_norm.get(fc, fc)
        obj_code, obj_name = commitment_item_to_object(ci)

        # All types contribute to revised budget
        budget_cc[cc]['revised'] += amt
        budget_cc[cc]['byType'][budget_type] += amt

        if budget_type == 'ORIGINAL APPROPRIATIONS':
            budget_cc[cc]['original'] += amt

        if obj_code and obj_code not in ('Revenue', 'Statistical'):
            budget_cc[cc]['byObject'][obj_code] += amt
            budget_obj[obj_code]['revised'] += amt
            budget_obj[obj_code]['byType'][budget_type] += amt
            if budget_type == 'ORIGINAL APPROPRIATIONS':
                budget_obj[obj_code]['original'] += amt

    # --- Build budgetByCostCenter.json ---
    print("Building budget by cost center...")
    budget_cc_list = []
    for cc in sorted(budget_cc.keys(), key=lambda x: -abs(budget_cc[x]['revised'])):
        b = budget_cc[cc]
        actual = actual_by_cc.get(cc, {})
        actual_debits = actual.get('debits', 0)
        actual_credits = actual.get('credits', 0)
        actual_net = actual.get('net', 0)
        actual_count = actual.get('count', 0)

        revised = b['revised']
        # Expenditure budget only (exclude revenue for variance calc)
        exp_budget = sum(v for k, v in b['byObject'].items())
        variance = exp_budget - actual_debits if exp_budget else revised - actual_debits
        pct_used = (actual_debits / exp_budget * 100) if exp_budget and exp_budget > 0 else 0

        # Object breakdown for this CC
        obj_breakdown = []
        for obj_code, obj_amt in sorted(b['byObject'].items(), key=lambda x: -abs(x[1])):
            obj_breakdown.append({
                'code': obj_code,
                'name': OBJECT_NAMES.get(obj_code, f'Object {obj_code}'),
                'budget': round(obj_amt, 2),
            })

        budget_cc_list.append({
            'costCenter': cc,
            'costCenterName': cc_names.get(cc, cc),
            'originalBudget': round(b['original'], 2),
            'revisedBudget': round(revised, 2),
            'expenditureBudget': round(exp_budget, 2),
            'actualDebits': round(actual_debits, 2),
            'actualCredits': round(actual_credits, 2),
            'actualNet': round(actual_net, 2),
            'variance': round(variance, 2),
            'pctUsed': round(pct_used, 2),
            'transactionCount': actual_count,
            'objectBreakdown': obj_breakdown,
        })

    # --- Build budgetByObject.json ---
    print("Building budget by object code...")
    budget_obj_list = []
    for obj_code in sorted(budget_obj.keys(), key=lambda x: -abs(budget_obj[x]['revised'])):
        b = budget_obj[obj_code]
        # Match to actual object code
        actual = actual_by_obj.get(obj_code, {})
        actual_debits = actual.get('debits', 0)

        revised = b['revised']
        variance = revised - actual_debits
        pct_used = (actual_debits / revised * 100) if revised and revised > 0 else 0

        budget_obj_list.append({
            'code': obj_code,
            'name': OBJECT_NAMES.get(obj_code, f'Object {obj_code}'),
            'originalBudget': round(b['original'], 2),
            'revisedBudget': round(revised, 2),
            'actualDebits': round(actual_debits, 2),
            'variance': round(variance, 2),
            'pctUsed': round(pct_used, 2),
        })

    # --- Build budgetSummary.json ---
    print("Building budget summary...")
    total_revised = sum(d['revisedBudget'] for d in budget_cc_list)
    total_exp_budget = sum(d['expenditureBudget'] for d in budget_cc_list)
    total_actual_debits = sum(d['actualDebits'] for d in budget_cc_list)
    total_variance = total_exp_budget - total_actual_debits
    total_pct = (total_actual_debits / total_exp_budget * 100) if total_exp_budget > 0 else 0

    # Budget type totals
    type_totals = defaultdict(float)
    for r in rows:
        type_totals[r[9]] += float(r[17] or 0)

    # Determine period range from summaryByPeriod
    try:
        with open(f"{DATA_DIR}/summaryByPeriod.json") as f:
            periods = json.load(f)
        dates = sorted([p['date'] for p in periods if p.get('date')])
        first_date = dates[0] if dates else ''
        last_date = dates[-1] if dates else ''
        # Posting periods in fiscal year: July = Period 1, August = Period 2, ...
        def posting_period(date_str):
            if not date_str:
                return 0
            month = int(date_str.split('-')[1])
            # FY starts in July
            return ((month - 7) % 12) + 1
        first_p = posting_period(first_date)
        last_p = posting_period(last_date)
        # Month names in short form
        from datetime import datetime as _dt
        def month_name(date_str):
            if not date_str:
                return ''
            return _dt.strptime(date_str, '%Y-%m-%d').strftime('%b %Y')
        period_desc = f'{month_name(first_date)} - {month_name(last_date)} (Periods {first_p}-{last_p})'
        expected_pct = (last_p / 12.0) * 100 if last_p else 50.0
    except Exception:
        period_desc = 'Full YTD'
        expected_pct = 50.0

    budget_summary = {
        'totalRevisedBudget': round(total_revised, 2),
        'totalExpenditureBudget': round(total_exp_budget, 2),
        'totalActualDebits': round(total_actual_debits, 2),
        'totalVariance': round(total_variance, 2),
        'totalPctUsed': round(total_pct, 2),
        'costCenterCount': len(budget_cc_list),
        'fiscalYear': 2026,
        'periodCovered': period_desc,
        'expectedPctUsed': round(expected_pct, 1),
        'budgetByType': {k: round(v, 2) for k, v in sorted(type_totals.items(), key=lambda x: -abs(x[1]))},
    }

    # Write outputs
    def write_json(filename, data):
        path = f"{DATA_DIR}/{filename}"
        with open(path, "w") as f:
            json.dump(data, f, indent=2)
        print(f"  Wrote {path}")

    write_json("budgetByCostCenter.json", budget_cc_list)
    write_json("budgetByObject.json", budget_obj_list)
    write_json("budgetSummary.json", budget_summary)

    print(f"\nDone! {len(budget_cc_list)} cost centers, {len(budget_obj_list)} object codes")
    print(f"Total expenditure budget: ${total_exp_budget:,.0f}")
    print(f"Total actuals (debits):   ${total_actual_debits:,.0f}")
    print(f"Variance:                 ${total_variance:,.0f}")
    print(f"% Used:                   {total_pct:.1f}% (expected ~50% at Period 6)")


if __name__ == "__main__":
    process_budget()
