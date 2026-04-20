import { useMemo, useState } from 'react';
import { listSeriesForDistrict } from '../../lib/districtData';
import { formatCurrencyCompact, formatRange, formatFy, formatPercent, methodLabel } from '../../lib/formatters';

export default function LineItemDrilldown({ district, audience }) {
  const [statementType, setStatementType] = useState('expenditure');

  const rows = useMemo(() => {
    const all = listSeriesForDistrict({ district, statementType });
    // Compute display fields
    return all.map(s => {
      const lastFy = s.history.length ? s.history[s.history.length - 1] : { fy: null, amount: null };
      const proj = s.projection;
      const firstProj = proj && proj.projections && proj.projections[0];
      return {
        code: s.code,
        label: s.code_description,
        lastFy: lastFy.fy,
        lastAmount: lastFy.amount,
        proj: firstProj ? firstProj.point : null,
        lower: firstProj ? firstProj.lower_80 : null,
        upper: firstProj ? firstProj.upper_80 : null,
        method: proj ? proj.method : null,
        mape: proj ? proj.in_sample_mape : null,
        partial: proj ? proj.partial_fy_adjustment : false,
      };
    })
    // Sort by absolute projected dollar size, desc, nulls last
    .sort((a, b) => {
      const av = Math.abs(a.proj ?? 0);
      const bv = Math.abs(b.proj ?? 0);
      return bv - av;
    })
    .slice(0, 40);
  }, [district, statementType]);

  return (
    <div
      className="longitudinal-drilldown"
      style={{
        background: '#fff',
        borderRadius: 'var(--radius-md)',
        border: '1px solid var(--color-border-subtle)',
        boxShadow: 'var(--shadow-md)',
        padding: 'var(--space-5)',
        marginBottom: 'var(--space-6)',
        overflowX: 'auto',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', marginBottom: 'var(--space-3)' }}>
        <h3 style={{
          margin: 0, fontSize: 'var(--fs-xl)', color: 'var(--color-neutral-fg)', fontWeight: 700,
        }}>Line-item drilldown</h3>
        <select
          value={statementType}
          onChange={e => setStatementType(e.target.value)}
          aria-label="Statement type"
          style={{
            fontFamily: 'var(--font-body)',
            fontSize: 'var(--fs-sm)',
            padding: '4px 8px',
            border: '1px solid var(--color-border)',
            borderRadius: 'var(--radius-sm)',
            color: 'var(--color-neutral-fg)',
            background: '#fff',
          }}
        >
          <option value="expenditure">Expenditure</option>
          <option value="revenue">Revenue</option>
        </select>
        <span style={{ fontSize: 'var(--fs-xs)', color: 'var(--color-brand-tertiary)' }}>
          Top 40 by projected dollar impact
        </span>
      </div>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 'var(--fs-sm)' }}>
        <caption style={{ textAlign: 'left', fontSize: 'var(--fs-xs)', color: 'var(--color-brand-tertiary)', padding: '4px 0' }}>
          {district} — {statementType} — projected FY2025-26 with 80% confidence band.
        </caption>
        <thead>
          <tr style={{ borderBottom: '2px solid var(--color-border)' }}>
            {audience === 'analyst' && <th scope="col" style={thStyle}>Code</th>}
            <th scope="col" style={thStyle}>Description</th>
            <th scope="col" style={thRightStyle}>Latest FY actual</th>
            <th scope="col" style={thRightStyle}>FY25-26 projected</th>
            <th scope="col" style={thStyle}>Flag</th>
            {audience === 'analyst' && <th scope="col" style={thStyle}>Method</th>}
            {audience === 'analyst' && <th scope="col" style={thRightStyle}>
              MAPE <abbr title="MAPE is inflated by small-dollar denominator lines (|actual| < $1,000). Use dollar-weighted RMSE as the primary quality gauge.">[?]</abbr>
            </th>}
          </tr>
        </thead>
        <tbody>
          {rows.map(r => (
            <tr key={r.code} style={{ borderBottom: '1px solid var(--color-border-subtle)' }}>
              {audience === 'analyst' && <td style={{ ...tdStyle, fontFamily: 'var(--font-mono)' }}>{r.code}</td>}
              <th scope="row" style={{ ...tdStyle, fontWeight: 500, textAlign: 'left' }}>{r.label}</th>
              <td style={tdRightStyle}>{formatCurrencyCompact(r.lastAmount)}</td>
              <td style={tdRightStyle}>
                <div>{formatCurrencyCompact(r.proj)}</div>
                {r.lower != null && r.upper != null && (
                  <div style={{ fontSize: 'var(--fs-xs)', color: 'var(--color-brand-tertiary)' }}>
                    ({formatRange(r.lower, r.upper)})
                  </div>
                )}
              </td>
              <td style={tdStyle}>
                {r.method === 'insufficient_data'
                  ? <span style={nodataPill}>no data</span>
                  : r.partial
                    ? <span style={partialPill}>partial</span>
                    : ''}
              </td>
              {audience === 'analyst' && <td style={tdStyle}>{methodLabel(r.method)}</td>}
              {audience === 'analyst' && <td style={tdRightStyle}>{formatPercent(r.mape)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const thStyle = {
  textAlign: 'left',
  padding: '8px 10px',
  fontWeight: 700,
  fontSize: 'var(--fs-xs)',
  color: 'var(--color-brand-tertiary)',
  textTransform: 'uppercase',
  letterSpacing: '0.5px',
  whiteSpace: 'nowrap',
};
const thRightStyle = { ...thStyle, textAlign: 'right' };
const tdStyle = {
  padding: '8px 10px',
  color: 'var(--color-neutral-fg)',
  verticalAlign: 'top',
};
const tdRightStyle = {
  ...tdStyle,
  textAlign: 'right',
  fontFamily: 'var(--font-mono)',
  fontVariantNumeric: 'tabular-nums',
};
const partialPill = {
  background: 'var(--color-partial-fy-badge-bg)',
  color: 'var(--color-partial-fy-badge-fg)',
  padding: '2px 8px',
  borderRadius: 'var(--radius-sm)',
  fontSize: 'var(--fs-xs)',
  fontWeight: 600,
};
const nodataPill = {
  background: 'var(--color-border)',
  color: '#fff',
  padding: '2px 8px',
  borderRadius: 'var(--radius-sm)',
  fontSize: 'var(--fs-xs)',
  fontWeight: 600,
};
