"""
SCDE Finance — Phase 3 Projection Modeling
==========================================

Pure NumPy + stdlib implementation of per-series forecasting with three
candidate methods (linear OLS, CAGR, simple/Holt exponential smoothing).
Model selection is by leave-last-out MAPE on the training window.

Public API
----------
    fit_and_project(series, forward=3, series_meta)

Returns a dict of the form:
    {
        "method": "linear" | "cagr" | "exp_smoothing" | "insufficient_data",
        "projections": [
            {"fy": <str>, "point": <float|None>,
             "lower_80": <float|None>, "upper_80": <float|None>},
            ...
        ],
        "in_sample_mape": <float|None>,
        "partial_fy_adjustment": <bool>
    }

Partial-FY adjustment
---------------------
When ``series_meta['partial_fy_adjustment']`` is truthy, the projector
trains only on the first ``len(series)-1`` points (i.e. it drops the
FY24-25 partial snapshot) and widens the 80% interval additively by
25% of the point projection.

Design notes
------------
- Nulls / NaN / Infinity in the input are coerced to Python None and
  treated as missing. Negatives are allowed (they appear in net-of-
  refund revenue lines) — CAGR simply falls back to linear when the
  start / end values straddle zero.
- "80% band" uses z=1.28.
- Fewer than 2 non-null points => method='insufficient_data' and
  projection points are all None.
"""

from __future__ import annotations

import math
from typing import List, Optional, Sequence

import numpy as np


Z80 = 1.28
HORIZON_FYS_DEFAULT = ("FY2025-26", "FY2026-27", "FY2027-28")


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def _clean(series: Sequence[Optional[float]]) -> List[Optional[float]]:
    """Coerce NaN / Inf / non-finite values to None; leave real numbers alone."""
    out: List[Optional[float]] = []
    for v in series:
        if v is None:
            out.append(None)
            continue
        try:
            f = float(v)
        except (TypeError, ValueError):
            out.append(None)
            continue
        if not math.isfinite(f):
            out.append(None)
        else:
            out.append(f)
    return out


def _non_null_indexed(series: Sequence[Optional[float]]):
    """Return (xs, ys) numpy arrays of indices & values for non-null entries."""
    xs, ys = [], []
    for i, v in enumerate(series):
        if v is not None:
            xs.append(float(i))
            ys.append(float(v))
    return np.asarray(xs, dtype=float), np.asarray(ys, dtype=float)


def _mape(actual: np.ndarray, predicted: np.ndarray) -> float:
    """Symmetric-safe MAPE: ignore points where |actual| < 1e-9."""
    mask = np.abs(actual) > 1e-9
    if not np.any(mask):
        return float("nan")
    return float(np.mean(np.abs((actual[mask] - predicted[mask]) / actual[mask])))


# ---------------------------------------------------------------------------
# Candidate models
# ---------------------------------------------------------------------------

def _fit_linear(series: Sequence[Optional[float]]):
    """OLS on index. Returns (fitted_values_full_len, forecast_fn, resid_std)."""
    xs, ys = _non_null_indexed(series)
    n = len(series)
    if len(xs) < 2:
        return None
    slope, intercept = np.polyfit(xs, ys, 1)
    fitted = slope * np.arange(n) + intercept
    # residual std on observed points
    resid = ys - (slope * xs + intercept)
    # sample std with ddof=1 when possible
    if len(xs) >= 3:
        resid_std = float(np.std(resid, ddof=1))
    else:
        resid_std = float(np.std(resid))

    def forecast(h_index: int) -> float:
        return float(slope * h_index + intercept)

    return fitted, forecast, resid_std


def _fit_cagr(series: Sequence[Optional[float]]):
    """Constant-growth between first & last non-null non-zero values.

    Band uses sample std of log-returns (when >=2 log-returns available).
    Falls back to None if start / end values straddle zero or are not both
    strictly positive (log is undefined otherwise).
    """
    xs, ys = _non_null_indexed(series)
    n = len(series)
    if len(xs) < 2:
        return None
    if ys[0] <= 0 or ys[-1] <= 0:
        return None  # CAGR requires strictly positive anchors
    span = xs[-1] - xs[0]
    if span <= 0:
        return None
    growth = (ys[-1] / ys[0]) ** (1.0 / span)
    if not math.isfinite(growth) or growth <= 0:
        return None

    # log-returns for band
    log_returns = []
    for i in range(1, len(ys)):
        gap = xs[i] - xs[i - 1]
        if ys[i] > 0 and ys[i - 1] > 0 and gap > 0:
            lr = math.log(ys[i] / ys[i - 1]) / gap
            log_returns.append(lr)
    if len(log_returns) >= 2:
        sigma = float(np.std(log_returns, ddof=1))
    elif log_returns:
        sigma = float(abs(log_returns[0]))
    else:
        sigma = 0.0

    base_value = ys[-1]
    base_index = xs[-1]

    fitted = np.array(
        [ys[0] * (growth ** (i - xs[0])) for i in range(n)], dtype=float
    )

    def forecast(h_index: int) -> float:
        return float(base_value * (growth ** (h_index - base_index)))

    return fitted, forecast, (growth, sigma, base_value, base_index)


