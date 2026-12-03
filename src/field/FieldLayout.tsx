import { Suspense, useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { authApi } from '../lib/api';
import { queryClient } from '../lib/query-client';
import { roleLabel } from '../lib/permissions';
import { useSession } from '../lib/session';
import { listOutbox } from './db';
import { synchronize } from './sync';
import { RouteContentFallback } from '../shared/RouteLoading';

export function FieldLayout() {
  const user = useSession((state) => state.user)!;
  const clear = useSession((state) => state.clear);
  const navigate = useNavigate();
  const location = useLocation();
  const [queued, setQueued] = useState(0);
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    void listOutbox(user.id).then((items) => setQueued(items.filter((item) => item.status !== 'DITERIMA').length));
    void synchronize();
    const update = () => setOnline(navigator.onLine);
    window.addEventListener('online', update); window.addEventListener('offline', update);
    return () => { window.removeEventListener('online', update); window.removeEventListener('offline', update); };
  }, [location.pathname, user.id]);

  async function switchUser() {
    try { await authApi.logout(); } catch { /* Local session must still be cleared. */ }
    queryClient.clear();
    clear();
    navigate('/login', { replace: true });
  }
  return <div className="field-shell">
    <header className="field-header"><div className="field-brand"><span>SP</span><div><small>SCM Operasional</small><strong>{user.name}</strong></div></div><button className="button field-switch" onClick={switchUser}>Ganti pengguna</button></header>
    <div className="field-status" role="status" aria-live="polite"><span className={online ? 'online' : 'offline'}><i aria-hidden="true" />{online ? 'Sistem daring' : 'Tidak ada jaringan'}</span><span>{queued} data dalam antrean</span><span>{roleLabel(user.role)}</span></div>
    <main className="field-content"><Suspense fallback={<RouteContentFallback field />}><div className="route-content-enter" key={location.pathname}><Outlet /></div></Suspense></main>
    <nav className="field-nav" aria-label="Navigasi mode lapangan"><NavLink end to="/field"><span aria-hidden="true">⌂</span>Beranda</NavLink><NavLink to="/field/tugas"><span aria-hidden="true">＋</span>Input</NavLink><NavLink to="/field/antrian"><span aria-hidden="true">↻</span>Antrean{queued > 0 && <b>{queued}</b>}</NavLink></nav>
  </div>;
}
