import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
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
      create: (endpoint: string, body: unknown, _key?: string, direct?: boolean) => endpoint === '/master/bdd-operasional' && direct ? apiRequest(endpoint, body, { direct: true }) : apiRequest(endpoint, body),
      patch: (endpoint:string,id:string,version:number,body:unknown)=>apiRequest(`${endpoint}/${id}`,body,version),
      version: (endpoint:string,id:string,body:unknown,direct?:boolean)=>direct?apiRequest(`${endpoint}/${id}/versi`,body,{ direct: true }):apiRequest(`${endpoint}/${id}/versi`,body),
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

  it.each(['pengiriman', 'sisa-pangan'])('memilih penerima sesuai tanggal pada %s dan membuang pilihan lama saat tanggal berubah', async (key) => {
    const config = screens.find((item) => item.key === key)!;
    const user = userEvent.setup();
    const recipient = { id: 'r1', kelompok: 'SMP Uji', lokasi: 'Blok A', waktuMakan: 'PAGI', terdaftar: 25, alokasiPorsi: [{ ukuranPorsi: 'KECIL', jumlahTerdaftar: 25 }] };
    apiRequest.mockResolvedValue({ items: [recipient], total: 1 });
    render(<QueryClientProvider client={new QueryClient()}><RecordForm screen={config} onSaved={() => undefined} onCancel={() => undefined} /></QueryClientProvider>);
    const date = screen.getByLabelText(/Tanggal/);
    expect(screen.getByRole('combobox')).toBeDisabled();
    fireEvent.change(date, { target: { value: '2026-07-14' } });
    await user.click(screen.getByRole('combobox'));
    await user.click(await screen.findByRole('option', { name: /SMP Uji.*Blok A/ }));
    if (key === 'pengiriman') {
      expect(screen.getByText('25 penerima terdaftar')).toBeVisible();
      await user.type(screen.getByLabelText(/Jumlah porsi/), '20');
      expect(screen.queryByLabelText(/Alasan pengalihan/)).toBeNull();
      await user.type(screen.getByLabelText(/Porsi dialihkan/), '2');
      expect(screen.getByLabelText(/Alasan pengalihan/)).toBeRequired();
      await user.type(screen.getByLabelText(/Alasan pengalihan/), 'Uji');
      await user.clear(screen.getByLabelText(/Porsi dialihkan/));
    } else {
      for (const input of screen.getAllByRole('spinbutton')) await user.type(input, '0');
    }
    await user.click(screen.getByRole('button', { name: 'Simpan' }));
    expect(apiRequest).toHaveBeenCalledWith(config.endpoint, expect.objectContaining({ penerimaId: 'r1', kelompok: 'SMP Uji', tanggal: '2026-07-14' }));
    expect(apiRequest.mock.calls.find(([endpoint]) => endpoint === config.endpoint)?.[1]).not.toHaveProperty('alasanPengalihan');
    fireEvent.change(date, { target: { value: '2026-07-15' } });
    expect(screen.getByRole('combobox')).toHaveValue('');
    expect(screen.getByText(/Tanggal berubah/)).toBeVisible();
  });

  it('menyalin batas gizi tanpa membawa sumber, profil, atau tanggal lama', () => {
    const config = screens.find((item) => item.key === 'target-gizi')!;
    render(<QueryClientProvider client={new QueryClient()}><RecordForm screen={config} copySource={{ id: 'source', profilPorsiId: 'p1', profilPorsiNama: 'Kecil', berlakuDari: '2026-01-01', sumber: 'Lama', target: { proteinG: { min: '15', unit: 'G' } } }} onSaved={() => undefined} onCancel={() => undefined} /></QueryClientProvider>);
    expect(screen.getByLabelText('Protein minimum (g)')).toHaveValue(15);
    expect(screen.getByLabelText(/Berlaku dari/)).toHaveValue('');
    expect(screen.getByLabelText(/^Sumber/)).toHaveValue('');
    expect(screen.queryByDisplayValue('p1')).toBeNull();
  });

  it('menyalin menu tanpa membawa tanggal layanan dan periode lama', () => {
    const config = screens.find((item) => item.key === 'jadwal-menu')!;
    render(<QueryClientProvider client={new QueryClient()}><RecordForm screen={config} copySource={{ id: 'source', nama: 'Jadwal uji', tanggalMulai: '2026-01-01', items: [{ menuId: 'm1', tanggalLayanan: '2026-01-01' }] }} onSaved={() => undefined} onCancel={() => undefined} /></QueryClientProvider>);
    expect(screen.getByLabelText(/Tanggal mulai periode/)).toHaveValue('');
    expect(screen.getByLabelText(/Tanggal layanan/)).toHaveValue('');
    expect(screen.getByLabelText(/Nama jadwal/)).toHaveValue('');
  });

  it('menghubungkan ringkasan kolom wajib ke input dan mempertahankan angka yang sudah diisi', async () => {
    const config = screens.find((item) => item.key === 'suhu')!;
    const user = userEvent.setup();
    render(<QueryClientProvider client={new QueryClient()}><RecordForm screen={config} onSaved={() => undefined} onCancel={() => undefined} /></QueryClientProvider>);
    await user.type(screen.getByRole('spinbutton'), '3.5');
    await user.click(screen.getByRole('button', { name: 'Simpan' }));
    await user.click(screen.getByRole('button', { name: 'Tanggal: wajib diisi.' }));
    expect(screen.getByLabelText(/Tanggal/)).toHaveFocus();
    expect(screen.getByRole('spinbutton')).toHaveValue(3.5);
    expect(apiRequest).not.toHaveBeenCalled();
  });

  it('mengirim dua sumber kebutuhan pada baris PO terpisah dan menampilkan sisa dari backend', async () => {
    const config = screens.find((item) => item.key === 'po')!;
    const user = userEvent.setup();
    apiRequest.mockImplementation(async (endpoint: string) => ({ items: endpoint === '/pengadaan/kebutuhan' ? [
      { id: 'need', bahanId: 'a', bahanNama: 'Beras', satuan: 'kg', kebutuhanPo: '10', jumlahDipesan: '6', jumlahDraf: '1', sisaKebutuhan: '4', satuanRingkasan: 'kg' },
    ] : endpoint === '/pengadaan/kebutuhan-terpublikasi' ? [
      { id: 'pub', bahanId: 'b', bahanNama: 'Gula', satuanDisetujui: 'kg', kebutuhanTotalGram: '1000', gramPerSatuan: '1000', satuanRingkasan: 'g', jumlahDipesan: '0', jumlahDraf: '0', sisaKebutuhan: '1000' },
    ] : [{ id: 'vendor', nama: 'Pemasok uji' }], total: 1 }));
    render(<QueryClientProvider client={new QueryClient()}><RecordForm screen={config} onSaved={() => undefined} onCancel={() => undefined} /></QueryClientProvider>);
    fireEvent.change(screen.getByLabelText(/^Tanggal/), { target: { value: '2026-07-14' } });
    await screen.findByRole('option', { name: 'Pemasok uji', hidden: true });
    await user.selectOptions(screen.getByLabelText('Pemasok *'), 'vendor');
    await user.click(screen.getByRole('combobox', { name: 'Kebutuhan bahan *' }));
    await user.click(await screen.findByRole('option', { name: /Beras/ }));
    expect(screen.getByText('Dipesan: 6 kg · Draf: 1 kg · Sisa: 4 kg')).toBeVisible();
    await user.click(screen.getByRole('button', { name: /Tambah item/ }));
    await user.selectOptions(screen.getAllByLabelText('Sumber kebutuhan')[1], 'published');
    await user.click(screen.getAllByRole('combobox', { name: 'Kebutuhan bahan *' })[1]);
    await user.click(await screen.findByRole('option', { name: /Gula/ }));
    const amounts = screen.getAllByLabelText(/Jumlah \(kg\)/);
    const prices = screen.getAllByLabelText(/Harga satuan/);
    for (const [i, amount] of amounts.entries()) { await user.type(amount, '1'); await user.type(prices[i], '1000'); }
    await user.click(screen.getByRole('button', { name: 'Simpan' }));
    expect(apiRequest).toHaveBeenCalledWith('/pengadaan/po', expect.objectContaining({ items: [
      { kebutuhanId: 'need', bahanId: 'a', satuan: 'kg', quantity: '1', unitPriceRupiah: 1000 },
      { kebutuhanPublikasiId: 'pub', bahanId: 'b', satuan: 'kg', quantity: '1', unitPriceRupiah: 1000 },
    ] }));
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
    const menuName = screen.getByLabelText('Nama menu *');
    expect(menuName).toHaveAttribute('type', 'text');
    await user.type(menuName, 'Menu Selasa - Protein Tinggi');
    const note = screen.getByLabelText('Catatan menu');
    expect(note.tagName).toBe('TEXTAREA');
    await user.type(note, 'Tanpa sambal untuk penerima tertentu.');
    expect(await screen.findByRole('checkbox', { name: /Nasi/ })).toBeVisible();
    expect(screen.getByRole('checkbox', { name: /Ayam/ })).toBeVisible();
    expect(screen.queryByRole('checkbox', { name: /Tempe/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: /Nasi/ }));
    await user.click(screen.getByRole('checkbox', { name: /Ayam/ }));
    await user.click(screen.getByRole('button', { name: 'Simpan' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(apiRequest).toHaveBeenCalledWith('/perencanaan/menu', {
      nama: 'Menu Selasa - Protein Tinggi',
      catatan: 'Tanpa sambal untuk penerima tertentu.',
      resepIds: ['resep-1', 'resep-2'],
    });
  });

  it('mengarahkan penyesuaian gizi bahan ke Kalkulasi Menu', async () => {
    const config = screens.find((item) => item.key === 'menu')!;
    apiRequest.mockImplementation((endpoint: string, body?: unknown) => {
      if (endpoint === '/perencanaan/resep' && body === undefined) return Promise.resolve({ items: [{ id: 'resep-1', nama: 'Nasi', version: 1, status: 'DISETUJUI' }], total: 1, limit: 50, offset: 0 });
      if (endpoint === '/master/profil-porsi' && body === undefined) return Promise.resolve({ items: [{ id: 'profil-kecil', nama: 'Porsi kecil', kode: 'KECIL' }], total: 1, limit: 50, offset: 0 });
      if (endpoint === '/perencanaan/menu') return Promise.resolve(body);
      return Promise.reject(new Error(`Unexpected endpoint ${endpoint}`));
    });
    const onSaved = vi.fn();
    render(<QueryClientProvider client={new QueryClient()}><RecordForm screen={config} onSaved={onSaved} onCancel={() => undefined} /></QueryClientProvider>);
    const user = userEvent.setup();
    expect(screen.getByText('Snapshot gizi versi Menu')).toBeVisible();
    await user.type(screen.getByLabelText('Nama menu *'), 'Menu snapshot sintetis');
    await user.click(await screen.findByRole('checkbox', { name: /Nasi/ }));
    expect(screen.queryByRole('button', { name: /Tambah penyesuaian gizi/ })).not.toBeInTheDocument();
    expect(screen.getByText(/Penyesuaian nilai gizi dilakukan per bahan pada tab Gizi Kalkulasi Menu/)).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Simpan' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(apiRequest).toHaveBeenCalledWith('/perencanaan/menu', {
      nama: 'Menu snapshot sintetis', resepIds: ['resep-1'],
    });
    expect(apiRequest.mock.calls.some(([endpoint]) => endpoint === '/master/bahan' && apiRequest.mock.calls.length > 0)).toBe(false);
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
    expect(screen.getByRole('option', { name: 'Mentah / perlu diolah', hidden: true })).toHaveValue('MENTAH');
    expect(screen.getByRole('option', { name: 'Siap saji / langsung dikonsumsi', hidden: true })).toHaveValue('SIAP_SAJI');
    expect(screen.getByRole('option', { name: 'Bahan Pokok', hidden: true })).toHaveValue('BAHAN');
    expect(screen.getByRole('option', { name: 'Bumbu', hidden: true })).toHaveValue('BUMBU');
    expect(screen.getByText('Komposisi zat gizi')).toBeInTheDocument();
    expect(screen.getByText(/TKPI 2020 F3:Z3/)).toBeInTheDocument();
    await user.type(screen.getByLabelText('Nama bahan pokok *'), 'Tahu putih');
    await user.selectOptions(screen.getByLabelText('Kondisi konsumsi *'), 'MENTAH');
    await user.selectOptions(screen.getByLabelText('Kelompok bahan pada resep *'), 'BAHAN');
    await user.type(screen.getByLabelText('BDD referensi (%) *'), '100');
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
    expect(screen.getByLabelText('Nama bahan pokok *')).toBeEnabled();
    await user.clear(screen.getByLabelText('Nama bahan pokok *'));
    await user.type(screen.getByLabelText('Nama bahan pokok *'), 'Tempe kedelai');
    const energy = screen.getByLabelText('Energi');
    await user.clear(energy);
    await user.type(energy, '195');
    await user.click(screen.getByRole('button', { name: 'Simpan' }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(apiRequest).toHaveBeenCalledWith('/master/bahan/bahan-1/versi', expect.objectContaining({ nama: 'Tempe kedelai', energiKkal: '195', proteinG: '20' }));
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
    const existingIngredient = await screen.findByRole('combobox', { name: 'Cari dan pilih Bahan pokok yang sudah ada *' });
    await user.type(existingIngredient, 'Beras');
    await screen.findByRole('option', { name: 'Beras - BRS' });
    await user.selectOptions(screen.getByLabelText('Bahan pokok yang sudah ada *'), 'bahan-1');
    expect(screen.getByRole('option', { name: 'Mentah / perlu diolah', hidden: true })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Siap saji / langsung dikonsumsi', hidden: true })).toBeInTheDocument();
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

  it('langsung memperbarui bahan terpilih tanpa menampilkan pemilih bahan utama', async () => {
    const config = screens.find((item) => item.key === 'gizi')!;
    apiRequest.mockImplementation((endpoint: string, body?: unknown) => endpoint === '/master/bahan' && body === undefined
      ? Promise.resolve({ items: [{ id: 'bahan-1', kodeInternal: 'BRS', nama: 'Beras', kategori: 'MENTAH', kelompokBahan: 'BAHAN', bddPersen: '100', sumberGizi: 'TKPI', kodeTkpi: 'TKPI-1' }], total: 1, limit: 50, offset: 0 })
      : Promise.resolve(body));
    render(<QueryClientProvider client={new QueryClient()}><RecordForm screen={config} record={{ id: 'bahan-1', version: 2, kodeInternal: 'BRS', nama: 'Beras', kategori: 'MENTAH', kelompokBahan: 'BAHAN', bddPersen: '100', sumberGizi: 'TKPI', kodeTkpi: 'TKPI-1' }} onSaved={() => undefined} onCancel={() => undefined} /></QueryClientProvider>);
    expect(screen.queryByLabelText('Bahan pokok yang sudah ada *')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Nama bahan makanan *')).toHaveValue('Beras');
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
    await screen.findByRole('option', { name: /Beras.*11/, hidden: true });
    await user.selectOptions(screen.getByLabelText('Kebutuhan *'), 'need-1');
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
    await screen.findByRole('option', { name: 'PO-1', hidden: true });
    await user.selectOptions(screen.getByLabelText('PO *'), 'po-1');
    expect(screen.getAllByLabelText(/Bahan/)).toHaveLength(1);
    expect(screen.getByLabelText(/Jumlah/)).toHaveValue(7);
  });

  it('prepopulates and patches a mutable master with If-Match version',async()=>{const config:ScreenConfig={key:'supplier-test',group:'Master data',title:'Pemasok',description:'Test',path:'/supplier',endpoint:'/master/pemasok',permission:'master',columns:[],recordMutation:'PATCH',fields:[{key:'nama',label:'Nama',required:true},{key:'jenis',label:'Jenis',required:true}]};apiRequest.mockResolvedValue({});const onSaved=vi.fn();render(<QueryClientProvider client={new QueryClient()}><RecordForm screen={config} record={{id:'supplier-1',version:3,nama:'Lama',jenis:'PEMASOK'}} onSaved={onSaved} onCancel={()=>undefined}/></QueryClientProvider>);const user=userEvent.setup();expect(screen.getByLabelText('Nama *')).toHaveValue('Lama');await user.clear(screen.getByLabelText('Nama *'));await user.type(screen.getByLabelText('Nama *'),'Baru');await user.click(screen.getByRole('button',{name:'Simpan'}));await waitFor(()=>expect(onSaved).toHaveBeenCalled());expect(apiRequest).toHaveBeenCalledWith('/master/pemasok/supplier-1',{nama:'Baru',jenis:'PEMASOK'},3);});

  it('submits a complete new version for versioned master data',async()=>{const config:ScreenConfig={key:'het-test',group:'Master data',title:'HET',description:'Test',path:'/het',endpoint:'/master/het',permission:'master',columns:[],recordMutation:'VERSION',fields:[{key:'komoditas',label:'Komoditas',required:true},{key:'hargaRupiah',label:'Harga',type:'money',required:true}]};apiRequest.mockResolvedValue({});render(<QueryClientProvider client={new QueryClient()}><RecordForm screen={config} record={{id:'het-1',version:1,komoditas:'Beras',hargaRupiah:15000}} onSaved={()=>undefined} onCancel={()=>undefined}/></QueryClientProvider>);const user=userEvent.setup();await user.clear(screen.getByLabelText('Harga *'));await user.type(screen.getByLabelText('Harga *'),'16000');await user.click(screen.getByRole('button',{name:'Simpan'}));await waitFor(()=>expect(apiRequest).toHaveBeenCalledWith('/master/het/het-1/versi',{komoditas:'Beras',hargaRupiah:16000}));});

  it('mengunci profil dan mengirim catatan opsional pada versi pagu per porsi', async () => {
    const config = screens.find((item) => item.key === 'pagu-porsi')!;
    apiRequest.mockResolvedValue({});
    render(<QueryClientProvider client={new QueryClient()}><RecordForm screen={config} record={{ id: 'cap-1', version: 2, profilPorsiId: 'portion-small', profilPorsiNama: 'Porsi kecil', paguRupiah: 15000, berlakuDari: '2099-01-01' }} onSaved={() => undefined} onCancel={() => undefined} /></QueryClientProvider>);

    expect(screen.getByLabelText('Profil porsi *')).toHaveValue('Porsi kecil');
    expect(screen.getByLabelText('Profil porsi *')).toHaveAttribute('readonly');
    expect(screen.queryByLabelText('Sumber ketetapan *')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Referensi sumber *')).not.toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Catatan'), 'Ketetapan pagu sintetis');
    await userEvent.click(screen.getByRole('button', { name: 'Simpan' }));

    await waitFor(() => expect(apiRequest).toHaveBeenCalledWith('/master/pagu-porsi/cap-1/versi', {
      profilPorsiId: 'portion-small', paguRupiah: 15000, berlakuDari: '2099-01-01', catatan: 'Ketetapan pagu sintetis',
    }));
  });

  it('mengisi dan mengirim rentang kebutuhan zat gizi sebagai objek backend', async () => {
    const config = screens.find((item) => item.key === 'target-gizi')!;
    apiRequest.mockImplementation((endpoint: string, body?: unknown) => endpoint.includes('/master/profil-porsi')
      ? Promise.resolve({ items: [{ id: 'portion-small', nama: 'Porsi kecil', kode: 'KECIL' }], total: 1, limit: 50, offset: 0 })
      : Promise.resolve(body));
    render(<QueryClientProvider client={new QueryClient()}><RecordForm screen={config} record={{ id: 'target-1', version: 1, nama: 'Target kecil', profilPorsiId: 'portion-small', profilPorsiNama: 'Porsi kecil', berlakuDari: '2026-07-01', alasanBackdate: 'Koreksi periode pedoman sintetis', sumber: 'Pedoman sintetis', referensiSumber: 'Dokumen uji', target: { energiKkal: { min: '400', max: '500', unit: 'KKAL' }, proteinG: { min: '10', unit: 'G' } } }} onSaved={() => undefined} onCancel={() => undefined} /></QueryClientProvider>);
    expect(screen.getByLabelText('Profil porsi *')).toHaveValue('Porsi kecil');
    expect(screen.getByLabelText('Profil porsi *')).toHaveAttribute('readonly');
    expect(screen.queryByRole('combobox', { name: /Profil porsi/ })).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Nama target/)).not.toBeInTheDocument();
    expect(screen.getByLabelText('Batas Energi')).toHaveValue('both');
    expect(screen.getByLabelText('Energi minimum (kkal)')).toHaveValue(400);
    expect(screen.getByLabelText('Energi maksimum (kkal)')).toHaveValue(500);
    expect(screen.getByLabelText('Protein minimum (g)')).toHaveValue(10);
    await userEvent.click(screen.getByRole('button', { name: 'Simpan' }));
    await waitFor(() => expect(apiRequest).toHaveBeenCalledWith('/master/target-gizi/target-1/versi', expect.objectContaining({
      target: { energiKkal: { min: '400', max: '500', unit: 'KKAL' }, proteinG: { min: '10', unit: 'G' } },
    })));
  });

  it('memilih batas per komponen, menambah zat gizi lain, dan tidak mengirim batas tersembunyi', async () => {
    const config = screens.find((item) => item.key === 'target-gizi')!;
    const user = userEvent.setup();
    render(<QueryClientProvider client={new QueryClient()}><RecordForm screen={config} record={{ id: 'target-2', version: 1, profilPorsiId: 'small', profilPorsiNama: 'Porsi kecil', berlakuDari: '2099-01-01', sumber: 'Pedoman uji', referensiSumber: 'Dokumen uji', target: { energiKkal: { min: '10', max: '20', unit: 'KJ' }, vitaminCMg: { max: '2', unit: 'G' } } }} onSaved={() => undefined} onCancel={() => undefined} /></QueryClientProvider>);
    expect(screen.getAllByLabelText(/^Batas /)).toHaveLength(6);
    expect(screen.getByLabelText('Vitamin C maksimum (g)')).toHaveValue(2);
    await user.selectOptions(screen.getByLabelText('Batas Energi'), 'max');
    expect(screen.queryByLabelText('Energi minimum (kJ)')).not.toBeInTheDocument();
    await user.selectOptions(screen.getByLabelText('Satuan Energi'), 'KKAL');
    await user.click(screen.getByRole('button', { name: 'Pertahankan satuan' }));
    expect(screen.getByLabelText('Energi maksimum (kJ)')).toHaveValue(20);
    await user.selectOptions(screen.getByLabelText('Satuan Vitamin C'), 'MG');
    await user.click(screen.getByRole('button', { name: 'Ubah satuan' }));
    expect(screen.getByLabelText('Vitamin C maksimum (mg)')).toHaveValue(null);
    await user.type(screen.getByLabelText('Vitamin C maksimum (mg)'), '2000');
    await user.click(screen.getByRole('button', { name: /Tambah komponen gizi/ }));
    await user.selectOptions(screen.getByLabelText('Komponen gizi tambahan'), 'natriumMg');
    await user.selectOptions(screen.getByLabelText('Batas Natrium'), 'max');
    await user.type(screen.getByLabelText('Natrium maksimum (mg)'), '0');
    await user.click(screen.getByRole('button', { name: 'Simpan' }));
    await waitFor(() => expect(apiRequest).toHaveBeenCalledWith('/master/target-gizi/target-2/versi', expect.objectContaining({
      target: { energiKkal: { max: '20', unit: 'KJ' }, vitaminCMg: { max: '2000', unit: 'MG' }, natriumMg: { max: '0', unit: 'MG' } },
    })));
  });

  it('menolak target gizi backdate tanpa alasan sebelum request dikirim', async () => {
    const config = screens.find((item) => item.key === 'target-gizi')!;
    apiRequest.mockImplementation((endpoint: string) => endpoint.includes('/master/profil-porsi')
      ? Promise.resolve({ items: [{ id: 'portion-small', nama: 'Porsi kecil', kode: 'KECIL' }], total: 1, limit: 50, offset: 0 })
      : Promise.resolve({}));
    render(<QueryClientProvider client={new QueryClient()}><RecordForm screen={config} record={{ id: 'target-1', version: 1, nama: 'Target kecil', profilPorsiId: 'portion-small', berlakuDari: '2026-07-01', sumber: 'Pedoman sintetis', referensiSumber: 'Dokumen uji', target: { energiKkal: { min: '400', unit: 'KKAL' } } }} onSaved={() => undefined} onCancel={() => undefined} /></QueryClientProvider>);

    await userEvent.click(screen.getByRole('button', { name: 'Simpan' }));

    expect((await screen.findAllByText('Alasan berlaku surut wajib diisi.')).length).toBeGreaterThan(0);
    expect(apiRequest).not.toHaveBeenCalledWith('/master/target-gizi/target-1/versi', expect.anything());
  });

  it('mengirim DTO BDD operasional langsung untuk create dan version', async () => {
    const config = screens.find((item) => item.key === 'bdd-operasional')!;
    apiRequest.mockImplementation((endpoint: string, body?: unknown) => endpoint.includes('/master/bahan')
      ? Promise.resolve({ items: [{ id: 'ingredient-1', nama: 'Beras', kodeInternal: 'BH-001' }], total: 1, limit: 50, offset: 0 })
      : Promise.resolve(body));
    const client = new QueryClient();
    const view = render(<QueryClientProvider client={client}><RecordForm screen={config} onSaved={() => undefined} onCancel={() => undefined} /></QueryClientProvider>);
    const user = userEvent.setup();
    await screen.findByRole('option', { name: 'Beras - BH-001', hidden: true });
    await user.selectOptions(screen.getByLabelText('Bahan *'), 'ingredient-1');
    await user.type(screen.getByLabelText('BDD operasional (%) *'), '82.5');
    await user.type(screen.getByLabelText('Berlaku dari *'), '2099-01-01');
    await user.type(screen.getByLabelText('Sumber penyesuaian *'), 'Uji timbang sintetis');
    await user.type(screen.getByLabelText('Alasan penyesuaian *'), 'Hasil trimming operasional');
    await user.click(screen.getByRole('button', { name: 'Simpan' }));
    await waitFor(() => expect(apiRequest).toHaveBeenCalledWith('/master/bdd-operasional', expect.objectContaining({
      bahanId: 'ingredient-1', bddOperasionalPersen: '82.5', berlakuDari: '2099-01-01',
    }), expect.objectContaining({ direct: true })));

    view.unmount();
    apiRequest.mockClear();
    render(<QueryClientProvider client={client}><RecordForm screen={config} record={{ id: 'bdd-1', version: 1, bahanId: 'ingredient-1', bahanNama: 'Beras', bddOperasionalPersen: '82.5', berlakuDari: '2099-01-01', sumber: 'Uji timbang sintetis', alasan: 'Hasil trimming operasional' }} onSaved={() => undefined} onCancel={() => undefined} /></QueryClientProvider>);
    expect(screen.getByLabelText('Bahan *')).toHaveValue('Beras');
    expect(screen.getByLabelText('Bahan *')).toHaveAttribute('readonly');
    expect(screen.queryByRole('combobox', { name: /Bahan/ })).not.toBeInTheDocument();
    expect(screen.getByLabelText('BDD operasional (%) *')).toBeEnabled();
    await userEvent.click(screen.getByRole('button', { name: 'Simpan' }));
    await waitFor(() => expect(apiRequest).toHaveBeenCalledWith('/master/bdd-operasional/bdd-1/versi', expect.objectContaining({ bahanId: 'ingredient-1' }), expect.objectContaining({ direct: true })));
  });

  it('mengunci bahan utama saat memperbarui konversi satuan', async () => {
    const config = screens.find((item) => item.key === 'satuan')!;
    apiRequest.mockResolvedValue({});
    render(<QueryClientProvider client={new QueryClient()}><RecordForm screen={config} record={{ id: 'unit-1', version: 2, bahanId: 'ingredient-1', bahanNama: 'Beras', satuanBeli: 'karung', setaraGram: '25000', berlakuDari: '2099-01-01' }} onSaved={() => undefined} onCancel={() => undefined} /></QueryClientProvider>);

    expect(screen.getByLabelText('Bahan *')).toHaveValue('Beras');
    expect(screen.getByLabelText('Bahan *')).toHaveAttribute('readonly');
    expect(screen.queryByRole('combobox', { name: /Bahan/ })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Simpan' }));
    await waitFor(() => expect(apiRequest).toHaveBeenCalledWith('/master/satuan/unit-1', expect.objectContaining({ bahanId: 'ingredient-1', satuanBeli: 'karung', setaraGram: '25000' }), 2));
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
    await screen.findByRole('option', { name: 'Balita - BALITA', hidden: true });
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