def _fit_exp_smoothing(series: Sequence[Optional[float]]):
    """Simple exponential smoothing or Holt's linear trend for >=3 points.

    Interpolates missing interior points with linear interp on observed
    (so the smoother sees a complete sequence). α (and β for Holt) chosen
    by coarse grid search minimising one-step-ahead SSE on training data.
    """
    xs, ys = _non_null_indexed(series)
    n = len(series)
    if len(xs) < 2:
        return None

    # Linear-interpolate internal gaps so the recursive smoother has a
    # complete history; extrapolation is flat.
    full_idx = np.arange(n, dtype=float)
    y_full = np.interp(full_idx, xs, ys)

    use_holt = len(xs) >= 3

    alphas = [0.2, 0.35, 0.5, 0.65, 0.8]
    betas = [0.1, 0.2, 0.3, 0.5] if use_holt else [0.0]

    best = None  # (sse, alpha, beta, fitted, level, trend)
    for a in alphas:
        for b in betas:
            level = float(y_full[0])
            trend = float(y_full[1] - y_full[0]) if use_holt else 0.0
            fitted = np.empty(n, dtype=float)
            fitted[0] = level
            sse = 0.0
            for t in range(1, n):
                prev_level = level
                prev_trend = trend
                forecast_t = prev_level + prev_trend  # one-step-ahead
                fitted[t] = forecast_t
                err = y_full[t] - forecast_t
                sse += err * err
                level = a * y_full[t] + (1 - a) * (prev_level + prev_trend)
                if use_holt:
                    trend = b * (level - prev_level) + (1 - b) * prev_trend
            if best is None or sse < best[0]:
                best = (sse, a, b, fitted.copy(), level, trend)

    sse, alpha, beta, fitted, final_level, final_trend = best
    resid = y_full[1:] - fitted[1:]
    if len(resid) >= 2:
        resid_std = float(np.std(resid, ddof=1))
    else:
        resid_std = float(np.std(resid)) if len(resid) else 0.0

    def forecast(h_index: int) -> float:
        steps = h_index - (n - 1)
        return float(final_level + final_trend * steps)

    return fitted, forecast, resid_std


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------

def _evaluate_candidate(name: str, fit_result, series_clean, train_upto: int):
    """Compute leave-last-out MAPE for the candidate using ``train_upto``
    points as training (rest is held out for scoring). Returns MAPE or
    math.inf when candidate cannot be evaluated."""
    if fit_result is None:
        return math.inf
    # Build sub-series for training only
    train_series = list(series_clean[:train_upto])
    # We must refit on the training window; reuse the same candidate fitter.
    if name == "linear":
        refit = _fit_linear(train_series)
    elif name == "cagr":
        refit = _fit_cagr(train_series)
    elif name == "exp_smoothing":
        refit = _fit_exp_smoothing(train_series)
    else:
        return math.inf
    if refit is None:
        return math.inf
    _, forecast_fn, _meta = refit
    # Score on held-out non-null indices
    held_actual, held_pred = [], []
    for i in range(train_upto, len(series_clean)):
        v = series_clean[i]
        if v is None:
            continue
        held_actual.append(v)
        held_pred.append(forecast_fn(i))
    if not held_actual:
        return math.inf
    mape = _mape(np.asarray(held_actual), np.asarray(held_pred))
    if not math.isfinite(mape):
        return math.inf
    return float(mape)


def _in_sample_mape(fit_result, series_clean) -> float:
    """In-sample MAPE comparing fitted to observed values."""
    if fit_result is None:
        return float("nan")
    fitted, _forecast, _meta = fit_result
    actual, pred = [], []
    for i, v in enumerate(series_clean):
        if v is None:
            continue
        actual.append(v)
        pred.append(fitted[i])
    if not actual:
        return float("nan")
    m = _mape(np.asarray(actual), np.asarray(pred))
    return float(m) if math.isfinite(m) else float("nan")


