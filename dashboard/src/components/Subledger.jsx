import { useState, useMemo } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { useTransactions } from '../data/useTransactions';
import coaCombinations from '../data/coaCombinations.json';
import chartOfAccounts from '../data/chartOfAccounts.json';
import { chartColors, formatCurrency, formatCurrencyFull, colors } from '../theme';

const TX_PAGE_SIZE = 40;

const ACCOUNT_TYPE_COLORS = {
  'Expenditure': '#2F3D4C',
  'Asset / Revenue': '#43718B',
  'Liability': '#F1BA55',
  'Fund Balance': '#234058',
};

// Build cost center name lookup from coaCombinations
const ccNameMap = {};
coaCombinations.forEach(c => {
  if (c.costCenter && c.costCenterName && !ccNameMap[c.costCenter]) {
    ccNameMap[c.costCenter] = c.costCenterName;
  }
});

// Build GL account name/type lookup
const glLookup = {};
chartOfAccounts.forEach(a => {
  glLookup[a.glAccount] = {
    name: a.accountName,
    type: a.accountType,
    objectCategory: a.objectCategoryName,
  };
});

// Get sorted list of cost centers with names (derived from coaCombinations,
// which has all cost centers that have any transaction activity)
const costCenterList = [...new Set(coaCombinations.map(c => c.costCenter))]
  .filter(Boolean)
  .map(cc => ({ code: cc, name: ccNameMap[cc] || cc }))
  .sort((a, b) => a.name.localeCompare(b.name));

const CustomTooltip = ({ active, payload }) => {
  if (!active || !payload?.length) return null;
  const d = payload[0];
  return (
    <div style={{ background: 'white', padding: '10px 14px', border: '1px solid #E2E8F0', borderRadius: 8, fontSize: 13 }}>
      <div style={{ fontWeight: 600 }}>{d.payload.fullName || d.name}</div>
      <div>{formatCurrencyFull(d.value)}</div>
    </div>
  );
};

