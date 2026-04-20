import { methodLabel } from '../../lib/formatters';

export default function ProjectionMethodTooltip({ method, audience }) {
  if (audience !== 'analyst') {
    return (
      <span
        style={{
          fontSize: 'var(--fs-xs)',
          color: 'var(--color-brand-tertiary)',
        }}
        title="Projection method auto-selected per series."
      >
        Projection auto-selected
      </span>
    );
  }
  return (
    <span
      style={{
        fontSize: 'var(--fs-xs)',
        color: 'var(--color-brand-secondary)',
        fontWeight: 600,
      }}
      title="Projection method auto-selected by leave-last-out MAPE. Candidates: Linear, CAGR, Exponential smoothing."
    >
      Method: {methodLabel(method)}
    </span>
  );
}
