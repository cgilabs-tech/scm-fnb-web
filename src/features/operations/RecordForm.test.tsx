import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useSession } from '../../lib/session';
import { RecordForm } from './RecordForm';
import { screens, type ScreenConfig } from './registry';

const apiRequest = vi.fn();
vi.mock('../../lib/api', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../lib/api')>();
  return {
    ...original,
    resourceApi: {
      ...original.resourceApi,
      list: (endpoint: string, params?: URLSearchParams) => apiRequest(endpoint, undefined, params?.toString()),
      create: (endpoint: string, body: unknown) => apiRequest(endpoint, body),
      patch: (endpoint:string,id:string,version:number,body:unknown)=>apiRequest(`${endpoint}/${id}`,body,version),
      version: (endpoint:string,id:string,body:unknown)=>apiRequest(`${endpoint}/${id}/versi`,body),
      updateSingleton: (endpoint:string,body:unknown)=>apiRequest(endpoint,body),
    },
  };
});

const recipeScreen: ScreenConfig = {
  key: 'resep-test', group: 'Perencanaan', title: 'Resep', description: 'Test', path: '/resep-test', endpoint: '/perencanaan/resep', permission: 'recipe', columns: [],
  fields: [{ key: 'nama', label: 'Nama resep', required: true }],
  repeaters: [{ key: 'ingredients', label: 'Bahan dan gramasi', addLabel: 'Tambah bahan', fields: [
    { key: 'bahanId', label: 'Bahan', type: 'lookup', required: true, lookup: { endpoint: '/master/bahan', labelKey: 'nama', secondaryKey: 'kodeInternal', searchable: true, inlineSearch: true, mapFields: { jenis: 'kelompokBahan' } } },
    { key: 'jenis', label: 'Kelompok bahan', readOnly: true, required: true, optionLabels: { BAHAN: 'Bahan Pokok', BUMBU: 'Bumbu' } },
    { key: 'gramBersihKecil', label: 'Kecil', type: 'decimal', required: true },
    { key: 'gramBersihBesar', label: 'Besar', type: 'decimal', required: true },
  ] }],
};

const poScreen: ScreenConfig = {
  key: 'po-test', group: 'Pengadaan', title: 'PO', description: 'Test', path: '/po-test', endpoint: '/pengadaan/po', permission: 'po', columns: [],
  fields: [{ key: 'kebutuhanId', label: 'Kebutuhan', type: 'lookup', required: true, lookup: { endpoint: '/pengadaan/kebutuhan', labelKey: 'bahanNama', mapFields: { resepId: 'resepId' }, mapRepeater: { target: 'items', source: '$record', fields: { bahanId: 'bahanId', quantity: 'kebutuhanPo' } } } }],
  repeaters: [{ key: 'items', label: 'Item PO', addLabel: 'Tambah item', fields: [
    { key: 'bahanId', label: 'Bahan', required: true }, { key: 'quantity', label: 'Jumlah', type: 'decimal', required: true }, { key: 'unitPriceRupiah', label: 'Harga', type: 'money', required: true },
  ] }],
};

