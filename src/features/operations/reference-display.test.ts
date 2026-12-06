import { describe, expect, it } from 'vitest';
import { displayValue, visibleEntries } from './reference-display';

describe('reference display', () => {
  it('uses actor name instead of database user id', () => {
    const record = { dibuatOleh: '86f203f0-1111-4444-8888-3bc5cc59a234', dibuatOlehNama: 'Demo Pengawas Gizi' };
    expect(displayValue(record, 'dibuatOleh')).toBe('Demo Pengawas Gizi');
    expect(visibleEntries(record)).toEqual([['dibuatOlehNama', 'Demo Pengawas Gizi']]);
  });

  it('keeps the ingredient name and hides its technical id in nested detail', () => {
    const item = { bahanId: '4da65f41-2222-4444-8888-a16082351111', bahanNama: 'Beras', quantity: '10.000' };
    expect(visibleEntries(item)).toEqual([['bahanNama', 'Beras'], ['quantity', '10.000']]);
  });

  it('uses the ingredient name for a technical receipt item reference', () => {
    const item = {
      itemId: '7da65f41-2222-4444-8888-a16082351111',
      bahanId: '4da65f41-2222-4444-8888-a16082351111',
      bahanNama: 'Beras',
      quantity: '10.000',
    };
    expect(displayValue(item, 'itemId')).toBe('Beras');
    expect(visibleEntries(item)).toEqual([['bahanNama', 'Beras'], ['quantity', '10.000']]);
  });

  it('uses the backend portion-profile name in nested recipe detail', () => {
    const portion = {
      profilPorsiId: 'e21b65c7-dfc1-4da0-96ad-62162fc45106',
      kodeProfilPorsi: 'KECIL',
      namaProfilPorsi: 'Porsi Kecil',
      gramBersih: '100',
    };
    expect(displayValue(portion, 'profilPorsiId')).toBe('Porsi Kecil');
    expect(visibleEntries(portion)).toEqual([
      ['kodeProfilPorsi', 'KECIL'],
      ['namaProfilPorsi', 'Porsi Kecil'],
      ['gramBersih', '100'],
    ]);
  });

  it('uses a safe placeholder when a configured relation has no readable name', () => {
    const record = { pemasokId: 'supplier-1', alasan: 'Koreksi' };
    expect(displayValue(record, 'pemasokId')).toBe('Referensi belum tersedia');
    expect(visibleEntries(record)).toEqual([['pemasokNama', 'Referensi belum tersedia'], ['alasan', 'Koreksi']]);
  });

  it('does not fall back from a configured name column to its actor id', () => {
    const record = { dibuatOleh: 'user-1', dibuatOlehNama: undefined };
    expect(displayValue(record, 'dibuatOleh')).toBe('Referensi belum tersedia');
    expect(displayValue(record, 'dibuatOlehNama')).toBe('Referensi belum tersedia');
    expect(visibleEntries(record)).toEqual([['dibuatOlehNama', 'Referensi belum tersedia']]);
  });

  it('supports generic camelCase and snake_case name pairs', () => {
    expect(displayValue({ bahanId: 'ingredient-1', bahanNama: 'Beras' }, 'bahanNama')).toBe('Beras');
    expect(displayValue({ supplier_id: 'supplier-1', supplier_name: undefined }, 'supplier_name')).toBe('Referensi belum tersedia');
  });

  it('uses decision actor names without exposing ids as fallback', () => {
    expect(visibleEntries({ closedBy: 'user-1', closedByNama: 'Sri Wahyuni' })).toEqual([['closedByNama', 'Sri Wahyuni']]);
    expect(displayValue({ verifiedBy: 'user-2', verifiedByNama: undefined }, 'verifiedByNama')).toBe('Referensi belum tersedia');
  });

  it('uses operational numbers and codes for relations on every detail screen', () => {
    const receipt = { poId: 'po-1', nomorPo: 'PO-2026-001', batchId: 'batch-1', batchCode: 'BRS-001' };
    expect(displayValue(receipt, 'poId')).toBe('PO-2026-001');
    expect(displayValue(receipt, 'batchId')).toBe('BRS-001');
    expect(visibleEntries(receipt)).toEqual([['nomorPo', 'PO-2026-001'], ['batchCode', 'BRS-001']]);
  });

  it('hides the technical id when an embedded relation has no readable description', () => {
    expect(visibleEntries({ id: 'qc-1', status: 'SELESAI' })).toEqual([['status', 'SELESAI']]);
  });

  it('treats a production batch value as a readable code instead of a database id', () => {
    const sample = { batchProduksiId: 'MASAK-260714-01', batch: 'MASAK-260714-01', jenisMakanan: 'Ayam kecap' };
    expect(visibleEntries(sample)).toEqual([['batch', 'MASAK-260714-01'], ['jenisMakanan', 'Ayam kecap']]);
  });

  it('does not mistake ordinary fields ending in lowercase id for technical ids', () => {
    expect(displayValue({ valid: true }, 'valid')).toBe(true);
    expect(visibleEntries({ valid: true })).toEqual([['valid', true]]);
  });
});
