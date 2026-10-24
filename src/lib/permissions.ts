import type { Action, PermissionCode, RbacResource, Role, RolePermissions } from './contract';

export type PermissionModule =
  | 'master' | 'recipe' | 'menu' | 'po' | 'directPurchase' | 'receipt' | 'warehouse'
  | 'production' | 'distribution' | 'waste' | 'finance' | 'rab' | 'findings'
  | 'thresholds' | 'dashboard' | 'users' | 'audit' | 'employee' | 'preparationQc' | 'sample';

export const roleLabels: Record<Role, string> = {
  KS: 'Kepala SCM', PG: 'Pengawas Gizi', PK: 'Pengawas Keuangan', GD: 'Staf Gudang',
  TM: 'Tim Produksi', AL: 'Asisten Lapangan', PY: 'Pemilik Yayasan',
};

export const permissionResources: Record<PermissionModule, RbacResource> = {
  master: 'master', recipe: 'resep', menu: 'menu', po: 'pembelian', directPurchase: 'langsung',
  receipt: 'penerimaan', warehouse: 'gudang', production: 'produksi', distribution: 'distribusi',
  waste: 'sisaPangan', finance: 'keuangan', rab: 'rab', findings: 'pembinaan', thresholds: 'setting',
  dashboard: 'dashboard', users: 'pengguna', audit: 'audit',
  employee: 'pegawai',
  preparationQc: 'persiapanQc',
  sample: 'sampel',
};

const grants: Record<PermissionCode, Action[]> = {
  X: [], V: ['view'], I: ['view', 'input'], K: ['view', 'verify'], A: ['view', 'approve'],
  U: ['view', 'input', 'configure'], IK: ['view', 'input', 'verify'],
};

export function can(module: PermissionModule, action: Action, permissions?: RolePermissions): boolean {
  const code = permissions?.[permissionResources[module]] ?? 'X';
  return grants[code].includes(action);
}

export function canView(module: PermissionModule, permissions?: RolePermissions): boolean {
  return can(module, 'view', permissions);
}

export function canViewSalary(role: Role | null | undefined): boolean {
  return role === 'PK' || role === 'KS' || role === 'PY';
}

export function canEditSalary(role: Role | null | undefined): boolean {
  return role === 'PK';
}
