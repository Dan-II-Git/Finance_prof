import { useEffect, useState } from 'react';
import { loadTransactions, getTransactionsSync, isLoaded } from './transactionsHelper';

/**
 * React hook that loads the transactions.json asynchronously on first use
 * and returns an array of transaction objects. Returns an empty array
 * until the fetch completes.
 */
export function useTransactions() {
  const [transactions, setTransactions] = useState(() =>
    isLoaded() ? getTransactionsSync() : []
  );
  const [loading, setLoading] = useState(!isLoaded());

  useEffect(() => {
    if (isLoaded()) return;
    let cancelled = false;
    loadTransactions().then(tx => {
      if (!cancelled) {
        setTransactions(tx);
        setLoading(false);
      }
    });
    return () => { cancelled = true; };
  }, []);

  return { transactions, loading };
}
