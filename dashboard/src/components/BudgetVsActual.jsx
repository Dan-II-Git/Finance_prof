import { useState, useMemo } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend, Cell, CartesianGrid } from 'recharts';
import budgetByCostCenter from '../data/budgetByCostCenter.json';
import budgetByObject from '../data/budgetByObject.json';
import budgetSummary from '../data/budgetSummary.json';
import { formatCurrency, formatCurrencyFull, colors } from '../theme';

const PAGE_SIZE = 20;

const varianceColor = (pct, expected = 50) => {
  if (pct > expected * 1.15) return '#DC3545';
  if (pct > expected * 0.85) return '#F1BA55';
  return '#34A853';
};

const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div style={{ background: 'white', padding: '10px 14px', border: '1px solid #E2E8F0', borderRadius: 8, fontSize: 13 }}>
      <div style={{ fontWeight: 600, marginBottom: 4 }}>{label}</div>
      {payload.map((p, i) => (
        <div key={i} style={{ color: p.color }}>
          {p.name}: {formatCurrencyFull(p.value)}
        </div>
      ))}
    </div>
  );
};

function ProgressBar({ pct, expected = 50 }) {
  const clampedPct = Math.min(pct, 100);
  const barColor = varianceColor(pct, expected);
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <div style={{
        width: 80, height: 8, background: '#E2E8F0', borderRadius: 4, position: 'relative',
        overflow: 'hidden',
      }}>
        <div style={{
          width: `${clampedPct}%`, height: '100%', background: barColor,
          borderRadius: 4, transition: 'width 0.3s',
        }} />
        <div style={{
          position: 'absolute', left: `${expected}%`, top: -1, bottom: -1,
          width: 2, background: '#2F3D4C', opacity: 0.4,
        }} />
      </div>
      <span style={{ fontSize: 12, fontWeight: 500, color: barColor, minWidth: 42 }}>
        {pct.toFixed(1)}%
      </span>
    </div>
  );
}

