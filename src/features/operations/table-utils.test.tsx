import { describe, expect, it } from 'vitest';
import { formatCell } from './table-utils';

describe('format kategori bahan', () => {
  it('menampilkan label operasional untuk dua kategori bahan', () => {
    expect(formatCell('MENTAH', 'ingredientCategory')).toBe('Bahan Mentah');
    expect(formatCell('SIAP_SAJI', 'ingredientCategory')).toBe('Siap Saji');
    expect(formatCell('BAHAN', 'ingredientGroup')).toBe('Bahan Pokok');
    expect(formatCell('BUMBU', 'ingredientGroup')).toBe('Bumbu');
  });
});