export default function Subledger() {
  const { transactions, loading } = useTransactions();
  const [selectedCC, setSelectedCC] = useState('');
  const [txSearch, setTxSearch] = useState('');
  const [txSortField, setTxSortField] = useState('postingDate');
  const [txSortDir, setTxSortDir] = useState('desc');
  const [txPage, setTxPage] = useState(0);

  const selectedName = ccNameMap[selectedCC] || selectedCC;

  // All transactions for selected cost center
  const ccTransactions = useMemo(() => {
    if (!selectedCC) return [];
    return transactions.filter(t => t.costCenter === selectedCC);
  }, [selectedCC, transactions]);

  // Summary: aggregate by GL account
  const glSummary = useMemo(() => {
    const map = {};
    ccTransactions.forEach(t => {
      if (!map[t.glAccount]) {
        const info = glLookup[t.glAccount] || {};
        map[t.glAccount] = {
          glAccount: t.glAccount,
          accountName: info.name || t.objectCategoryName || t.accountType,
          accountType: info.type || t.accountType,
          objectCategory: info.objectCategory || t.objectCategoryName || '',
          debits: 0,
          credits: 0,
          net: 0,
          count: 0,
        };
      }
      map[t.glAccount].count++;
      if (t.debitCredit === 'S') {
        map[t.glAccount].debits += t.amount;
      } else {
        map[t.glAccount].credits += t.amount;
      }
      map[t.glAccount].net += t.amount;
    });
    return Object.values(map).sort((a, b) => Math.abs(b.debits) - Math.abs(a.debits));
  }, [ccTransactions]);

  // Stats
  const stats = useMemo(() => {
    let debits = 0, credits = 0, count = ccTransactions.length;
    ccTransactions.forEach(t => {
      if (t.debitCredit === 'S') debits += t.amount;
      else credits += t.amount;
    });
    return { debits, credits, net: debits + credits, count, glCount: glSummary.length };
  }, [ccTransactions, glSummary]);

  // Chart: top GL accounts
  const chartData = useMemo(() =>
    glSummary.slice(0, 10).map(g => ({
      name: g.glAccount.slice(0, 7) + '...',
      fullName: `${g.glAccount} — ${g.accountName}`,
      debits: g.debits,
      type: g.accountType,
    })),
    [glSummary]
  );

  // Filtered + sorted transaction detail
  const filteredTx = useMemo(() => {
    let data = ccTransactions;
    if (txSearch) {
      const q = txSearch.toLowerCase();
      data = data.filter(t =>
        t.glAccount.includes(q) ||
        (glLookup[t.glAccount]?.name || '').toLowerCase().includes(q) ||
        t.docNumber.includes(q) ||
        t.docTypeDesc.toLowerCase().includes(q) ||
        t.objectCategoryName.toLowerCase().includes(q) ||
        t.functionalArea.toLowerCase().includes(q)
      );
    }
    data = [...data].sort((a, b) => {
      let va = a[txSortField], vb = b[txSortField];
      if (typeof va === 'string') return txSortDir === 'asc' ? va.localeCompare(vb) : vb.localeCompare(va);
      return txSortDir === 'asc' ? va - vb : vb - va;
    });
    return data;
  }, [ccTransactions, txSearch, txSortField, txSortDir]);

  const txTotalPages = Math.ceil(filteredTx.length / TX_PAGE_SIZE);
  const pagedTx = filteredTx.slice(txPage * TX_PAGE_SIZE, (txPage + 1) * TX_PAGE_SIZE);

  const handleTxSort = (field) => {
    if (txSortField === field) setTxSortDir(d => d === 'asc' ? 'desc' : 'asc');
    else { setTxSortField(field); setTxSortDir('asc'); }
    setTxPage(0);
  };

  const txSortIcon = (field) => txSortField === field ? (txSortDir === 'asc' ? ' \u2191' : ' \u2193') : '';

  return (
    <div>
      <div className="page-header">
        <h2>Subledger</h2>
        <p>GL account detail by cost center — select a cost center to view its subledger</p>
      </div>

      <div className="filter-bar" style={{ marginBottom: 24 }}>
        <select
          value={selectedCC}
          onChange={e => { setSelectedCC(e.target.value); setTxPage(0); setTxSearch(''); }}
          style={{ minWidth: 380, maxWidth: 500 }}
        >
          <option value="">— Select a Cost Center —</option>
          {costCenterList.map(cc => (
            <option key={cc.code} value={cc.code}>
              {cc.name} ({cc.code})
            </option>
          ))}
        </select>
      </div>

      {!selectedCC && (
        <div className="card" style={{ textAlign: 'center', padding: '60px 24px', color: '#5A6B7D' }}>
          <div style={{ fontSize: 48, marginBottom: 12, opacity: 0.3 }}>&#128218;</div>
          <div style={{ fontSize: 16, fontWeight: 500 }}>Select a cost center above to view its subledger</div>
          <div style={{ fontSize: 13, marginTop: 8 }}>{costCenterList.length} cost centers available</div>
        </div>
      )}

      {selectedCC && (
        <>
          {/* Header */}
          <div style={{ marginBottom: 20 }}>
            <h3 style={{ fontSize: 18, fontWeight: 600, color: colors.primaryDark }}>{selectedName}</h3>
            <span style={{ fontSize: 13, color: '#5A6B7D' }}>{selectedCC}</span>
          </div>

          {/* Stat Cards */}
          <div className="stats-grid">
            <div className="stat-card">
              <div className="label">Total Debits</div>
              <div className="value">{formatCurrency(stats.debits)}</div>
            </div>
            <div className="stat-card">
              <div className="label">Total Credits</div>
              <div className="value" style={{ color: '#DC3545' }}>{formatCurrency(stats.credits)}</div>
            </div>
            <div className="stat-card">
              <div className="label">Net</div>
              <div className="value" style={{ color: stats.net >= 0 ? '#34A853' : '#DC3545' }}>
                {formatCurrency(stats.net)}
              </div>
            </div>
            <div className="stat-card">
              <div className="label">GL Accounts / Txns</div>
              <div className="value">{stats.glCount}</div>
              <div className="subtext">{stats.count.toLocaleString()} transactions</div>
            </div>
          </div>

          {/* GL Summary Chart */}
          {chartData.length > 0 && (
            <div className="card" style={{ marginBottom: 20 }}>
              <div className="card-title">Top GL Accounts by Debit Volume</div>
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={chartData} margin={{ left: 10, right: 10, top: 5, bottom: 5 }}>
                  <XAxis dataKey="name" tick={{ fontSize: 10 }} interval={0} angle={-45} textAnchor="end" height={55} />
                  <YAxis tickFormatter={formatCurrency} />
                  <Tooltip content={<CustomTooltip />} />
                  <Bar dataKey="debits" radius={[3, 3, 0, 0]}>
                    {chartData.map((d, i) => (
                      <Cell key={i} fill={ACCOUNT_TYPE_COLORS[d.type] || chartColors[i % chartColors.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}

          {/* GL Account Summary Table */}
          <div className="card" style={{ marginBottom: 20 }}>
            <div className="card-title">GL Account Summary</div>
            <div style={{ overflowX: 'auto' }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>GL Account</th>
                    <th>Account Name</th>
                    <th>Type</th>
                    <th>Object Category</th>
                    <th style={{ textAlign: 'right' }}>Debits</th>
                    <th style={{ textAlign: 'right' }}>Credits</th>
                    <th style={{ textAlign: 'right' }}>Net</th>
                    <th style={{ textAlign: 'right' }}>Txns</th>
                  </tr>
                </thead>
                <tbody>
                  {glSummary.map(g => (
                    <tr key={g.glAccount}>
                      <td style={{ fontWeight: 500 }}>{g.glAccount}</td>
                      <td>{g.accountName}</td>
                      <td>
                        <span style={{
                          display: 'inline-block',
                          padding: '2px 8px',
                          borderRadius: 4,
                          fontSize: 11,
                          fontWeight: 500,
                          background: (ACCOUNT_TYPE_COLORS[g.accountType] || '#999') + '18',
                          color: ACCOUNT_TYPE_COLORS[g.accountType] || '#999',
                        }}>
                          {g.accountType}
                        </span>
                      </td>
                      <td>{g.objectCategory || '—'}</td>
                      <td className="amount">{formatCurrencyFull(g.debits)}</td>
                      <td className="amount negative">{formatCurrencyFull(g.credits)}</td>
                      <td className={`amount ${g.net >= 0 ? 'positive' : 'negative'}`}>{formatCurrencyFull(g.net)}</td>
                      <td className="amount">{g.count}</td>
                    </tr>
                  ))}
                  {/* Totals row */}
                  <tr style={{ borderTop: '2px solid #2F3D4C', fontWeight: 600 }}>
                    <td colSpan={4}>Total</td>
                    <td className="amount">{formatCurrencyFull(stats.debits)}</td>
                    <td className="amount negative">{formatCurrencyFull(stats.credits)}</td>
                    <td className={`amount ${stats.net >= 0 ? 'positive' : 'negative'}`}>{formatCurrencyFull(stats.net)}</td>
                    <td className="amount">{stats.count.toLocaleString()}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Transaction Detail */}
          <div className="card">
            <div className="card-title">Transaction Detail</div>
            <div className="filter-bar">
              <input
                type="text"
                placeholder="Search GL account, doc #, description..."
                value={txSearch}
                onChange={e => { setTxSearch(e.target.value); setTxPage(0); }}
              />
              <span style={{ fontSize: 13, color: '#5A6B7D' }}>
                {filteredTx.length.toLocaleString()} transactions
              </span>
            </div>

            <div style={{ overflowX: 'auto' }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th onClick={() => handleTxSort('postingDate')}>Date{txSortIcon('postingDate')}</th>
                    <th onClick={() => handleTxSort('glAccount')}>GL Account{txSortIcon('glAccount')}</th>
                    <th>Account Name</th>
                    <th onClick={() => handleTxSort('objectCategoryName')}>Object{txSortIcon('objectCategoryName')}</th>
                    <th>Func Area</th>
                    <th onClick={() => handleTxSort('docType')}>Doc Type{txSortIcon('docType')}</th>
                    <th onClick={() => handleTxSort('docNumber')}>Doc #{txSortIcon('docNumber')}</th>
                    <th>D/C</th>
                    <th onClick={() => handleTxSort('amount')} style={{ textAlign: 'right' }}>Amount{txSortIcon('amount')}</th>
                  </tr>
                </thead>
                <tbody>
                  {pagedTx.map((t, i) => (
                    <tr key={`${t.docNumber}-${t.glAccount}-${i}`}>
                      <td>{t.postingDate}</td>
                      <td style={{ fontWeight: 500 }}>{t.glAccount}</td>
                      <td>{glLookup[t.glAccount]?.name || t.objectCategoryName || t.accountType}</td>
                      <td>{t.objectCategoryName || '—'}</td>
                      <td>{t.functionalArea}</td>
                      <td title={t.docTypeDesc}>{t.docType}</td>
                      <td>{t.docNumber}</td>
                      <td>{t.debitCredit === 'S' ? 'D' : 'C'}</td>
                      <td className={`amount ${t.amount >= 0 ? 'positive' : 'negative'}`}>
                        {formatCurrencyFull(t.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {txTotalPages > 1 && (
              <div className="pagination">
                <span>Page {txPage + 1} of {txTotalPages}</span>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button disabled={txPage === 0} onClick={() => setTxPage(0)}>First</button>
                  <button disabled={txPage === 0} onClick={() => setTxPage(p => p - 1)}>Prev</button>
                  <button disabled={txPage >= txTotalPages - 1} onClick={() => setTxPage(p => p + 1)}>Next</button>
                  <button disabled={txPage >= txTotalPages - 1} onClick={() => setTxPage(txTotalPages - 1)}>Last</button>
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
