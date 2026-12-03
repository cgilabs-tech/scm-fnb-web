import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { resourceApi } from '../../lib/api';
import { RecordDetail } from './RecordDetail';
import { screens } from './registry';

afterEach(() => vi.restoreAllMocks());

it('renders normalized invoice detail tabs in stable order with server totals', async () => {
  const invoice = {
    id: '00000000-0000-4000-8000-000000000001', nomor: 'INV-001', status: 'TERCATAT', tanggal: '2026-07-22',
    nominalRupiah: 2000, totalKreditRupiah: 500, kewajibanBersihRupiah: 1500,
    po: { id: 'po-1', nomor: 'PO-001' }, creditNotes: [{ id: 'cn-1', nomor: 'CN-001', nominalRupiah: 500, status: 'DISETUJUI' }],
    payments: [{ id: 'pay-1', nomorReferensi: 'PAY-001', tanggal: '2026-07-23', nominalRupiah: 750, status: 'TERCATAT' }],
    adjustments: [{ id: 'a-1', jenis: 'NOTA_KREDIT', nominalRupiah: -500 }], audit: [],
  };
  vi.spyOn(resourceApi, 'detail').mockResolvedValue(invoice);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const config = screens.find((item) => item.key === 'invoice')!;
  render(<QueryClientProvider client={client}><RecordDetail screen={config} record={invoice} onClose={() => undefined} /></QueryClientProvider>);
  expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(['Ringkasan', 'Keterkaitan', 'Pembayaran', 'Dampak komersial', 'Riwayat']);
  expect(screen.getByText((text) => text.replace(/\s/g, ' ') === 'Rp 1.500')).toBeInTheDocument();
  const user = userEvent.setup();
  await user.click(screen.getByRole('tab', { name: 'Keterkaitan' }));
  expect(screen.getByText('PO-001')).toBeInTheDocument();
  expect(screen.getByText('CN-001')).toBeInTheDocument();
  await user.click(screen.getByRole('tab', { name: 'Pembayaran' }));
  expect(screen.getByText('PAY-001')).toBeInTheDocument();
  await user.click(screen.getByRole('tab', { name: 'Dampak komersial' }));
  expect(screen.getByText('Nota kredit')).toBeInTheDocument();
});

it('shows reference names without exposing their database ids', async () => {
  const ingredientId = '4da65f41-2222-4444-8888-a16082351111';
  const userId = '86f203f0-1111-4444-8888-3bc5cc59a234';
  const recipe = {
    id: '00000000-0000-4000-8000-000000000002', nama: 'Nasi', status: 'DRAFT',
    dibuatOleh: userId, dibuatOlehNama: 'Demo Pengawas Gizi',
    ingredients: [{ bahanId: ingredientId, bahanNama: 'Beras', jenis: 'BAHAN', gramBersihKecil: '50.000' }],
  };
  vi.spyOn(resourceApi, 'detail').mockResolvedValue(recipe);
  vi.spyOn(resourceApi, 'history').mockResolvedValue([]);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const config = screens.find((item) => item.key === 'resep')!;
  render(<QueryClientProvider client={client}><RecordDetail screen={config} record={recipe} onClose={() => undefined} /></QueryClientProvider>);
  expect(screen.getByText('Demo Pengawas Gizi')).toBeInTheDocument();
  expect(screen.getByText('Beras')).toBeInTheDocument();
  expect(screen.queryByText(userId)).not.toBeInTheDocument();
  expect(screen.queryByText(ingredientId)).not.toBeInTheDocument();
});

it.each(['menu', 'jadwal-menu'])('menampilkan riwayat versi untuk objek planning %s', async (key) => {
  const record = {
    id: `record-${key}`,
    nama: `Demo ${key}`,
    status: 'DISETUJUI',
    version: 2,
  };
  vi.spyOn(resourceApi, 'detail').mockResolvedValue(record);
  const history = vi.spyOn(resourceApi, 'history').mockResolvedValue([
    { ...record, id: `history-${key}`, status: 'NONAKTIF', version: 1 },
    record,
  ]);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const config = screens.find((item) => item.key === key)!;

  render(<QueryClientProvider client={client}><RecordDetail screen={config} record={record} onClose={() => undefined} /></QueryClientProvider>);

  expect(await screen.findByRole('heading', { name: 'Riwayat versi' })).toBeInTheDocument();
  expect(await screen.findByText('Versi 1')).toBeInTheDocument();
  expect(history).toHaveBeenCalledWith(config.endpoint, record.id, expect.any(AbortSignal));
});

