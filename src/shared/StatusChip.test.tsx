import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { StatusChip, statusTone } from './StatusChip';

describe('StatusChip', () => {
  it('tidak memetakan NONAKTIF sebagai status sukses', () => {
    expect(statusTone('NONAKTIF')).toBe('bad');
    render(<StatusChip value="NONAKTIF" />);
    expect(screen.getByText('Nonaktif')).toHaveClass('bad');
  });

  it('mempertahankan status sinkronisasi eksplisit', () => {
    expect(statusTone('TERTUNDA')).toBe('warn');
    expect(statusTone('DIKIRIM')).toBe('info');
    expect(statusTone('DITERIMA')).toBe('ok');
    expect(statusTone('DITOLAK')).toBe('bad');
    expect(statusTone('KONFLIK')).toBe('bad');
  });
});
