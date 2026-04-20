// Helper for the compact columnar transactions.json format.
// transactions.json is served as a static asset from /public so Vite
// doesn't try to transform/bundle the 57MB file as a JS module.
import docTypes from './docTypes.json';
import objectCodes from './objectCodes.json';

let _transactions = null;
let _loadPromise = null;

export function loadTransactions() {
  if (_transactions) return Promise.resolve(_transactions);
  if (_loadPromise) return _loadPromise;

  _loadPromise = fetch('/transactions.json')
    .then(r => r.json())
    .then(raw => {
      const schema = raw.schema;
      const rows = raw.rows;
      const out = new Array(rows.length);
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        const obj = {};
        for (let j = 0; j < schema.length; j++) {
          obj[schema[j]] = row[j];
        }
        // Derive lookup-only fields on demand
        obj.docTypeDesc = docTypes[obj.docType] || '';
        obj.objectCategoryName = obj.objectCategory
          ? (objectCodes[obj.objectCategory]?.name || '')
          : '';
        out[i] = obj;
      }
      _transactions = out;
      return out;
    });
  return _loadPromise;
}

export function getTransactionsSync() {
  return _transactions || [];
}

export function isLoaded() {
  return _transactions !== null;
}
