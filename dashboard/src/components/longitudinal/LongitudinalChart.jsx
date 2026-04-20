import { useMemo, useRef } from 'react';
import {
  ComposedChart, Line, Area, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
} from 'recharts';
import { colors } from '../../theme';
import { formatCurrencyCompact, formatFy, methodLabel } from '../../lib/formatters';
import { getTotals, getProjectionForSeries, isPartialFy, getHorizonYears, requireLoaded } from '../../lib/districtData';
import ProjectionMethodTooltip from './ProjectionMethodTooltip';

// Build chart data = historical totals (from pilot_totals) + projected totals (summed leaf projections).
function buildChartData(district, audience) {
  const totals = getTotals();
  const horizon = getHorizonYears();
  const cache = requireLoaded();

  // Historical
  const hist = {};
  for (const t of totals) {
    if (t.district !== district) continue;
    if (!hist[t.fiscal_year]) hist[t.fiscal_year] = { fy: t.fiscal_year };
    if (t.statement_type === 'revenue') hist[t.fiscal_year].revenueHist = t.total;
    else hist[t.fiscal_year].expenditureHist = t.total;
  }
  const rows = Object.values(hist).sort((a, b) => a.fy.localeCompare(b.fy));

  // Last historical FY -- attach projection first-year start so the dashed line connects
  const lastFy = rows.length ? rows[rows.length - 1].fy : null;

  // Projected: sum leaf projection points per FY, per statement_type, for this district
  const projByFy = {}; // fy -> { revenueProj, revenueLower, revenueUpper, expProj, expLower, expUpper }
  for (const fy of horizon) projByFy[fy] = { fy };
  for (const series of cache.projections.series) {
    if (series.district !== district) continue;
    for (const p of series.projections) {
      if (p.point == null) continue;
      const bucket = projByFy[p.fy];
      if (!bucket) continue;
      const prefix = series.statement_type === 'revenue' ? 'revenue' : 'exp';
      bucket[`${prefix}Proj`] = (bucket[`${prefix}Proj`] || 0) + p.point;
      bucket[`${prefix}Lower`] = (bucket[`${prefix}Lower`] || 0) + (p.lower_80 ?? p.point);
      bucket[`${prefix}Upper`] = (bucket[`${prefix}Upper`] || 0) + (p.upper_80 ?? p.point);
    }
  }

  // Attach the last historical point to the projection lines so they connect visually.
  if (lastFy) {
    const lastRow = rows[rows.length - 1];
    // Create a composite row that also carries the "first projection point == last historical" so Recharts draws a connector.
    lastRow.revenueProj = lastRow.revenueHist;
    lastRow.expProj = lastRow.expenditureHist;
    // Band should start at historical point with zero width
    lastRow.revenueBand = [lastRow.revenueHist, lastRow.revenueHist];
    lastRow.expBand = [lastRow.expenditureHist, lastRow.expenditureHist];
  }

  for (const fy of horizon) {
    const p = projByFy[fy];
    const row = {
      fy,
      revenueProj: p.revenueProj ?? null,
      expProj: p.expProj ?? null,
      revenueBand: p.revenueLower != null && p.revenueUpper != null ? [p.revenueLower, p.revenueUpper] : null,
      expBand: p.expLower != null && p.expUpper != null ? [p.expLower, p.expUpper] : null,
    };
    rows.push(row);
  }
  return rows;
}

function ChartTooltip({ active, payload, label, audience }) {
  if (!active || !payload || !payload.length) return null;
  return (
    <div style={{
      background: '#fff',
      border: '1px solid var(--color-border)',
      borderRadius: 'var(--radius-sm)',
      padding: 'var(--space-3)',
      fontSize: 'var(--fs-sm)',
      color: 'var(--color-neutral-fg)',
      boxShadow: 'var(--shadow-md)',
    }}>
      <div style={{ fontWeight: 700, marginBottom: 4 }}>{formatFy(label)}</div>
      {payload.map((entry, i) => {
        if (!entry || entry.value == null) return null;
        if (Array.isArray(entry.value)) {
          const [lo, hi] = entry.value;
          return (
            <div key={i} style={{ color: entry.color }}>
              {entry.name}: {formatCurrencyCompact(lo)} – {formatCurrencyCompact(hi)} (80% CI)
            </div>
          );
        }
        return (
          <div key={i} style={{ color: entry.color }}>
            {entry.name}: {formatCurrencyCompact(entry.value)}
          </div>
        );
      })}
      {audience === 'analyst' && (
        <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--color-brand-tertiary)', marginTop: 4 }}>
          Projection bands are 80% confidence intervals.
        </div>
      )}
    </div>
  );
}

