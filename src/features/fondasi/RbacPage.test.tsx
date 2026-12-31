import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { RolePermissions, RbacResource } from '../../lib/contract';
import { useSession } from '../../lib/session';
import { RbacPage } from './RbacPage';

const roles = ['AL', 'PG', 'PY', 'DEMO'].map((code) => ({ code, nama: code, aktif: true }));
function menu(label: string, key: string, requiredResources: RbacResource[], assigned = false, active = true) {
  return { label, key, routeKey: key, requiredResources, assigned, active, children: [], placement: 'MAIN' };
}
const config = {
  role: 'AL', revision: 3, permissions: { rab: ['I'], dashboard: ['V'] }, items: [
    menu('Dashboard', 'dashboard', ['dashboard'], true),
    { key: 'group.finance', label: 'Keuangan', children: [
      menu('RAB & realisasi', 'finance.rab', ['rab']),
      menu('Anggaran mingguan', 'finance.weekly-budget', ['rab']),
      menu('Pengaturan Keuangan', 'finance.foundation', ['komponenDanaFinance', 'sumberKasFinance', 'periodeFinance', 'saldoAwalFinance', 'jenisBuktiFinance']),
      menu('Menu nonaktif', 'finance.disabled', ['keuangan'], false, false),
    ] },
  ],
};
function setup(canEdit = true, role = 'PY') {
  useSession.getState().setSession('token', { id: 'owner', name: 'Pemilik', username: 'pemilik.py', role, permissions: { pengguna: canEdit ? ['V', 'U'] : ['V'] } as RolePermissions });
  const fetchMock = vi.spyOn(globalThis, 'fetch')
    .mockResolvedValueOnce(new Response(JSON.stringify(roles)))
    .mockResolvedValueOnce(new Response(JSON.stringify(config)));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(<QueryClientProvider client={client}><RbacPage /></QueryClientProvider>);
  return fetchMock;
}
const checkbox = (name: string | RegExp) => screen.getByRole('checkbox', { name });
const button = (name: string | RegExp) => screen.getByRole('button', { name });
async function finance() {
  fireEvent.click(await screen.findByRole('button', { name: /^Keuangan/ }, { timeout: 10_000 }));
}