it('menampilkan detail Menu yang ringkas tanpa ID teknis dan tanggal metadata', async () => {
  const recipeId = '4da65f41-2222-4444-8888-a16082351111';
  const menu = {
    id: 'menu-1', nama: 'Menu Ayam Pisang', status: 'DISETUJUI', version: 2,
    dibuatPada: '2026-11-09T12:17:26.682Z', diperbaruiPada: '2026-11-09T12:17:26.700Z',
    hidangan: [{ resepId: recipeId, resepNama: 'Nasi Putih', resepVersi: 2 }],
  };
  vi.spyOn(resourceApi, 'detail').mockResolvedValue(menu);
  vi.spyOn(resourceApi, 'history').mockResolvedValue([]);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const config = screens.find((item) => item.key === 'menu')!;

  render(<QueryClientProvider client={client}><RecordDetail screen={config} record={menu} onClose={() => undefined} /></QueryClientProvider>);

  expect(await screen.findByText('Resep dalam menu')).toBeInTheDocument();
  expect(screen.getByText('Nasi Putih')).toBeInTheDocument();
  expect(screen.getAllByText('Versi 2')).toHaveLength(2);
  expect(screen.getByText('Nasi Putih').closest('ul')).toHaveClass('menu-recipe-list');
  expect(screen.getByText('Nasi Putih').closest('.detail-array-item')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Buka detail resep Nasi Putih' })).toBeInTheDocument();
  expect(screen.getByRole('tooltip', { name: 'Buka detail resep' })).toBeInTheDocument();
  expect(screen.queryByText(recipeId)).not.toBeInTheDocument();
  expect(screen.queryByText('Dibuat pada')).not.toBeInTheDocument();
  expect(screen.queryByText('Diperbarui pada')).not.toBeInTheDocument();
  expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
});

it('membuka detail Resep saat baris resep pada detail Menu diklik', async () => {
  const menu = { id: 'menu-1', nama: 'Menu Nasi', status: 'DISETUJUI', version: 1, hidangan: [{ resepId: 'recipe-1', resepNama: 'Nasi Putih', resepVersi: 3 }] };
  const recipe = { id: 'recipe-1', nama: 'Nasi Putih', status: 'DISETUJUI', version: 3, ingredients: [{ bahanNama: 'Beras', gramBersihKecil: '50.000' }] };
  const detail = vi.spyOn(resourceApi, 'detail').mockImplementation(async (endpoint) => endpoint === '/perencanaan/resep' ? recipe : menu);
  vi.spyOn(resourceApi, 'history').mockResolvedValue([]);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const config = screens.find((item) => item.key === 'menu')!;
  const user = userEvent.setup();

  render(<QueryClientProvider client={client}><RecordDetail screen={config} record={menu} onClose={() => undefined} /></QueryClientProvider>);
  await user.click(await screen.findByRole('button', { name: 'Buka detail resep Nasi Putih' }));

  expect(await screen.findByRole('heading', { name: 'Nasi Putih' })).toBeInTheDocument();
  expect(await screen.findByText('Beras')).toBeInTheDocument();
  expect(detail).toHaveBeenCalledWith('/perencanaan/resep', 'recipe-1', expect.any(AbortSignal));
});

it('menampilkan histori bahan dari layar Kandungan Gizi', async () => {
  const record = { id: 'ingredient-1', nama: 'Beras', status: 'AKTIF', version: 2, energiKkal: '360' };
  vi.spyOn(resourceApi, 'detail').mockResolvedValue(record);
  const history = vi.spyOn(resourceApi, 'history').mockResolvedValue([
    { ...record, id: 'ingredient-history-1', status: 'NONAKTIF', version: 1 },
    record,
  ]);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const config = screens.find((item) => item.key === 'gizi')!;

  render(<QueryClientProvider client={client}><RecordDetail screen={config} record={record} onClose={() => undefined} /></QueryClientProvider>);

  expect(await screen.findByRole('heading', { name: 'Riwayat versi' })).toBeInTheDocument();
  expect(await screen.findByText('Versi 1')).toBeInTheDocument();
  expect(history).toHaveBeenCalledWith('/master/bahan', record.id, expect.any(AbortSignal));
});

it('menampilkan sumber transaksi mutasi yang jelas tanpa memanggil endpoint detail yang tidak tersedia', async () => {
  const detail = vi.spyOn(resourceApi, 'detail');
  const mutation = {
    id: '00000000-0000-4000-8000-000000000003', waktu: '2026-07-22T08:00:00.000Z',
    bahanNama: 'Beras', batch: 'BATCH-001', jenis: 'KELUAR_PRODUKSI', arah: 'KELUAR', jumlah: '10.000',
    saldoSebelum: '50.000', saldoSesudah: '40.000', alasan: 'Produksi makan siang', status: 'TERCATAT',
    referensiJenis: 'Kegiatan produksi', referensiKeterangan: 'Pengeluaran bahan untuk kegiatan produksi batch MASAK-001.',
    referensiId: '00000000-0000-4000-8000-000000000004',
  };
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const config = screens.find((item) => item.key === 'mutasi')!;

  render(<QueryClientProvider client={client}><RecordDetail screen={config} record={mutation} onClose={() => undefined} /></QueryClientProvider>);

  expect(screen.getByText('Beras')).toBeInTheDocument();
  expect(screen.getByText('BATCH-001')).toBeInTheDocument();
  const user = userEvent.setup();
  await user.click(screen.getByRole('tab', { name: 'Sumber transaksi' }));
  expect(screen.getByText('Kegiatan produksi')).toBeInTheDocument();
  expect(screen.getByText('Pengeluaran bahan untuk kegiatan produksi batch MASAK-001.')).toBeInTheDocument();
  expect(screen.queryByText('ID referensi teknis')).not.toBeInTheDocument();
  expect(screen.queryByText(mutation.referensiId)).not.toBeInTheDocument();
  expect(detail).not.toHaveBeenCalled();
});

it('menyembunyikan ID relasi teknis pada halaman lain dan mengutamakan keterangan yang tersedia', () => {
  const correction = {
    id: 'correction-1', tanggal: '2026-07-14', titik: 'PENYAJIAN_PANAS', tindakan: 'Pemanasan ulang',
    logSuhuId: 'temperature-1', status: 'DITUTUP',
  };
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const config = screens.find((item) => item.key === 'tindakan-korektif')!;

  render(<QueryClientProvider client={client}><RecordDetail screen={config} record={correction} onClose={() => undefined} /></QueryClientProvider>);

  expect(screen.getByText('Penyajian panas')).toBeInTheDocument();
  expect(screen.queryByText('temperature-1')).not.toBeInTheDocument();
});

it('menampilkan fallback aman untuk relasi terkonfigurasi tanpa label', async () => {
  const invoiceId = '4da65f41-2222-4444-8888-a16082351111';
  const creditNote = { id: 'credit-note-1', nomor: 'CN-001', status: 'MENUNGGU_PERSETUJUAN', invoiceId };
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const config = {
    ...screens.find((item) => item.key === 'nota-kredit')!,
    detail: { titleKey: 'nomor', tabs: [{ key: 'ringkasan', label: 'Ringkasan', fields: ['invoiceId'] }] },
  };

  render(<QueryClientProvider client={client}><RecordDetail screen={config} record={creditNote} onClose={() => undefined} /></QueryClientProvider>);

  expect(screen.getByText('Referensi belum tersedia')).toBeInTheDocument();
  expect(screen.queryByText(invoiceId)).not.toBeInTheDocument();
});
