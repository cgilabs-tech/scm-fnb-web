import { QueryClientProvider } from '@tanstack/react-query';
import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { screens } from '../features/operations/registry';
import { queryClient } from '../lib/query-client';
import { AppShell } from './AppShell';
import { ProtectedRoute } from './ProtectedRoute';

const LoginPage = lazy(() => import('../features/fondasi/LoginPage').then((module) => ({ default: module.LoginPage })));
const RbacPage = lazy(() => import('../features/fondasi/RbacPage').then((module) => ({ default: module.RbacPage })));
const DashboardPage = lazy(() => import('../features/monitoring/DashboardPage').then((module) => ({ default: module.DashboardPage })));
const OperationalPage = lazy(() => import('../features/operations/OperationalPage').then((module) => ({ default: module.OperationalPage })));
const FieldHomePage = lazy(() => import('../field/FieldHomePage').then((module) => ({ default: module.FieldHomePage })));
const FieldLayout = lazy(() => import('../field/FieldLayout').then((module) => ({ default: module.FieldLayout })));
const FieldTaskPage = lazy(() => import('../field/FieldTaskPage').then((module) => ({ default: module.FieldTaskPage })));
const OutboxPage = lazy(() => import('../field/OutboxPage').then((module) => ({ default: module.OutboxPage })));

function DeniedPage() { return <div className="denied-page"><span>403</span><h1>Akses tidak tersedia</h1><p>Peran aktif tidak memiliki hak untuk membuka modul ini.</p><a className="button primary" href="/">Kembali ke dashboard</a></div>; }

export default function App() {
  return <QueryClientProvider client={queryClient}><BrowserRouter><Suspense fallback={<main className="route-loading"><span className="spinner" /><p>Memuat modul...</p></main>}><Routes>
    <Route path="/login" element={<LoginPage />} />
    <Route path="/tidak-diizinkan" element={<ProtectedRoute><DeniedPage /></ProtectedRoute>} />
    <Route element={<ProtectedRoute><AppShell /></ProtectedRoute>}>
      <Route index element={<ProtectedRoute permission="dashboard"><DashboardPage /></ProtectedRoute>} />
      <Route path="akses" element={<ProtectedRoute permission="users"><RbacPage /></ProtectedRoute>} />
      {screens.map((screen) => <Route key={screen.key} path={screen.path.slice(1)} element={<ProtectedRoute permission={screen.permission}><OperationalPage screen={screen} /></ProtectedRoute>} />)}
    </Route>
    <Route path="/field" element={<ProtectedRoute><FieldLayout /></ProtectedRoute>}>
      <Route index element={<FieldHomePage />} />
      <Route path="tugas" element={<Navigate to="/field" replace />} />
      <Route path="tugas/:kind" element={<FieldTaskPage />} />
      <Route path="antrian" element={<OutboxPage />} />
    </Route>
    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes></Suspense></BrowserRouter></QueryClientProvider>;
}
