import { useEffect } from 'react';

const STORAGE_KEY = 'scde:audience';

export function useAudience() {
  // Lazy localStorage read; default Public per requirements.
  const read = () => {
    if (typeof window === 'undefined') return 'public';
    try { return window.localStorage.getItem(STORAGE_KEY) || 'public'; }
    catch { return 'public'; }
  };
  return read;
}

export default function AudienceToggle({ value, onChange }) {
  useEffect(() => {
    try { window.localStorage.setItem(STORAGE_KEY, value); } catch { /* ignore */ }
  }, [value]);

  return (
    <fieldset
      className="longitudinal-audience-toggle"
      role="radiogroup"
      aria-label="View mode"
      style={{
        border: `1px solid var(--color-border)`,
        borderRadius: 'var(--radius-md)',
        padding: '4px 8px',
        display: 'inline-flex',
        gap: 'var(--space-2)',
        alignItems: 'center',
        background: '#fff',
      }}
    >
      <legend style={{ fontSize: 'var(--fs-xs)', color: 'var(--color-brand-tertiary)', padding: '0 4px' }}>
        View
      </legend>
      {['public', 'analyst'].map(opt => (
        <label key={opt} style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 4,
          fontSize: 'var(--fs-sm)',
          color: 'var(--color-neutral-fg)',
          cursor: 'pointer',
          padding: '4px 8px',
          borderRadius: 'var(--radius-sm)',
          background: value === opt ? 'var(--color-brand-secondary)' : 'transparent',
          color: value === opt ? '#fff' : 'var(--color-neutral-fg)',
        }}>
          <input
            type="radio"
            name="audience"
            value={opt}
            checked={value === opt}
            onChange={() => onChange(opt)}
            style={{ accentColor: 'var(--color-brand-secondary)' }}
          />
          <span style={{ color: value === opt ? '#fff' : 'var(--color-neutral-fg)', textTransform: 'capitalize' }}>{opt}</span>
        </label>
      ))}
    </fieldset>
  );
}

export function readPersistedAudience() {
  if (typeof window === 'undefined') return 'public';
  try { return window.localStorage.getItem(STORAGE_KEY) || 'public'; }
  catch { return 'public'; }
}
