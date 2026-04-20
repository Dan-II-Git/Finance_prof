# Phase 3 Backtest Report

Held out FY2024-25 for non-partial series; trained on FY2022-23..FY2023-24 and projected one step ahead. Metrics are MAPE (unweighted over |actual|>0 rows) and dollar-weighted RMSE (weights = |actual|). With only 2 training points exp-smoothing is ineligible (needs ≥3), so the backtest method mix is linear + CAGR only.

- Series scored: **780**
- Skipped (partial-FY flag): **1055**
- Skipped (no FY24-25 actual): **145**
- Skipped (insufficient data / non-finite): **0**

## Overall

- MAPE (n=373/780): **8.2146**  (= 821.46%)
- Dollar-weighted RMSE: **$28,743,616**

> **Reading MAPE in this report.** MAPE divides the error by the actual value, so any series whose actual FY2024-25 amount is close to zero produces enormous percentage errors even when the dollar error is trivial. The headline MAPE is dominated by these small-denominator rows. For the cleaner accuracy signal, read the **dollar-weighted RMSE** — it answers "how wrong, in dollars, weighted by series size." Per-district MAPEs should be read the same way: treat wRMSE as primary, MAPE as a tail-risk diagnostic.

## Per district

| District | n | MAPE | Weighted RMSE ($) |
|---|---:|---:|---:|
| Abbeville 60 | 334 | 1813.57% | $84,972,622 |
| Greenville 01 | 334 | 51.61% | $25,622,279 |
| SC Public Charter School District | 112 | 770.61% | $15,880,688 |

## Per revenue source (top-level bucket)

| Source bucket | n | MAPE | Weighted RMSE ($) |
|---|---:|---:|---:|
| 1000 | 80 | 388.52% | $29,451,374 |
| 2000 | 8 | n/a | n/a |
| 3000 | 222 | 2466.50% | $32,890,778 |
| 4000 | 98 | 905.84% | $3,341,781 |
| 5000 | 38 | 202.03% | $33,958,390 |

## Per expenditure function (top-level bucket)

| Function bucket | n | MAPE | Weighted RMSE ($) |
|---|---:|---:|---:|
| 100 | 159 | 97.68% | $7,976,407 |
| 200 | 96 | 193.24% | $40,101,366 |
| 300 | 21 | 1142.31% | $40,417 |
| 400 | 55 | 1472.87% | $15,898,884 |
| 500 | 3 | 37.51% | $12,981,211 |

## Method mix (backtest)

| Method | Count |
|---|---:|
| linear | 441 |
| cagr | 312 |
| exp_smoothing | 27 |
| insufficient_data | 0 |

## Spot-checks

### Spot-check: linear

- District: `Abbeville 60`
- Statement: `expenditure`
- Code: `116`
- Actual FY24-25: `0`
- Predicted FY24-25: `0.00`
- Error: `0.00` (actual is zero)

### Spot-check: cagr

- District: `Abbeville 60`
- Statement: `expenditure`
- Code: `111`
- Actual FY24-25: `1,635,605`
- Predicted FY24-25: `1,444,928.23`
- Error: `-190,676.77` (`-11.66%`)

### Spot-check: insufficient

- District: `Abbeville 60`
- Statement: `expenditure`
- Code: `100`
- Training values (FY22-23..FY23-24): `[None, None, None]`
- Method: `insufficient_data` (fewer than 2 non-null points)
