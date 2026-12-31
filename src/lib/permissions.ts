import type { Action, PermissionCode, RbacResource, Role, RolePermissions } from './contract';

export type PermissionModule =
  | 'master' | 'recipe' | 'menu' | 'po' | 'directPurchase' | 'receipt' | 'warehouse'
  | 'production' | 'distribution' | 'waste' | 'finance' | 'rab' | 'findings'
  | 'kitchenSettings' | 'dashboard' | 'users' | 'audit' | 'employee' | 'preparationQc' | 'sample'
  | 'expenseCategory' | 'expenseCategoryDecision' | 'roundingRule' | 'roundingRuleDecision'
  | 'protectedIdentity' | 'identityReveal' | 'financialProfile' | 'financialProfileReveal' | 'stockOpname'
  | 'financePeriod' | 'financeFundComponent' | 'financeCashSource' | 'financeOpeningBalance' | 'financeTopUp' | 'financeTransfer' | 'financePayment' | 'financeEvidenceType' | 'financeEvidence' | 'payroll'
  | 'mappingHet' | 'foodCost' | 'foodCostReview' | 'attendance';

export const roleLabels: Record<string, string> = {
  KS: 'Kepala SPPG', PG: 'Ahli Gizi', PK: 'Pengawas Keuangan', GD: 'Staf Gudang',
  TM: 'Tim Produksi', AL: 'Asisten Lapangan', PY: 'Pemilik Yayasan',
};

export function roleLabel(role: Role): string {
  return roleLabels[role] ?? role;
}

export const permissionResources: Record<PermissionModule, RbacResource> = {
  master: 'master', recipe: 'resep', menu: 'menu', po: 'pembelian', directPurchase: 'langsung',
  receipt: 'penerimaan', warehouse: 'gudang', production: 'produksi', distribution: 'distribusi',
  waste: 'sisaPangan', finance: 'keuangan', rab: 'rab', findings: 'pembinaan', kitchenSettings: 'setting',
  dashboard: 'dashboard', users: 'pengguna', audit: 'audit',
  employee: 'pegawai',
  preparationQc: 'persiapanQc',
  sample: 'sampel',
  expenseCategory: 'kategoriPengeluaran',
  expenseCategoryDecision: 'kategoriPengeluaranKeputusan',
  roundingRule: 'aturanPembulatan',
  roundingRuleDecision: 'aturanPembulatanKeputusan',
  protectedIdentity: 'identitasTerlindungi',
  identityReveal: 'identitasReveal',
  financialProfile: 'profilKeuanganPayroll',
  financialProfileReveal: 'profilKeuanganReveal',
  stockOpname: 'stokOpname',
  financePeriod: 'periodeFinance',
  financeFundComponent: 'komponenDanaFinance',
  financeCashSource: 'sumberKasFinance',
  financeOpeningBalance: 'saldoAwalFinance',
  financeTopUp: 'topUpFinance',
  financeTransfer: 'transferFinance',
  financePayment: 'paymentFinance',
  financeEvidenceType: 'jenisBuktiFinance',
  financeEvidence: 'lampiranFinance',
  payroll: 'payroll',
  mappingHet: 'mappingHet',
  foodCost: 'foodCost',
  foodCostReview: 'foodCostReview',
  attendance: 'absensi',
};

export const financeFoundationPermissions: PermissionModule[] = ['financeFundComponent', 'financeCashSource', 'financePeriod', 'financeOpeningBalance', 'financeEvidenceType', 'financeTransfer', 'roundingRule'];

const grants: Record<PermissionCode, Action> = {
  V: 'view', I: 'input', K: 'verify', A: 'approve', U: 'configure',
};

export function can(module: PermissionModule, action: Action, permissions?: RolePermissions): boolean {
  const selected = permissions?.[permissionResources[module]] ?? [];
  return selected.some((permission) => grants[permission] === action);
}

export function canView(module: PermissionModule, permissions?: RolePermissions): boolean {
  return can(module, 'view', permissions);
}

export function canViewAny(modules: PermissionModule[], permissions?: RolePermissions): boolean {
  return modules.some((module) => canView(module, permissions));
}

export function canViewSalary(role: Role | null | undefined): boolean {
  return role === 'PK' || role === 'KS' || role === 'PY' || role === 'DEMO';
}

export function canEditSalary(role: Role | null | undefined): boolean {
  return role === 'PK' || role === 'DEMO';
}
