import { describe, expect, it } from 'vitest';
import { enumLabel, humanize } from './format';

describe('label presentasi', () => {
  it('menjelaskan status teknis dengan bahasa operasional', () => {
    expect(enumLabel('MENUNGGU_REVIEW')).toBe('Menunggu pemeriksaan');
    expect(enumLabel('PERLU_MAPPING_HET')).toBe('Perlu dipetakan ke HET');
    expect(enumLabel('KONFLIK')).toBe('Perlu disesuaikan');
    expect(enumLabel('TERTUNDA')).toBe('Menunggu dikirim');
    expect(enumLabel('MELEBIHI_PAGU')).toBe('Melebihi batas anggaran');
    expect(enumLabel('DALAM_PAGU')).toBe('Dalam batas anggaran');
  });

  it('mempertahankan fallback yang terbaca untuk enum baru', () => {
    expect(enumLabel('STATUS_BARU')).toBe('Status baru');
    expect(humanize(true)).toBe('Ya');
    expect(humanize({ status: 'AKTIF' })).toBe('Lihat detail');
  });
});
