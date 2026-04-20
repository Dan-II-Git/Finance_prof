// Theme helper: reads values from design/tokens.json (via CSS custom properties
// defined in src/styles/tokens.css). tokens.json wins over any prior hard-coded hex.
// Recharts needs concrete string values (not CSS vars), so we mirror tokens here.
// If you change a value, change it in design/tokens.json + src/styles/tokens.css.

export const colors = {
  primaryDark: '#2F3D4C',     // brand.primary
  gold: '#F1BA55',            // brand.accent (decorative only, never body text on white)
  darkBlue: '#234058',        // brand.secondary
  mediumBlue: '#43718B',      // brand.tertiary
  lightGray: '#F4F6F8',       // semantic.neutral_bg
  white: '#FFFFFF',
  textPrimary: '#2F3D4C',     // semantic.neutral_fg
  textSecondary: '#43718B',   // brand.tertiary (AA on white at 5.28:1)
  border: '#7E8C9E',          // semantic.border (AA UI-component 3.42:1)
  borderSubtle: '#CBD5E0',    // semantic.border_subtle (decorative only)
  success: '#1F7A3A',         // semantic.success (AA 5.38:1)
  danger: '#B3261E',          // semantic.danger (AA 6.54:1)
  warning: '#8A5A00',         // semantic.warning
  info: '#234058',            // semantic.info
  projection: {
    historical: '#234058',
    projected: '#43718B',
    band_fill: '#43718B',
    band_opacity: 0.20,
    partial_fy_badge: '#F1BA55',
    partial_fy_badge_fg: '#2F3D4C',
    partial_fy_band: '#F1BA55',
    partial_fy_band_opacity: 0.22,
    insufficient_gap: '#CBD5E0',
  },
};

export const chartColors = [
  '#234058', // SCDE dark blue
  '#E69F00', // Okabe-Ito orange
  '#56B4E9', // Okabe-Ito sky
  '#009E73', // Okabe-Ito green
  '#CC79A7', // Okabe-Ito reddish-purple
  '#0072B2', // Okabe-Ito blue
  '#D55E00', // Okabe-Ito vermillion
  '#666666', // neutral dark gray (replaces Okabe yellow)
];

export const formatCurrency = (value) => {
  if (value == null) return '$0';
  const abs = Math.abs(value);
  if (abs >= 1_000_000) return `$${(value / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `$${(value / 1_000).toFixed(0)}K`;
  return `$${value.toFixed(0)}`;
};

export const formatCurrencyFull = (value) => {
  if (value == null) return '$0.00';
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
  }).format(value);
};