export default function LongitudinalChart({ district, audience, chartRef }) {
  const data = useMemo(() => buildChartData(district, audience), [district, audience]);
  const partialRev = isPartialFy({ district, statementType: 'revenue' });
  const partialExp = isPartialFy({ district, statementType: 'expenditure' });

  return (
    <figure
      ref={chartRef}
      className="longitudinal-chart-wrap"
      data-testid="longitudinal-chart"
      style={{
        background: '#fff',
        borderRadius: 'var(--radius-md)',
        border: '1px solid var(--color-border-subtle)',
        boxShadow: 'var(--shadow-md)',
        padding: 'var(--space-5)',
        marginBottom: 'var(--space-6)',
      }}
    >
      <figcaption style={{
        fontSize: 'var(--fs-xl)',
        color: 'var(--color-neutral-fg)',
        fontWeight: 700,
        marginBottom: 'var(--space-3)',
      }}>
        Revenue vs Expenditure — {district}
      </figcaption>
      {(partialRev || partialExp) && (
        <div role="status" style={{
          background: 'var(--color-partial-fy-badge-bg)',
          color: 'var(--color-partial-fy-badge-fg)',
          padding: '6px 12px',
          borderRadius: 'var(--radius-sm)',
          fontSize: 'var(--fs-sm)',
          marginBottom: 'var(--space-3)',
          display: 'inline-block',
        }}>
          Warning: FY24-25 data incomplete — projection band widened for partial-FY adjustment.
        </div>
      )}
      <div style={{ width: '100%', height: 360 }}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 12, right: 24, bottom: 8, left: 24 }}>
            <CartesianGrid stroke={colors.borderSubtle} strokeDasharray="3 3" vertical={false} />
            <XAxis
              dataKey="fy"
              tick={{ fill: colors.textPrimary, fontSize: 12 }}
              tickFormatter={formatFy}
              stroke={colors.border}
            />
            <YAxis
              tick={{ fill: colors.textPrimary, fontSize: 12 }}
              tickFormatter={(v) => formatCurrencyCompact(v)}
              stroke={colors.border}
              width={72}
            />
            <Tooltip content={<ChartTooltip audience={audience} />} />
            <Legend wrapperStyle={{ fontSize: 12 }} />

            {/* Confidence bands (drawn first, below lines) */}
            <Area
              type="monotone"
              dataKey="revenueBand"
              name="Revenue 80% CI"
              stroke="none"
              fill={partialRev ? colors.projection.partial_fy_band : colors.projection.band_fill}
              fillOpacity={partialRev ? colors.projection.partial_fy_band_opacity : colors.projection.band_opacity}
              isAnimationActive={false}
              connectNulls
            />
            <Area
              type="monotone"
              dataKey="expBand"
              name="Expenditure 80% CI"
              stroke="none"
              fill={partialExp ? colors.projection.partial_fy_band : colors.projection.band_fill}
              fillOpacity={partialExp ? colors.projection.partial_fy_band_opacity : colors.projection.band_opacity}
              isAnimationActive={false}
              connectNulls
            />

            {/* Historical: solid line + filled markers */}
            <Line
              type="monotone"
              dataKey="revenueHist"
              name="Revenue (historical)"
              stroke={colors.projection.historical}
              strokeWidth={2.5}
              dot={{ fill: colors.projection.historical, r: 4 }}
              activeDot={{ r: 6 }}
              connectNulls={false}
              isAnimationActive={false}
            />
            <Line
              type="monotone"
              dataKey="expenditureHist"
              name="Expenditure (historical)"
              stroke={colors.danger}
              strokeWidth={2.5}
              dot={{ fill: colors.danger, r: 4 }}
              activeDot={{ r: 6 }}
              connectNulls={false}
              isAnimationActive={false}
            />

            {/* Projected: dashed line + hollow markers */}
            <Line
              type="monotone"
              dataKey="revenueProj"
              name="Revenue (projected, 80% CI)"
              stroke={colors.projection.projected}
              strokeWidth={2}
              strokeDasharray="6 4"
              dot={{ fill: '#fff', stroke: colors.projection.projected, strokeWidth: 1.5, r: 4 }}
              activeDot={{ r: 6 }}
              connectNulls
              isAnimationActive={false}
            />
            <Line
              type="monotone"
              dataKey="expProj"
              name="Expenditure (projected, 80% CI)"
              stroke={colors.danger}
              strokeWidth={2}
              strokeDasharray="6 4"
              dot={{ fill: '#fff', stroke: colors.danger, strokeWidth: 1.5, r: 4 }}
              activeDot={{ r: 6 }}
              connectNulls
              isAnimationActive={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <div style={{ marginTop: 'var(--space-3)', display: 'flex', gap: 'var(--space-4)', flexWrap: 'wrap' }}>
        <ProjectionMethodTooltip method="auto" audience={audience} />
        <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--color-brand-tertiary)' }}>
          Historical solid with filled markers; projected dashed with hollow markers; shaded band = 80% confidence interval.
        </span>
      </div>
    </figure>
  );
}
