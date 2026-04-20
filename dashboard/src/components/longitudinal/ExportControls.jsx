import { useState } from 'react';

// Lightweight export controls. PDF uses dynamic import of html2pdf.js so the main bundle stays small.
// PNG export uses the SVG inside the Recharts container rendered to canvas.

async function exportPdf(rootEl) {
  try {
    const mod = await import('html2pdf.js');
    const html2pdf = mod.default || mod;
    html2pdf()
      .set({
        margin: 0.5,
        filename: `scde-longitudinal-${new Date().toISOString().slice(0,10)}.pdf`,
        image: { type: 'jpeg', quality: 0.95 },
        html2canvas: { scale: 2, useCORS: true },
        jsPDF: { unit: 'in', format: 'letter', orientation: 'landscape' },
      })
      .from(rootEl)
      .save();
  } catch (e) {
    console.warn('html2pdf.js not installed; falling back to window.print()', e);
    window.print();
  }
}

async function exportPng(chartWrapEl) {
  if (!chartWrapEl) return;
  const svg = chartWrapEl.querySelector('svg');
  if (!svg) {
    alert('Chart not rendered yet.');
    return;
  }
  const xml = new XMLSerializer().serializeToString(svg);
  const svgBlob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);
  const img = new Image();
  img.onload = () => {
    const rect = svg.getBoundingClientRect();
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(rect.width * 2);
    canvas.height = Math.ceil(rect.height * 2);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    URL.revokeObjectURL(url);
    canvas.toBlob(blob => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `scde-chart-${new Date().toISOString().slice(0,10)}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }, 'image/png');
  };
  img.onerror = () => URL.revokeObjectURL(url);
  img.src = url;
}

export default function ExportControls({ rootRef, chartRef }) {
  const [busy, setBusy] = useState(false);
  return (
    <div
      className="longitudinal-export-bar"
      style={{ display: 'inline-flex', gap: 'var(--space-2)' }}
    >
      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          await exportPdf(rootRef?.current || document.body);
          setBusy(false);
        }}
        style={btnStyle}
      >Download PDF</button>
      <button
        type="button"
        onClick={() => window.print()}
        style={btnStyle}
      >Print</button>
      <button
        type="button"
        onClick={() => exportPng(chartRef?.current)}
        style={btnStyle}
      >Download chart PNG</button>
    </div>
  );
}

const btnStyle = {
  fontFamily: 'var(--font-body)',
  fontSize: 'var(--fs-sm)',
  padding: '6px 12px',
  border: '1px solid var(--color-brand-secondary)',
  borderRadius: 'var(--radius-sm)',
  background: '#fff',
  color: 'var(--color-brand-secondary)',
  cursor: 'pointer',
};
