export default function InsufficientDataState({ message }) {
  const msg = message || 'No projection — insufficient historical data (need at least 2 non-null FYs).';
  return (
    <div
      role="status"
      style={{
        padding: 'var(--space-4)',
        background: 'repeating-linear-gradient(45deg, rgba(203,213,224,0.35), rgba(203,213,224,0.35) 6px, #fff 6px, #fff 12px)',
        border: '1px solid var(--color-border)',
        borderRadius: 'var(--radius-md)',
        color: 'var(--color-neutral-fg)',
        fontSize: 'var(--fs-sm)',
      }}
    >
      {msg}
    </div>
  );
}
