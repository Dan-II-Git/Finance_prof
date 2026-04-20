import { useState, useMemo } from 'react';
import { useTransactions } from '../data/useTransactions';
import docTypes from '../data/docTypes.json';
import { formatCurrencyFull } from '../theme';

const PAGE_SIZE = 50;

export default function TransactionTable() {
  const { transactions, loading } = useTransactions();
  const [search, setSearch] = useState('');
  const [docTypeFilter, setDocTypeFilter] = useState('all');
  const [costCenterFilter, setCostCenterFilter] = useState('all');
  const [accountTypeFilter, setAccountTypeFilter] = useState('all');
  const [sortField, setSortField] = useState('postingDate');
  const [sortDir, setSortDir] = useState('desc');
  const [page, setPage] = useState(0);

  const costCenters = useMemo(() =>
    [...new Set(transactions.map(t => t.costCenter))].filter(Boolean).sort(),
    []
  );

  const usedDocTypes = useMemo(() =>
    [...new Set(transactions.map(t => t.docType))].filter(Boolean).sort(),
    []
  );

  const filtered = useMemo(() => {
    let data = transactions;

    if (docTypeFilter !== 'all') {
      data = data.filter(t => t.docType === docTypeFilter);
    }
    if (costCenterFilter !== 'all') {
      data = data.filter(t => t.costCenter === costCenterFilter);
    }
    if (accountTypeFilter !== 'all') {
      data = data.filter(t => t.accountType === accountTypeFilter);
    }
    if (search) {
      const q = search.toLowerCase();
      data = data.filter(t =>
        t.glAccount.includes(q) ||
        t.costCenter.toLowerCase().includes(q) ||
        t.docNumber.includes(q) ||
        t.docTypeDesc.toLowerCase().includes(q) ||
        t.objectCategoryName.toLowerCase().includes(q) ||
        t.functionalArea.toLowerCase().includes(q)
      );
    }

    data = [...data].sort((a, b) => {
      let va = a[sortField];
      let vb = b[sortField];
      if (typeof va === 'string') {
        const cmp = va.localeCompare(vb);
        return sortDir === 'asc' ? cmp : -cmp;
      }
      return sortDir === 'asc' ? va - vb : vb - va;
    });

    return data;
  }, [search, docTypeFilter, costCenterFilter, accountTypeFilter, sortField, sortDir]);

  const totalPages = Math.ceil(filtered.length / PAGE_SIZE);
  const paged = filtered.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

  const handleSort = (field) => {
    if (sortField === field) {
      setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDir('asc');
    }
    setPage(0);
  };

  const sortIndicator = (field) => {
    if (sortField !== field) return '';
    return sortDir === 'asc' ? ' \u2191' : ' \u2193';
  };

  if (loading) {
    return (
      <div>
        <div className="page-header">
          <h2>Transaction Detail</h2>
          <p>Loading transactions…</p>
        </div>
        <div className="card" style={{ textAlign: 'center', padding: '60px 24px', color: '#5A6B7D' }}>
          <div style={{ fontSize: 16, fontWeight: 500 }}>Loading transaction data…</div>
          <div style={{ fontSize: 13, marginTop: 8 }}>531,004 transactions</div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <div className="page-header">
        <h2>Transaction Detail</h2>
        <p>Searchable and sortable view of all {transactions.length.toLocaleString()} GL transactions</p>
      </div>

      <div className="card">
        <div className="filter-bar">
          <input
            type="text"
            placeholder="Search GL account, cost center, doc #..."
            value={search}
            onChange={e => { setSearch(e.target.value); setPage(0); }}
          />
          <select value={accountTypeFilter} onChange={e => { setAccountTypeFilter(e.target.value); setPage(0); }}>
            <option value="all">All Account Types</option>
            <option value="Expenditure">Expenditure</option>
            <option value="Revenue">Revenue</option>
            <option value="Balance Sheet">Balance Sheet</option>
          </select>
          <select value={docTypeFilter} onChange={e => { setDocTypeFilter(e.target.value); setPage(0); }}>
            <option value="all">All Doc Types</option>
            {usedDocTypes.map(dt => (
              <option key={dt} value={dt}>{dt} — {docTypes[dt] || dt}</option>
            ))}
          </select>
          <select value={costCenterFilter} onChange={e => { setCostCenterFilter(e.target.value); setPage(0); }}>
            <option value="all">All Cost Centers</option>
            {costCenters.map(cc => (
              <option key={cc} value={cc}>{cc}</option>
            ))}
          </select>
        </div>

        <div style={{ fontSize: 13, color: '#5A6B7D', marginBottom: 12 }}>
          Showing {filtered.length.toLocaleString()} of {transactions.length.toLocaleString()} transactions
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th onClick={() => handleSort('postingDate')}>Date{sortIndicator('postingDate')}</th>
                <th onClick={() => handleSort('costCenter')}>Cost Center{sortIndicator('costCenter')}</th>
                <th onClick={() => handleSort('functionalArea')}>Func Area{sortIndicator('functionalArea')}</th>
                <th onClick={() => handleSort('glAccount')}>GL Account{sortIndicator('glAccount')}</th>
                <th onClick={() => handleSort('objectCategoryName')}>Object{sortIndicator('objectCategoryName')}</th>
                <th onClick={() => handleSort('docType')}>Doc Type{sortIndicator('docType')}</th>
                <th onClick={() => handleSort('docNumber')}>Doc #{sortIndicator('docNumber')}</th>
                <th>D/C</th>
                <th onClick={() => handleSort('amount')} style={{ textAlign: 'right' }}>Amount{sortIndicator('amount')}</th>
              </tr>
            </thead>
            <tbody>
              {paged.map((t, i) => (
                <tr key={`${t.docNumber}-${t.glAccount}-${i}`}>
                  <td>{t.postingDate}</td>
                  <td>{t.costCenter}</td>
                  <td>{t.functionalArea}</td>
                  <td>{t.glAccount}</td>
                  <td>{t.objectCategoryName || t.accountType}</td>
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
