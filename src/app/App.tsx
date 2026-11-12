import { QueryClientProvider } from '@tanstack/react-query';
import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { screens } from '../features/operations/registry';
import { queryClient } from '../lib/query-client';
import { AppShell } from './AppShell';
import { ProtectedRoute } from './ProtectedRoute';

const LoginPage = lazy(() => import('../features/fondasi/LoginPage').then((module) => ({ default: module.LoginPage })));
const RbacPage = lazy(() => import('../features/fondasi/RbacPage').then((module) => ({ default: module.RbacPage })));
const ProfilePage = lazy(() => import('../features/fondasi/ProfilePage').then((module) => ({ default: module.ProfilePage })));
const UsersPage = lazy(() => import('../features/fondasi/UsersPage').then((module) => ({ default: module.UsersPage })));
const AuditPage = lazy(() => import('../features/fondasi/AuditPage').then((module) => ({ default: module.AuditPage })));
const DashboardPage = lazy(() => import('../features/monitoring/DashboardPage').then((module) => ({ default: module.DashboardPage })));
const MonitoringCenterPage = lazy(() => import('../features/monitoring/MonitoringCenterPage').then((module) => ({ default: module.MonitoringCenterPage })));
const OperationalPage = lazy(() => import('../features/operations/OperationalPage').then((module) => ({ default: module.OperationalPage })));
const ExpenditureCategoryPage = lazy(() => import('../features/keuangan/ExpenditureCategoryPage').then((module) => ({ default: module.ExpenditureCategoryPage })));
const FinanceFoundationPage = lazy(() => import('../features/keuangan/FinanceFoundationPage').then((module) => ({ default: module.FinanceFoundationPage })));
const FinanceTopUpPage = lazy(() => import('../features/keuangan/FinanceTopUpPage').then((module) => ({ default: module.FinanceTopUpPage })));
const FinancePaymentPage = lazy(() => import('../features/keuangan/FinancePaymentPage').then((module) => ({ default: module.FinancePaymentPage })));
const PayrollPage = lazy(() => import('../features/keuangan/PayrollPage').then((module) => ({ default: module.PayrollPage })));
const AttendancePage = lazy(() => import('../features/keuangan/AttendancePage').then((module) => ({ default: module.AttendancePage })));
const StockOpnamePage = lazy(() => import('../features/gudang/StockOpnamePage').then((module) => ({ default: module.StockOpnamePage })));
const MenuCalculationPage = lazy(() => import('../features/perencanaan/MenuCalculationPage').then((module) => ({ default: module.MenuCalculationPage })));
const HetMappingPage = lazy(() => import('../features/keuangan/HetMappingPage').then((module) => ({ default: module.HetMappingPage })));
const FoodCostReviewPage = lazy(() => import('../features/keuangan/FoodCostReviewPage').then((module) => ({ default: module.FoodCostReviewPage })));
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
      <Route path="profil" element={<ProfilePage />} />
      <Route path="akses" element={<ProtectedRoute permission="users"><RbacPage /></ProtectedRoute>} />
      <Route path="pengaturan/pengguna" element={<ProtectedRoute permission="users"><UsersPage /></ProtectedRoute>} />
      <Route path="pengaturan/audit" element={<ProtectedRoute permission="audit"><AuditPage /></ProtectedRoute>} />
      <Route path="keuangan/kategori-pengeluaran" element={<ProtectedRoute permission="expenseCategory"><ExpenditureCategoryPage /></ProtectedRoute>} />
      <Route path="keuangan/fondasi" element={<ProtectedRoute anyPermission={['financeFundComponent', 'financeCashSource', 'financePeriod', 'financeOpeningBalance', 'financeEvidenceType']}><FinanceFoundationPage /></ProtectedRoute>} />
      <Route path="keuangan/top-up" element={<ProtectedRoute permission="financeTopUp"><FinanceTopUpPage /></ProtectedRoute>} />
      <Route path="keuangan/payment" element={<ProtectedRoute permission="financePayment"><FinancePaymentPage /></ProtectedRoute>} />
      <Route path="keuangan/payroll" element={<ProtectedRoute permission="payroll"><PayrollPage /></ProtectedRoute>} />
      <Route path="keuangan/absensi" element={<ProtectedRoute permission="attendance"><AttendancePage /></ProtectedRoute>} />
      <Route path="gudang/stok-opname" element={<ProtectedRoute permission="stockOpname"><StockOpnamePage /></ProtectedRoute>} />
      <Route path="perencanaan/kalkulasi-menu" element={<ProtectedRoute permission="menu"><MenuCalculationPage /></ProtectedRoute>} />
      <Route path="keuangan/mapping-het" element={<ProtectedRoute permission="mappingHet"><HetMappingPage /></ProtectedRoute>} />
      <Route path="keuangan/review-food-cost" element={<ProtectedRoute permission="foodCostReview"><FoodCostReviewPage /></ProtectedRoute>} />
      <Route path="monitoring/kesiapan" element={<ProtectedRoute permission="dashboard"><MonitoringCenterPage mode="readiness" /></ProtectedRoute>} />
      <Route path="monitoring/notifikasi" element={<ProtectedRoute permission="dashboard"><MonitoringCenterPage mode="notifications" /></ProtectedRoute>} />
      <Route path="monitoring/kualitas-data" element={<ProtectedRoute permission="dashboard"><MonitoringCenterPage mode="quality" /></ProtectedRoute>} />
      <Route path="monitoring/stok" element={<ProtectedRoute permission="dashboard"><MonitoringCenterPage mode="stock" /></ProtectedRoute>} />
      <Route path="monitoring/tutup-hari" element={<ProtectedRoute permission="dashboard"><MonitoringCenterPage mode="closing" /></ProtectedRoute>} />
      <Route path="monitoring/laporan" element={<ProtectedRoute permission="dashboard"><MonitoringCenterPage mode="reports" /></ProtectedRoute>} />
      <Route path="monitoring/pemasok" element={<ProtectedRoute permission="dashboard"><MonitoringCenterPage mode="suppliers" /></ProtectedRoute>} />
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