def fit_and_project(
    series: Sequence[Optional[float]],
    forward: int = 3,
    series_meta: Optional[dict] = None,
) -> dict:
    """Fit candidate models to ``series`` and return projections.

    Parameters
    ----------
    series : sequence of float or None
        Historical values, index 0 = earliest FY, last index = most recent FY.
    forward : int
        Number of future periods to project.
    series_meta : dict
        Must contain ``horizon_fys`` (list of length==forward of strings) to
        label the output. May contain ``partial_fy_adjustment`` (bool).
    """
    series_meta = dict(series_meta or {})
    horizon_fys = series_meta.get("horizon_fys") or list(HORIZON_FYS_DEFAULT[:forward])
    if len(horizon_fys) != forward:
        raise ValueError("horizon_fys length must equal forward")
    partial = bool(series_meta.get("partial_fy_adjustment", False))

    clean = _clean(series)

    # If partial-FY: drop the last entry for training.
    if partial and len(clean) >= 1:
        train_series = clean[:-1]
    else:
        train_series = clean

    non_null = [v for v in train_series if v is not None]
    if len(non_null) < 2:
        return {
            "method": "insufficient_data",
            "projections": [
                {"fy": fy, "point": None, "lower_80": None, "upper_80": None}
                for fy in horizon_fys
            ],
            "in_sample_mape": None,
            "partial_fy_adjustment": partial,
        }

    # Fit all candidates on the (possibly truncated) training series.
    fits = {
        "linear": _fit_linear(train_series),
        "cagr": _fit_cagr(train_series),
        "exp_smoothing": _fit_exp_smoothing(train_series),
    }

    # Leave-last-out MAPE: reserve the last non-null point as holdout.
    # Find index of last non-null in train_series.
    last_nn = None
    for i in range(len(train_series) - 1, -1, -1):
        if train_series[i] is not None:
            last_nn = i
            break
    # Need at least 2 non-null before the held-out point for candidates to fit.
    # If not enough, skip backtest and pick by in-sample MAPE.
    pre_holdout_non_null = sum(
        1 for v in train_series[:last_nn] if v is not None
    ) if last_nn is not None else 0

    scores: dict = {}
    if last_nn is not None and pre_holdout_non_null >= 2:
        for name in ("linear", "cagr", "exp_smoothing"):
            scores[name] = _evaluate_candidate(name, fits[name], train_series, last_nn)
    # If no candidate got a finite holdout score, fall back to in-sample MAPE.
    if not scores or not any(math.isfinite(s) for s in scores.values()):
        scores = {
            name: _in_sample_mape(fits[name], train_series)
            for name in ("linear", "cagr", "exp_smoothing")
        }

    # Ties broken by linear (simplest): when scores equal, prefer linear.
    def _rank_key(item):
        name, score = item
        # unavailable -> push to the back
        if score is None or not math.isfinite(score):
            return (1, 0, 0)
        # method precedence when tied: linear < exp_smoothing < cagr
        prec = {"linear": 0, "exp_smoothing": 1, "cagr": 2}[name]
        return (0, score, prec)

    ranked = sorted(scores.items(), key=_rank_key)
    chosen_name = None
    for name, _score in ranked:
        if fits[name] is not None:
            chosen_name = name
            break

    if chosen_name is None:
        # Nothing fit — insufficient data after all.
        return {
            "method": "insufficient_data",
            "projections": [
                {"fy": fy, "point": None, "lower_80": None, "upper_80": None}
                for fy in horizon_fys
            ],
            "in_sample_mape": None,
            "partial_fy_adjustment": partial,
        }

    fit_result = fits[chosen_name]
    in_sample = _in_sample_mape(fit_result, train_series)

    # Build projections. h_index is the position in the ORIGINAL full-length
    # series (len(clean)+k for k=0..forward-1 when partial is False; when
    # partial, we trained on clean[:-1], so the first projection is at
    # h_index = len(clean) (i.e. one step past the dropped FY24-25), which
    # aligns with the FY2025-26 horizon label.
    n_train = len(train_series)
    projections = []
    _, forecast_fn, fit_meta = fit_result

    for k, fy in enumerate(horizon_fys):
        h_index = n_train + k  # step forward from end of training window
        point = forecast_fn(h_index)

        if chosen_name == "linear":
            resid_std = fit_meta  # type: ignore[assignment]
            steps_ahead = h_index - (n_train - 1)
            half = Z80 * resid_std * math.sqrt(max(steps_ahead, 1))
            lower = point - half
            upper = point + half
        elif chosen_name == "cagr":
            growth, sigma, base_value, base_index = fit_meta  # type: ignore[misc]
            steps_ahead = h_index - base_index
            # Band on log scale, then exponentiate
            half_log = Z80 * sigma * math.sqrt(max(steps_ahead, 1))
            lower = point * math.exp(-half_log)
            upper = point * math.exp(half_log)
        else:  # exp_smoothing
            resid_std = fit_meta  # type: ignore[assignment]
            steps_ahead = h_index - (n_train - 1)
            half = Z80 * resid_std * math.sqrt(max(steps_ahead, 1))
            lower = point - half
            upper = point + half

        # Partial-FY widening: add 25% of |point| to each side.
        if partial:
            pad = 0.25 * abs(point)
            lower -= pad
            upper += pad

        # Sanity: enforce lower <= point <= upper
        lo = float(min(lower, point))
        up = float(max(upper, point))

        projections.append(
            {
                "fy": fy,
                "point": float(point) if math.isfinite(point) else None,
                "lower_80": float(lo) if math.isfinite(lo) else None,
                "upper_80": float(up) if math.isfinite(up) else None,
            }
        )

    return {
        "method": chosen_name,
        "projections": projections,
        "in_sample_mape": float(in_sample) if math.isfinite(in_sample) else None,
        "partial_fy_adjustment": partial,
    }


__all__ = ["fit_and_project", "HORIZON_FYS_DEFAULT"]
