import { useState, useMemo, Fragment } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell, PieChart, Pie } from 'recharts';
import chartOfAccounts from '../data/chartOfAccounts.json';
import coaCombinations from '../data/coaCombinations.json';
import { chartColors, formatCurrency, formatCurrencyFull, colors } from '../theme';

const ACCOUNT_TYPE_COLORS = {
  'Expenditure': '#2F3D4C',
  'Asset / Revenue': '#43718B',
  'Liability': '#F1BA55',
  'Fund Balance': '#234058',
};

const PAGE_SIZE = 30;
const COMBO_PAGE_SIZE = 15;

const CustomTooltip = ({ active, payload }) => {
  if (!active || !payload?.length) return null;
  const d = payload[0];
  return (
    <div style={{ background: 'white', padding: '10px 14px', border: '1px solid #E2E8F0', borderRadius: 8, fontSize: 13 }}>
      <div style={{ fontWeight: 600 }}>{d.payload.name || d.name}</div>
      <div>{formatCurrencyFull(d.value)}</div>
      {d.payload.count != null && <div style={{ color: '#5A6B7D' }}>{d.payload.count} accounts</div>}
    </div>
  );
};

export default function ChartOfAccounts() {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [sortField, setSortField] = useState('glAccount');
  const [sortDir, setSortDir] = useState('asc');
  const [page, setPage] = useState(0);
  const [expandedGL, setExpandedGL] = useState(null);
  const [comboPage, setComboPage] = useState(0);

  // Stats by account type
  const typeStats = useMemo(() => {
    const stats = {};
    chartOfAccounts.forEach(a => {
      if (!stats[a.accountType]) stats[a.accountType] = { count: 0, debits: 0, credits: 0, net: 0, txns: 0 };
      stats[a.accountType].count++;
      stats[a.accountType].debits += a.totalDebits;
      stats[a.accountType].credits += a.totalCredits;
      stats[a.accountType].net += a.netAmount;
      stats[a.accountType].txns += a.transactionCount;
    });
    return stats;
  }, []);

  // Chart data: accounts by type
  const typeChartData = useMemo(() =>
    Object.entries(typeStats)
      .map(([type, s]) => ({ name: type, value: Math.abs(s.debits), count: s.count }))
      .sort((a, b) => b.value - a.value),
    [typeStats]
  );

  // Top GL accounts by absolute net amount
  const topAccounts = useMemo(() =>
    [...chartOfAccounts]
      .sort((a, b) => Math.abs(b.totalDebits) - Math.abs(a.totalDebits))
      .slice(0, 12)
      .map(a => ({
        name: a.glAccount.slice(0, 6) + '...',
        fullName: `${a.glAccount} — ${a.accountName}`,
        debits: a.totalDebits,
        type: a.accountType,
      })),
    []
  );

  // Filtered and sorted table data
  const filtered = useMemo(() => {
    let data = chartOfAccounts;
    if (typeFilter !== 'all') {
      data = data.filter(a => a.accountType === typeFilter);
    }
    if (search) {
      const q = search.toLowerCase();
      data = data.filter(a =>
        a.glAccount.includes(q) ||
        a.accountName.toLowerCase().includes(q) ||
        a.accountType.toLowerCase().includes(q) ||
        a.objectCategoryName.toLowerCase().includes(q)
      );
    }
    data = [...data].sort((a, b) => {
      let va = a[sortField];
      let vb = b[sortField];
      if (typeof va === 'string') return sortDir === 'asc' ? va.localeCompare(vb) : vb.localeCompare(va);
      return sortDir === 'asc' ? va - vb : vb - va;
    });
    return data;
  }, [search, typeFilter, sortField, sortDir]);

  const totalPages = Math.ceil(filtered.length / PAGE_SIZE);
  const paged = filtered.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

  // Combinations for expanded GL
  const expandedCombos = useMemo(() => {
    if (!expandedGL) return [];
    return coaCombinations.filter(c => c.glAccount === expandedGL);
  }, [expandedGL]);

  const comboTotalPages = Math.ceil(expandedCombos.length / COMBO_PAGE_SIZE);
  const pagedCombos = expandedCombos.slice(comboPage * COMBO_PAGE_SIZE, (comboPage + 1) * COMBO_PAGE_SIZE);

  const handleSort = (field) => {
    if (sortField === field) setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    else { setSortField(field); setSortDir('asc'); }
    setPage(0);
  };

  const sortIcon = (field) => sortField === field ? (sortDir === 'asc' ? ' \u2191' : ' \u2193') : '';

  const handleExpand = (gl) => {
    setExpandedGL(expandedGL === gl ? null : gl);
    setComboPage(0);
  };

  return (
    <div>
      <div className="page-header">
        <h2>Chart of Accounts</h2>
        <p>192 GL accounts across 4 account types with organizational detail — FY 2025-26</p>
      </div>

      <div className="stats-grid">
        <div className="stat-card">
          <div className="label">Total GL Accounts</div>
          <div className="value">{chartOfAccounts.length}</div>
          <div className="subtext">{chartOfAccounts.reduce((s, a) => s + a.transactionCount, 0).toLocaleString()} total transactions</div>
        </div>
        {Object.entries(typeStats).map(([type, s]) => (
          <div className="stat-card" key={type}>
            <div className="label">{type}</div>
            <div className="value">{s.count}</div>
            <div className="subtext">{formatCurrency(s.debits)} debits</div>
          </div>
        ))}
      </div>

      <div className="charts-grid">
        <div className="card">
          <div className="card-title">Debit Volume by Account Type</div>
          <ResponsiveContainer width="100%" height={300}>
            <PieChart>
              <Pie
                data={typeChartData}
                dataKey="value"
                nameKey="name"
                cx="50%"
                cy="50%"
                outerRadius={110}
                label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
              >
                {typeChartData.map((d) => (
                  <Cell key={d.name} fill={ACCOUNT_TYPE_COLORS[d.name] || '#999'} />
                ))}
              </Pie>
              <Tooltip content={<CustomTooltip />} />
            </PieChart>
          </ResponsiveContainer>
        </div>

        <div className="card">
          <div className="card-title">Top 12 GL Accounts by Debit Volume</div>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={topAccounts} margin={{ left: 10, right: 10, top: 5, bottom: 5 }}>
              <XAxis dataKey="name" tick={{ fontSize: 10 }} interval={0} angle={-45} textAnchor="end" height={55} />
              <YAxis tickFormatter={formatCurrency} />
              <Tooltip
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const d = payload[0].payload;
                  return (
                    <div style={{ background: 'white', padding: '10px 14px', border: '1px solid #E2E8F0', borderRadius: 8, fontSize: 13 }}>
                      <div style={{ fontWeight: 600 }}>{d.fullName}</div>
                      <div>{d.type}</div>
                      <div>{formatCurrencyFull(d.debits)}</div>
                    </div>
                  );
                }}
              />
              <Bar dataKey="debits" radius={[3, 3, 0, 0]}>
                {topAccounts.map((d, i) => (
                  <Cell key={i} fill={ACCOUNT_TYPE_COLORS[d.type] || '#999'} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="card">
        <div className="card-title">GL Account Master</div>
        <div className="filter-bar">
          <input
            type="text"
            placeholder="Search GL account, name, object code..."
            value={search}
            onChange={e => { setSearch(e.target.value); setPage(0); }}
          />
          <select value={typeFilter} onChange={e => { setTypeFilter(e.target.value); setPage(0); }}>
            <option value="all">All Account Types</option>
            {Object.keys(typeStats).map(t => (
              <option key={t} value={t}>{t} ({typeStats[t].count})</option>
            ))}
          </select>
        </div>

        <div style={{ fontSize: 13, color: '#5A6B7D', marginBottom: 12 }}>
          {filtered.length} accounts — click a row to see organizational detail
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th style={{ width: 30 }}></th>
                <th onClick={() => handleSort('glAccount')}>GL Account{sortIcon('glAccount')}</th>
                <th onClick={() => handleSort('accountName')}>Account Name{sortIcon('accountName')}</th>
                <th onClick={() => handleSort('accountType')}>Type{sortIcon('accountType')}</th>
                <th>Normal Bal</th>
                <th onClick={() => handleSort('objectCategoryName')}>Object Category{sortIcon('objectCategoryName')}</th>
                <th onClick={() => handleSort('transactionCount')} style={{ textAlign: 'right' }}>Txns{sortIcon('transactionCount')}</th>
                <th onClick={() => handleSort('totalDebits')} style={{ textAlign: 'right' }}>Debits{sortIcon('totalDebits')}</th>
                <th onClick={() => handleSort('totalCredits')} style={{ textAlign: 'right' }}>Credits{sortIcon('totalCredits')}</th>
                <th onClick={() => handleSort('netAmount')} style={{ textAlign: 'right' }}>Net{sortIcon('netAmount')}</th>
              </tr>
            </thead>
            <tbody>
              {paged.map(a => (
                <Fragment key={a.glAccount}>
                  <tr
                    onClick={() => handleExpand(a.glAccount)}
                    style={{ cursor: 'pointer' }}
                  >
                    <td style={{ fontSize: 11, color: '#5A6B7D' }}>{expandedGL === a.glAccount ? '\u25BC' : '\u25B6'}</td>
                    <td style={{ fontWeight: 500 }}>{a.glAccount}</td>
                    <td>{a.accountName}</td>
                    <td>
                      <span style={{
                        display: 'inline-block',
                        padding: '2px 8px',
                        borderRadius: 4,
                        fontSize: 11,
                        fontWeight: 500,
                        background: ACCOUNT_TYPE_COLORS[a.accountType] + '18',
                        color: ACCOUNT_TYPE_COLORS[a.accountType],
                      }}>
                        {a.accountType}
                      </span>
                    </td>
                    <td>{a.normalBalance}</td>
                    <td>{a.objectCategoryName || '—'}</td>
                    <td className="amount">{a.transactionCount.toLocaleString()}</td>
                    <td className="amount">{formatCurrencyFull(a.totalDebits)}</td>
                    <td className="amount negative">{formatCurrencyFull(a.totalCredits)}</td>
                    <td className={`amount ${a.netAmount >= 0 ? 'positive' : 'negative'}`}>{formatCurrencyFull(a.netAmount)}</td>
                  </tr>
                  {expandedGL === a.glAccount && (
                    <tr key={a.glAccount + '-detail'}>
                      <td colSpan={10} style={{ padding: 0, background: '#F8FAFC' }}>
                        <div style={{ padding: '12px 16px 16px 40px' }}>
                          <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8, color: colors.primaryDark }}>
                            Organizational Detail — {expandedCombos.length} combination{expandedCombos.length !== 1 ? 's' : ''}
                          </div>
                          <table className="data-table" style={{ fontSize: 12 }}>
                            <thead>
                              <tr>
                                <th>Cost Center</th>
                                <th>CC Name</th>
                                <th>Functional Area</th>
                                <th>FA Description</th>
                                <th>Mini Code</th>
                                <th>State Program</th>
                                <th style={{ textAlign: 'right' }}>Txns</th>
                                <th style={{ textAlign: 'right' }}>Net</th>
                              </tr>
                            </thead>
                            <tbody>
                              {pagedCombos.map((c, i) => (
                                <tr key={i}>
                                  <td>{c.costCenter}</td>
                                  <td>{c.costCenterName}</td>
                                  <td>{c.functionalArea}</td>
                                  <td>{c.faDescription}</td>
                                  <td>{c.miniCode || '—'}</td>
                                  <td style={{ fontSize: 11 }}>{c.stateFundedProgram || '—'}</td>
                                  <td className="amount">{c.transactionCount}</td>
                                  <td className={`amount ${c.netAmount >= 0 ? 'positive' : 'negative'}`}>
                                    {formatCurrencyFull(c.netAmount)}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                          {comboTotalPages > 1 && (
                            <div className="pagination" style={{ paddingTop: 8 }}>
                              <span>{expandedCombos.length} combinations, page {comboPage + 1}/{comboTotalPages}</span>
                              <div style={{ display: 'flex', gap: 8 }}>
                                <button disabled={comboPage === 0} onClick={(e) => { e.stopPropagation(); setComboPage(p => p - 1); }}>Prev</button>
                                <button disabled={comboPage >= comboTotalPages - 1} onClick={(e) => { e.stopPropagation(); setComboPage(p => p + 1); }}>Next</button>
                              </div>
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="pagination">
            <span>Page {page + 1} of {totalPages} ({filtered.length} accounts)</span>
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
