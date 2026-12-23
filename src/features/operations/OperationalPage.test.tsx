import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RolePermissions } from '../../lib/contract';
import { useSession } from '../../lib/session';
import { OperationalPage } from './OperationalPage';
import { screens, type ScreenConfig } from './registry';

const { activeForIngredient, bddSave, detail, list, syncHet } = vi.hoisted(() => ({ activeForIngredient: vi.fn(), bddSave: vi.fn(), detail: vi.fn(), list: vi.fn(), syncHet: vi.fn() }));

vi.mock('../../lib/api', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../lib/api')>();
  return { ...original, resourceApi: { ...original.resourceApi, detail, list }, hetApi: { sync: syncHet }, bddOperationalApi: { activeForIngredient, save: bddSave } };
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
    detail.mockReset();
    detail.mockResolvedValue({ id: 'recipient-1', kelompok: 'SMP', status: 'AKTIF', version: 1 });
    syncHet.mockReset();
    syncHet.mockResolvedValue({ runId: 'run-1', status: 'BERHASIL', sudahDiproses: false, periodeSumber: '15 OKTOBER 2026', berlakuDari: '2026-10-15', jumlahDitemukan: 80, jumlahDipublikasikan: 80, jumlahTidakBerubah: 0 });
    activeForIngredient.mockReset();
    activeForIngredient.mockResolvedValue(null);
    bddSave.mockReset();
    useSession.setState({ accessToken: 'token', user: { id: 'pg', name: 'PG', username: 'pg', role: 'PG', permissions } });
  });

  it('menggunakan label tambah yang membedakan kelompok baru dari perubahan versi penerima', () => {
    const screen = screens.find((candidate) => candidate.key === 'penerima')!;
    expect(screen.createLabel).toBe('Tambah kelompok penerima');
    expect(screen.updateLabel).toBe('Perbarui data penerima');
  });
  it('menghilangkan Siklus Menu dan menjadikan jadwal lampau baca-saja', async () => {
    expect(screens.some((candidate) => candidate.key === 'siklus-menu')).toBe(false);
    const schedule = screens.find((candidate) => candidate.key === 'jadwal-menu')!;
    const elevated: RolePermissions = { ...permissions, menu: ['V', 'I', 'A'] };
    useSession.setState({ accessToken: 'token', user: { id: 'pg', name: 'PG', username: 'pg', role: 'PG', permissions: elevated } });
    list.mockResolvedValue({ items: [{ id: 'schedule-1', nama: 'Jadwal lama', status: 'DISETUJUI', recordStatus: 'DISETUJUI', statusPeriode: 'RIWAYAT', tanggalMulai: '2026-01-01', tanggalSelesai: '2026-01-31', version: 2 }], total: 1, limit: 10, offset: 0 });
    renderPage(schedule);
    await userEvent.selectOptions(screen.getByLabelText('Filter periode jadwal'), 'RIWAYAT');
    await waitFor(() => {
      const [, params] = list.mock.calls.at(-1) as [string, URLSearchParams];
      expect(params.get('periode')).toBe('RIWAYAT');
    });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Buka aksi untuk Jadwal lama' }));
    expect(screen.getByRole('menuitem', { name: 'Lihat detail' })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Perbarui jadwal' })).not.toBeInTheDocument();
    expect(screen.getByText('Periode telah selesai. Jadwal tersimpan sebagai riwayat baca-saja.')).toBeInTheDocument();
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

    expect(await screen.findByText(/Halaman ini hanya menampilkan riwayat/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Transaksi/ })).not.toBeInTheDocument();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Buka aksi untuk BKT-LEGACY-1' }, { timeout: 5000 }));
    expect(screen.getByRole('menuitem', { name: 'Lihat detail' })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Verifikasi' })).not.toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Koreksi' })).not.toBeInTheDocument();
  });
  it('tidak meminta ID kegiatan produksi saat relasi authoritative belum tersedia', async () => {
    const mutationScreen = screens.find((candidate) => candidate.key === 'mutasi')!;
    const elevated: RolePermissions = { ...permissions, gudang: ['V', 'I'] };
    useSession.setState({ accessToken: 'token', user: { id: 'gd', name: 'Gudang', username: 'gd', role: 'GD', permissions: elevated } });
    list.mockResolvedValueOnce({ items: [{ id: 'mutation-1', waktu: '2026-11-10T01:00:00Z', bahanNama: 'Beras', batch: 'BATCH-001', jenis: 'KELUAR_PRODUKSI', jumlah: '1.000', sumberTransaksi: 'Kegiatan produksi' }], total: 1, limit: 10, offset: 0 });

    renderPage(mutationScreen);

    expect(await screen.findByText(/Pencatatan pemakaian produksi secara manual belum tersedia/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Keluar produksi/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/ID kegiatan produksi/i)).not.toBeInTheDocument();
  });
  it('menampilkan label perbarui yang ramah pengguna untuk data penerima', async () => {
    const recipientScreen = screens.find((candidate) => candidate.key === 'penerima')!;
    list.mockResolvedValueOnce({ items: [{ id: 'recipient-1', kelompok: 'SMP', status: 'AKTIF', version: 1 }], total: 1, limit: 10, offset: 0 });
    const user = userEvent.setup();
    renderPage(recipientScreen);
    await user.click(await screen.findByRole('button', { name: 'Buka aksi untuk SMP' }, { timeout: 5000 }));
    expect(screen.getByRole('menuitem', { name: 'Perbarui data penerima' })).toBeInTheDocument();
  });
  it('menampilkan setting sebagai baris tetap dan hanya menyediakan aksi atur nilai', async () => {
    const settingScreen = screens.find((candidate) => candidate.key === 'setting')!;
    const elevated: RolePermissions = { ...permissions, setting: ['V', 'U'] };
    useSession.setState({ accessToken: 'token', user: { id: 'ks', name: 'KS', username: 'ks', role: 'KS', permissions: elevated } });
    list.mockResolvedValueOnce({ items: [{ id: 'setting-service-days', key: 'serviceDays', nama: 'Hari layanan', kegunaan: 'Menentukan hari layanan dapur.', value: undefined, version: 0, status: 'BELUM_DITETAPKAN' }], total: 1, limit: 10, offset: 0 });
    const user = userEvent.setup();
    renderPage(settingScreen);

    expect(await screen.findByText('Menentukan hari layanan dapur.')).toBeInTheDocument();
    expect(screen.getByText('Belum ditetapkan')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Perubahan setting/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Buka aksi untuk Hari layanan' }));
    expect(screen.getByRole('menuitem', { name: 'Atur nilai' })).toBeInTheDocument();
  });
  it('menempatkan stok minimum per bahan pada pengelolaan Gudang', async () => {
    const stockScreen = screens.find((candidate) => candidate.key === 'stock-minimum')!;
    const elevated: RolePermissions = { ...permissions, setting: ['V', 'U'] };
    useSession.setState({ accessToken: 'token', user: { id: 'ks', name: 'KS', username: 'ks', role: 'KS', permissions: elevated } });
    list.mockResolvedValueOnce({ items: [{ id: 'stock-minimum-bahan-1', key: 'stockMinimum:00000000-0000-4000-8000-000000000001', kodeInternal: 'BHN-001', bahanNama: 'Beras', value: undefined, version: 0, status: 'BELUM_DITETAPKAN' }], total: 1, limit: 10, offset: 0 });
    const user = userEvent.setup();
    renderPage(stockScreen);

    expect(stockScreen.group).toBe('Gudang');
    expect(await screen.findByText('Beras')).toBeInTheDocument();
    expect(screen.getByText('Belum ditetapkan')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Buka aksi untuk Beras' }));
    expect(screen.getByRole('menuitem', { name: 'Atur stok minimum' })).toBeInTheDocument();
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
    expect(screen.getByLabelText('Filter aktif')).toHaveTextContent('Status: Menunggu Penggantian');
    expect(screen.getByLabelText('Filter aktif')).toHaveTextContent('Lewat tenggat: Ya');
  });
  it('menyediakan master pagu efektif per profil porsi', () => {
    const budgetCap = screens.find((candidate) => candidate.key === 'pagu-porsi')!;
    expect(budgetCap.path).toBe('/master/pagu-porsi');
    expect(budgetCap.endpoint).toBe('/master/pagu-porsi');
    expect(budgetCap.recordMutation).toBe('VERSION');
    expect(budgetCap.fields).toEqual(expect.arrayContaining([
      expect.objectContaining({ key: 'profilPorsiId', lockOnEdit: true }),
      expect.objectContaining({ key: 'paguRupiah', type: 'money', required: true }),
      expect.objectContaining({ key: 'berlakuDari', type: 'date', required: true }),
    ]));
  });
  it('mengelola kandungan gizi dan BDD operasional dari baris Bahan Pokok', async () => {
    const ingredientScreen = screens.find((candidate) => candidate.key === 'bahan')!;
    list.mockResolvedValueOnce({ items: [{ id: 'ingredient-1', kodeInternal: 'BHN-001', nama: 'Beras', bddPersen: '80', kelengkapanGizi: 'LENGKAP', sumberGizi: 'TKPI', version: 2 }], total: 1, limit: 10, offset: 0 });
    const user = userEvent.setup();
    renderPage(ingredientScreen);

    await user.click(await screen.findByRole('button', { name: 'Buka aksi untuk Beras' }));

    expect(screen.getByRole('menuitem', { name: 'Ubah bahan dan kandungan gizi' })).toBeInTheDocument();
    await user.click(screen.getByRole('menuitem', { name: 'Atur BDD operasional' }));
    expect(await screen.findByRole('heading', { name: 'Ubah BDD Beras' })).toBeVisible();
    expect(screen.getByLabelText('BDD operasional baru (%)')).toHaveValue('80');
    expect(activeForIngredient).toHaveBeenCalledWith('ingredient-1', expect.any(AbortSignal));
  });

  it('membuka detail record dari parameter URL dashboard', async () => {
    renderPage(config, '/recipient?detail=recipient-1');

    expect(await screen.findByRole('dialog', { name: 'Penerima' })).toBeVisible();
    expect(detail).toHaveBeenCalledWith('/master/penerima', 'recipient-1', expect.any(AbortSignal));
  });

  it('menutup menu aksi dengan Escape', async () => {
    renderPage(config);
    const user = userEvent.setup();
    const trigger = await screen.findByRole('button', { name: 'Buka aksi untuk SMP' }, { timeout: 5000 });
    await user.click(trigger);
    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('menuitem', { name: 'Lihat detail' })).toHaveFocus();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument());
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it('menyinkronkan HET dari tombol halaman dan memuat ulang daftar', async () => {
    const hetScreen = screens.find((candidate) => candidate.key === 'het')!;
    list.mockResolvedValue({ items: [], total: 0, limit: 10, offset: 0 });
    renderPage(hetScreen);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Sinkronkan HET' }));
    await waitFor(() => expect(syncHet).toHaveBeenCalledTimes(1));
    expect(syncHet).toHaveBeenCalledWith(expect.stringMatching(/^[0-9a-f-]{36}$/i));
    expect(await screen.findByText('Sinkronisasi HET selesai: 80 dari 80 data dipublikasikan.')).toBeInTheDocument();
  });
});
