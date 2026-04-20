import { useState, useMemo } from 'react';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, BarChart, Bar, CartesianGrid } from 'recharts';
import summaryByPeriod from '../data/summaryByPeriod.json';
import { useTransactions } from '../data/useTransactions';
import { chartColors, formatCurrency, formatCurrencyFull } from '../theme';

const OBJECT_LABELS = {
  '100': 'Salaries', '200': 'Benefits', '300': 'Purchased Svcs',
  '400': 'Supplies', '500': 'Capital Outlay', '600': 'Other Objects',
};

const trendData = summaryByPeriod.map(d => ({
  ...d,
  displayDate: d.date.slice(5),
  absCredits: Math.abs(d.credits),
}));

const totalDebits = trendData.reduce((s, d) => s + d.debits, 0);
const avgDaily = totalDebits / trendData.length;
const maxDay = trendData.reduce((max, d) => d.debits > max.debits ? d : max, trendData[0]);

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

export default function TrendAnalysis() {
  const { transactions } = useTransactions();
  const [category, setCategory] = useState('all');

  const filteredTrend = useMemo(() => {
    if (category === 'all') return trendData;

    const byDate = {};
    transactions.forEach(t => {
      if (t.accountType !== 'Expenditure' || !t.postingDate) return;
      if (category !== 'all' && t.objectCategory !== category) return;
      if (!byDate[t.postingDate]) byDate[t.postingDate] = { debits: 0, credits: 0, count: 0 };
      if (t.debitCredit === 'S') byDate[t.postingDate].debits += t.amount;
      else byDate[t.postingDate].credits += t.amount;
      byDate[t.postingDate].count++;
    });

    return Object.entries(byDate)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, vals]) => ({
        date,
        displayDate: date.slice(5),
        debits: vals.debits,
        credits: vals.credits,
        absCredits: Math.abs(vals.credits),
        net: vals.debits + vals.credits,
        count: vals.count,
      }));
  }, [category, transactions]);

  const cumulativeData = useMemo(() => {
    let cum = 0;
    return filteredTrend.map(d => {
      cum += d.debits;
      return { ...d, cumulative: cum };
    });
  }, [filteredTrend]);

  return (
    <div>
      <div className="page-header">
        <h2>Trend Analysis</h2>
        <p>Daily spending patterns across FY 2026 YTD (Jul 2025 – Apr 2026)</p>
      </div>

      <div className="stats-grid">
        <div className="stat-card">
          <div className="label">Total Debits</div>
          <div className="value">{formatCurrency(totalDebits)}</div>
        </div>
        <div className="stat-card">
          <div className="label">Avg Daily Spend</div>
          <div className="value">{formatCurrency(avgDaily)}</div>
        </div>
        <div className="stat-card">
          <div className="label">Peak Day</div>
          <div className="value">{formatCurrency(maxDay.debits)}</div>
          <div className="subtext">{maxDay.date}</div>
        </div>
        <div className="stat-card">
          <div className="label">Active Days</div>
          <div className="value">{trendData.length}</div>
        </div>
      </div>

      <div className="filter-bar">
        <select value={category} onChange={e => setCategory(e.target.value)}>
          <option value="all">All Categories</option>
          {Object.entries(OBJECT_LABELS).map(([code, label]) => (
            <option key={code} value={code}>{label}</option>
          ))}
        </select>
      </div>

      <div className="card" style={{ marginBottom: 20 }}>
        <div className="card-title">Daily Expenditures</div>
        <ResponsiveContainer width="100%" height={350}>
          <BarChart data={filteredTrend} margin={{ left: 10, right: 10, top: 5, bottom: 5 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
            <XAxis dataKey="displayDate" tick={{ fontSize: 11 }} />
            <YAxis tickFormatter={formatCurrency} />
            <Tooltip content={<CustomTooltip />} />
            <Bar dataKey="debits" name="Debits" fill="#2F3D4C" radius={[3, 3, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="card" style={{ marginBottom: 20 }}>
        <div className="card-title">Cumulative Spending</div>
        <ResponsiveContainer width="100%" height={300}>
          <AreaChart data={cumulativeData} margin={{ left: 10, right: 10, top: 5, bottom: 5 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
            <XAxis dataKey="displayDate" tick={{ fontSize: 11 }} />
            <YAxis tickFormatter={formatCurrency} />
            <Tooltip content={<CustomTooltip />} />
            <Area type="monotone" dataKey="cumulative" name="Cumulative" stroke="#43718B" fill="#43718B" fillOpacity={0.15} />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      <div className="card">
        <div className="card-title">Daily Detail</div>
        <table className="data-table">
          <thead>
            <tr>
              <th>Date</th>
              <th style={{ textAlign: 'right' }}>Debits</th>
              <th style={{ textAlign: 'right' }}>Credits</th>
              <th style={{ textAlign: 'right' }}>Net</th>
              <th style={{ textAlign: 'right' }}>Transactions</th>
            </tr>
          </thead>
          <tbody>
            {filteredTrend.map(d => (
              <tr key={d.date}>
                <td>{d.date}</td>
                <td className="amount">{formatCurrencyFull(d.debits)}</td>
                <td className="amount negative">{formatCurrencyFull(d.credits)}</td>
                <td className="amount">{formatCurrencyFull(d.net)}</td>
                <td className="amount">{d.count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
