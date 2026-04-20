import { BrowserRouter, Routes, Route } from 'react-router-dom';
import Layout from './components/Layout';
import SpendingOverview from './components/SpendingOverview';
import CostCenterDetail from './components/CostCenterDetail';
import RevenueVsExpenditure from './components/RevenueVsExpenditure';
import TrendAnalysis from './components/TrendAnalysis';
import TransactionTable from './components/TransactionTable';
import ChartOfAccounts from './components/ChartOfAccounts';
import Subledger from './components/Subledger';
import BudgetVsActual from './components/BudgetVsActual';
import LongitudinalApp from './components/longitudinal/LongitudinalApp';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/longitudinal" element={<LongitudinalApp />} />
        <Route element={<Layout />}>
          <Route index element={<SpendingOverview />} />
          <Route path="budget" element={<BudgetVsActual />} />
          <Route path="cost-centers" element={<CostCenterDetail />} />
          <Route path="revenue-expenditure" element={<RevenueVsExpenditure />} />
          <Route path="trends" element={<TrendAnalysis />} />
          <Route path="transactions" element={<TransactionTable />} />
          <Route path="chart-of-accounts" element={<ChartOfAccounts />} />
          <Route path="subledger" element={<Subledger />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
