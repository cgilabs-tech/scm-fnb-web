import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { resourceApi } from '../../lib/api';
import { RecordDetail } from './RecordDetail';
import { screens } from './registry';

afterEach(() => vi.restoreAllMocks());

function mockEmptyMenuNutrition() {
  vi.spyOn(resourceApi, 'menuNutrition').mockResolvedValue({ menuId: 'menu-empty', menuVersi: 1, profilPorsi: [] });
}

it('menampilkan profil porsi tanpa nama internal kebutuhan gizi di judul dan ringkasan', async () => {
  const config = screens.find((item) => item.key === 'target-gizi')!;
  const record = { id: 'target-1', nama: 'Nama internal lama', profilPorsiNama: 'Porsi kecil', berlakuDari: '2026-07-01', sumber: 'Pedoman uji', target: { natriumMg: { max: '0', unit: 'MG' } } };
  vi.spyOn(resourceApi, 'detail').mockResolvedValue(record);
  vi.spyOn(resourceApi, 'history').mockResolvedValue([]);
  render(<QueryClientProvider client={new QueryClient()}><RecordDetail screen={config} record={record} onClose={() => undefined} /></QueryClientProvider>);
  expect(await screen.findByRole('heading', { name: 'Porsi kecil' })).toBeVisible();
  expect(screen.getByText('Pedoman uji')).toBeVisible();
  expect(screen.getAllByText('Porsi kecil')).toHaveLength(1);
  expect(screen.getByText(/1 Juli 2026/)).toBeVisible();
  expect(screen.getByRole('row', { name: /Natrium.*0.*mg/ })).toBeVisible();
  expect(screen.queryByText('Nama internal lama')).not.toBeInTheDocument();
});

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
  expect(screen.getByText('CN-001').closest('table')).toHaveClass('flat-detail-table');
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
    ingredients: [{ bahanId: ingredientId, bahanNama: 'Beras', jenis: 'BAHAN', gramBersihKecil: '50.000', gramBersihBesar: '75.000' }],
  };
  vi.spyOn(resourceApi, 'detail').mockResolvedValue(recipe);
  vi.spyOn(resourceApi, 'history').mockResolvedValue([]);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const config = screens.find((item) => item.key === 'resep')!;
  render(<QueryClientProvider client={client}><RecordDetail screen={config} record={recipe} onClose={() => undefined} /></QueryClientProvider>);
  expect(screen.getByText('Demo Pengawas Gizi')).toBeInTheDocument();
  expect(screen.getByText('Beras')).toBeInTheDocument();
  expect(screen.getByRole('table')).toHaveClass('ingredient-detail-table');
  expect(screen.getAllByRole('columnheader').map((header) => header.textContent)).toEqual(['Bahan', 'Kelompok', 'Porsi kecil', 'Porsi besar']);
  expect(screen.getByText('Bahan pokok')).toBeInTheDocument();
  expect(screen.getByText('50.000 g')).toBeInTheDocument();
  expect(screen.getByText('75.000 g')).toBeInTheDocument();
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
  if (key === 'menu') mockEmptyMenuNutrition();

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
  vi.spyOn(resourceApi, 'menuNutrition').mockResolvedValue({ menuId: menu.id, menuVersi: 2, profilPorsi: [] });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const config = screens.find((item) => item.key === 'menu')!;

  render(<QueryClientProvider client={client}><RecordDetail screen={config} record={menu} onClose={() => undefined} /></QueryClientProvider>);

  expect(await screen.findByText('Resep dalam menu')).toBeInTheDocument();
  expect(screen.getByText('Nasi Putih')).toBeInTheDocument();
  expect(screen.getAllByText('Versi 2')).toHaveLength(1);
  expect(screen.getByText('Nasi Putih').closest('table')).toHaveClass('menu-recipe-table');
  expect(screen.getAllByRole('columnheader').map((header) => header.textContent)).toEqual(['Resep', 'Versi', 'Aksi']);
  expect(screen.getByText('Nasi Putih').closest('.detail-array-item')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Buka detail resep Nasi Putih' })).toBeInTheDocument();
  expect(screen.getByRole('tooltip', { name: 'Buka detail resep' })).toBeInTheDocument();
  expect(screen.queryByText(recipeId)).not.toBeInTheDocument();
  expect(screen.queryByText('Dibuat pada')).not.toBeInTheDocument();
  expect(screen.queryByText('Diperbarui pada')).not.toBeInTheDocument();
  expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
});

