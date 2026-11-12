import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { RolePermissions } from '../../lib/contract';
import { useSession } from '../../lib/session';
import { UsersPage } from './UsersPage';

const permissions = { pengguna: ['V', 'U'] } as RolePermissions;

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={client}><UsersPage /></QueryClientProvider>);
}

describe('UsersPage', () => {
  afterEach(() => { vi.restoreAllMocks(); useSession.getState().clear(); });

  it('menampilkan daftar pengguna dan mengirim role dinamis saat menambah akun', async () => {
    useSession.getState().setSession('token', { id: 'owner', name: 'Pemilik', username: 'owner', role: 'PY', permissions });
    const fetchMock = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(JSON.stringify({ items: [{ id: 'u1', username: 'operator', nama: 'Operator Lama', name: 'Operator Lama', role: 'OP', peran: 'OP', status: 'AKTIF', aktif: true, wajibGantiPin: false, dibuatPada: '2026-10-25T00:00:00.000Z' }], total: 1, limit: 10, offset: 0 }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify([{ code: 'OP', nama: 'Operator Dapur', aktif: true }]), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ items: [{ id: 'e1', nama: 'Pegawai Sintetis', posisi: 'Operator' }], total: 1, limit: 50, offset: 0 }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: 'u2', username: 'baru', nama: 'Pengguna Baru', role: 'OP', status: 'AKTIF', aktif: true }), { status: 201 }));
    renderPage();
    expect(await screen.findByText('Operator Lama')).toBeVisible();
    expect(screen.getByText('Operator Dapur')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: /Tambah pengguna/ }));
    fireEvent.change(screen.getByLabelText('Nama lengkap'), { target: { value: 'Pengguna Baru' } });
    fireEvent.change(screen.getByLabelText('Nama pengguna'), { target: { value: 'baru' } });
    fireEvent.change(screen.getByLabelText('Role'), { target: { value: 'OP' } });
    fireEvent.change(screen.getByLabelText('Kata sandi awal'), { target: { value: 'Password-Baru-1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Simpan pengguna' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(4));
    expect(JSON.parse(String(fetchMock.mock.calls[3][1]?.body))).toEqual({ nama: 'Pengguna Baru', username: 'baru', role: 'OP', password: 'Password-Baru-1' });
  });

  it('menampilkan kegagalan daftar dengan tombol coba lagi', async () => {
    useSession.getState().setSession('token', { id: 'owner', name: 'Pemilik', username: 'owner', role: 'PY', permissions });
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(JSON.stringify({ statusCode: 503, code: 'GALAT_INTERNAL', message: 'Layanan belum tersedia' }), { status: 503 }))
      .mockResolvedValueOnce(new Response(JSON.stringify([{ code: 'PY', nama: 'Pemilik Yayasan', aktif: true }]), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ items: [], total: 0, limit: 50, offset: 0 }), { status: 200 }));
    renderPage();
    expect(await screen.findByText('Data belum dapat ditampilkan')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Coba lagi' })).toBeVisible();
  });
});
