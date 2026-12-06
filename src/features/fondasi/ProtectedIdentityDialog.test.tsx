import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RolePermissions } from '../../lib/contract';
import { useSession } from '../../lib/session';
import { ProtectedIdentityDialog } from './ProtectedIdentityDialog';

const { list, submit, reveal, decide } = vi.hoisted(() => ({ list: vi.fn(), submit: vi.fn(), reveal: vi.fn(), decide: vi.fn() }));
vi.mock('../../lib/api', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../lib/api')>();
  return { ...original, protectedIdentityApi: { list, submit, reveal, decide } };
});

const basePermissions = {
  master: [], resep: [], menu: [], pembelian: [], langsung: [], penerimaan: [], gudang: [], stokOpname: [], produksi: [], persiapanQc: [], sampel: [], distribusi: [], sisaPangan: [], keuangan: [], rab: [], dashboard: [], pembinaan: [], setting: [], pengguna: [], audit: [], pegawai: [], kategoriPengeluaran: [], kategoriPengeluaranKeputusan: [], aturanPembulatan: [], aturanPembulatanKeputusan: [], identitasTerlindungi: [], identitasReveal: [], dokumenIdentitas: [], identitasRetensi: [], identitasKunci: [],
} satisfies RolePermissions;

function setup(permissions: RolePermissions, deviceSession = false) {
  useSession.setState({ accessToken: 'token', user: { id: 'user-1', username: 'pk', name: 'PK Sintetis', role: 'PK', permissions, deviceSession } });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={client}><ProtectedIdentityDialog subject={{ id: '10000000-0000-4000-8000-000000000001', nama: 'Pegawai Sintetis' }} onClose={vi.fn()} /></QueryClientProvider>);
}

describe('ProtectedIdentityDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    list.mockResolvedValue([{ id: 'identity-1', subjectId: 'subject-1', identityType: 'NIK', masked: '************1245', hasValue: true, effectiveFrom: '2026-01-01', status: 'AKTIF', createdAt: '2026-01-01T00:00:00Z' }]);
    submit.mockResolvedValue({}); decide.mockResolvedValue({});
  });

  it('hanya menampilkan nilai masked pada pembacaan biasa', async () => {
    setup({ ...basePermissions, identitasTerlindungi: ['V'] });
    expect(await screen.findByText('************1245')).toBeInTheDocument();
    expect(screen.queryByText('3312345678901245')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /reveal/i })).not.toBeInTheDocument();
  });

  it('mengosongkan input write-only sebelum request selesai', async () => {
    let finish: (() => void) | undefined;
    submit.mockReturnValue(new Promise((resolve) => { finish = () => resolve({}); }));
    setup({ ...basePermissions, identitasTerlindungi: ['I'] });
    const secret = '3312345678901245';
    await userEvent.type(screen.getByLabelText('NIK baru'), secret);
    await userEvent.type(screen.getByLabelText('Berlaku mulai'), '2026-11-01');
    await userEvent.type(screen.getByLabelText('Alasan penggantian'), 'Dokumen sintetis');
    await userEvent.click(screen.getByRole('button', { name: 'Ajukan identitas' }));
    expect(screen.getByLabelText('NIK baru')).toHaveValue('');
    expect(submit).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ value: secret }));
    await act(async () => finish?.());
  });

  it('menyembunyikan hasil reveal saat tab kehilangan fokus', async () => {
    reveal.mockResolvedValue({ identityType: 'NIK', value: '3312345678901245', expiresIn: 60 });
    setup({ ...basePermissions, identitasReveal: ['V'] });
    await userEvent.type(screen.getByLabelText('Kata sandi aktif'), 'Password-Sintetis!');
    await userEvent.type(screen.getByLabelText('Alasan melihat nilai penuh'), 'Verifikasi dokumen sintetis');
    await userEvent.click(screen.getByRole('button', { name: 'Autentikasi dan lihat nilai' }));
    expect(await screen.findByText('3312345678901245')).toBeInTheDocument();
    fireEvent.blur(window);
    await waitFor(() => expect(screen.queryByText('3312345678901245')).not.toBeInTheDocument());
  });

  it('membersihkan hasil reveal saat logout atau user switch', async () => {
    reveal.mockResolvedValue({ identityType: 'NIK', value: '3312345678901245', expiresIn: 60 });
    setup({ ...basePermissions, identitasReveal: ['V'] });
    await userEvent.type(screen.getByLabelText('Kata sandi aktif'), 'Password-Sintetis!');
    await userEvent.type(screen.getByLabelText('Alasan melihat nilai penuh'), 'Verifikasi dokumen sintetis');
    await userEvent.click(screen.getByRole('button', { name: 'Autentikasi dan lihat nilai' }));
    expect(await screen.findByText('3312345678901245')).toBeInTheDocument();
    act(() => useSession.getState().clear());
    await waitFor(() => expect(screen.queryByText('3312345678901245')).not.toBeInTheDocument());

    act(() => useSession.getState().setSession('token-2', { id: 'user-2', username: 'ks', name: 'KS Sintetis', role: 'KS', permissions: { ...basePermissions, identitasReveal: ['V'] } }));
    expect(screen.getByLabelText('Kata sandi aktif')).toHaveValue('');
  });

  it('membuang respons reveal user lama yang tiba setelah user switch', async () => {
    let finish: ((value: { identityType: 'NIK'; value: string; expiresIn: number }) => void) | undefined;
    reveal.mockReturnValue(new Promise((resolve) => { finish = resolve; }));
    setup({ ...basePermissions, identitasReveal: ['V'] });
    await userEvent.type(screen.getByLabelText('Kata sandi aktif'), 'Password-Sintetis!');
    await userEvent.type(screen.getByLabelText('Alasan melihat nilai penuh'), 'Verifikasi dokumen sintetis');
    await userEvent.click(screen.getByRole('button', { name: 'Autentikasi dan lihat nilai' }));
    act(() => useSession.getState().setSession('token-2', { id: 'user-2', username: 'ks', name: 'KS Sintetis', role: 'KS', permissions: { ...basePermissions, identitasReveal: ['V'] } }));
    await act(async () => finish?.({ identityType: 'NIK', value: '3312345678901245', expiresIn: 60 }));
    expect(screen.queryByText('3312345678901245')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Kata sandi aktif')).toHaveValue('');
  });
});
