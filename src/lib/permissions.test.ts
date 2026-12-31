import { describe, expect, it } from 'vitest';
import { can, canEditSalary, canViewSalary } from './permissions';
import type { RolePermissions } from './contract';

const permissions = (overrides: Partial<RolePermissions>): RolePermissions => ({
  master: [], resep: [], menu: [], pembelian: [], langsung: [], penerimaan: [], gudang: [], stokOpname: [], produksi: [],
  persiapanQc: [], sampel: [], distribusi: [], sisaPangan: [], keuangan: [], rab: [], dashboard: [], pembinaan: [],
  setting: [], pengguna: [], audit: [], pegawai: [], kategoriPengeluaran: [], kategoriPengeluaranKeputusan: [], aturanPembulatan: [], aturanPembulatanKeputusan: [], identitasTerlindungi: [], identitasReveal: [], dokumenIdentitas: [], identitasRetensi: [], identitasKunci: [], ...overrides,
});

describe('permissions', () => {
  it('uses effective permissions without inferring access from a role', () => {
    expect(can('sample', 'input', permissions({ sampel: ['I'] }))).toBe(true);
    expect(can('sample', 'view', permissions({ sampel: ['I'] }))).toBe(false);
    expect(can('sample', 'input', permissions({ sampel: ['V'] }))).toBe(false);
    expect(can('sample', 'view', permissions({ sampel: ['V'] }))).toBe(true);
    expect(can('sample', 'verify', permissions({ sampel: ['K'] }))).toBe(true);
    expect(can('sample', 'view', permissions({ sampel: ['K'] }))).toBe(false);
  });

  it('implements all seven role boundaries for representative actions', () => {
    expect(can('recipe', 'approve', permissions({ resep: ['V', 'A'] }))).toBe(true);
    expect(can('recipe', 'input', permissions({ resep: ['V', 'I'] }))).toBe(true);
    expect(can('finance', 'verify', permissions({ keuangan: ['V', 'I', 'K'] }))).toBe(true);
    expect(can('receipt', 'input', permissions({ penerimaan: ['V', 'I'] }))).toBe(true);
    expect(can('production', 'input', permissions({ produksi: ['V', 'I'] }))).toBe(true);
    expect(can('sample', 'input', permissions({ sampel: ['V', 'I'] }))).toBe(true);
    expect(can('sample', 'input', permissions({ sampel: ['V'] }))).toBe(false);
    expect(can('distribution', 'input', permissions({ distribusi: ['V', 'I'] }))).toBe(true);
    expect(can('users', 'configure', permissions({ pengguna: ['V', 'U'] }))).toBe(true);
  });

  it('does not infer write access from view access', () => {
    expect(can('po', 'view', permissions({ pembelian: ['V'] }))).toBe(true);
    expect(can('po', 'input', permissions({ pembelian: ['V'] }))).toBe(false);
    expect(can('recipe', 'view', permissions({ resep: [] }))).toBe(false);
    expect(can('receipt', 'input', permissions({ penerimaan: ['V'] }))).toBe(false);
  });

  it('keeps rounding-rule configuration and approval as independent capabilities', () => {
    const effective = permissions({ aturanPembulatan: ['V', 'I', 'U'], aturanPembulatanKeputusan: [] });
    expect(can('roundingRule', 'input', effective)).toBe(true);
    expect(can('roundingRule', 'configure', effective)).toBe(true);
    expect(can('roundingRuleDecision', 'approve', effective)).toBe(false);
    expect(can('roundingRuleDecision', 'approve', permissions({ aturanPembulatanKeputusan: ['V', 'A'] }))).toBe(true);
  });

  it('memisahkan master jenis bukti dari blob Finance', () => {
    const effective = permissions({ jenisBuktiFinance: ['V', 'I', 'U'], lampiranFinance: ['V'] });
    expect(can('financeEvidenceType', 'configure', effective)).toBe(true);
    expect(can('financeEvidence', 'view', effective)).toBe(true);
    expect(can('financeEvidence', 'input', effective)).toBe(false);
    expect(can('financeEvidence', 'configure', effective)).toBe(false);
  });

  it('protects salary visibility separately', () => {
    expect(canViewSalary('PK')).toBe(true);
    expect(canViewSalary('KS')).toBe(true);
    expect(canViewSalary('PY')).toBe(true);
    expect(canViewSalary('GD')).toBe(false);
    expect(canEditSalary('PK')).toBe(true);
    expect(canViewSalary('DEMO')).toBe(true);
    expect(canEditSalary('DEMO')).toBe(true);
    expect(canEditSalary('KS')).toBe(false);
  });
});
