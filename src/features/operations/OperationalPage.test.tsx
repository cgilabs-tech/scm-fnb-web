import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RolePermissions } from '../../lib/contract';
import { useSession } from '../../lib/session';
import { OperationalPage } from './OperationalPage';
import { screens, type ScreenConfig } from './registry';

const { list, syncHet } = vi.hoisted(() => ({ list: vi.fn(), syncHet: vi.fn() }));

vi.mock('../../lib/api', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../lib/api')>();
  return { ...original, resourceApi: { ...original.resourceApi, list }, hetApi: { sync: syncHet } };
});

const permissions = {
  master: ['V', 'I'], resep: [], menu: [], pembelian: [], langsung: [], penerimaan: [], gudang: [], stokOpname: [], produksi: [],
  persiapanQc: [], sampel: [], distribusi: [], sisaPangan: [], keuangan: [], rab: [], dashboard: ['V'],
  pembinaan: [], setting: [], pengguna: [], audit: [], pegawai: [], kategoriPengeluaran: [], kategoriPengeluaranKeputusan: [], aturanPembulatan: [], aturanPembulatanKeputusan: [], identitasTerlindungi: [], identitasReveal: [], dokumenIdentitas: [], identitasRetensi: [], identitasKunci: [],
} satisfies RolePermissions;

const config: ScreenConfig = {
  key: 'recipient-actions', group: 'Master data', title: 'Penerima', description: 'Test menu aksi', path: '/recipient', endpoint: '/master/penerima', permission: 'master',
  columns: [{ key: 'kelompok', label: 'Kelompok' }, { key: 'status', label: 'Status' }],
  fields: [{ key: 'kelompok', label: 'Kelompok' }], recordMutation: 'VERSION',
  actions: [{ key: 'nonaktifkan', label: 'Nonaktifkan', permission: 'input', recordStatuses: ['AKTIF'], tone: 'danger' }],
};

function renderPage(page: ScreenConfig, entry = page.path) {
  return render(<MemoryRouter initialEntries={[entry]}><QueryClientProvider client={new QueryClient()}><OperationalPage screen={page} /></QueryClientProvider></MemoryRouter>);
}

