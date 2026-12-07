import { describe, expect, it } from 'vitest';
import { formatCell } from './table-utils';

describe('format kategori bahan', () => {
  it('menampilkan label operasional untuk dua kategori bahan', () => {
    expect(formatCell('MENTAH', 'ingredientCategory')).toBe('Bahan Mentah');
    expect(formatCell('SIAP_SAJI', 'ingredientCategory')).toBe('Siap Saji');
    expect(formatCell('BAHAN', 'ingredientGroup')).toBe('Bahan Pokok');
    expect(formatCell('BUMBU', 'ingredientGroup')).toBe('Bumbu');
  });

  it('menampilkan komposisi penerima dan alamat kosong dengan label yang jelas', () => {
    expect(formatCell([{ profilPenerimaNama: 'Balita', profilPorsiNama: 'Porsi kecil', jumlahTerdaftar: 20 }], 'portionAllocations')).toBe('Balita · Porsi kecil: 20');
    expect(formatCell('', undefined, 'alamatPengiriman')).toBe('Belum dilengkapi');
  });
});