export default function BudgetVsActual() {
  const [view, setView] = useState('costCenter');
  const [search, setSearch] = useState('');
  const [sortField, setSortField] = useState('expenditureBudget');
  const [sortDir, setSortDir] = useState('desc');
  const [page, setPage] = useState(0);

  const expected = budgetSummary.expectedPctUsed;

  // Filter out zero-budget and statistical entries for cleaner display
  const ccData = useMemo(() =>
    budgetByCostCenter.filter(d => d.expenditureBudget > 0 || d.actualDebits > 0),
    []
  );

  const objData = useMemo(() =>
    budgetByObject.filter(d => d.revisedBudget !== 0 || d.actualDebits > 0),
    []
  );

  // Chart: top 12 cost centers budget vs actual
  const topCCChart = useMemo(() =>
    [...ccData]
      .sort((a, b) => b.expenditureBudget - a.expenditureBudget)
      .slice(0, 12)
      .map(d => ({
        name: d.costCenterName.slice(0, 15),
        budget: d.expenditureBudget,
        actual: d.actualDebits,
      })),
    [ccData]
  );

  // Chart: object code budget vs actual
  const objChart = useMemo(() =>
    [...objData]
      .filter(d => d.revisedBudget > 0)
      .sort((a, b) => b.revisedBudget - a.revisedBudget)
      .slice(0, 10)
      .map(d => ({
        name: d.name.slice(0, 18),
        budget: d.revisedBudget,
        actual: d.actualDebits,
      })),
    [objData]
  );

  // Filtered + sorted table
  const tableData = view === 'costCenter' ? ccData : objData;
  const filtered = useMemo(() => {
    let data = tableData;
    if (search) {
      const q = search.toLowerCase();
      if (view === 'costCenter') {
        data = data.filter(d =>
          d.costCenter.toLowerCase().includes(q) ||
          d.costCenterName.toLowerCase().includes(q)
        );
      } else {
        data = data.filter(d =>
          d.code.includes(q) ||
          d.name.toLowerCase().includes(q)
        );
      }
    }
    data = [...data].sort((a, b) => {
      let va = a[sortField], vb = b[sortField];
      if (va == null) va = 0;
      if (vb == null) vb = 0;
      if (typeof va === 'string') return sortDir === 'asc' ? va.localeCompare(vb) : vb.localeCompare(va);
      return sortDir === 'asc' ? va - vb : vb - va;
    });
    return data;
  }, [tableData, search, sortField, sortDir, view]);

  const totalPages = Math.ceil(filtered.length / PAGE_SIZE);
  const paged = filtered.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

  const handleSort = (field) => {
    if (sortField === field) setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    else { setSortField(field); setSortDir('desc'); }
    setPage(0);
  };

  const sortIcon = (field) => sortField === field ? (sortDir === 'asc' ? ' \u2191' : ' \u2193') : '';

  const switchView = (v) => {
    setView(v);
    setPage(0);
    setSearch('');
    setSortField(v === 'costCenter' ? 'expenditureBudget' : 'revisedBudget');
    setSortDir('desc');
  };

  return (
    <div>
      <div className="page-header">
        <h2>Budget vs Actual</h2>
        <p>FY 2026 budget compared to actuals — {budgetSummary.periodCovered}</p>
      </div>

      {/* Summary Stats */}
      <div className="stats-grid">
        <div className="stat-card">
          <div className="label">Expenditure Budget</div>
          <div className="value">{formatCurrency(budgetSummary.totalExpenditureBudget)}</div>
          <div className="subtext">FY2026 revised</div>
        </div>
        <div className="stat-card">
          <div className="label">Actual Spending</div>
          <div className="value">{formatCurrency(budgetSummary.totalActualDebits)}</div>
          <div className="subtext">{budgetSummary.periodCovered}</div>
        </div>
        <div className="stat-card">
          <div className="label">Remaining Budget</div>
          <div className="value" style={{ color: '#34A853' }}>{formatCurrency(budgetSummary.totalVariance)}</div>
          <div className="subtext">{(100 - budgetSummary.totalPctUsed).toFixed(1)}% remaining</div>
        </div>
        <div className="stat-card">
          <div className="label">Burn Rate</div>
          <div className="value" style={{ color: varianceColor(budgetSummary.totalPctUsed, expected) }}>
            {budgetSummary.totalPctUsed.toFixed(1)}%
          </div>
          <div className="subtext">Expected: {expected}% at Period 6</div>
        </div>
      </div>

      {/* Charts */}
      <div className="charts-grid">
        <div className="card">
          <div className="card-title">Top Cost Centers — Budget vs Actual</div>
          <ResponsiveContainer width="100%" height={350}>
            <BarChart data={topCCChart} margin={{ left: 10, right: 10, top: 5, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="name" tick={{ fontSize: 10 }} interval={0} angle={-45} textAnchor="end" height={70} />
              <YAxis tickFormatter={formatCurrency} />
              <Tooltip content={<CustomTooltip />} />
              <Legend />
              <Bar dataKey="budget" name="Budget" fill="#43718B" radius={[3, 3, 0, 0]} />
              <Bar dataKey="actual" name="Actual" fill="#F1BA55" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="card">
          <div className="card-title">Object Code — Budget vs Actual</div>
          <ResponsiveContainer width="100%" height={350}>
            <BarChart data={objChart} layout="vertical" margin={{ left: 120, right: 20, top: 5, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis type="number" tickFormatter={formatCurrency} />
              <YAxis type="category" dataKey="name" width={115} tick={{ fontSize: 11 }} />
              <Tooltip content={<CustomTooltip />} />
              <Legend />
              <Bar dataKey="budget" name="Budget" fill="#43718B" radius={[0, 3, 3, 0]} />
              <Bar dataKey="actual" name="Actual" fill="#F1BA55" radius={[0, 3, 3, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Detail Table */}
      <div className="card">
        <div style={{ display: 'flex', gap: 12, marginBottom: 16 }}>
          <button
            onClick={() => switchView('costCenter')}
            style={{
              fontFamily: 'Poppins', fontSize: 13, padding: '6px 16px',
              border: '1px solid var(--border)', borderRadius: 6, cursor: 'pointer',
              background: view === 'costCenter' ? colors.primaryDark : 'white',
              color: view === 'costCenter' ? 'white' : colors.primaryDark,
            }}
          >
            By Cost Center
          </button>
          <button
            onClick={() => switchView('object')}
            style={{
              fontFamily: 'Poppins', fontSize: 13, padding: '6px 16px',
              border: '1px solid var(--border)', borderRadius: 6, cursor: 'pointer',
              background: view === 'object' ? colors.primaryDark : 'white',
              color: view === 'object' ? 'white' : colors.primaryDark,
            }}
          >
            By Object Code
          </button>
        </div>

        <div className="filter-bar">
          <input
            type="text"
            placeholder={view === 'costCenter' ? 'Search cost center...' : 'Search object code...'}
            value={search}
            onChange={e => { setSearch(e.target.value); setPage(0); }}
          />
          <span style={{ fontSize: 13, color: '#5A6B7D' }}>
            {filtered.length} {view === 'costCenter' ? 'cost centers' : 'object codes'}
          </span>
        </div>

        <div style={{ overflowX: 'auto' }}>
          {view === 'costCenter' ? (
            <table className="data-table">
              <thead>
                <tr>
                  <th onClick={() => handleSort('costCenterName')}>Cost Center{sortIcon('costCenterName')}</th>
                  <th onClick={() => handleSort('expenditureBudget')} style={{ textAlign: 'right' }}>Budget{sortIcon('expenditureBudget')}</th>
                  <th onClick={() => handleSort('actualDebits')} style={{ textAlign: 'right' }}>Actual{sortIcon('actualDebits')}</th>
                  <th onClick={() => handleSort('variance')} style={{ textAlign: 'right' }}>Variance{sortIcon('variance')}</th>
                  <th onClick={() => handleSort('pctUsed')}>Burn Rate{sortIcon('pctUsed')}</th>
                  <th onClick={() => handleSort('transactionCount')} style={{ textAlign: 'right' }}>Txns{sortIcon('transactionCount')}</th>
                </tr>
              </thead>
              <tbody>
                {paged.map(d => (
                  <tr key={d.costCenter}>
                    <td>
                      <div style={{ fontWeight: 500 }}>{d.costCenterName}</div>
                      <div style={{ fontSize: 11, color: '#5A6B7D' }}>{d.costCenter}</div>
                    </td>
                    <td className="amount">{formatCurrencyFull(d.expenditureBudget)}</td>
                    <td className="amount">{formatCurrencyFull(d.actualDebits)}</td>
                    <td className={`amount ${d.variance >= 0 ? 'positive' : 'negative'}`}>
                      {formatCurrencyFull(d.variance)}
                    </td>
                    <td><ProgressBar pct={d.pctUsed} expected={expected} /></td>
                    <td className="amount">{d.transactionCount.toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th onClick={() => handleSort('code')}>Code{sortIcon('code')}</th>
                  <th onClick={() => handleSort('name')}>Object{sortIcon('name')}</th>
                  <th onClick={() => handleSort('revisedBudget')} style={{ textAlign: 'right' }}>Budget{sortIcon('revisedBudget')}</th>
                  <th onClick={() => handleSort('actualDebits')} style={{ textAlign: 'right' }}>Actual{sortIcon('actualDebits')}</th>
                  <th onClick={() => handleSort('variance')} style={{ textAlign: 'right' }}>Variance{sortIcon('variance')}</th>
                  <th onClick={() => handleSort('pctUsed')}>Burn Rate{sortIcon('pctUsed')}</th>
                </tr>
              </thead>
              <tbody>
                {paged.map(d => (
                  <tr key={d.code}>
                    <td style={{ fontWeight: 500 }}>{d.code}</td>
                    <td>{d.name}</td>
                    <td className="amount">{formatCurrencyFull(d.revisedBudget)}</td>
                    <td className="amount">{formatCurrencyFull(d.actualDebits)}</td>
                    <td className={`amount ${d.variance >= 0 ? 'positive' : 'negative'}`}>
                      {formatCurrencyFull(d.variance)}
                    </td>
                    <td><ProgressBar pct={d.pctUsed} expected={expected} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {totalPages > 1 && (
          <div className="pagination">
            <span>Page {page + 1} of {totalPages}</span>
            <div style={{ display: 'flex', gap: 8 }}>
              <button disabled={page === 0} onClick={() => setPage(0)}>First</button>
              <button disabled={page === 0} onClick={() => setPage(p => p - 1)}>Prev</button>
              <button disabled={page >= totalPages - 1} onClick={() => setPage(p => p + 1)}>Next</button>
              <button disabled={page >= totalPages - 1} onClick={() => setPage(totalPages - 1)}>Last</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
