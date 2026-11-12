import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { apiRequest, authApi } from '../lib/api';
import { canView, canViewAny, financeFoundationPermissions, roleLabel } from '../lib/permissions';
import { queryClient, queryKeys } from '../lib/query-client';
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
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
  const canOpenDashboard = canView('dashboard', user.permissions);
  const notifications = useQuery({ queryKey: queryKeys.notifications(today, 'BELUM_DIBACA'), queryFn: ({ signal }) => apiRequest<{ belumDibaca: number }>(`/monitoring/notifikasi?tanggal=${today}&status=BELUM_DIBACA&limit=1&offset=0`, { signal }), enabled: canOpenDashboard });
  const active = location.pathname === '/'
    ? 'Dashboard'
    : screens.find((screen) => screen.path === location.pathname)?.title
      ?? ({ '/akses': 'Matriks hak akses', '/pengaturan/pengguna': 'Daftar pengguna', '/pengaturan/audit': 'Pusat audit', '/profil': 'Profil saya', '/perencanaan/kalkulasi-menu': 'Kalkulasi Menu', '/keuangan/fondasi': 'Pengaturan Keuangan', '/keuangan/kategori-pengeluaran': 'Kategori pengeluaran', '/keuangan/top-up': 'Top-up dana', '/keuangan/payment': 'Payment kewajiban', '/keuangan/absensi': 'Absensi harian', '/keuangan/mapping-het': 'Mapping Bahan–HET', '/keuangan/review-food-cost': 'Review Food Cost', '/gudang/stok-opname': 'Stok opname', '/monitoring/kesiapan': 'Kesiapan operasional', '/monitoring/notifikasi': 'Notifikasi', '/monitoring/kualitas-data': 'Data Quality Center', '/monitoring/stok': 'Stok & FEFO', '/monitoring/tutup-hari': 'Penutupan hari', '/monitoring/laporan': 'Laporan operasional', '/monitoring/pemasok': 'Evaluasi pemasok' }[location.pathname] ?? 'SCM');

  async function switchUser() {
    try { await authApi.logout(); } catch { /* Always clear a shared device locally. */ }
    queryClient.clear(); clear(); navigate('/login', { replace: true });
  }

  return <div className={`app-shell ${collapsed ? 'sidebar-collapsed' : ''} ${mobileOpen ? 'mobile-menu-open' : ''}`}>
    <button className="menu-scrim" aria-label="Tutup menu" onClick={() => setMobileOpen(false)} />
    <aside className="sidebar">
      <div className="sidebar-brand"><div className="brand-symbol"><span>S</span></div><div className="brand-copy"><strong>SCM</strong><small>Operasional Dapur</small></div><button className="collapse-button" title="Ciutkan menu" onClick={() => setCollapsed(!collapsed)}>‹</button></div>
      <nav className="sidebar-nav">{canView('dashboard', user.permissions) && <NavLink end to="/" className="nav-dashboard" onClick={() => setMobileOpen(false)}><span className="nav-mark">◆</span><span>Dashboard</span></NavLink>}{groups.map((group) => {
        const custom = group === 'Akses (RBAC)' ? [{ title: 'Matriks hak akses', path: '/akses', permission: 'users' as const }] : group === 'Perencanaan' ? [{ title: 'Kalkulasi Menu', path: '/perencanaan/kalkulasi-menu', permission: 'menu' as const }] : group === 'Gudang' ? [{ title: 'Stok opname', path: '/gudang/stok-opname', permission: 'stockOpname' as const }] : group === 'Keuangan' ? [{ title: 'Absensi harian', path: '/keuangan/absensi', permission: 'attendance' as const }, { title: 'Mapping Bahan–HET', path: '/keuangan/mapping-het', permission: 'mappingHet' as const }, { title: 'Review Food Cost', path: '/keuangan/review-food-cost', permission: 'foodCostReview' as const }, { title: 'Kategori pengeluaran', path: '/keuangan/kategori-pengeluaran', permission: 'expenseCategory' as const }, { title: 'Top-up dana', path: '/keuangan/top-up', permission: 'financeTopUp' as const }, { title: 'Payment kewajiban', path: '/keuangan/payment', permission: 'financePayment' as const }, { title: 'Payroll', path: '/keuangan/payroll', permission: 'payroll' as const }] : group === 'Monitoring' ? [{ title: 'Kesiapan operasional', path: '/monitoring/kesiapan', permission: 'dashboard' as const }, { title: 'Notifikasi', path: '/monitoring/notifikasi', permission: 'dashboard' as const }, { title: 'Kualitas data', path: '/monitoring/kualitas-data', permission: 'dashboard' as const }, { title: 'Stok & FEFO', path: '/monitoring/stok', permission: 'dashboard' as const }, { title: 'Penutupan hari', path: '/monitoring/tutup-hari', permission: 'dashboard' as const }, { title: 'Laporan operasional', path: '/monitoring/laporan', permission: 'dashboard' as const }, { title: 'Evaluasi pemasok', path: '/monitoring/pemasok', permission: 'dashboard' as const }] : group === 'Pengaturan' ? [{ title: 'Daftar pengguna', path: '/pengaturan/pengguna', permission: 'users' as const }, { title: 'Pusat audit', path: '/pengaturan/audit', permission: 'audit' as const }] : [];
        const financeFoundation = group === 'Keuangan' && canViewAny(financeFoundationPermissions, user.permissions) ? [{ title: 'Pengaturan Keuangan', path: '/keuangan/fondasi' }] : [];
        const entries = [...financeFoundation, ...custom.filter((item) => canView(item.permission, user.permissions)), ...screens.filter((screen) => screen.group === group && canView(screen.permission, user.permissions))];
        if (!entries.length) return null;
        const isActive = entries.some((entry) => location.pathname === entry.path);
        const isOpen = openGroup === group || isActive;
        return <div className={`nav-group ${isOpen ? 'open' : ''}`} key={group}><button onClick={() => setOpenGroup(openGroup === group ? '' : group)} title={group}><span className="nav-mark">{groupMarks[group]}</span><span>{group}</span><i>›</i></button><div className="nav-children">{entries.map((entry) => <NavLink to={entry.path} key={entry.path} onClick={() => setMobileOpen(false)}>{entry.title}</NavLink>)}</div></div>;
      })}</nav>
      <div className="sidebar-foot"><NavLink className="sidebar-user" to="/profil" onClick={() => setMobileOpen(false)} title="Buka profil saya"><span>{user.name.slice(0, 1).toUpperCase()}</span><div><strong>{user.name}</strong><small>{roleLabel(user.role)}</small></div></NavLink><button title="Ganti pengguna" onClick={switchUser}>Ganti</button></div>
    </aside>
    <div className="workspace"><header className="topbar"><button className="mobile-menu" aria-label="Buka menu" onClick={() => setMobileOpen(true)}>☰</button><div><span className="breadcrumb">SCM Pilot / {active}</span><strong>{active}</strong></div><div className="topbar-actions"><span className="network-status"><i /> Sistem daring</span>{canOpenDashboard && <NavLink className="notification-link" to="/monitoring/notifikasi" aria-label={`${notifications.data?.belumDibaca ?? 0} notifikasi belum dibaca`} title="Buka pusat notifikasi"><span aria-hidden="true">!</span>{Boolean(notifications.data?.belumDibaca) && <b>{notifications.data!.belumDibaca}</b>}</NavLink>}<NavLink className="field-link" to="/field">Mode lapangan</NavLink><NavLink className="avatar" title="Buka profil saya" aria-label="Buka profil saya" to="/profil">{user.name.slice(0, 1).toUpperCase()}</NavLink></div></header><main className="workspace-content"><Outlet /></main></div>
  </div>;
}
