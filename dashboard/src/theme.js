export const colors = {
  primaryDark: '#2F3D4C',
  gold: '#F1BA55',
  darkBlue: '#234058',
  mediumBlue: '#43718B',
  lightGray: '#F4F6F8',
  white: '#FFFFFF',
  textPrimary: '#2F3D4C',
  textSecondary: '#5A6B7D',
  border: '#E2E8F0',
  success: '#34A853',
  danger: '#DC3545',
};

export const chartColors = [
  '#2F3D4C',
  '#F1BA55',
  '#43718B',
  '#234058',
  '#6B8FA3',
  '#D4A03C',
  '#8BAAB8',
  '#3D5A6E',
  '#E8D5A0',
  '#5C7D8F',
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
