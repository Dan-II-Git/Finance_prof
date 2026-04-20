import { NavLink, Outlet } from 'react-router-dom';
import { BarChart3, Building2, ArrowLeftRight, TrendingUp, Table2, BookOpen, Layers, Target, LineChart } from 'lucide-react';

const navItems = [
  { to: '/', icon: BarChart3, label: 'Spending Overview' },
  { to: '/longitudinal', icon: LineChart, label: 'Longitudinal' },
  { to: '/budget', icon: Target, label: 'Budget vs Actual' },
  { to: '/cost-centers', icon: Building2, label: 'Cost Centers' },
  { to: '/revenue-expenditure', icon: ArrowLeftRight, label: 'Revenue vs Expenditure' },
  { to: '/trends', icon: TrendingUp, label: 'Trend Analysis' },
  { to: '/transactions', icon: Table2, label: 'Transaction Detail' },
  { to: '/chart-of-accounts', icon: BookOpen, label: 'Chart of Accounts' },
  { to: '/subledger', icon: Layers, label: 'Subledger' },
];

export default function Layout() {
  return (
    <div className="app-layout">
      <aside className="sidebar">
        <div className="sidebar-header">
          <h1>SCDE Finance</h1>
          <p>FY 2025-26 Dashboard</p>
        </div>
        <nav className="sidebar-nav">
          {navItems.map(({ to, icon: Icon, label }) => (
            <NavLink key={to} to={to} end={to === '/'}>
              <Icon />
              {label}
            </NavLink>
          ))}
        </nav>
      </aside>
      <main className="main-content">
        <Outlet />
      </main>
    </div>
  );
}
