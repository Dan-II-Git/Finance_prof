import { formatCurrencyCompact, formatFy } from '../../lib/formatters';
import {
  getTotal,
  isPartialFy,
  latestFy,
  listSeriesForDistrict,
  getHorizonYears,
} from '../../lib/districtData';

function Card({ label, value, subtext, caption, partial }) {
  return (
    <article
      className="longitudinal-kpi-card"
      style={{
        background: '#fff',
        borderRadius: 'var(--radius-md)',
        border: '1px solid var(--color-border-subtle)',
        boxShadow: 'var(--shadow-md)',
        padding: 'var(--space-5)',
        display: 'flex',
        flexDirection: 'column',
        gap: 4,
      }}
    >
      <div style={{
        fontSize: 'var(--fs-xs)',
        color: 'var(--color-brand-tertiary)',
        textTransform: 'uppercase',
        letterSpacing: '0.5px',
        fontWeight: 600,
      }}>{label}</div>
      <div style={{
        fontSize: 'var(--fs-3xl)',
        lineHeight: 'var(--lh-3xl)',
        color: 'var(--color-neutral-fg)',
        fontWeight: 700,
        fontVariantNumeric: 'tabular-nums',
      }}>{value}</div>
      {subtext && (
        <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--color-brand-tertiary)' }}>{subtext}</div>
      )}
      {caption && (
        <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--color-neutral-fg)' }}>{caption}</div>
      )}
      {partial && (
        <span style={{
          display: 'inline-block',
          marginTop: 6,
          padding: '2px 8px',
          background: 'var(--color-partial-fy-badge-bg)',
          color: 'var(--color-partial-fy-badge-fg)',
          borderRadius: 'var(--radius-sm)',
          fontSize: 'var(--fs-xs)',
          fontWeight: 600,
        }}>Partial FY</span>
      )}
    </article>
  );
}

export default function KpiStrip({ district, audience }) {
  const lastFy = latestFy();
  const revenue = getTotal({ district, fiscalYear: lastFy, statementType: 'revenue' });
  const expenditure = getTotal({ district, fiscalYear: lastFy, statementType: 'expenditure' });
  const netPosition = revenue != null && expenditure != null ? revenue - expenditure : null;

  // Projected FY25-26 revenue total: sum of leaf projection points for the first horizon year.
  // Nulls (insufficient-data series) are skipped; partial-FY series contribute their widened point.
  const partial = isPartialFy({ district, statementType: 'revenue' });
  const firstHorizon = getHorizonYears()[0];
  const projectedTotal = (() => {
    const series = listSeriesForDistrict({ district, statementType: 'revenue' });
    let sum = 0;
    let any = false;
    for (const s of series) {
      const p = s.projection?.projections?.find((r) => r.fy === firstHorizon);
      if (p && typeof p.point === 'number') {
        sum += p.point;
        any = true;
      }
    }
    return any ? sum : null;
  })();

  return (
    <div
      className="longitudinal-kpi-strip"
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
        gap: 'var(--space-4)',
        marginBottom: 'var(--space-6)',
      }}
    >
      <Card
        label="Total Revenue"
        value={formatCurrencyCompact(revenue)}
        caption={`${formatFy(lastFy)} actual`}
        partial={partial}
      />
      <Card
        label="Total Expenditure"
        value={formatCurrencyCompact(expenditure)}
        caption={`${formatFy(lastFy)} actual`}
        partial={isPartialFy({ district, statementType: 'expenditure' })}
      />
      <Card
        label="Net Position"
        value={formatCurrencyCompact(netPosition)}
        caption={netPosition != null ? (netPosition >= 0 ? 'Surplus' : 'Deficit') : ''}
      />
      <Card
        label={`Projected ${formatFy(firstHorizon)} Revenue`}
        value={projectedTotal != null ? formatCurrencyCompact(projectedTotal) : '—'}
        caption={audience === 'analyst' ? '80% band · method per series in drilldown' : 'Projection with 80% confidence band'}
        partial={partial}
      />
    </div>
  );
}
