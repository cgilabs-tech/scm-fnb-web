import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { StatusChip, statusTone } from './StatusChip';

describe('StatusChip', () => {
  it('memetakan NONAKTIF sebagai riwayat netral, bukan sukses atau gagal', () => {
    expect(statusTone('NONAKTIF')).toBe('neutral');
    render(<StatusChip value="NONAKTIF" />);
    expect(screen.getByText('Nonaktif')).toHaveClass('neutral');
  });

  it('mempertahankan status sinkronisasi eksplisit', () => {
    expect(statusTone('TERTUNDA')).toBe('warn');
    expect(statusTone('DIKIRIM')).toBe('info');
    expect(statusTone('DITERIMA')).toBe('ok');
    expect(statusTone('DITOLAK')).toBe('bad');
    expect(statusTone('KONFLIK')).toBe('bad');
  });

  it('menormalisasi vocabulary tone semantic dan legacy', () => {
    const view = render(<StatusChip value="Perlu perhatian" tone="warning" />);
    expect(screen.getByText('Perlu perhatian')).toHaveClass('warn');
    view.rerender(<StatusChip value="Diblokir" tone="blocked" />);
    expect(screen.getByText('Diblokir')).toHaveClass('bad');
  });
});
