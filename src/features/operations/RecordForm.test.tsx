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
    },
  };
});

const recipeScreen: ScreenConfig = {
  key: 'resep-test', group: 'Perencanaan', title: 'Resep', description: 'Test', path: '/resep-test', endpoint: '/perencanaan/resep', permission: 'recipe', columns: [],
  fields: [{ key: 'nama', label: 'Nama resep', required: true }],
  repeaters: [{ key: 'ingredients', label: 'Bahan dan gramasi', addLabel: 'Tambah bahan', fields: [
    { key: 'bahanId', label: 'Bahan', type: 'lookup', required: true, lookup: { endpoint: '/master/bahan', labelKey: 'nama', secondaryKey: 'kodeInternal', searchable: true } },
    { key: 'jenis', label: 'Jenis', type: 'select', required: true, options: ['BAHAN', 'BUMBU'], optionLabels: { BAHAN: 'Bahan Pokok', BUMBU: 'Bumbu' } },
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

  it('loads lookups and serializes repeated rows without raw JSON', async () => {
    apiRequest.mockImplementation((endpoint: string, body?: unknown) => {
      if (endpoint === '/master/bahan') return Promise.resolve({ items: [{ id: 'bahan-1', nama: 'Beras', kodeInternal: 'BRS' }], total: 1, limit: 50, offset: 0 });
      if (endpoint === '/perencanaan/resep') return Promise.resolve(body);
      return Promise.reject(new Error('Unexpected endpoint'));
    });
    const onSaved = vi.fn();
    render(<QueryClientProvider client={new QueryClient()}><RecordForm screen={recipeScreen} onSaved={onSaved} onCancel={() => undefined} /></QueryClientProvider>);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText(/Nama resep/), 'Nasi');
    await user.selectOptions(await screen.findByLabelText(/Bahan \*/), 'bahan-1');
    await user.selectOptions(screen.getByLabelText(/Jenis/), 'BAHAN');
    await user.type(screen.getByLabelText(/Kecil/), '50');
    await user.type(screen.getByLabelText(/Besar/), '75');
    await user.click(screen.getByRole('button', { name: 'Simpan' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(apiRequest).toHaveBeenCalledWith('/perencanaan/resep', {
      nama: 'Nasi', ingredients: [{ bahanId: 'bahan-1', jenis: 'BAHAN', gramBersihKecil: '50', gramBersihBesar: '75' }],
    });
  });

  it('menyediakan pencarian bahan dan hanya menampilkan jenis Bahan Pokok atau Bumbu', async () => {
    apiRequest.mockResolvedValue({ items: [{ id: 'bahan-1', nama: 'Beras', kodeInternal: 'BRS' }], total: 1, limit: 50, offset: 0 });
    render(<QueryClientProvider client={new QueryClient()}><RecordForm screen={recipeScreen} onSaved={() => undefined} onCancel={() => undefined} /></QueryClientProvider>);
    const user = userEvent.setup();
    expect(await screen.findByRole('option', { name: 'Beras - BRS' })).toBeVisible();
    expect(screen.getByRole('option', { name: 'Bahan Pokok' })).toHaveValue('BAHAN');
    expect(screen.getByRole('option', { name: 'Bumbu' })).toHaveValue('BUMBU');
    expect(screen.queryByRole('option', { name: /Penyedap/i })).not.toBeInTheDocument();
    await user.type(screen.getByRole('searchbox', { name: 'Cari Bahan' }), 'beras');
    await waitFor(() => expect(apiRequest).toHaveBeenLastCalledWith('/master/bahan', undefined, 'limit=50&offset=0&q=beras'));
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

  it('melengkapi kandungan gizi sebagai versi baru bahan existing', async () => {
    const config = screens.find((item) => item.key === 'gizi')!;
    apiRequest.mockImplementation((endpoint: string, body?: unknown) => {
      if (endpoint === '/master/bahan' && body === undefined) return Promise.resolve({ items: [{ id: 'bahan-1', kodeInternal: 'BRS', nama: 'Beras', kategori: 'MENTAH', bddPersen: '100', sumberGizi: 'MANUAL' }], total: 1, limit: 50, offset: 0 });
      if (endpoint === '/master/bahan/bahan-1/versi') return Promise.resolve(body);
      return Promise.reject(new Error('Unexpected endpoint'));
    });
    const onSaved = vi.fn();
    render(<QueryClientProvider client={new QueryClient()}><RecordForm screen={config} onSaved={onSaved} onCancel={() => undefined} /></QueryClientProvider>);
    const user = userEvent.setup();
    await screen.findByRole('option', { name: 'Beras - BRS' });
    await user.selectOptions(screen.getByLabelText('Bahan pokok existing *'), 'bahan-1');
    expect(screen.getByRole('option', { name: 'Bahan Mentah' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Siap Saji' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'OLAHAN' })).not.toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'MASAKAN' })).not.toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Sumber kandungan gizi *'), 'MANUAL');
    await user.type(screen.getByLabelText('Referensi sumber'), 'Laboratorium contoh');
    await user.type(screen.getByLabelText('Energi per 100 g (kkal)'), '360');
    await user.type(screen.getByLabelText('Protein per 100 g (g)'), '6.8');
    await user.click(screen.getByRole('button', { name: 'Simpan' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(apiRequest).toHaveBeenCalledWith('/master/bahan/bahan-1/versi', {
      nama: 'Beras', kategori: 'MENTAH', bddPersen: '100', sumberGizi: 'MANUAL',
      referensiSumber: 'Laboratorium contoh', energiKkal: '360', proteinG: '6.8',
    });
  });

  it('membuat siklus sebagai urutan hari dan menu yang disetujui', async () => {
    const config = screens.find((item) => item.key === 'siklus-menu')!;
    apiRequest.mockImplementation((endpoint: string, body?: unknown) => {
      if (endpoint === '/perencanaan/menu' && body === undefined) return Promise.resolve({ items: [{ id: 'menu-1', nama: 'Menu A', version: 2, status: 'DISETUJUI' }], total: 1, limit: 50, offset: 0 });
      if (endpoint === '/perencanaan/siklus-menu') return Promise.resolve(body);
      return Promise.reject(new Error('Unexpected endpoint'));
    });
    render(<QueryClientProvider client={new QueryClient()}><RecordForm screen={config} onSaved={() => undefined} onCancel={() => undefined} /></QueryClientProvider>);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Nama siklus *'), 'Siklus A');
    await user.type(screen.getByLabelText('Hari ke- *'), '1');
    await user.selectOptions(await screen.findByLabelText('Menu disetujui *'), 'menu-1');
    await user.click(screen.getByRole('button', { name: 'Simpan' }));
    await waitFor(() => expect(apiRequest).toHaveBeenCalledWith('/perencanaan/siklus-menu', { nama: 'Siklus A', items: [{ hariKe: 1, menuId: 'menu-1' }] }));
  });

  it('mengisi item jadwal dari siklus lalu mengirim tanggal layanan eksplisit', async () => {
    const config = screens.find((item) => item.key === 'jadwal-menu')!;
    apiRequest.mockImplementation((endpoint: string, body?: unknown) => {
      if (endpoint === '/perencanaan/siklus-menu' && body === undefined) return Promise.resolve({ items: [{ id: 'cycle-1', nama: 'Siklus A', version: 3, status: 'DISETUJUI', items: [{ hariKe: 1, menuId: 'menu-1' }] }], total: 1, limit: 50, offset: 0 });
      if (endpoint === '/perencanaan/menu' && body === undefined) return Promise.resolve({ items: [{ id: 'menu-1', nama: 'Menu A', version: 2, status: 'DISETUJUI' }], total: 1, limit: 50, offset: 0 });
      if (endpoint === '/perencanaan/jadwal-menu') return Promise.resolve(body);
      return Promise.reject(new Error('Unexpected endpoint'));
    });
    render(<QueryClientProvider client={new QueryClient()}><RecordForm screen={config} onSaved={() => undefined} onCancel={() => undefined} /></QueryClientProvider>);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Nama jadwal *'), 'Jadwal A');
    await user.selectOptions(await screen.findByLabelText('Siklus menu disetujui *'), 'cycle-1');
    await waitFor(() => expect(screen.getByLabelText('Hari ke- *')).toHaveValue(1));
    await user.type(screen.getByLabelText('Tanggal layanan *'), '2026-07-14');
    await user.click(screen.getByRole('button', { name: 'Simpan' }));
    await waitFor(() => expect(apiRequest).toHaveBeenCalledWith('/perencanaan/jadwal-menu', { nama: 'Jadwal A', siklusMenuId: 'cycle-1', items: [{ hariKe: 1, menuId: 'menu-1', tanggalLayanan: '2026-07-14' }] }));
  });

  it('mempertahankan sumber bahan saat membuka pembaruan gizi dari baris existing', async () => {
    const config = screens.find((item) => item.key === 'gizi')!;
    apiRequest.mockImplementation((endpoint: string, body?: unknown) => endpoint === '/master/bahan' && body === undefined
      ? Promise.resolve({ items: [{ id: 'bahan-1', kodeInternal: 'BRS', nama: 'Beras', kategori: 'MENTAH', bddPersen: '100', sumberGizi: 'TKPI', kodeTkpi: 'TKPI-1' }], total: 1, limit: 50, offset: 0 })
      : Promise.resolve(body));
    render(<QueryClientProvider client={new QueryClient()}><RecordForm screen={config} record={{ id: 'bahan-1', version: 2, kodeInternal: 'BRS', nama: 'Beras', kategori: 'MENTAH', bddPersen: '100', sumberGizi: 'TKPI', kodeTkpi: 'TKPI-1' }} onSaved={() => undefined} onCancel={() => undefined} /></QueryClientProvider>);
    expect(screen.getByLabelText('Bahan pokok existing *')).toHaveValue('bahan-1');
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

  it('menampilkan seluruh ukuran porsi otomatis dengan nilai awal 0 saat tambah', async () => {
    const config = screens.find((item) => item.key === 'penerima')!;
    apiRequest.mockImplementation((endpoint: string, body?: unknown) => endpoint === '/master/penerima' ? Promise.resolve(body) : Promise.reject(new Error('Unexpected endpoint')));
    const onSaved = vi.fn();
    render(<QueryClientProvider client={new QueryClient()}><RecordForm screen={config} onSaved={onSaved} onCancel={() => undefined} /></QueryClientProvider>);
    const user = userEvent.setup();
    expect(screen.getByText('Porsi Kecil')).toBeInTheDocument();
    expect(screen.getByText('Porsi Besar')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Tambah ukuran porsi/ })).not.toBeInTheDocument();
    const counts = screen.getAllByLabelText('Jumlah terdaftar *');
    expect(counts).toHaveLength(2);
    expect(counts[0]).toHaveValue(0);
    expect(counts[1]).toHaveValue(0);
    await user.type(screen.getByLabelText('Kelompok AKG *'), 'SMP'); await user.selectOptions(screen.getByLabelText('Waktu makan *'), 'SIANG'); await user.type(screen.getByLabelText('Berlaku dari *'), '2026-07-14');
    await user.clear(counts[0]); await user.type(counts[0], '40'); await user.clear(counts[1]); await user.type(counts[1], '60'); await user.click(screen.getByRole('button', { name: 'Simpan' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(apiRequest).toHaveBeenCalledWith('/master/penerima', { kelompok: 'SMP', waktuMakan: 'SIANG', berlakuDari: '2026-07-14', alokasiPorsi: [{ ukuranPorsi: 'KECIL', jumlahTerdaftar: 40 }, { ukuranPorsi: 'BESAR', jumlahTerdaftar: 60 }] });
  });

  it('melengkapi ukuran yang belum ada dengan 0 saat membuat versi penerima lama', async () => {
    const config = screens.find((item) => item.key === 'penerima')!;
    apiRequest.mockResolvedValue({});
    render(<QueryClientProvider client={new QueryClient()}><RecordForm screen={config} record={{ id: 'recipient-1', version: 1, kelompok: 'SD', waktuMakan: 'SIANG', berlakuDari: '2026-07-01', porsi: 'KECIL', jumlahTerdaftar: 25 }} onSaved={() => undefined} onCancel={() => undefined} /></QueryClientProvider>);
    const counts = screen.getAllByLabelText('Jumlah terdaftar *');
    expect(counts[0]).toHaveValue(25);
    expect(counts[1]).toHaveValue(0);
    await userEvent.click(screen.getByRole('button', { name: 'Simpan' }));
    await waitFor(() => expect(apiRequest).toHaveBeenCalledWith('/master/penerima/recipient-1/versi', {
      kelompok: 'SD', waktuMakan: 'SIANG', berlakuDari: '2026-07-01',
      alokasiPorsi: [{ ukuranPorsi: 'KECIL', jumlahTerdaftar: 25 }, { ukuranPorsi: 'BESAR', jumlahTerdaftar: 0 }],
    }));
  });
});
