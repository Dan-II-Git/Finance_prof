// Query helpers for district longitudinal + projection data.
// Data lives in dashboard/public/data/ (served at /data/...); fetched once and memoized.

const BASE = import.meta.env.BASE_URL || '/';
const paths = {
  longitudinal: `${BASE}data/longitudinal.json`.replace('//', '/'),
  projections:  `${BASE}data/projections.json`.replace('//', '/'),
  pilotTotals:  `${BASE}data/pilot_totals.json`.replace('//', '/'),
};

let _cache = null;      // { longitudinal, projections, pilotTotals, index }
let _pending = null;

export async function loadAll() {
  if (_cache) return _cache;
  if (_pending) return _pending;

  _pending = (async () => {
    const [longRes, projRes, totalsRes] = await Promise.all([
      fetch(paths.longitudinal),
      fetch(paths.projections),
      fetch(paths.pilotTotals),
    ]);
    if (!longRes.ok || !projRes.ok || !totalsRes.ok) {
      throw new Error(`Failed to load longitudinal data (${longRes.status}/${projRes.status}/${totalsRes.status})`);
    }
    const longitudinal = await longRes.json();
    const projections = await projRes.json();
    const pilotTotals = await totalsRes.json();

    // Build indexes
    // seriesIndex: key = district|statement_type|code -> { history: [{fy, amount, code_description}], code_description }
    const seriesIndex = new Map();
    for (const row of longitudinal) {
      const key = `${row.district}|${row.statement_type}|${row.code}`;
      if (!seriesIndex.has(key)) {
        seriesIndex.set(key, {
          district: row.district,
          statement_type: row.statement_type,
          code: row.code,
          code_description: row.code_description,
          history: [],
        });
      }
      seriesIndex.get(key).history.push({ fy: row.fiscal_year, amount: row.amount });
    }
    // Sort history by FY ascending for each series
    for (const s of seriesIndex.values()) {
      s.history.sort((a, b) => a.fy.localeCompare(b.fy));
    }

    // projectionIndex: same key -> series object from projections.json
    const projectionIndex = new Map();
    for (const s of projections.series || []) {
      const key = `${s.district}|${s.statement_type}|${s.code}`;
      projectionIndex.set(key, s);
    }

    // totalsIndex: key = district|fiscal_year|statement_type -> total
    const totalsIndex = new Map();
    for (const t of pilotTotals) {
      const key = `${t.district}|${t.fiscal_year}|${t.statement_type}`;
      totalsIndex.set(key, t.total);
    }

    // districts, codes
    const districts = Array.from(new Set(longitudinal.map(r => r.district))).sort();
    const codesByStatement = { revenue: new Map(), expenditure: new Map() };
    for (const row of longitudinal) {
      const m = codesByStatement[row.statement_type];
      if (m && !m.has(row.code)) m.set(row.code, row.code_description);
    }

    _cache = {
      longitudinal,
      projections,
      pilotTotals,
      seriesIndex,
      projectionIndex,
      totalsIndex,
      districts,
      codesByStatement,
      horizonYears: projections.horizon_years || [],
      methodMix: projections.method_mix || {},
    };
    return _cache;
  })();

  return _pending;
}

// Synchronous accessor — throws if loadAll() hasn't completed.
export function requireLoaded() {
  if (!_cache) throw new Error('data not loaded yet; await loadAll() first');
  return _cache;
}

export function getSeries({ district, statementType, code }) {
  const cache = requireLoaded();
  return cache.seriesIndex.get(`${district}|${statementType}|${code}`) || null;
}

export function getProjectionForSeries({ district, statementType, code }) {
  const cache = requireLoaded();
  return cache.projectionIndex.get(`${district}|${statementType}|${code}`) || null;
}

export function listDistricts() {
  return requireLoaded().districts.slice();
}

export function listCodes({ statementType }) {
  const m = requireLoaded().codesByStatement[statementType];
  if (!m) return [];
  return Array.from(m.entries()).map(([code, code_description]) => ({ code, code_description }));
}

export function getTotals() {
  return requireLoaded().pilotTotals;
}

export function getTotal({ district, fiscalYear, statementType }) {
  return requireLoaded().totalsIndex.get(`${district}|${fiscalYear}|${statementType}`);
}

export function getHorizonYears() {
  return requireLoaded().horizonYears.slice();
}

// Aggregate series list for a district + statement (used by drilldown table)
export function listSeriesForDistrict({ district, statementType }) {
  const cache = requireLoaded();
  const out = [];
  for (const s of cache.seriesIndex.values()) {
    if (s.district === district && s.statement_type === statementType) {
      const proj = cache.projectionIndex.get(`${district}|${statementType}|${s.code}`) || null;
      out.push({ ...s, projection: proj });
    }
  }
  return out;
}

// Is a given (district, statement) partial-FY-flagged?
export function isPartialFy({ district, statementType }) {
  const cache = requireLoaded();
  const flags = cache.projections.partial_fy_flags || {};
  return Boolean(flags[`${district}|${statementType}`]);
}

// Latest fiscal year present in longitudinal data (by string sort).
export function latestFy() {
  const cache = requireLoaded();
  const s = new Set();
  for (const r of cache.longitudinal) s.add(r.fiscal_year);
  return Array.from(s).sort().pop();
}