describe('RecordForm structured fields', () => {
  beforeEach(() => {
    apiRequest.mockReset();
    useSession.setState({ accessToken: 'token', user: { id: 'pg', name: 'PG', username: 'pg', role: 'PG' } });
  });

  it('tidak meminta kelompok porsi pada resep baru', () => {
    const config = screens.find((item) => item.key === 'resep')!;
    expect(config.fields?.map((field) => field.key)).toEqual(['nama']);
  });

  it('loads lookups and serializes repeated rows without raw JSON', async () => {
    apiRequest.mockImplementation((endpoint: string, body?: unknown) => {
      if (endpoint === '/master/bahan') return Promise.resolve({ items: [{ id: 'bahan-1', nama: 'Beras', kodeInternal: 'BRS', kelompokBahan: 'BAHAN' }], total: 1, limit: 50, offset: 0 });
      if (endpoint === '/perencanaan/resep') return Promise.resolve(body);
      return Promise.reject(new Error('Unexpected endpoint'));
    });
    const onSaved = vi.fn();
    render(<QueryClientProvider client={new QueryClient()}><RecordForm screen={recipeScreen} onSaved={onSaved} onCancel={() => undefined} /></QueryClientProvider>);
    const user = userEvent.setup();
    expect(screen.queryByLabelText(/Kelompok porsi/i)).not.toBeInTheDocument();
    await user.type(screen.getByLabelText(/Nama resep/), 'Nasi');
    const ingredient = await screen.findByRole('combobox', { name: 'Bahan *' });
    await user.type(ingredient, 'Beras');
    await user.click(await screen.findByRole('option', { name: 'Beras - BRS' }));
    expect(screen.getByLabelText('Kelompok bahan *')).toHaveValue('Bahan Pokok');
    await user.type(screen.getByLabelText(/Kecil/), '50');
    await user.type(screen.getByLabelText(/Besar/), '75');
    await user.click(screen.getByRole('button', { name: 'Simpan' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(apiRequest).toHaveBeenCalledWith('/perencanaan/resep', {
      nama: 'Nasi', ingredients: [{ bahanId: 'bahan-1', jenis: 'BAHAN', gramBersihKecil: '50', gramBersihBesar: '75' }],
    });
  });

  it('menyatukan pencarian dengan dropdown dan mengikuti kelompok bahan master', async () => {
    apiRequest.mockImplementation((_endpoint: string, _body?: unknown, query?: string) => Promise.resolve({
      items: query?.includes('q=bawang') ? [{ id: 'bahan-1', nama: 'Bawang putih', kodeInternal: 'BAPUT', kelompokBahan: 'BUMBU' }] : [],
      total: 1, limit: 50, offset: 0,
    }));
    render(<QueryClientProvider client={new QueryClient()}><RecordForm screen={recipeScreen} onSaved={() => undefined} onCancel={() => undefined} /></QueryClientProvider>);
    const user = userEvent.setup();
    expect(screen.queryByRole('searchbox', { name: 'Cari Bahan' })).not.toBeInTheDocument();
    const ingredient = screen.getByRole('combobox', { name: 'Bahan *' });
    await user.type(ingredient, 'bawang');
    await waitFor(() => expect(apiRequest).toHaveBeenLastCalledWith('/master/bahan', undefined, 'limit=50&offset=0&q=bawang'));
    await user.click(await screen.findByRole('option', { name: 'Bawang putih - BAPUT' }));
    expect(screen.getByLabelText('Kelompok bahan *')).toHaveValue('Bumbu');
    expect(screen.getByLabelText('Kelompok bahan *')).toHaveAttribute('readonly');
    await user.click(ingredient);
    await user.clear(ingredient);
    expect(screen.getByLabelText('Kelompok bahan *')).toHaveValue('');
    expect(ingredient).toBeInvalid();
  });

  it('memilih beberapa resep aktif yang disetujui saat membuat menu', async () => {
    const config = screens.find((item) => item.key === 'menu')!;
    apiRequest.mockImplementation((endpoint: string, body?: unknown) => {
      if (endpoint === '/perencanaan/resep' && body === undefined) return Promise.resolve({ items: [
        { id: 'resep-1', nama: 'Nasi', versi: 1, status: 'DISETUJUI' },
        { id: 'resep-2', nama: 'Ayam', versi: 2, status: 'DISETUJUI' },
        { id: 'resep-3', nama: 'Tempe', versi: 1, status: 'DRAFT' },
      ], total: 3, limit: 50, offset: 0 });
      if (endpoint === '/perencanaan/menu') return Promise.resolve(body);
      return Promise.reject(new Error('Unexpected endpoint'));
    });
    const onSaved = vi.fn();
    render(<QueryClientProvider client={new QueryClient()}><RecordForm screen={config} onSaved={onSaved} onCancel={() => undefined} /></QueryClientProvider>);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Nama menu *'), 'Menu Selasa');
    const recipes = await screen.findByLabelText('Resep aktif dan disetujui *');
    expect(screen.queryByRole('option', { name: /Tempe/ })).not.toBeInTheDocument();
    await user.selectOptions(recipes, ['resep-1', 'resep-2']);
    await user.click(screen.getByRole('button', { name: 'Simpan' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(apiRequest).toHaveBeenCalledWith('/perencanaan/menu', { nama: 'Menu Selasa', resepIds: ['resep-1', 'resep-2'] });
  });

  it('menambahkan informasi kelengkapan gizi saat membuat bahan pokok', async () => {
    const config = screens.find((item) => item.key === 'bahan')!;
    apiRequest.mockImplementation((endpoint: string, body?: unknown) => endpoint === '/master/bahan' ? Promise.resolve(body) : Promise.reject(new Error('Unexpected endpoint')));
    const onSaved = vi.fn();
    render(<QueryClientProvider client={new QueryClient()}><RecordForm screen={config} onSaved={onSaved} onCancel={() => undefined} /></QueryClientProvider>);
    const user = userEvent.setup();
    expect(screen.getByText(/Inputan bertanda.*wajib diisi/)).toBeInTheDocument();
    expect(screen.getAllByTitle('Wajib diisi')[0]).toHaveClass('required-marker');
    expect(screen.getByText('Klasifikasi bahan')).toBeInTheDocument();
    expect(screen.getByText(/dua informasi yang berbeda/)).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Mentah / perlu diolah' })).toHaveValue('MENTAH');
    expect(screen.getByRole('option', { name: 'Siap saji / langsung dikonsumsi' })).toHaveValue('SIAP_SAJI');
    expect(screen.getByRole('option', { name: 'Bahan Pokok' })).toHaveValue('BAHAN');
    expect(screen.getByRole('option', { name: 'Bumbu' })).toHaveValue('BUMBU');
    expect(screen.getByText('Komposisi zat gizi')).toBeInTheDocument();
    expect(screen.getByText(/TKPI 2020 F3:Z3/)).toBeInTheDocument();
    await user.type(screen.getByLabelText('Nama bahan pokok *'), 'Tahu putih');
    await user.selectOptions(screen.getByLabelText('Kondisi konsumsi *'), 'MENTAH');
    await user.selectOptions(screen.getByLabelText('Kelompok bahan pada resep *'), 'BAHAN');
    await user.type(screen.getByLabelText('BDD % *'), '100');
    await user.selectOptions(screen.getByLabelText('Sumber gizi *'), 'MANUAL');
    expect(screen.getByLabelText('Berat standar *')).toHaveValue(100);
    expect(screen.getByLabelText('Satuan berat standar *')).toHaveValue('G');
    await user.type(screen.getByLabelText('Referensi sumber (opsional)'), 'Uji laboratorium sintetis');
    await user.type(screen.getByLabelText('Energi'), '80');
    await user.selectOptions(screen.getByLabelText('Satuan energi'), 'KJ');
    await user.type(screen.getByLabelText('Protein'), '0');
    await user.selectOptions(screen.getByLabelText('Satuan protein'), 'MG');
    await user.click(screen.getByRole('button', { name: 'Simpan' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(apiRequest).toHaveBeenCalledWith('/master/bahan', {
      nama: 'Tahu putih', kategori: 'MENTAH', kelompokBahan: 'BAHAN', bddPersen: '100', sumberGizi: 'MANUAL', referensiSumber: 'Uji laboratorium sintetis', beratStandar: '100', satuanBeratStandar: 'G', energiKkal: '80', energiUnit: 'KJ', proteinG: '0', proteinUnit: 'MG',
    });
  });

  it('mengubah bahan pokok beserta gizi sebagai versi baru', async () => {
    const config = screens.find((item) => item.key === 'bahan')!;
    expect(config.recordMutation).toBe('VERSION');
    const existing = { id: 'bahan-1', version: 2, status: 'AKTIF', kodeInternal: 'BHN-00000001', nama: 'Tempe', kategori: 'MENTAH', kelompokBahan: 'BAHAN', bddPersen: '100', sumberGizi: 'MANUAL', referensiSumber: 'Referensi lama', beratStandar: '100', satuanBeratStandar: 'G', energiKkal: '190', energiUnit: 'KKAL', proteinG: '20', proteinUnit: 'G', lemakG: '10', karbohidratG: '8', seratG: '2' };
    apiRequest.mockImplementation((endpoint: string, body?: unknown) => endpoint === '/master/bahan/bahan-1/versi' ? Promise.resolve(body) : Promise.reject(new Error('Unexpected endpoint')));
    const onSaved = vi.fn();
    render(<QueryClientProvider client={new QueryClient()}><RecordForm screen={config} record={existing} onSaved={onSaved} onCancel={() => undefined} /></QueryClientProvider>);
    const user = userEvent.setup();
    const energy = screen.getByLabelText('Energi');
    await user.clear(energy);
    await user.type(energy, '195');
    await user.click(screen.getByRole('button', { name: 'Simpan' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(apiRequest).toHaveBeenCalledWith('/master/bahan/bahan-1/versi', expect.objectContaining({ nama: 'Tempe', energiKkal: '195', proteinG: '20' }));
  });

  it('melengkapi kandungan gizi sebagai versi baru bahan existing', async () => {
    const config = screens.find((item) => item.key === 'gizi')!;
    apiRequest.mockImplementation((endpoint: string, body?: unknown) => {
      if (endpoint === '/master/bahan' && body === undefined) return Promise.resolve({ items: [{ id: 'bahan-1', kodeInternal: 'BRS', nama: 'Beras', kategori: 'MENTAH', kelompokBahan: 'BAHAN', bddPersen: '100', sumberGizi: 'MANUAL', beratStandar: '100', satuanBeratStandar: 'G' }], total: 1, limit: 50, offset: 0 });
      if (endpoint === '/master/bahan/bahan-1/versi') return Promise.resolve(body);
      return Promise.reject(new Error('Unexpected endpoint'));
    });
    const onSaved = vi.fn();
    render(<QueryClientProvider client={new QueryClient()}><RecordForm screen={config} onSaved={onSaved} onCancel={() => undefined} /></QueryClientProvider>);
    const user = userEvent.setup();
    const existingIngredient = await screen.findByRole('searchbox', { name: 'Cari Bahan pokok yang sudah ada' });
    await user.type(existingIngredient, 'Beras');
    await screen.findByRole('option', { name: 'Beras - BRS' });
    await user.selectOptions(screen.getByLabelText('Bahan pokok yang sudah ada *'), 'bahan-1');
    expect(screen.getByRole('option', { name: 'Mentah / perlu diolah' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Siap saji / langsung dikonsumsi' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'OLAHAN' })).not.toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'MASAKAN' })).not.toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Sumber kandungan gizi *'), 'MANUAL');
    await user.type(screen.getByLabelText('Referensi sumber (opsional)'), 'Laboratorium contoh');
    await user.type(screen.getByLabelText('Energi'), '360');
    await user.selectOptions(screen.getByLabelText('Satuan energi'), 'KKAL');
    await user.type(screen.getByLabelText('Protein'), '6.8');
    await user.selectOptions(screen.getByLabelText('Satuan protein'), 'G');
    await user.click(screen.getByRole('button', { name: 'Simpan' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(apiRequest).toHaveBeenCalledWith('/master/bahan/bahan-1/versi', {
      nama: 'Beras', kategori: 'MENTAH', kelompokBahan: 'BAHAN', bddPersen: '100', sumberGizi: 'MANUAL',
      referensiSumber: 'Laboratorium contoh', beratStandar: '100', satuanBeratStandar: 'G', energiKkal: '360', energiUnit: 'KKAL', proteinG: '6.8', proteinUnit: 'G',
    });
  });

  it('membuat bahan pokok baru sekaligus melengkapi kandungan gizinya', async () => {
    const config = screens.find((item) => item.key === 'gizi')!;
    apiRequest.mockImplementation((endpoint: string, body?: unknown) => {
      if (endpoint === '/master/bahan' && body === undefined) return Promise.resolve({ items: [], total: 0, limit: 50, offset: 0 });
      if (endpoint === '/master/bahan') return Promise.resolve(body);
      return Promise.reject(new Error('Unexpected endpoint'));
    });
    const onSaved = vi.fn();
    render(<QueryClientProvider client={new QueryClient()}><RecordForm screen={config} onSaved={onSaved} onCancel={() => undefined} /></QueryClientProvider>);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Bahan pokok baru' }));
    expect(screen.queryByLabelText('Bahan pokok yang sudah ada *')).not.toBeInTheDocument();
    await user.type(screen.getByLabelText('Nama bahan makanan *'), 'Kacang hijau');
    await user.selectOptions(screen.getByLabelText('Kondisi konsumsi *'), 'MENTAH');
    await user.selectOptions(screen.getByLabelText('Kelompok bahan pada resep *'), 'BAHAN');
    await user.type(screen.getByLabelText('BDD % *'), '100');
    await user.selectOptions(screen.getByLabelText('Sumber kandungan gizi *'), 'TKPI');
    await user.type(screen.getByLabelText('Kode TKPI'), 'CR021');
    await user.type(screen.getByLabelText('Energi'), '323');
    await user.selectOptions(screen.getByLabelText('Satuan energi'), 'KKAL');
    await user.type(screen.getByLabelText('Protein'), '22.9');
    await user.selectOptions(screen.getByLabelText('Satuan protein'), 'G');
    await user.click(screen.getByRole('button', { name: 'Simpan bahan dan gizi' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(apiRequest).toHaveBeenCalledWith('/master/bahan', {
      nama: 'Kacang hijau', kategori: 'MENTAH', kelompokBahan: 'BAHAN', bddPersen: '100', sumberGizi: 'TKPI',
      kodeTkpi: 'CR021', beratStandar: '100', satuanBeratStandar: 'G', energiKkal: '323', energiUnit: 'KKAL', proteinG: '22.9', proteinUnit: 'G',
    });
    expect(apiRequest).not.toHaveBeenCalledWith('/master/bahan', expect.objectContaining({ kodeInternal: expect.anything() }));
  });

  it('membuat jadwal periode langsung dari menu yang disetujui', async () => {
    const config = screens.find((item) => item.key === 'jadwal-menu')!;
    apiRequest.mockImplementation((endpoint: string, body?: unknown) => {
      if (endpoint === '/perencanaan/menu' && body === undefined) return Promise.resolve({ items: [{ id: 'menu-1', nama: 'Menu A', version: 2, status: 'DISETUJUI' }], total: 1, limit: 50, offset: 0 });
      if (endpoint === '/perencanaan/jadwal-menu') return Promise.resolve(body);
      return Promise.reject(new Error('Unexpected endpoint'));
    });
    render(<QueryClientProvider client={new QueryClient()}><RecordForm screen={config} onSaved={() => undefined} onCancel={() => undefined} /></QueryClientProvider>);
    const user = userEvent.setup();
    expect(screen.getByText(/Setiap tanggal akan diperiksa terhadap versi pengaturan Hari layanan/)).toBeInTheDocument();
    await user.type(screen.getByLabelText('Nama jadwal *'), 'Jadwal A');
    await user.type(screen.getByLabelText('Tanggal mulai periode *'), '2026-07-14');
    await user.type(screen.getByLabelText('Tanggal selesai periode *'), '2026-07-18');
    await user.type(screen.getByLabelText('Tanggal layanan *'), '2026-07-14');
    await user.selectOptions(await screen.findByLabelText('Menu disetujui *'), 'menu-1');
    await user.click(screen.getByRole('button', { name: 'Simpan' }));
    await waitFor(() => expect(apiRequest).toHaveBeenCalledWith('/perencanaan/jadwal-menu', { nama: 'Jadwal A', tanggalMulai: '2026-07-14', tanggalSelesai: '2026-07-18', items: [{ tanggalLayanan: '2026-07-14', menuId: 'menu-1' }] }));
  });

  it('mempertahankan sumber bahan saat membuka pembaruan gizi dari baris existing', async () => {
    const config = screens.find((item) => item.key === 'gizi')!;
    apiRequest.mockImplementation((endpoint: string, body?: unknown) => endpoint === '/master/bahan' && body === undefined
      ? Promise.resolve({ items: [{ id: 'bahan-1', kodeInternal: 'BRS', nama: 'Beras', kategori: 'MENTAH', kelompokBahan: 'BAHAN', bddPersen: '100', sumberGizi: 'TKPI', kodeTkpi: 'TKPI-1' }], total: 1, limit: 50, offset: 0 })
      : Promise.resolve(body));
    render(<QueryClientProvider client={new QueryClient()}><RecordForm screen={config} record={{ id: 'bahan-1', version: 2, kodeInternal: 'BRS', nama: 'Beras', kategori: 'MENTAH', kelompokBahan: 'BAHAN', bddPersen: '100', sumberGizi: 'TKPI', kodeTkpi: 'TKPI-1' }} onSaved={() => undefined} onCancel={() => undefined} /></QueryClientProvider>);
    expect(screen.getByLabelText('Bahan pokok yang sudah ada *')).toHaveValue('bahan-1');
    await userEvent.click(screen.getByRole('button', { name: 'Simpan' }));
    await waitFor(() => expect(apiRequest).toHaveBeenCalledWith('/master/bahan/bahan-1/versi', expect.objectContaining({ nama: 'Beras' })));
    expect(apiRequest).not.toHaveBeenCalledWith('/master/bahan/bahan-1/versi', expect.objectContaining({ kodeInternal: expect.anything() }));
  });

  it('autofills hidden references and item rows from a parent lookup', async () => {
    apiRequest.mockImplementation((endpoint: string, body?: unknown) => {
      if (endpoint === '/pengadaan/kebutuhan') return Promise.resolve({ items: [{ id: 'need-1', bahanId: 'bahan-1', bahanNama: 'Beras', kebutuhanPo: '11', resepId: 'resep-1' }], total: 1, limit: 50, offset: 0 });
      if (endpoint === '/pengadaan/po') return Promise.resolve(body);
      return Promise.reject(new Error('Unexpected endpoint'));
    });
    const onSaved = vi.fn();
    render(<QueryClientProvider client={new QueryClient()}><RecordForm screen={poScreen} onSaved={onSaved} onCancel={() => undefined} /></QueryClientProvider>);
    const user = userEvent.setup();
    await screen.findByRole('option', { name: 'Beras' });
    await user.selectOptions(screen.getByLabelText(/Kebutuhan/), 'need-1');
    expect(screen.getByLabelText(/Bahan/)).toHaveValue('bahan-1');
    expect(screen.getByLabelText(/Jumlah/)).toHaveValue(11);
    await user.type(screen.getByLabelText(/Harga/), '15000');
    await user.click(screen.getByRole('button', { name: 'Simpan' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(apiRequest).toHaveBeenCalledWith('/pengadaan/po', { kebutuhanId: 'need-1', resepId: 'resep-1', items: [{ bahanId: 'bahan-1', quantity: '11', unitPriceRupiah: 15000 }] });
  });

  it('uses remaining PO quantity and omits completed items for receipt defaults', async () => {
    const receiptScreen: ScreenConfig = {
      key: 'receipt-test', group: 'Gudang', title: 'Penerimaan', description: 'Test', path: '/receipt-test', endpoint: '/gudang/penerimaan', permission: 'receipt', columns: [],
      fields: [{ key: 'sumberId', label: 'PO', type: 'lookup', required: true, lookup: { endpoint: '/pengadaan/po', labelKey: 'nomor', mapRepeater: { target: 'items', source: 'receiptProgress', positiveField: 'remainingQuantity', fields: { bahanId: 'bahanId', quantity: 'remainingQuantity' } } } }],
       repeaters: [{ key: 'items', label: 'Item', addLabel: 'Tambah', fields: [{ key: 'bahanId', label: 'Bahan', required: true }, { key: 'quantity', label: 'Jumlah', type: 'decimal', required: true }, { key: 'batchCode', label: 'Batch', required: true }] }],
    };
    apiRequest.mockImplementation((endpoint: string, body?: unknown) => {
      if (endpoint === '/pengadaan/po') return Promise.resolve({ items: [{ id: 'po-1', nomor: 'PO-1', receiptProgress: [{ bahanId: 'b1', remainingQuantity: '7' }, { bahanId: 'b2', remainingQuantity: '0' }] }], total: 1, limit: 50, offset: 0 });
      if (endpoint === '/gudang/penerimaan') return Promise.resolve(body);
      return Promise.reject(new Error('Unexpected endpoint'));
    });
    render(<QueryClientProvider client={new QueryClient()}><RecordForm screen={receiptScreen} onSaved={() => undefined} onCancel={() => undefined} /></QueryClientProvider>);
    const user = userEvent.setup();
    await screen.findByRole('option', { name: 'PO-1' });
    await user.selectOptions(screen.getByLabelText('PO *'), 'po-1');
    expect(screen.getAllByLabelText(/Bahan/)).toHaveLength(1);
    expect(screen.getByLabelText(/Jumlah/)).toHaveValue(7);
  });

  it('prepopulates and patches a mutable master with If-Match version',async()=>{const config:ScreenConfig={key:'supplier-test',group:'Master data',title:'Pemasok',description:'Test',path:'/supplier',endpoint:'/master/pemasok',permission:'master',columns:[],recordMutation:'PATCH',fields:[{key:'nama',label:'Nama',required:true},{key:'jenis',label:'Jenis',required:true}]};apiRequest.mockResolvedValue({});const onSaved=vi.fn();render(<QueryClientProvider client={new QueryClient()}><RecordForm screen={config} record={{id:'supplier-1',version:3,nama:'Lama',jenis:'PEMASOK'}} onSaved={onSaved} onCancel={()=>undefined}/></QueryClientProvider>);const user=userEvent.setup();expect(screen.getByLabelText('Nama *')).toHaveValue('Lama');await user.clear(screen.getByLabelText('Nama *'));await user.type(screen.getByLabelText('Nama *'),'Baru');await user.click(screen.getByRole('button',{name:'Simpan'}));await waitFor(()=>expect(onSaved).toHaveBeenCalled());expect(apiRequest).toHaveBeenCalledWith('/master/pemasok/supplier-1',{nama:'Baru',jenis:'PEMASOK'},3);});

  it('submits a complete new version for versioned master data',async()=>{const config:ScreenConfig={key:'het-test',group:'Master data',title:'HET',description:'Test',path:'/het',endpoint:'/master/het',permission:'master',columns:[],recordMutation:'VERSION',fields:[{key:'komoditas',label:'Komoditas',required:true},{key:'hargaRupiah',label:'Harga',type:'money',required:true}]};apiRequest.mockResolvedValue({});render(<QueryClientProvider client={new QueryClient()}><RecordForm screen={config} record={{id:'het-1',version:1,komoditas:'Beras',hargaRupiah:15000}} onSaved={()=>undefined} onCancel={()=>undefined}/></QueryClientProvider>);const user=userEvent.setup();await user.clear(screen.getByLabelText('Harga *'));await user.type(screen.getByLabelText('Harga *'),'16000');await user.click(screen.getByRole('button',{name:'Simpan'}));await waitFor(()=>expect(apiRequest).toHaveBeenCalledWith('/master/het/het-1/versi',{komoditas:'Beras',hargaRupiah:16000}));});

  it('mengisi dan mengirim rentang kebutuhan zat gizi sebagai objek backend', async () => {
    const config = screens.find((item) => item.key === 'target-gizi')!;
    apiRequest.mockImplementation((endpoint: string, body?: unknown) => endpoint.includes('/master/profil-porsi')
      ? Promise.resolve({ items: [{ id: 'portion-small', nama: 'Porsi kecil', kode: 'KECIL' }], total: 1, limit: 50, offset: 0 })
      : Promise.resolve(body));
    render(<QueryClientProvider client={new QueryClient()}><RecordForm screen={config} record={{ id: 'target-1', version: 1, nama: 'Target kecil', profilPorsiId: 'portion-small', berlakuDari: '2026-07-01', sumber: 'Pedoman sintetis', referensiSumber: 'Dokumen uji', target: { energiKkal: { min: '400', max: '500', unit: 'KKAL' }, proteinG: { min: '10', unit: 'G' } } }} onSaved={() => undefined} onCancel={() => undefined} /></QueryClientProvider>);
    expect(screen.getByLabelText('Energi minimum')).toHaveValue(400);
    expect(screen.getByLabelText('Energi maksimum')).toHaveValue(500);
    expect(screen.getByLabelText('Protein minimum (g)')).toHaveValue(10);
    await userEvent.click(screen.getByRole('button', { name: 'Simpan' }));
    await waitFor(() => expect(apiRequest).toHaveBeenCalledWith('/master/target-gizi/target-1/versi', expect.objectContaining({
      target: { energiKkal: { min: '400', max: '500', unit: 'KKAL' }, proteinG: { min: '10', unit: 'G' } },
    })));
  });

  it('mengirim beberapa kombinasi profil penerima dan profil porsi', async () => {
    const config = screens.find((item) => item.key === 'penerima')!;
    apiRequest.mockImplementation((endpoint: string, body?: unknown) => {
      if (endpoint === '/master/profil-penerima') return Promise.resolve({ items: [{ id: 'recipient-toddler', nama: 'Balita', kode: 'BALITA' }, { id: 'recipient-school', nama: 'SD kelas 1–3', kode: 'SD_1_3' }], total: 2, limit: 50, offset: 0 });
      if (endpoint === '/master/profil-porsi') return Promise.resolve({ items: [{ id: 'portion-small', nama: 'Porsi kecil', kode: 'KECIL' }, { id: 'portion-large', nama: 'Porsi besar', kode: 'BESAR' }], total: 2, limit: 50, offset: 0 });
      if (endpoint === '/master/penerima') return Promise.resolve(body);
      return Promise.reject(new Error('Unexpected endpoint'));
    });
    const onSaved = vi.fn();
    render(<QueryClientProvider client={new QueryClient()}><RecordForm screen={config} onSaved={onSaved} onCancel={() => undefined} /></QueryClientProvider>);
    const user = userEvent.setup();
    await screen.findByRole('option', { name: 'Balita - BALITA' });
    await user.type(screen.getByLabelText('Nama kelompok/lokasi *'), 'Kelompok sintetis');
    await user.selectOptions(screen.getByLabelText('Waktu makan *'), 'SIANG');
    await user.type(screen.getByLabelText('Berlaku dari *'), '2026-07-14');
    await user.selectOptions(screen.getByLabelText('Profil penerima *'), 'recipient-toddler');
    await user.selectOptions(screen.getByLabelText('Profil porsi *'), 'portion-small');
    await user.type(screen.getByLabelText('Jumlah terdaftar *'), '40');
    await user.click(screen.getByRole('button', { name: '+ Tambah profil penerima' }));
    const recipientProfiles = screen.getAllByLabelText('Profil penerima *');
    const portionProfiles = screen.getAllByLabelText('Profil porsi *');
    const counts = screen.getAllByLabelText('Jumlah terdaftar *');
    await user.selectOptions(recipientProfiles[1], 'recipient-school');
    await user.selectOptions(portionProfiles[1], 'portion-large');
    await user.type(counts[1], '60');
    await user.click(screen.getByRole('button', { name: 'Simpan' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(apiRequest).toHaveBeenCalledWith('/master/penerima', { kelompok: 'Kelompok sintetis', waktuMakan: 'SIANG', berlakuDari: '2026-07-14', alokasiPorsi: [
      { profilPenerimaId: 'recipient-toddler', profilPorsiId: 'portion-small', jumlahTerdaftar: 40 },
      { profilPenerimaId: 'recipient-school', profilPorsiId: 'portion-large', jumlahTerdaftar: 60 },
    ] });
  });

  it('membuka komposisi penerima hasil backfill saat membuat versi data lama', async () => {
    const config = screens.find((item) => item.key === 'penerima')!;
    apiRequest.mockImplementation((endpoint: string, body?: unknown) => {
      if (endpoint === '/master/profil-penerima') return Promise.resolve({ items: [{ id: 'recipient-unclassified', nama: 'Belum diklasifikasikan', kode: 'BELUM_DIKLASIFIKASIKAN' }], total: 1, limit: 50, offset: 0 });
      if (endpoint === '/master/profil-porsi') return Promise.resolve({ items: [{ id: 'portion-small', nama: 'Porsi kecil', kode: 'KECIL' }], total: 1, limit: 50, offset: 0 });
      return Promise.resolve(body);
    });
    render(<QueryClientProvider client={new QueryClient()}><RecordForm screen={config} record={{ id: 'recipient-1', version: 1, kelompok: 'SD', waktuMakan: 'SIANG', berlakuDari: '2026-07-01', alokasiPorsi: [{ profilPenerimaId: 'recipient-unclassified', profilPorsiId: 'portion-small', jumlahTerdaftar: 25 }] }} onSaved={() => undefined} onCancel={() => undefined} /></QueryClientProvider>);
    expect(screen.getByLabelText('Jumlah terdaftar *')).toHaveValue(25);
    await userEvent.click(screen.getByRole('button', { name: 'Simpan' }));
    await waitFor(() => expect(apiRequest).toHaveBeenCalledWith('/master/penerima/recipient-1/versi', {
      kelompok: 'SD', waktuMakan: 'SIANG', berlakuDari: '2026-07-01',
      alokasiPorsi: [{ profilPenerimaId: 'recipient-unclassified', profilPorsiId: 'portion-small', jumlahTerdaftar: 25 }],
    }));
  });

  it('hanya mengizinkan pengisian nilai dari baris setting yang sudah ditentukan', async () => {
    const config = screens.find((item) => item.key === 'setting')!;
    apiRequest.mockResolvedValue({});
    const onSaved = vi.fn();
    render(<QueryClientProvider client={new QueryClient()}><RecordForm screen={config} record={{ id: 'setting-service-days', key: 'serviceDays', nama: 'Hari layanan', kegunaan: 'Menentukan hari layanan dapur.', value: undefined, version: 0 }} onSaved={onSaved} onCancel={() => undefined} /></QueryClientProvider>);
    const user = userEvent.setup();

    expect(screen.queryByLabelText('Nama setting *')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Jenis pengaturan *')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Nama pengaturan')).toHaveValue('Hari layanan');
    expect(screen.getByLabelText('Nama pengaturan')).toHaveAttribute('readonly');
    expect(screen.getByText(/Menentukan hari yang dihitung sebagai hari layanan dapur/)).toBeInTheDocument();

    await user.click(screen.getByLabelText('Sen'));
    await user.click(screen.getByLabelText('Jum'));
    await user.type(screen.getByLabelText('Berlaku dari *'), '2026-11-12');
    await user.type(screen.getByLabelText('Alasan perubahan *'), 'Kalender layanan disahkan');
    await user.click(screen.getByRole('button', { name: 'Simpan versi pengaturan' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(apiRequest).toHaveBeenCalledWith('/fondasi/setting', {
      key: 'serviceDays', value: ['Sen', 'Jum'], reason: 'Kalender layanan disahkan', effectiveFrom: '2026-11-12',
    });
  });

  it('menyimpan stok minimum dari halaman Gudang tanpa mengubah identitas bahan', async () => {
    const config = screens.find((item) => item.key === 'stock-minimum')!;
    apiRequest.mockResolvedValue({});
    const onSaved = vi.fn();
    render(<QueryClientProvider client={new QueryClient()}><RecordForm screen={config} record={{ id: 'stock-minimum-bahan-1', key: 'stockMinimum:00000000-0000-4000-8000-000000000001', nama: 'Stok minimum: Beras', bahanNama: 'Beras', value: undefined, version: 0 }} onSaved={onSaved} onCancel={() => undefined} /></QueryClientProvider>);
    const user = userEvent.setup();

    expect(screen.getByLabelText('Bahan')).toHaveValue('Beras');
    expect(screen.getByLabelText('Bahan')).toHaveAttribute('readonly');
    await user.type(screen.getByLabelText('Nilai stok minimum *'), '25.5');
    await user.type(screen.getByLabelText('Berlaku dari *'), '2026-11-13');
    await user.type(screen.getByLabelText('Alasan perubahan *'), 'Kebutuhan pengaman persediaan');
    await user.click(screen.getByRole('button', { name: 'Simpan versi pengaturan' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(apiRequest).toHaveBeenCalledWith('/fondasi/setting/stok-minimum', {
      key: 'stockMinimum:00000000-0000-4000-8000-000000000001', value: '25.5', reason: 'Kebutuhan pengaman persediaan', effectiveFrom: '2026-11-13',
    });
  });
});