describe('OperationalPage row actions', () => {
  beforeEach(() => {
    list.mockReset();
    list.mockResolvedValue({ items: [{ id: 'recipient-1', kelompok: 'SMP', status: 'AKTIF', version: 1 }], total: 1, limit: 10, offset: 0 });
    syncHet.mockReset();
    syncHet.mockResolvedValue({ runId: 'run-1', status: 'BERHASIL', sudahDiproses: false, periodeSumber: '15 OKTOBER 2026', berlakuDari: '2026-10-15', jumlahDitemukan: 80, jumlahDipublikasikan: 80, jumlahTidakBerubah: 0 });
    useSession.setState({ accessToken: 'token', user: { id: 'pg', name: 'PG', username: 'pg', role: 'PG', permissions } });
  });

  it('menggunakan label tambah yang membedakan kelompok baru dari perubahan versi penerima', () => {
    const screen = screens.find((candidate) => candidate.key === 'penerima')!;
    expect(screen.createLabel).toBe('Tambah kelompok penerima');
    expect(screen.updateLabel).toBe('Perbarui data penerima');
  });
  it('memetakan verifikasi PG dan penutupan KS ke capability serta status yang benar', () => {
    const waste = screens.find((candidate) => candidate.key === 'sisa-pangan')!;
    const findings = screens.find((candidate) => candidate.key === 'pembinaan')!;
    expect(waste.actions).toEqual(expect.arrayContaining([expect.objectContaining({ key: 'verifikasi', permission: 'verify', recordStatuses: ['TERCATAT'] })]));
    expect(findings.actions).toEqual(expect.arrayContaining([
      expect.objectContaining({ key: 'verifikasi', permission: 'verify', recordStatuses: ['TERBUKA'] }),
      expect.objectContaining({ key: 'tutup', permission: 'approve', recordStatuses: ['DIVERIFIKASI'] }),
    ]));
  });
  it('menampilkan finance legacy sebagai read-only meski role memiliki capability mutasi', async () => {
    const transactionScreen = screens.find((candidate) => candidate.key === 'transaksi')!;
    const elevated: RolePermissions = { ...permissions, keuangan: ['V', 'I', 'K'] };
    useSession.setState({ accessToken: 'token', user: { id: 'pk', name: 'PK', username: 'pk', role: 'PK', permissions: elevated } });
    list.mockResolvedValueOnce({ items: [{ id: 'transaction-1', nomor: 'BKT-LEGACY-1', nomorBukti: 'BKT-LEGACY-1', status: 'TERCATAT' }], total: 1, limit: 10, offset: 0 });
    renderPage(transactionScreen);

    expect(await screen.findByText(/Mode baca-saja: transaksi baru/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Transaksi/ })).not.toBeInTheDocument();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Buka aksi untuk BKT-LEGACY-1' }, { timeout: 5000 }));
    expect(screen.getByRole('menuitem', { name: 'Lihat detail' })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Verifikasi' })).not.toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Koreksi' })).not.toBeInTheDocument();
  });
  it('menampilkan label perbarui yang ramah pengguna untuk data penerima', async () => {
    const recipientScreen = screens.find((candidate) => candidate.key === 'penerima')!;
    list.mockResolvedValueOnce({ items: [{ id: 'recipient-1', kelompok: 'SMP', status: 'AKTIF', version: 1 }], total: 1, limit: 10, offset: 0 });
    const user = userEvent.setup();
    renderPage(recipientScreen);
    await user.click(await screen.findByRole('button', { name: 'Buka aksi untuk SMP' }, { timeout: 5000 }));
    expect(screen.getByRole('menuitem', { name: 'Perbarui data penerima' })).toBeInTheDocument();
  });
  it('membuka daftar aksi langsung dari ikon tiga titik tanpa selection bar', async () => {
    renderPage(config, '/recipient?status=AKTIF');
    const user = userEvent.setup();
    const trigger = await screen.findByRole('button', { name: 'Buka aksi untuk SMP' }, { timeout: 5000 });
    await user.click(trigger);
    expect(screen.getByRole('menu', { name: 'Aksi untuk SMP' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Lihat detail' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Versi baru' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Nonaktifkan' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Aksi data terpilih')).not.toBeInTheDocument();
  });

  it('meneruskan filter dari URL ke endpoint daftar', async () => {
    const claimScreen = screens.find((candidate) => candidate.key === 'klaim')!;
    renderPage(claimScreen, '/gudang/klaim?status=MENUNGGU_PENGGANTIAN&overdue=true&tidakDikenal=abaikan');
    await waitFor(() => {
      const [, params] = list.mock.calls.at(-1) as [string, URLSearchParams];
      expect(params.get('limit')).toBe('10');
      expect(params.get('offset')).toBe('0');
      expect(params.get('status')).toBe('MENUNGGU_PENGGANTIAN');
      expect(params.get('overdue')).toBe('true');
      expect(params.has('tidakDikenal')).toBe(false);
    });
  });

  it('menutup menu aksi dengan Escape', async () => {
    renderPage(config);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Buka aksi untuk SMP' }, { timeout: 5000 }));
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
  });

  it('menyinkronkan HET dari tombol halaman dan memuat ulang daftar', async () => {
    const hetScreen = screens.find((candidate) => candidate.key === 'het')!;
    list.mockResolvedValue({ items: [], total: 0, limit: 10, offset: 0 });
    renderPage(hetScreen);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Sync HET' }));
    await waitFor(() => expect(syncHet).toHaveBeenCalledTimes(1));
    expect(syncHet).toHaveBeenCalledWith(expect.stringMatching(/^[0-9a-f-]{36}$/i));
    expect(await screen.findByText('Sinkronisasi HET selesai: 80 dari 80 data dipublikasikan.')).toBeInTheDocument();
  });
});
