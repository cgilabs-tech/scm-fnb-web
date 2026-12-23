import { screens } from '../features/operations/registry';
import type { NavigationItem } from '../lib/contract';
import { fieldModeEnabled } from '../lib/feature-flags';

const fixedRoutes = {
  dashboard: '/',
  'access.matrix': '/akses',
  'planning.menu-calculation': '/perencanaan/kalkulasi-menu',
  'warehouse.stock-opname': '/gudang/stok-opname',
  'finance.foundation': '/keuangan/fondasi',
  'finance.attendance': '/keuangan/absensi',
  'finance.het-mapping': '/keuangan/mapping-het',
  'finance.food-cost-review': '/keuangan/review-food-cost',
  'finance.expense-category': '/keuangan/kategori-pengeluaran',
  'finance.top-up': '/keuangan/top-up',
  'finance.payment': '/keuangan/payment',
  'finance.payroll': '/keuangan/payroll',
  'monitoring.readiness': '/monitoring/kesiapan',
  'monitoring.notifications': '/monitoring/notifikasi',
  'monitoring.data-quality': '/monitoring/kualitas-data',
  'monitoring.stock': '/monitoring/stok',
  'monitoring.closing': '/monitoring/tutup-hari',
  'monitoring.reports': '/monitoring/laporan',
  'monitoring.suppliers': '/monitoring/pemasok',
  'settings.users': '/pengaturan/pengguna',
  'settings.audit': '/pengaturan/audit',
} as const;

const screenNavigationKeys: Record<string, string> = {
  'profil-dapur': 'master.kitchen-profile',
  'profil-penerima': 'master.recipient-profile',
  'profil-porsi': 'master.portion-profile',
  'pagu-porsi': 'master.portion-budget-cap',
  penerima: 'master.recipient',
  'target-gizi': 'master.nutrition-target',
  'bdd-operasional': 'master.operational-bdd',
  bahan: 'master.ingredient',
  pemasok: 'master.supplier',
  het: 'master.het',
  satuan: 'master.unit',
  'sp-kelompok': 'master.exchange-standard',
  pegawai: 'master.employee',
  menu: 'planning.menu',
  'jadwal-menu': 'planning.schedule',
  resep: 'planning.recipe',
  gizi: 'planning.nutrition',
  kebutuhan: 'procurement.requirement',
  po: 'procurement.po',
  langsung: 'procurement.direct',
  persetujuan: 'procurement.approval',
  penerimaan: 'warehouse.receipt',
  'persiapan-qc': 'warehouse.preparation-qc',
  batch: 'warehouse.batch',
  'stock-minimum': 'warehouse.minimum',
  mutasi: 'warehouse.movement',
  retur: 'warehouse.return',
  buang: 'warehouse.disposal',
  klaim: 'warehouse.claim',
  'koreksi-qc': 'warehouse.qc-correction',
  suhu: 'production.temperature',
  'tindakan-korektif': 'production.corrective-action',
  sampel: 'production.sample',
  pengiriman: 'distribution.delivery',
  ompreng: 'distribution.container',
  'sisa-pangan': 'distribution.waste',
  transaksi: 'finance.transaction',
  rab: 'finance.rab',
  'anggaran-mingguan': 'finance.weekly-budget',
  invoice: 'finance.invoice',
  'nota-kredit': 'finance.credit-note',
  'commercial-adjustment': 'finance.commercial-adjustment',
  pembinaan: 'monitoring.findings',
  setting: 'settings.kitchen',
};

export const navigationRouteRegistry: Readonly<Record<string, string>> = Object.freeze({
  ...fixedRoutes,
  ...(fieldModeEnabled ? { field: '/field' } : {}),
  ...Object.fromEntries(screens.flatMap((screen) => {
    const routeKey = screenNavigationKeys[screen.key];
    return routeKey ? [[routeKey, screen.path]] : [];
  })),
});

const knownRouteKeys = new Set(Object.keys(navigationRouteRegistry));
export const expectedNavigationRouteKeys = [
  'dashboard',
  'master.kitchen-profile', 'master.recipient-profile', 'master.portion-profile', 'master.portion-budget-cap', 'master.recipient', 'master.nutrition-target', 'master.operational-bdd', 'master.ingredient', 'master.supplier', 'master.het', 'master.unit', 'master.exchange-standard', 'master.employee',
  'access.matrix',
  'planning.menu-calculation', 'planning.menu', 'planning.schedule', 'planning.recipe', 'planning.nutrition',
  'procurement.requirement', 'procurement.po', 'procurement.direct', 'procurement.approval',
  'warehouse.receipt', 'warehouse.preparation-qc', 'warehouse.batch', 'warehouse.minimum', 'warehouse.movement', 'warehouse.return', 'warehouse.disposal', 'warehouse.claim', 'warehouse.qc-correction', 'warehouse.stock-opname',
  'production.temperature', 'production.corrective-action', 'production.sample',
  'distribution.delivery', 'distribution.container', 'distribution.waste',
  'finance.foundation', 'finance.attendance', 'finance.het-mapping', 'finance.food-cost-review', 'finance.expense-category', 'finance.top-up', 'finance.payment', 'finance.payroll', 'finance.transaction', 'finance.rab', 'finance.weekly-budget', 'finance.invoice', 'finance.credit-note', 'finance.commercial-adjustment',
  'monitoring.readiness', 'monitoring.notifications', 'monitoring.data-quality', 'monitoring.stock', 'monitoring.closing', 'monitoring.reports', 'monitoring.suppliers', 'monitoring.findings',
  'settings.kitchen', 'settings.users', 'settings.audit', ...(fieldModeEnabled ? ['field'] : []),
];

if (import.meta.env.DEV) {
  const missing = expectedNavigationRouteKeys.filter((routeKey) => !knownRouteKeys.has(routeKey));
  if (missing.length) console.error(`Route navigasi belum terdaftar: ${missing.join(', ')}`);
}

export function navigationPath(routeKey?: string): string | undefined {
  return routeKey ? navigationRouteRegistry[routeKey] : undefined;
}

export function firstKnownNavigationPath(items: NavigationItem[]): string | undefined {
  for (const item of items) {
    const path = navigationPath(item.routeKey);
    if (path) return path;
    const childPath = firstKnownNavigationPath(item.children);
    if (childPath) return childPath;
  }
  return undefined;
}
