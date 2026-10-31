import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import { useSession } from '../../lib/session';
import { LoginPage } from './LoginPage';

describe('LoginPage', () => {
  afterEach(() => useSession.getState().clear());

  it('hanya menampilkan login dengan kata sandi', () => {
    render(<MemoryRouter><LoginPage /></MemoryRouter>);

    expect(screen.getByLabelText('Nama pengguna')).toBeVisible();
    expect(screen.getByLabelText('Kata sandi')).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Operasi dimulai dari catatan yang tepat.' })).toBeVisible();
    expect(screen.queryByText(/bergizi/i)).not.toBeInTheDocument();
    expect(screen.queryByText('PIN perangkat')).not.toBeInTheDocument();
    expect(screen.queryByText('Pilih pengguna shift')).not.toBeInTheDocument();
  });
});
