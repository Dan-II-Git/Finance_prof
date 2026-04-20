import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend } from 'recharts';
import summaryByObject from '../data/summaryByObject.json';
import summaryByFunction from '../data/summaryByFunction.json';
import { chartColors, formatCurrency, formatCurrencyFull } from '../theme';

const OBJECT_LABELS = {
  '100': 'Salaries',
  '200': 'Benefits',
  '300': 'Purchased Svcs',
  '400': 'Supplies',
  '500': 'Capital Outlay',
  '600': 'Other Objects',
  '1300': 'Transfers Out',
  '1500': 'Fund Bal Adj',
  '1600': 'Debt Service',
  '1800': 'Asset/Liability',
};

const objectData = summaryByObject
  .map(d => ({
    ...d,
    displayName: OBJECT_LABELS[d.code] || d.name,
  }))
  .sort((a, b) => b.debits - a.debits);

const operatingData = objectData.filter(d => ['100','200','300','400','500','600'].includes(d.code));
const totalDebits = objectData.reduce((sum, d) => sum + d.debits, 0);
const totalNet = objectData.reduce((sum, d) => sum + d.net, 0);
const totalCount = objectData.reduce((sum, d) => sum + d.count, 0);

const topFunctions = summaryByFunction.slice(0, 15).map(d => ({
  ...d,
  shortName: d.functionalArea.replace('H630_', '').replace('H630X', 'X'),
}));

const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div style={{ background: 'white', padding: '10px 14px', border: '1px solid #E2E8F0', borderRadius: 8, fontSize: 13 }}>
      <div style={{ fontWeight: 600, marginBottom: 4 }}>{label}</div>
      {payload.map((p, i) => (
        <div key={i} style={{ color: p.color }}>{p.name}: {formatCurrencyFull(p.value)}</div>
      ))}
    </div>
  );
};

export default function SpendingOverview() {
  return (
    <div>
      <div className="page-header">
        <h2>Spending Overview</h2>
        <p>Expenditure breakdown by object code and functional area — FY 2026 YTD (Jul 2025 – Apr 2026)</p>
      </div>

      <div className="stats-grid">
        <div className="stat-card">
          <div className="label">Total Debits</div>
          <div className="value">{formatCurrency(totalDebits)}</div>
          <div className="subtext">{totalCount.toLocaleString()} transactions</div>
        </div>
        <div className="stat-card">
          <div className="label">Net Expenditures</div>
          <div className="value">{formatCurrency(totalNet)}</div>
          <div className="subtext">After credits applied</div>
        </div>
        <div className="stat-card">
          <div className="label">Operating Spend</div>
          <div className="value">{formatCurrency(operatingData.reduce((s, d) => s + d.debits, 0))}</div>
          <div className="subtext">Objects 100-600</div>
        </div>
        <div className="stat-card">
          <div className="label">Object Categories</div>
          <div className="value">{objectData.length}</div>
          <div className="subtext">Active in period</div>
        </div>
      </div>

      <div className="charts-grid">
        <div className="card">
          <div className="card-title">Expenditures by Object Code</div>
          <ResponsiveContainer width="100%" height={360}>
            <BarChart data={operatingData} layout="vertical" margin={{ left: 100, right: 20, top: 5, bottom: 5 }}>
              <XAxis type="number" tickFormatter={formatCurrency} />
              <YAxis type="category" dataKey="displayName" width={95} tick={{ fontSize: 12 }} />
              <Tooltip content={<CustomTooltip />} />
              <Bar dataKey="debits" name="Debits" fill="#2F3D4C" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="card">
          <div className="card-title">Operating Spend Distribution</div>
          <ResponsiveContainer width="100%" height={360}>
            <PieChart>
              <Pie
                data={operatingData}
                dataKey="debits"
                nameKey="displayName"
                cx="50%"
                cy="50%"
                outerRadius={130}
                label={({ displayName, percent }) => `${displayName} ${(percent * 100).toFixed(0)}%`}
                labelLine={true}
              >
                {operatingData.map((_, i) => (
                  <Cell key={i} fill={chartColors[i % chartColors.length]} />
                ))}
              </Pie>
              <Tooltip formatter={(v) => formatCurrencyFull(v)} />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 24 }}>
        <div className="card-title">Top 15 Functional Areas by Debit Volume</div>
        <ResponsiveContainer width="100%" height={400}>
          <BarChart data={topFunctions} margin={{ left: 10, right: 20, top: 5, bottom: 5 }}>
            <XAxis dataKey="shortName" tick={{ fontSize: 11 }} interval={0} angle={-45} textAnchor="end" height={60} />
            <YAxis tickFormatter={formatCurrency} />
            <Tooltip content={<CustomTooltip />} />
            <Bar dataKey="debits" name="Debits" fill="#43718B" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="card">
        <div className="card-title">All Object Code Categories</div>
        <table className="data-table">
          <thead>
            <tr>
              <th>Code</th>
              <th>Category</th>
              <th style={{ textAlign: 'right' }}>Debits</th>
              <th style={{ textAlign: 'right' }}>Credits</th>
              <th style={{ textAlign: 'right' }}>Net</th>
              <th style={{ textAlign: 'right' }}>Transactions</th>
            </tr>
          </thead>
          <tbody>
            {objectData.map(d => (
              <tr key={d.code}>
                <td>{d.code}</td>
                <td>{d.displayName}</td>
                <td className="amount">{formatCurrencyFull(d.debits)}</td>
                <td className="amount negative">{formatCurrencyFull(d.credits)}</td>
                <td className="amount">{formatCurrencyFull(d.net)}</td>
                <td className="amount">{d.count.toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
