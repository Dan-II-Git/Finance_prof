import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import summaryByObject from '../data/summaryByObject.json';
import revenueVsExpenditure from '../data/revenueVsExpenditure.json';
import { formatCurrency, formatCurrencyFull, colors } from '../theme';

const OBJECT_LABELS = {
  '100': 'Salaries', '200': 'Benefits', '300': 'Purchased Svcs',
  '400': 'Supplies', '500': 'Capital Outlay', '600': 'Other Objects',
  '1300': 'Transfers', '1500': 'Fund Bal Adj', '1600': 'Debt Service', '1800': 'Asset/Liability',
};

const rev = revenueVsExpenditure.revenue;
const exp = revenueVsExpenditure.expenditure;
const netPos = revenueVsExpenditure.netPosition;

const comparisonData = [
  { name: 'Revenue', amount: rev.net },
  { name: 'Expenditure', amount: exp.net },
];

const expBreakdown = summaryByObject
  .map(d => ({ name: OBJECT_LABELS[d.code] || d.name, debits: d.debits }))
  .sort((a, b) => b.debits - a.debits);

const CustomTooltip = ({ active, payload }) => {
  if (!active || !payload?.length) return null;
  return (
    <div style={{ background: 'white', padding: '10px 14px', border: '1px solid #E2E8F0', borderRadius: 8, fontSize: 13 }}>
      <div style={{ fontWeight: 600 }}>{payload[0].payload.name}</div>
      <div>{formatCurrencyFull(payload[0].value)}</div>
    </div>
  );
};

export default function RevenueVsExpenditure() {
  return (
    <div>
      <div className="page-header">
        <h2>Revenue vs Expenditure</h2>
        <p>Comparison of revenue sources against expenditure categories — FY 2026 YTD (Jul 2025 – Apr 2026)</p>
      </div>

      <div className="stats-grid">
        <div className="stat-card">
          <div className="label">Total Revenue (Net)</div>
          <div className="value" style={{ color: '#34A853' }}>{formatCurrency(rev.net)}</div>
          <div className="subtext">Credits: {formatCurrencyFull(rev.credits)}</div>
        </div>
        <div className="stat-card">
          <div className="label">Total Expenditure (Net)</div>
          <div className="value" style={{ color: '#DC3545' }}>{formatCurrency(exp.net)}</div>
          <div className="subtext">Debits: {formatCurrencyFull(exp.debits)}</div>
        </div>
        <div className="stat-card">
          <div className="label">Net Position</div>
          <div className="value" style={{ color: netPos >= 0 ? '#34A853' : '#DC3545' }}>
            {formatCurrency(netPos)}
          </div>
          <div className="subtext">{netPos >= 0 ? 'Surplus' : 'Deficit'} for period</div>
        </div>
      </div>

      <div className="charts-grid">
        <div className="card">
          <div className="card-title">Revenue vs Expenditure</div>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={comparisonData} margin={{ left: 20, right: 20, top: 20, bottom: 5 }}>
              <XAxis dataKey="name" tick={{ fontSize: 14 }} />
              <YAxis tickFormatter={formatCurrency} />
              <Tooltip content={<CustomTooltip />} />
              <Bar dataKey="amount" name="Net Amount" radius={[6, 6, 0, 0]}>
                {comparisonData.map((_, i) => (
                  <Cell key={i} fill={i === 0 ? '#34A853' : '#DC3545'} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="card">
          <div className="card-title">Expenditure Breakdown</div>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={expBreakdown} layout="vertical" margin={{ left: 110, right: 20, top: 5, bottom: 5 }}>
              <XAxis type="number" tickFormatter={formatCurrency} />
              <YAxis type="category" dataKey="name" width={105} tick={{ fontSize: 12 }} />
              <Tooltip content={<CustomTooltip />} />
              <Bar dataKey="debits" name="Debits" fill="#43718B" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="card">
        <div className="card-title">Summary</div>
        <table className="data-table">
          <thead>
            <tr>
              <th>Category</th>
              <th style={{ textAlign: 'right' }}>Debits</th>
              <th style={{ textAlign: 'right' }}>Credits</th>
              <th style={{ textAlign: 'right' }}>Net</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><strong>Revenue</strong></td>
              <td className="amount">{formatCurrencyFull(rev.debits)}</td>
              <td className="amount positive">{formatCurrencyFull(rev.credits)}</td>
              <td className="amount positive">{formatCurrencyFull(rev.net)}</td>
            </tr>
            <tr>
              <td><strong>Expenditure</strong></td>
              <td className="amount">{formatCurrencyFull(exp.debits)}</td>
              <td className="amount negative">{formatCurrencyFull(exp.credits)}</td>
              <td className="amount negative">{formatCurrencyFull(exp.net)}</td>
            </tr>
            <tr style={{ borderTop: '2px solid #2F3D4C' }}>
              <td><strong>Net Position</strong></td>
              <td></td>
              <td></td>
              <td className={`amount ${netPos >= 0 ? 'positive' : 'negative'}`}>
                <strong>{formatCurrencyFull(netPos)}</strong>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