it('menampilkan nilai gizi Menu per profil porsi dari kalkulasi backend', async () => {
  const menu = { id: 'menu-nutrition-1', nama: 'Menu Bergizi', status: 'DISETUJUI', version: 2, hidangan: [] };
  vi.spyOn(resourceApi, 'detail').mockResolvedValue(menu);
  vi.spyOn(resourceApi, 'history').mockResolvedValue([]);
  const nutrition = vi.spyOn(resourceApi, 'menuNutrition').mockResolvedValue({
    menuId: menu.id, menuVersi: 2, profilPorsi: [
      { kode: 'KECIL', nama: 'Porsi kecil', gramasiLengkap: true, kandunganGizi: {
        energiKkal: { value: '430.690', unit: 'KKAL', complete: true }, proteinG: { value: '17.560', unit: 'G', complete: true }, lemakG: { value: '10.870', unit: 'G', complete: true }, karbohidratG: { value: '67.260', unit: 'G', complete: true }, seratG: { value: null, unit: 'G', complete: false },
      } },
      { kode: 'BESAR', nama: 'Porsi besar', gramasiLengkap: true, kandunganGizi: {
        energiKkal: { value: '657.780', unit: 'KKAL', complete: true }, proteinG: { value: '26.790', unit: 'G', complete: true }, lemakG: { value: '16.380', unit: 'G', complete: true }, karbohidratG: { value: '102.290', unit: 'G', complete: true }, seratG: { value: '3.070', unit: 'G', complete: true },
      } },
    ],
    rincianBahan: [{ urutan: 1, bahanId: 'bahan-beras', bahanNama: 'Beras', kelompokPangan: 'KARBOHIDRAT', porsi: [
      { kode: 'KECIL', nama: 'Porsi kecil', gramBersih: '50.000', satuanPenukar: null, kandunganGizi: { energiKkal: { value: '180.000', unit: 'KKAL', complete: true }, proteinG: { value: '3.000', unit: 'G', complete: true }, lemakG: { value: '0.300', unit: 'G', complete: true }, karbohidratG: { value: '39.800', unit: 'G', complete: true }, seratG: { value: null, unit: 'G', complete: false } } },
      { kode: 'BESAR', nama: 'Porsi besar', gramBersih: '87.500', satuanPenukar: null, kandunganGizi: { energiKkal: { value: '315.000', unit: 'KKAL', complete: true }, proteinG: { value: '5.250', unit: 'G', complete: true }, lemakG: { value: '0.530', unit: 'G', complete: true }, karbohidratG: { value: '69.650', unit: 'G', complete: true }, seratG: { value: '0.350', unit: 'G', complete: true } } },
    ] }],
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const config = screens.find((item) => item.key === 'menu')!;

  render(<QueryClientProvider client={client}><RecordDetail screen={config} record={menu} onClose={() => undefined} /></QueryClientProvider>);

  expect(await screen.findByRole('heading', { name: 'Nilai gizi per bahan dan porsi' })).toBeInTheDocument();
  const table = await screen.findByRole('table', { name: 'Nilai gizi Menu per bahan dan porsi' });
  expect(table).toHaveTextContent('Sumber Pangan');
  expect(table).toHaveTextContent('Nama Bahan Makanan');
  expect(table).toHaveTextContent('Beras');
  expect(table).toHaveTextContent('Nilai Gizi Porsi kecil');
  expect(table).toHaveTextContent('Nilai Gizi Porsi besar');
  expect(table).toHaveTextContent('430,69');
  expect(table).toHaveTextContent('657,78');
  expect(table).toHaveTextContent('-');
  expect(screen.getByRole('button', { name: 'Lihat nilai gizi selengkapnya' })).toHaveAttribute('aria-expanded', 'false');
  expect(screen.queryByRole('heading', { name: 'Nilai gizi lainnya' })).not.toBeInTheDocument();
  expect(screen.getByText(/Angka menunjukkan kandungan dalam satu porsi\. Tanda “-” berarti data belum diisi\./)).toBeInTheDocument();
  expect(nutrition).toHaveBeenCalledWith(menu.id, expect.any(AbortSignal));
});

it('menampilkan komponen gizi lainnya hanya setelah diminta', async () => {
  const menu = { id: 'menu-complete-nutrition', nama: 'Menu Lengkap', status: 'DISETUJUI', version: 1, hidangan: [] };
  vi.spyOn(resourceApi, 'detail').mockResolvedValue(menu);
  vi.spyOn(resourceApi, 'history').mockResolvedValue([]);
  vi.spyOn(resourceApi, 'menuNutrition').mockResolvedValue({ menuId: menu.id, menuVersi: 1, profilPorsi: [{ kode: 'KECIL', nama: 'Porsi kecil', gramasiLengkap: true, kandunganGizi: {
    energiKkal: { value: '400', unit: 'KKAL', complete: true }, proteinG: { value: '15', unit: 'G', complete: true }, lemakG: { value: '10', unit: 'G', complete: true }, karbohidratG: { value: '60', unit: 'G', complete: true }, seratG: { value: '5', unit: 'G', complete: true },
    airG: { value: '100', unit: 'G', complete: true }, kalsiumMg: { value: null, unit: 'MG', complete: false }, thiaminMg: { value: '0.75', unit: 'MG', complete: true }, vitaminCMg: { value: '12.5', unit: 'MG', complete: true },
  } }], rincianBahan: [{ urutan: 1, bahanId: 'bahan-1', bahanNama: 'Bahan lengkap', kelompokPangan: 'LAINNYA', porsi: [{ kode: 'KECIL', nama: 'Porsi kecil', gramBersih: '100', satuanPenukar: null, kandunganGizi: { energiKkal: { value: '400', unit: 'KKAL', complete: true }, proteinG: { value: '15', unit: 'G', complete: true }, lemakG: { value: '10', unit: 'G', complete: true }, karbohidratG: { value: '60', unit: 'G', complete: true }, seratG: { value: '5', unit: 'G', complete: true } } }] }] });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const config = screens.find((item) => item.key === 'menu')!;
  const user = userEvent.setup();

  render(<QueryClientProvider client={client}><RecordDetail screen={config} record={menu} onClose={() => undefined} /></QueryClientProvider>);
  const toggle = await screen.findByRole('button', { name: 'Lihat nilai gizi selengkapnya' });
  expect(screen.queryByRole('rowheader', { name: 'Air' })).not.toBeInTheDocument();

  await user.click(toggle);

  expect(screen.getByRole('heading', { name: 'Nilai gizi lainnya' })).toBeInTheDocument();
  expect(screen.getByRole('rowheader', { name: 'Air' })).toBeInTheDocument();
  expect(screen.getByRole('rowheader', { name: 'Kalsium' })).toBeInTheDocument();
  expect(screen.getByRole('rowheader', { name: 'Kalsium' }).closest('tr')).toHaveTextContent('-');
  expect(screen.getByRole('rowheader', { name: 'Tiamin' })).toBeInTheDocument();
  expect(screen.getByRole('rowheader', { name: 'Vitamin C' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Sembunyikan nilai gizi lengkap' })).toHaveAttribute('aria-expanded', 'true');
});

it('menampilkan ingredients bertingkat pada detail Menu sebagai tabel gramasi', async () => {
  const ingredientId = '4da65f41-2222-4444-8888-a16082351111';
  const menu = {
    id: 'menu-ingredient-1', nama: 'Menu Beras', status: 'DISETUJUI', version: 2,
    ingredients: [{
      bahanId: ingredientId, bahanNama: 'Beras Demo', bahanVersi: 1, jenis: 'BAHAN',
      gramasiPorsi: [
        { profilPorsiId: 'portion-small', kodeProfilPorsi: 'KECIL', namaProfilPorsi: 'Porsi kecil', gramBersih: '100' },
        { profilPorsiId: 'portion-large', kodeProfilPorsi: 'BESAR', namaProfilPorsi: 'Porsi besar', gramBersih: '150' },
      ],
    }],
  };
  vi.spyOn(resourceApi, 'detail').mockResolvedValue(menu);
  vi.spyOn(resourceApi, 'history').mockResolvedValue([]);
  mockEmptyMenuNutrition();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const config = screens.find((item) => item.key === 'menu')!;

  render(<QueryClientProvider client={client}><RecordDetail screen={config} record={menu} onClose={() => undefined} /></QueryClientProvider>);

  expect(await screen.findByText('Bahan dan gramasi')).toBeInTheDocument();
  expect(screen.getByText('Beras Demo').closest('table')).toHaveClass('ingredient-detail-table');
  expect(screen.getAllByRole('columnheader').map((header) => header.textContent)).toEqual(['Bahan', 'Kelompok', 'Gramasi per porsi']);
  expect(screen.getByText('Porsi kecil')).toBeInTheDocument();
  expect(screen.getByText('100 g')).toBeInTheDocument();
  expect(screen.getByText('Porsi besar')).toBeInTheDocument();
  expect(screen.getByText('150 g')).toBeInTheDocument();
  expect(screen.queryByText(ingredientId)).not.toBeInTheDocument();
  expect(screen.getByText('Beras Demo').closest('.detail-array-item')).not.toBeInTheDocument();
});

it('membuka detail Resep saat baris resep pada detail Menu diklik', async () => {
  const menu = { id: 'menu-1', nama: 'Menu Nasi', status: 'DISETUJUI', version: 1, hidangan: [{ resepId: 'recipe-1', resepNama: 'Nasi Putih', resepVersi: 3 }] };
  const recipe = { id: 'recipe-1', nama: 'Nasi Putih', status: 'DISETUJUI', version: 3, ingredients: [{ bahanNama: 'Beras', gramBersihKecil: '50.000' }] };
  const detail = vi.spyOn(resourceApi, 'detail').mockImplementation(async (endpoint) => endpoint === '/perencanaan/resep' ? recipe : menu);
  vi.spyOn(resourceApi, 'history').mockResolvedValue([]);
  mockEmptyMenuNutrition();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const config = screens.find((item) => item.key === 'menu')!;
  const user = userEvent.setup();

  render(<QueryClientProvider client={client}><RecordDetail screen={config} record={menu} onClose={() => undefined} /></QueryClientProvider>);
  await user.click(await screen.findByRole('button', { name: 'Buka detail resep Nasi Putih' }));

  expect(await screen.findByRole('heading', { name: 'Nasi Putih' })).toBeInTheDocument();
  expect(await screen.findByText('Beras')).toBeInTheDocument();
  expect(detail).toHaveBeenCalledWith('/perencanaan/resep', 'recipe-1', expect.any(AbortSignal));
});

it('menampilkan jadwal sebagai daftar tanggal dan menu yang ringkas', async () => {
  const menuId = '4da65f41-2222-4444-8888-a16082351111';
  const schedule = {
    id: 'schedule-1', nama: 'Jadwal Minggu 50', status: 'DISETUJUI', version: 4,
    tanggalMulai: '2026-12-07', tanggalSelesai: '2026-12-11', statusPeriode: 'AKAN_DATANG',
    items: [
      { tanggalLayanan: '2026-12-07', menuId, menuNama: 'Nasi Ayam Tempe Bayam Pepaya', menuVersi: 2 },
      { tanggalLayanan: '2026-12-08', menuId: 'menu-2', menuNama: 'Nasi Telur Tahu Wortel Pisang', menuVersi: 2 },
    ],
  };
  vi.spyOn(resourceApi, 'detail').mockResolvedValue(schedule);
  vi.spyOn(resourceApi, 'history').mockResolvedValue([]);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const config = screens.find((item) => item.key === 'jadwal-menu')!;

  render(<QueryClientProvider client={client}><RecordDetail screen={config} record={schedule} onClose={() => undefined} /></QueryClientProvider>);

  expect(await screen.findByText('Menu per tanggal layanan')).toBeInTheDocument();
  expect(screen.getByText('Senin, 7 Desember 2026')).toBeInTheDocument();
  expect(screen.getByText('Nasi Ayam Tempe Bayam Pepaya')).toBeInTheDocument();
  expect(screen.getByText('Nasi Ayam Tempe Bayam Pepaya').closest('ol')).toHaveClass('schedule-menu-list');
  expect(screen.getByText('07/12/2026')).toBeInTheDocument();
  expect(screen.getByText('11/12/2026')).toBeInTheDocument();
  expect(screen.queryByText(menuId)).not.toBeInTheDocument();
  expect(screen.queryByText('Menu ID')).not.toBeInTheDocument();
});

it('menampilkan item penerimaan sebagai daftar bahan dan hasil QC yang ringkas', async () => {
  const itemId = '7da65f41-2222-4444-8888-a16082351111';
  const receipt = {
    id: 'receipt-1', status: 'DITERIMA', version: 1, tanggal: '2026-12-07', nomorPo: 'PO-20261207-001',
    pemasokNama: 'Pemasok Demo', statusQc: 'SELESAI', qcPassedQuantity: '10.000', qcRejectedQuantity: '0.000',
    items: [{ itemId, bahanId: 'ingredient-1', bahanNama: 'Beras', batchCode: 'BATCH-001', quantity: '10.000', unit: 'kg', expiryDate: '2027-06-07', condition: 'BAIK', qcPassedQuantity: '10.000', qcRejectedQuantity: '0.000' }],
  };
  vi.spyOn(resourceApi, 'detail').mockResolvedValue(receipt);
  vi.spyOn(resourceApi, 'timeline').mockResolvedValue({});
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const config = screens.find((item) => item.key === 'penerimaan')!;

  render(<QueryClientProvider client={client}><RecordDetail screen={config} record={receipt} onClose={() => undefined} /></QueryClientProvider>);

  expect(await screen.findByText('Item yang diterima')).toBeInTheDocument();
  expect(screen.getByText('Beras')).toBeInTheDocument();
  expect(screen.getByText('10.000 kg')).toBeInTheDocument();
  expect(screen.getByText('Batch BATCH-001 · Kedaluwarsa 07/06/2027')).toBeInTheDocument();
  expect(screen.getByText('Total lolos pemeriksaan')).toBeInTheDocument();
  expect(screen.getByText('Total ditolak pemeriksaan')).toBeInTheDocument();
  expect(screen.queryByRole('tab', { name: 'Ringkasan' })).not.toBeInTheDocument();
  expect(screen.getByText('Beras').closest('ul')).toHaveClass('receipt-item-list');
  expect(screen.queryByText(itemId)).not.toBeInTheDocument();
  expect(screen.queryByText('Nama Item')).not.toBeInTheDocument();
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
