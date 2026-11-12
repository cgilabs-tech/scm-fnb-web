import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useSession } from '../../lib/session';
import { LoginPage } from './LoginPage';

describe('LoginPage', () => {
  afterEach(() => { useSession.getState().clear(); vi.restoreAllMocks(); });

  it('hanya menampilkan login dengan kata sandi', () => {
    render(<MemoryRouter><LoginPage /></MemoryRouter>);

    expect(screen.getByLabelText('Nama pengguna')).toBeVisible();
    expect(screen.getByLabelText('Kata sandi')).toBeVisible();
    expect(screen.getByLabelText('Nama pengguna')).toHaveAttribute('placeholder', 'Masukkan nama pengguna');
    expect(screen.getByLabelText('Kata sandi')).toHaveAttribute('placeholder', 'Masukkan kata sandi');
    expect(screen.getByRole('heading', { name: 'Operasi dimulai dari catatan yang tepat.' })).toBeVisible();
    expect(screen.queryByText(/bergizi/i)).not.toBeInTheDocument();
    expect(screen.queryByText('PIN perangkat')).not.toBeInTheDocument();
    expect(screen.queryByText('Pilih pengguna shift')).not.toBeInTheDocument();
  });

  it('dapat menampilkan dan menyembunyikan kata sandi', () => {
    render(<MemoryRouter><LoginPage /></MemoryRouter>);
    const password = screen.getByLabelText('Kata sandi');
    expect(password).toHaveAttribute('type', 'password');

    fireEvent.click(screen.getByRole('button', { name: 'Tampilkan kata sandi' }));
    expect(password).toHaveAttribute('type', 'text');
    expect(screen.getByRole('button', { name: 'Sembunyikan kata sandi' })).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(screen.getByRole('button', { name: 'Sembunyikan kata sandi' }));
    expect(password).toHaveAttribute('type', 'password');
  });

  it('mengirim pilihan ingat saya saat login tanpa menyimpan password di browser storage', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ accessToken: 'token', user: { id: 'user-1', username: 'rina.pg', nama: 'Rina', role: 'PG', permissions: {} } }), { status: 201, headers: { 'Content-Type': 'application/json' } }));
    const localStorageSpy = vi.spyOn(Storage.prototype, 'setItem');
    render(<MemoryRouter><LoginPage /></MemoryRouter>);

    fireEvent.change(screen.getByLabelText('Nama pengguna'), { target: { value: 'rina.pg' } });
    fireEvent.change(screen.getByLabelText('Kata sandi'), { target: { value: 'Demo-Scm-2026!' } });
    fireEvent.click(screen.getByLabelText('Ingat saya'));
    fireEvent.click(screen.getByRole('button', { name: 'Masuk dengan aman' }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({ username: 'rina.pg', password: 'Demo-Scm-2026!', rememberMe: true });
    expect(localStorageSpy).not.toHaveBeenCalled();
  });
});