describe('RbacPage', () => {
  afterEach(() => { cleanup(); vi.restoreAllMocks(); useSession.getState().clear(); });

  it('memisahkan akses pribadi dari daftar role dan mempertahankan pengelolaan akses', async () => {
    const fetchMock = setup(true, 'SUPERADM');
    const personal = { ...config, role: 'SUPERADM', permissions: { pengguna: ['V', 'U'] }, items: [menu('Akses', 'access.matrix', ['pengguna'], true)] };
    fetchMock.mockResolvedValueOnce(Response.json(personal));
    await screen.findByRole('checkbox', { name: 'Dashboard' });
    expect(screen.queryByRole('option', { name: 'SUPERADM' })).not.toBeInTheDocument();
    fireEvent.click(button('Akses saya'));
    expect(await screen.findByRole('checkbox', { name: 'Akses' })).toBeDisabled();
    expect(checkbox(/^Ubah Pengguna/)).toBeDisabled();
    expect(checkbox(/^Setujui Pengguna/)).toBeDisabled();
    expect(checkbox(/^Input Pengguna/)).toBeEnabled();
    expect(screen.queryByLabelText('Role yang diatur')).not.toBeInTheDocument();
  });

  it('mengatur peran sendiri dengan alasan dan memperbarui sesi setelah berhasil', async () => {
    const fetchMock = setup();
    const own = { ...config, role: 'PY', permissions: { pengguna: ['V', 'U'], dashboard: ['V', 'A'] }, items: [menu('Akses', 'access.matrix', ['pengguna'], true), ...config.items] };
    fetchMock.mockResolvedValueOnce(Response.json(own));
    await screen.findByRole('checkbox', { name: 'Dashboard' });
    fireEvent.click(button('Akses saya'));
    expect(await screen.findByRole('checkbox', { name: 'Akses' })).toBeDisabled();
    expect(screen.getByText(/semua pengguna dengan peran/)).toBeVisible();
    expect(checkbox(/^Lihat Pengguna/)).toBeDisabled();
    expect(checkbox(/^Ubah Pengguna/)).toBeDisabled();
    expect(checkbox(/^Setujui Pengguna/)).toBeDisabled();
    fireEvent.click(checkbox(/^Input Pengguna/));
    fireEvent.click(button(/^Dashboard/));
    expect(checkbox(/^Setujui .*untuk Dashboard/)).toBeChecked();
    const permissions = { ...own.permissions, pengguna: ['V', 'I', 'U'] };
    fetchMock.mockResolvedValueOnce(Response.json({ ...own, revision: 4, permissions }));
    fireEvent.change(screen.getByLabelText('Alasan perubahan'), { target: { value: 'Tugas pengelolaan' } });
    fireEvent.click(button('Simpan menu dan izin'));
    await waitFor(() => expect(useSession.getState().user?.permissions).toEqual(permissions));
    expect(String(fetchMock.mock.calls[3][0])).toContain('/navigasi/peran/PY');
    expect(new Headers(fetchMock.mock.calls[3][1]?.headers).get('If-Match')).toBe('3');
    expect(await screen.findByText('Akses saya berhasil diperbarui.')).toBeVisible();
  });

  it('menyatukan menu dan izin AL dalam satu permintaan dengan revisi dan alasan', async () => {
    const fetchMock = setup();
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ ...config, revision: 4, permissions: { ...config.permissions, rab: ['V', 'I', 'K'] } })));
    await finance();
    fireEvent.click(checkbox('RAB & realisasi'));
    expect(checkbox(/^Lihat RAB/)).toBeChecked();
    expect(checkbox(/^Input RAB/)).toBeChecked();
    expect(checkbox(/^Setujui RAB/)).not.toBeChecked();
    expect(checkbox('Anggaran mingguan')).not.toBeChecked();
    fireEvent.click(checkbox(/^Verifikasi RAB/));
    expect(button('Simpan menu dan izin')).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Alasan perubahan'), { target: { value: 'Tugas AL' } });
    fireEvent.click(button('Simpan menu dan izin'));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));
    expect(new Headers(fetchMock.mock.calls[2][1]?.headers).get('If-Match')).toBe('3');
    expect(JSON.parse(String(fetchMock.mock.calls[2][1]?.body))).toEqual({
      navigationKeys: ['dashboard', 'finance.rab'], reason: 'Tugas AL', permissionChanges: [{ resource: 'rab', permissions: ['V', 'I', 'K'] }],
    });
    expect(await screen.findByText(/berhasil diperbarui/)).toBeVisible();
  });

  it('meminta pilihan area dan hanya memberi Lihat pada area yang dipilih', async () => {
    setup(); await finance();
    fireEvent.click(checkbox('Pengaturan Keuangan'));
    expect(await screen.findByRole('dialog')).toBeVisible();
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: /Sumber kas/i }));
    expect(checkbox('Pengaturan Keuangan')).toBeChecked();
    expect(checkbox(/^Lihat Sumber kas/i)).toBeChecked();
    expect(checkbox(/^Lihat Komponen dana/i)).not.toBeChecked();
    expect(checkbox(/^Lihat Saldo awal/i)).not.toBeChecked();
    expect(checkbox(/^Input Sumber kas/i)).not.toBeChecked();
  });

  it('mengatur area langsung tanpa mengubah izin aksi lain dan menutup menu saat area terakhir dilepas', async () => {
    setup(); await finance();
    const source = checkbox(/^Aktifkan area Sumber kas/);
    const balance = checkbox(/^Aktifkan area Saldo awal/);
    fireEvent.click(source);
    expect(checkbox('Pengaturan Keuangan')).toBeChecked();
    expect(checkbox(/^Lihat Sumber kas/)).toBeChecked();
    expect(checkbox(/^Lihat Saldo awal/)).not.toBeChecked();
    expect(checkbox(/^Input Sumber kas/)).not.toBeChecked();
    fireEvent.click(checkbox(/^Input Sumber kas/));
    fireEvent.click(balance);
    fireEvent.click(source);
    expect(checkbox(/^Lihat Sumber kas/)).not.toBeChecked();
    expect(checkbox(/^Input Sumber kas/)).toBeChecked();
    expect(checkbox('Pengaturan Keuangan')).toBeChecked();
    expect(checkbox(/^Lihat Saldo awal/)).toBeChecked();
    fireEvent.click(balance);
    expect(checkbox('Pengaturan Keuangan')).not.toBeChecked();
    expect(checkbox(/^Lihat Saldo awal/)).not.toBeChecked();
  });

  it('menjaga izin bersama sampai dicabut secara eksplisit', async () => {
    setup(); await finance();
    fireEvent.click(checkbox('RAB & realisasi'));
    fireEvent.click(checkbox('Anggaran mingguan'));
    fireEvent.click(checkbox('RAB & realisasi'));
    expect(checkbox(/^Lihat RAB/)).toBeDisabled();
    fireEvent.click(checkbox('Anggaran mingguan'));
    expect(checkbox(/^Lihat RAB/)).toBeChecked();
    expect(checkbox(/^Lihat RAB/)).toBeEnabled();
    fireEvent.click(checkbox(/^Lihat RAB/));
    expect(checkbox(/^Lihat RAB/)).not.toBeChecked();
  });

  it('mempertahankan draf ketika mencari atau membatalkan perpindahan role dan menyembunyikan DEMO dan role sendiri', async () => {
    setup(); await finance();
    fireEvent.click(checkbox('RAB & realisasi'));
    fireEvent.change(screen.getByLabelText('Cari menu atau izin'), { target: { value: 'dashboard' } });
    expect(checkbox('Dashboard')).toBeChecked();
    fireEvent.change(screen.getByLabelText('Cari menu atau izin'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('combobox', { name: /Role yang diatur/ }));
    expect(screen.queryByRole('option', { name: /DEMO|Pemilik/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('option', { name: 'Ahli Gizi' }));
    expect(await screen.findByRole('alertdialog')).toBeVisible();
    fireEvent.click(button('Tetap di sini'));
    expect(checkbox('RAB & realisasi')).toBeChecked();
  });

  it('tidak mengaktifkan menu nonaktif dan tidak memilih area ambigu secara massal', async () => {
    setup(); await finance();
    expect(checkbox('Menu nonaktif')).toBeDisabled();
    fireEvent.click(button('Pilih semua menu yang tersedia'));
    expect(checkbox('RAB & realisasi')).toBeChecked();
    expect(checkbox('Anggaran mingguan')).toBeChecked();
    expect(checkbox('Pengaturan Keuangan')).not.toBeChecked();
    expect(checkbox('Menu nonaktif')).not.toBeChecked();
  });

  it('menampilkan izin tambahan dan menonaktifkan perubahan untuk pembaca', async () => {
    setup(false); await finance();
    expect(screen.queryByRole('button', { name: 'Akses saya' })).not.toBeInTheDocument();
    expect(checkbox(/^Aktifkan area Sumber kas/)).toBeDisabled();
    expect(checkbox('RAB & realisasi')).toBeDisabled();
    expect(checkbox(/^Input RAB/)).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Simpan menu dan izin' })).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Cari menu atau izin'), { target: { value: 'pembulatan' } });
    expect(screen.getByText('Aturan pembulatan keuangan')).toBeVisible();
  });

  it('membuat role tanpa menentukan izin awal dari klien', async () => {
    const fetchMock = setup();
    await finance();
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ code: 'OP', nama: 'Operator', aktif: true })));
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(roles)));
    fireEvent.change(screen.getByLabelText('Kode peran'), { target: { value: 'op' } });
    fireEvent.change(screen.getByLabelText('Nama peran'), { target: { value: 'Operator' } });
    fireEvent.click(button('Buat peran'));
    await waitFor(() => expect(fetchMock.mock.calls.length).toBeGreaterThanOrEqual(3));
    expect(JSON.parse(String(fetchMock.mock.calls[2][1]?.body))).toEqual({ code: 'OP', nama: 'Operator' });
  });
});
