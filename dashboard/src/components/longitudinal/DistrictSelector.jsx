export default function DistrictSelector({ districts, value, onChange }) {
  return (
    <div className="longitudinal-district-selector" style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--space-2)' }}>
      <label htmlFor="district-select" style={{ fontSize: 'var(--fs-sm)', color: 'var(--color-brand-tertiary)' }}>
        District:
      </label>
      <select
        id="district-select"
        value={value}
        onChange={e => onChange(e.target.value)}
        style={{
          fontFamily: 'var(--font-body)',
          fontSize: 'var(--fs-sm)',
          padding: '6px 10px',
          border: '1px solid var(--color-border)',
          borderRadius: 'var(--radius-sm)',
          color: 'var(--color-neutral-fg)',
          background: '#fff',
          minWidth: 220,
        }}
      >
        {districts.map(d => <option key={d} value={d}>{d}</option>)}
      </select>
    </div>
  );
}
