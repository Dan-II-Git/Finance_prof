# Modeling

How the dashboard generates three-year projections with 80% confidence bands from the active three-year window of fiscal history (FY2022-23 – FY2024-25; FY2021-22 is excluded from the active dataset — see [discovery/requirements.md](discovery/requirements.md) decision record). All logic lives in `models/projection.py` (pure NumPy + stdlib) and is driven by `scripts/run_projections.py`.

## Candidate models

For every (district, statement_type, code) series, three candidates are fit on the available training window:

1. **Linear OLS** — least-squares fit of `amount = a + b · year_index`. Works well on steady growth or decline; robust to modest noise when only 2-3 training points are available (the current regime after FY2021-22 was excluded).
2. **CAGR** (Compound Annual Growth Rate) — fits a constant-growth multiplier. Useful when revenue grows proportionally rather than additively.
3. **Exponential smoothing** — simple or Holt's linear-trend form, depending on whether the series shows a clear trend. Damped; useful when recent observations should weigh more heavily.

## Auto-selection rule

Per series:

1. Compute **leave-last-out MAPE** for each candidate: fit on training window minus the last observation, predict that last observation, measure `|actual − predicted| / |actual|`.
2. Pick the candidate with the lowest MAPE.
3. **Tiebreak on `linear`.** When candidates tie (or are within a small epsilon), prefer `linear` — it has the fewest degrees of freedom.

The chosen method is recorded per series in `projections_FY2025-26.json` so the analyst view can surface it and so spot-checks remain reproducible.

### Insufficient-data handling

If a series has fewer than two non-null training values, no candidate is fit. The output carries `method: "insufficient_data"` with `null` for each horizon-year point, lower, and upper. The UI renders these with a hatched gap and a "No projection" note (see [user-guide.md](user-guide.md)).

## 80% band construction

For each candidate:

- **Linear OLS** — standard prediction-interval formula around the regression line, using the residual standard error and the 80% t-quantile for the available degrees of freedom. Band widens with horizon because the leverage term grows with distance from the training mean.
- **CAGR** — log-linear regression on `ln(amount)` gives a multiplicative prediction interval; transformed back to dollar space the band is asymmetric (wider on the upside).
- **Exponential smoothing** — forecast variance grows as a function of the smoothing parameters and horizon step; the 80% band is derived from the one-step standard error scaled by the horizon-specific multiplier.

All three methods produce `(lower_80, point, upper_80)` triples that satisfy `lower_80 ≤ point ≤ upper_80` (verified across the full projection run, 0 violations on 5,940 rows).

## Partial-FY adjustment rule

When `FY24-25_total / FY23-24_total < 0.5` for a (district, statement_type) pair, that pair is **partial-FY-flagged**. Five pairs are flagged today:

- `Charleston 01 | revenue`, `Charleston 01 | expenditure`
- `Richland 01 | revenue`, `Richland 01 | expenditure`
- `SC Public Charter School District | revenue`

For every series inside a flagged pair:

1. **Training drops FY24-25.** The candidate is fit on FY21-22, FY22-23, FY23-24 only.
2. **Band pads by ±25% of the point projection.** `lower_80 → lower_80 − 0.25 · |point|`, `upper_80 → upper_80 + 0.25 · |point|`. This is additive to the candidate's own prediction interval; the widened band is meant to convey "more uncertainty than the model alone captured, because the last year is a mixed snapshot."
3. The UI surfaces a `Partial-FY` status banner and renders the band in gold rather than the default blue-tinted fill.

## Backtest protocol

Implemented in `scripts/backtest.py`; report at [modeling/backtest_report.md](modeling/backtest_report.md).

- Hold out **FY2024-25** on non-partial-FY-flagged series only.
- Train candidates on FY21-22, FY22-23, FY23-24; predict FY24-25.
- Compare against the actual FY24-25 amount; compute per-series absolute percent error and dollar error.
- Aggregate: overall MAPE (over `|actual| > 0` rows), dollar-weighted RMSE (weights = `|actual|`), and per-district / per-source-bucket / per-function-bucket breakdowns.
- Method-mix counts across the backtest and three spot-checks (one linear, one CAGR, one insufficient-data) are included for audit.

See [modeling/backtest_report.md](modeling/backtest_report.md) for the full table.

## MAPE caveat

MAPE divides the error by the actual value, so any series whose actual FY24-25 amount is close to zero produces enormous percentage errors even when the dollar error is trivial. The headline MAPE reported in the backtest is dominated by these small-denominator rows. For the cleaner accuracy signal, read the **dollar-weighted RMSE** — it answers "how wrong, in dollars, weighted by series size." Per-district MAPEs should be read the same way: treat wRMSE as primary, MAPE as a tail-risk diagnostic.

This is the same caveat the Phase 3 backtest report publishes; the analyst-view UI links to it from the `[?]` tooltip next to each MAPE value.

## Limitations and non-goals

- **3-year horizon only.** Longer-horizon projections would require either more training history or an explicit decay-to-trend assumption; out of scope for the prototype.
- **No ARIMA / Prophet.** The candidate pool is intentionally small for explainability. The module's public API (`fit_and_project(series, forward, series_meta)`) is pluggable, so richer models can be added without changing callers.
- **No covariates.** Enrollment, per-pupil funding formulas, and macro indicators are not inputs. Each series is modeled univariately.
- **One usable holdout year.** Because FY24-25 is partial for half the pilot pairs, the backtest effectively measures Greenville 01, Abbeville 60, and SC Public Charter expenditure. A proper rolling backtest needs at least five FYs of clean history and is deferred.
- **Pilot district scope.** The projection run covers the five pilot districts. The pipeline (not the UI) is ready for all 111 — see [data-pipeline.md](data-pipeline.md).
