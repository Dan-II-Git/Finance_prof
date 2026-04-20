// Shared currency / percent / FY formatters for the longitudinal app.
// Public and analyst views share these to guarantee identical formatting.

export function formatCurrencyCompact(value) {
  if (value == null || !Number.isFinite(value)) return '—';
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1_000_000_000) return `${sign}$${(abs / 1_000_000_000).toFixed(2)}B`;
  if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${sign}$${(abs / 1_000).toFixed(0)}K`;
  return `${sign}$${abs.toFixed(0)}`;
}

export function formatCurrencyFull(value) {
  if (value == null || !Number.isFinite(value)) return '—';
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(value);
}

export function formatRange(lower, upper) {
  if (lower == null || upper == null) return '';
  return `${formatCurrencyCompact(lower)} – ${formatCurrencyCompact(upper)}`;
}

export function formatPercent(value, digits = 1) {
  if (value == null || !Number.isFinite(value)) return '—';
  return `${value.toFixed(digits)}%`;
}

export function formatFy(fy) {
  // FY2024-25 -> FY24-25
  if (!fy) return fy;
  const m = /^FY(\d{2})(\d{2})-(\d{2})$/.exec(fy);
  if (!m) return fy;
  return `FY${m[2]}-${m[3]}`;
}

export function methodLabel(method) {
  switch (method) {
    case 'linear': return 'Linear regression';
    case 'cagr': return 'Compound growth (CAGR)';
    case 'exp_smoothing': return 'Exponential smoothing';
    case 'insufficient_data': return 'Insufficient data';
    default: return method || '—';
  }
}
