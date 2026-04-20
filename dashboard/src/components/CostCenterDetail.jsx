import { useState, useMemo } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import summaryByCostCenter from '../data/summaryByCostCenter.json';
import { useTransactions } from '../data/useTransactions';
import { chartColors, formatCurrency, formatCurrencyFull } from '../theme';

const OBJECT_LABELS = {
  '100': 'Salaries', '200': 'Benefits', '300': 'Purchased Svcs',
  '400': 'Supplies', '500': 'Capital Outlay', '600': 'Other Objects',
  '1300': 'Transfers', '1500': 'Fund Bal Adj', '1600': 'Debt Service', '1800': 'Asset/Liability',
};

const CustomTooltip = ({ active, payload }) => {
  if (!active || !payload?.length) return null;
  const d = payload[0];
  return (
    <div style={{ background: 'white', padding: '10px 14px', border: '1px solid #E2E8F0', borderRadius: 8, fontSize: 13 }}>
      <div style={{ fontWeight: 600 }}>{d.name}</div>
      <div>{formatCurrencyFull(d.value)}</div>
    </div>
  );
};

export default function CostCenterDetail() {
  const { transactions } = useTransactions();
  const [selected, setSelected] = useState(summaryByCostCenter[0]?.costCenter || '');
  const [page, setPage] = useState(0);
  const pageSize = 25;

  const ccData = useMemo(() =>
    summaryByCostCenter.find(c => c.costCenter === selected),
    [selected]
  );

  const breakdown = useMemo(() =>
    (ccData?.objectBreakdown || []).map(d => ({
      ...d,
      displayName: OBJECT_LABELS[d.code] || d.name,
    })).filter(d => d.amount > 0).sort((a, b) => b.amount - a.amount),
    [ccData]
  );

  const ccTransactions = useMemo(() =>
    transactions.filter(t => t.costCenter === selected && t.accountType === 'Expenditure'),
    [selected, transactions]
  );

  const pagedTx = ccTransactions.slice(page * pageSize, (page + 1) * pageSize);
  const totalPages = Math.ceil(ccTransactions.length / pageSize);

  return (
    <div>
      <div className="page-header">
        <h2>Cost Center Detail</h2>
        <p>Drill into individual cost centers to see expenditure breakdown</p>
      </div>

      <div className="filter-bar">
        <select value={selected} onChange={e => { setSelected(e.target.value); setPage(0); }}>
          {summaryByCostCenter.map(c => (
            <option key={c.costCenter} value={c.costCenter}>
              {c.costCenter} — {formatCurrency(c.debits)}
            </option>
          ))}
        </select>
      </div>

      {ccData && (
        <>
          <div className="stats-grid">
            <div className="stat-card">
              <div className="label">Total Debits</div>
              <div className="value">{formatCurrency(ccData.debits)}</div>
            </div>
            <div className="stat-card">
              <div className="label">Total Credits</div>
              <div className="value" style={{ color: '#DC3545' }}>{formatCurrency(ccData.credits)}</div>
            </div>
            <div className="stat-card">
              <div className="label">Net Spend</div>
              <div className="value">{formatCurrency(ccData.net)}</div>
            </div>
            <div className="stat-card">
              <div className="label">Transactions</div>
              <div className="value">{ccData.count.toLocaleString()}</div>
            </div>
          </div>

          <div className="charts-grid">
            <div className="card">
              <div className="card-title">Spending by Object Code</div>
              <ResponsiveContainer width="100%" height={320}>
                <BarChart data={breakdown} layout="vertical" margin={{ left: 110, right: 20, top: 5, bottom: 5 }}>
                  <XAxis type="number" tickFormatter={formatCurrency} />
                  <YAxis type="category" dataKey="displayName" width={105} tick={{ fontSize: 12 }} />
                  <Tooltip content={<CustomTooltip />} />
                  <Bar dataKey="amount" name="Amount" fill="#2F3D4C" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="card">
              <div className="card-title">Distribution</div>
              <ResponsiveContainer width="100%" height={320}>
                <PieChart>
                  <Pie
                    data={breakdown}
                    dataKey="amount"
                    nameKey="displayName"
                    cx="50%"
                    cy="50%"
                    outerRadius={120}
                    label={({ displayName, percent }) => percent > 0.03 ? `${displayName} ${(percent * 100).toFixed(0)}%` : ''}
                  >
                    {breakdown.map((_, i) => (
                      <Cell key={i} fill={chartColors[i % chartColors.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={v => formatCurrencyFull(v)} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="card">
            <div className="card-title">Transactions for {selected}</div>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Doc Type</th>
                  <th>GL Account</th>
                  <th>Object</th>
                  <th>D/C</th>
                  <th style={{ textAlign: 'right' }}>Amount</th>
                </tr>
              </thead>
              <tbody>
                {pagedTx.map((t, i) => (
                  <tr key={i}>
                    <td>{t.postingDate}</td>
                    <td title={t.docTypeDesc}>{t.docType}</td>
                    <td>{t.glAccount}</td>
                    <td>{t.objectCategoryName || t.objectCategory}</td>
                    <td>{t.debitCredit === 'S' ? 'Debit' : 'Credit'}</td>
                    <td className={`amount ${t.amount >= 0 ? 'positive' : 'negative'}`}>
                      {formatCurrencyFull(t.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {totalPages > 1 && (
              <div className="pagination">
                <span>Page {page + 1} of {totalPages} ({ccTransactions.length} records)</span>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button disabled={page === 0} onClick={() => setPage(p => p - 1)}>Previous</button>
                  <button disabled={page >= totalPages - 1} onClick={() => setPage(p => p + 1)}>Next</button>
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
