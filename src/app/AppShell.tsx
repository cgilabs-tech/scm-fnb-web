import { useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { authApi } from '../lib/api';
import { canView, roleLabels } from '../lib/permissions';
import { queryClient } from '../lib/query-client';
import { useSession } from '../lib/session';
import { screens } from '../features/operations/registry';

const groups = ['Master data', 'Akses (RBAC)', 'Perencanaan', 'Pengadaan', 'Gudang', 'Produksi', 'Distribusi', 'Keuangan', 'Monitoring', 'Pengaturan'];
const groupMarks: Record<string, string> = { 'Master data': 'M', 'Akses (RBAC)': 'A', Perencanaan: 'P', Pengadaan: 'B', Gudang: 'G', Produksi: 'R', Distribusi: 'D', Keuangan: 'K', Monitoring: 'T', Pengaturan: 'S' };

export function AppShell() {
  const user = useSession((state) => state.user)!;
  const clear = useSession((state) => state.clear);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openGroup, setOpenGroup] = useState('');
  const navigate = useNavigate();
  const location = useLocation();
  const active = location.pathname === '/' ? 'Dashboard' : screens.find((screen) => screen.path === location.pathname)?.title ?? location.pathname === '/akses' ? 'Matriks hak akses' : 'SCM';

  async function switchUser() {
    try { await authApi.logout(); } catch { /* Always clear a shared device locally. */ }
    queryClient.clear(); clear(); navigate('/login', { replace: true });
  }

  return <div className={`app-shell ${collapsed ? 'sidebar-collapsed' : ''} ${mobileOpen ? 'mobile-menu-open' : ''}`}>
    <button className="menu-scrim" aria-label="Tutup menu" onClick={() => setMobileOpen(false)} />
    <aside className="sidebar">
      <div className="sidebar-brand"><div className="brand-symbol"><span>S</span></div><div className="brand-copy"><strong>SCM</strong><small>Operasional Dapur</small></div><button className="collapse-button" title="Ciutkan menu" onClick={() => setCollapsed(!collapsed)}>‹</button></div>
      <nav className="sidebar-nav">{canView('dashboard', user.permissions) && <NavLink end to="/" className="nav-dashboard" onClick={() => setMobileOpen(false)}><span className="nav-mark">◆</span><span>Dashboard</span></NavLink>}{groups.map((group) => {
        const custom = group === 'Akses (RBAC)' ? [{ title: 'Matriks hak akses', path: '/akses', permission: 'users' as const }] : [];
        const entries = [...custom, ...screens.filter((screen) => screen.group === group)].filter((item) => canView(item.permission, user.permissions));
        if (!entries.length) return null;
        const isActive = entries.some((entry) => location.pathname === entry.path);
        const isOpen = openGroup === group || isActive;
        return <div className={`nav-group ${isOpen ? 'open' : ''}`} key={group}><button onClick={() => setOpenGroup(openGroup === group ? '' : group)} title={group}><span className="nav-mark">{groupMarks[group]}</span><span>{group}</span><i>›</i></button><div className="nav-children">{entries.map((entry) => <NavLink to={entry.path} key={entry.path} onClick={() => setMobileOpen(false)}>{entry.title}</NavLink>)}</div></div>;
      })}</nav>
      <div className="sidebar-foot"><div className="sidebar-user"><span>{user.name.slice(0, 1).toUpperCase()}</span><div><strong>{user.name}</strong><small>{roleLabels[user.role]}</small></div></div><button title="Ganti pengguna" onClick={switchUser}>Ganti</button></div>
    </aside>
    <div className="workspace"><header className="topbar"><button className="mobile-menu" aria-label="Buka menu" onClick={() => setMobileOpen(true)}>☰</button><div><span className="breadcrumb">SCM Pilot / {active}</span><strong>{active}</strong></div><div className="topbar-actions"><span className="network-status"><i /> Sistem daring</span><NavLink className="field-link" to="/field">Mode lapangan</NavLink><button className="avatar" title="Ganti pengguna" onClick={switchUser}>{user.name.slice(0, 1).toUpperCase()}</button></div></header><main className="workspace-content"><Outlet /></main></div>
  </div>;
}
