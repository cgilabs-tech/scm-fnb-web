import { describe, expect, it } from 'vitest';
import { can, canEditSalary, canViewSalary } from './permissions';
import type { RolePermissions } from './contract';

const permissions = (overrides: Partial<RolePermissions>): RolePermissions => ({
  master: 'X', resep: 'X', menu: 'X', pembelian: 'X', langsung: 'X', penerimaan: 'X', gudang: 'X', produksi: 'X',
  persiapanQc: 'X', sampel: 'X', distribusi: 'X', sisaPangan: 'X', keuangan: 'X', rab: 'X', dashboard: 'X', pembinaan: 'X',
  setting: 'X', pengguna: 'X', audit: 'X', pegawai: 'X', ...overrides,
});

describe('permissions', () => {
  it('uses effective permissions without inferring access from a role', () => {
    expect(can('sample', 'input', permissions({ sampel: 'I' }))).toBe(true);
    expect(can('sample', 'input', permissions({ sampel: 'V' }))).toBe(false);
    expect(can('sample', 'view', permissions({ sampel: 'V' }))).toBe(true);
  });

  it('implements all seven role boundaries for representative actions', () => {
    expect(can('recipe', 'approve', permissions({ resep: 'A' }))).toBe(true);
    expect(can('recipe', 'input', permissions({ resep: 'I' }))).toBe(true);
    expect(can('finance', 'verify', permissions({ keuangan: 'IK' }))).toBe(true);
    expect(can('receipt', 'input', permissions({ penerimaan: 'I' }))).toBe(true);
    expect(can('production', 'input', permissions({ produksi: 'I' }))).toBe(true);
    expect(can('sample', 'input', permissions({ sampel: 'I' }))).toBe(true);
    expect(can('sample', 'input', permissions({ sampel: 'V' }))).toBe(false);
    expect(can('distribution', 'input', permissions({ distribusi: 'I' }))).toBe(true);
    expect(can('users', 'configure', permissions({ pengguna: 'U' }))).toBe(true);
  });

  it('does not infer write access from view access', () => {
    expect(can('po', 'view', permissions({ pembelian: 'V' }))).toBe(true);
    expect(can('po', 'input', permissions({ pembelian: 'V' }))).toBe(false);
    expect(can('recipe', 'view', permissions({ resep: 'X' }))).toBe(false);
    expect(can('receipt', 'input', permissions({ penerimaan: 'V' }))).toBe(false);
  });

  it('protects salary visibility separately', () => {
    expect(canViewSalary('PK')).toBe(true);
    expect(canViewSalary('KS')).toBe(true);
    expect(canViewSalary('PY')).toBe(true);
    expect(canViewSalary('GD')).toBe(false);
    expect(canEditSalary('PK')).toBe(true);
    expect(canEditSalary('KS')).toBe(false);
  });
});
