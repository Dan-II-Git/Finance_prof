import { useEffect, useRef, useState } from 'react';
import { loadAll, listDistricts } from '../../lib/districtData';
import AudienceToggle, { readPersistedAudience } from './AudienceToggle';
import DistrictSelector from './DistrictSelector';
import KpiStrip from './KpiStrip';
import LongitudinalChart from './LongitudinalChart';
import LineItemDrilldown from './LineItemDrilldown';
import ExportControls from './ExportControls';

export default function LongitudinalApp() {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState(null);
  const [district, setDistrict] = useState('Greenville 01');
  const [audience, setAudience] = useState(readPersistedAudience());
  const rootRef = useRef(null);
  const chartRef = useRef(null);

  useEffect(() => {
    loadAll().then(() => setReady(true)).catch(e => setError(String(e)));
  }, []);

  if (error) {
    return <div style={{ padding: 32, color: 'var(--color-danger)' }}>Failed to load data: {error}</div>;
  }
  if (!ready) {
    return <div style={{ padding: 32, color: 'var(--color-brand-tertiary)' }}>Loading longitudinal data…</div>;
  }

  const districts = listDistricts();

  return (
    <div
      ref={rootRef}
      className="longitudinal-root"
      style={{
        fontFamily: 'var(--font-body)',
        color: 'var(--color-neutral-fg)',
        background: 'var(--color-neutral-bg)',
        padding: 'var(--space-6)',
        minHeight: '100vh',
      }}
    >
      {audience === 'analyst' && (
        <div style={{
          background: 'var(--color-partial-fy-badge-bg)',
          color: 'var(--color-partial-fy-badge-fg)',
          padding: '4px 12px',
          borderRadius: 'var(--radius-sm)',
          fontSize: 'var(--fs-sm)',
          fontWeight: 600,
          display: 'inline-block',
          marginBottom: 'var(--space-3)',
        }}>Analyst view</div>
      )}
      <header
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 'var(--space-4)',
          flexWrap: 'wrap',
          marginBottom: 'var(--space-5)',
        }}
      >
        <div>
          <h1 style={{
            margin: 0,
            fontSize: 'var(--fs-3xl)',
            lineHeight: 'var(--lh-3xl)',
            color: 'var(--color-brand-primary)',
            fontWeight: 700,
          }}>SCDE Longitudinal Finance</h1>
          <p style={{
            margin: 0,
            fontSize: 'var(--fs-sm)',
            color: 'var(--color-brand-tertiary)',
          }}>Three fiscal years of history (FY2022-23 – FY2024-25) and three years of projections with 80% confidence bands.</p>
        </div>
        <AudienceToggle value={audience} onChange={setAudience} />
      </header>

      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: 'var(--space-4)',
        marginBottom: 'var(--space-5)',
        flexWrap: 'wrap',
      }}>
        <DistrictSelector districts={districts} value={district} onChange={setDistrict} />
        <ExportControls rootRef={rootRef} chartRef={chartRef} />
      </div>

      <KpiStrip district={district} audience={audience} />

      <LongitudinalChart district={district} audience={audience} chartRef={chartRef} />

      <LineItemDrilldown district={district} audience={audience} />

      <footer style={{
        fontSize: 'var(--fs-xs)',
        color: 'var(--color-brand-tertiary)',
        marginTop: 'var(--space-6)',
      }}>
        Data FY2022-23 through FY2024-25. Projections generated 2026-04-19. No projection = insufficient historical data (fewer than 2 non-null FYs).
      </footer>
    </div>
  );
}
