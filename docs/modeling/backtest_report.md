# Phase 3 Backtest Report

Held out FY2024-25 for non-partial series; trained on FY2021-22..FY2023-24 and projected one step ahead. Metrics are MAPE (unweighted over |actual|>0 rows) and dollar-weighted RMSE (weights = |actual|).

- Series scored: **780**
- Skipped (partial-FY flag): **1055**
- Skipped (no FY24-25 actual): **145**
- Skipped (insufficient data / non-finite): **0**

## Overall

- MAPE (n=373/780): **7.1781**  (= 717.81%)
- Dollar-weighted RMSE: **$162,835,209**

> **Reading MAPE in this report.** MAPE divides the error by the actual value, so any series whose actual FY2024-25 amount is close to zero produces enormous percentage errors even when the dollar error is trivial. The headline "717.81%" MAPE is dominated by these small-denominator rows. For the cleaner accuracy signal, read the **dollar-weighted RMSE** — it answers "how wrong, in dollars, weighted by series size." Per-district MAPEs should be read the same way: treat wRMSE as primary, MAPE as a tail-risk diagnostic. The three pilot districts that did participate in backtest (Abbeville, Greenville, SC Public Charter) show very different MAPE profiles precisely because Abbeville has many small-dollar line items that inflate its MAPE while leaving its wRMSE modest.

## Per district

| District | n | MAPE | Weighted RMSE ($) |
|---|---:|---:|---:|
| Abbeville 60 | 334 | 1549.23% | $10,990,245 |
| Greenville 01 | 334 | 81.87% | $172,858,644 |
| SC Public Charter School District | 112 | 653.42% | $28,842,941 |

## Per revenue source (top-level bucket)

| Source bucket | n | MAPE | Weighted RMSE ($) |
|---|---:|---:|---:|
| 1000 | 80 | 536.47% | $18,203,952 |
| 2000 | 8 | n/a | n/a |
| 3000 | 222 | 2156.94% | $386,976,683 |
| 4000 | 98 | 101.18% | $12,677,989 |
| 5000 | 38 | 241.17% | $34,226,973 |

## Per expenditure function (top-level bucket)

| Function bucket | n | MAPE | Weighted RMSE ($) |
|---|---:|---:|---:|
| 100 | 159 | 263.88% | $3,396,443 |
| 200 | 96 | 176.28% | $17,071,150 |
| 300 | 21 | 1659.11% | $151,400 |
| 400 | 55 | 1081.89% | $36,091,302 |
| 500 | 3 | 92.80% | $42,302,799 |

## Method mix (backtest)

| Method | Count |
|---|---:|
| linear | 399 |
| cagr | 96 |
| exp_smoothing | 285 |
| insufficient_data | 0 |

## Spot-checks

### Spot-check: linear

- District: `Abbeville 60`
- Statement: `expenditure`
- Code: `113`
- Actual FY24-25: `6,529,179`
- Predicted FY24-25: `7,267,455.33`
- Error: `738,276.33` (`11.31%`)

### Spot-check: cagr

- District: `Abbeville 60`
- Statement: `expenditure`
- Code: `115`
- Actual FY24-25: `1,807,408`
- Predicted FY24-25: `1,624,372.90`
- Error: `-183,035.10` (`-10.13%`)

### Spot-check: insufficient

- District: `Abbeville 60`
- Statement: `expenditure`
- Code: `100`
- Training values (FY21-22..FY23-24): `[None, None, None]`
- Method: `insufficient_data` (fewer than 2 non-null points)
