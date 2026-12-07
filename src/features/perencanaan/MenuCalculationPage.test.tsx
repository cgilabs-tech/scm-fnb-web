import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MenuCalculation, RolePermissions } from '../../lib/contract';
import { useSession } from '../../lib/session';
import { MenuCalculationPage } from './MenuCalculationPage';

const scheduleId = '10000000-0000-4000-8000-000000000001';
const snapshotId = '20000000-0000-4000-8000-000000000001';
const menuId = '25000000-0000-4000-8000-000000000001';
const schedule = { id: scheduleId, nama: 'Jadwal sintetis', version: 3, recordStatus: 'DISETUJUI', items: [{ tanggalLayanan: '2099-08-03' }] };
const calculation: MenuCalculation = {
  id: snapshotId, version: 2, status: 'TERCATAT', snapshotStatus: 'TERSIMPAN', jadwalMenuId: scheduleId, jadwalMenuVersi: 3,
  tanggalLayanan: ['2099-08-03'], jumlahPorsiTotal: 3, labelHarga: 'Estimasi—belum direview Keuangan',
  alokasiPorsi: [
    { profilPorsiId: '30000000-0000-4000-8000-000000000001', kode: 'KECIL', nama: 'Porsi kecil', jumlahPorsi: 2, sumber: 'MASTER_PENERIMA', paguStatus: 'LENGKAP', paguRupiahPerPorsi: '15000', paguTotalRupiah: '30000', targetGiziStatus: 'LENGKAP' },
    { profilPorsiId: '30000000-0000-4000-8000-000000000002', kode: 'BESAR', nama: 'Porsi besar', jumlahPorsi: 1, sumber: 'MASTER_PENERIMA', paguStatus: 'LENGKAP', paguRupiahPerPorsi: '15000', paguTotalRupiah: '15000', targetGiziStatus: 'LENGKAP' },
  ],
  items: [{ bahanId: '40000000-0000-4000-8000-000000000001', bahanNama: 'Beras sintetis', bahanVersi: 1, kebutuhanBersihGram: '120.000', kebutuhanKotorGram: '150.000', kebutuhanBufferGram: '3.000', kebutuhanDenganBufferGram: '153.000', kebutuhanPoGram: '153.000', bufferPersen: '2', bufferSumber: 'SETTING_AKTIF', estimasiBiaya: { status: 'LENGKAP', hargaRupiahPerSatuan: '14800', satuanHarga: 'kg', gramPerSatuan: '1000', biayaDasarExactRupiah: '2220.000000', biayaBufferExactRupiah: '44.400000', biayaTotalExactRupiah: '2264.400000', biayaDibulatkanRupiah: null, statusPembulatan: 'BELUM_DITETAPKAN' } }],
  rencanaBelanja: [], kandunganGizi: {
    energiKkal: { value: '420.000', unit: 'KKAL', complete: true }, proteinG: { value: null, unit: 'G', complete: false },
    lemakG: { value: '12.000', unit: 'G', complete: true }, karbohidratG: { value: '65.000', unit: 'G', complete: true }, seratG: { value: '4.000', unit: 'G', complete: true },
    airG: { value: '100.000', unit: 'G', complete: true }, kalsiumMg: { value: '25.000', unit: 'MG', complete: true }, vitaminCMg: { value: null, unit: 'MG', complete: false },
  },
  perbandinganGizi: [
    { profilPorsiId: '30000000-0000-4000-8000-000000000001', kode: 'KECIL', nama: 'Porsi kecil', jumlahPorsi: 2, targetGiziStatus: 'LENGKAP',
      kandunganGizi: { energiKkal: { value: '420.000', unit: 'KKAL', complete: true }, proteinG: { value: null, unit: 'G', complete: false }, lemakG: { value: '12.000', unit: 'G', complete: true }, karbohidratG: { value: '65.000', unit: 'G', complete: true }, seratG: { value: '4.000', unit: 'G', complete: true }, airG: { value: '100.000', unit: 'G', complete: true }, kalsiumMg: { value: '25.000', unit: 'MG', complete: true }, vitaminCMg: { value: null, unit: 'MG', complete: false } },
      kebutuhanGizi: { energiKkal: { min: '385.000', max: '385.000', unit: 'KKAL', complete: true }, proteinG: { min: '8.970', max: '8.970', unit: 'G', complete: true }, lemakG: { min: '14.465', max: '14.465', unit: 'G', complete: true }, karbohidratG: { min: '64.630', max: '64.630', unit: 'G', complete: true }, seratG: { min: '5.000', max: '5.000', unit: 'G', complete: true } },
      pemenuhanGizi: { energiKkal: { terhadapMinimumPersen: '109.091', terhadapMaksimumPersen: '109.091', complete: true }, proteinG: { terhadapMinimumPersen: null, terhadapMaksimumPersen: null, complete: false }, lemakG: { terhadapMinimumPersen: '82.959', terhadapMaksimumPersen: '82.959', complete: true }, karbohidratG: { terhadapMinimumPersen: '100.572', terhadapMaksimumPersen: '100.572', complete: true }, seratG: { terhadapMinimumPersen: '80.000', terhadapMaksimumPersen: '80.000', complete: true } } },
    { profilPorsiId: '30000000-0000-4000-8000-000000000002', kode: 'BESAR', nama: 'Porsi besar', jumlahPorsi: 1, targetGiziStatus: 'LENGKAP',
      kandunganGizi: { energiKkal: { value: '560.000', unit: 'KKAL', complete: true }, proteinG: { value: '20.000', unit: 'G', complete: true }, lemakG: { value: '18.000', unit: 'G', complete: true }, karbohidratG: { value: '80.000', unit: 'G', complete: true }, seratG: { value: '5.000', unit: 'G', complete: true }, airG: { value: '125.000', unit: 'G', complete: true }, kalsiumMg: { value: '30.000', unit: 'MG', complete: true }, vitaminCMg: { value: null, unit: 'MG', complete: false } },
      kebutuhanGizi: { energiKkal: { min: '500.000', max: '600.000', unit: 'KKAL', complete: true }, proteinG: { min: '18.000', max: '22.000', unit: 'G', complete: true }, lemakG: { min: '20.000', max: '25.000', unit: 'G', complete: true }, karbohidratG: { min: '90.000', max: '110.000', unit: 'G', complete: true }, seratG: { min: null, max: null, unit: 'G', complete: false } },
      pemenuhanGizi: { energiKkal: { terhadapMinimumPersen: '112.000', terhadapMaksimumPersen: '93.333', complete: true }, proteinG: { terhadapMinimumPersen: '111.111', terhadapMaksimumPersen: '90.909', complete: true }, lemakG: { terhadapMinimumPersen: '90.000', terhadapMaksimumPersen: '72.000', complete: true }, karbohidratG: { terhadapMinimumPersen: '88.889', terhadapMaksimumPersen: '72.727', complete: true }, seratG: { terhadapMinimumPersen: null, terhadapMaksimumPersen: null, complete: false } } },
  ],
  rincianGiziBahan: [
    { urutan: 1, bahanId: '40000000-0000-4000-8000-000000000001', bahanNama: 'Beras sintetis', menuNama: 'Nasi putih', kelompokPangan: 'KARBOHIDRAT', bddPersen: '80', porsi: [
      { profilPorsiId: '30000000-0000-4000-8000-000000000001', kode: 'KECIL', nama: 'Porsi kecil', gramBersih: '50.000', gramKotor: '62.500', satuanPenukar: '1/2 centong', kandunganGizi: { energiKkal: { value: '180.000', unit: 'KKAL', complete: true }, proteinG: { value: '3.000', unit: 'G', complete: true }, lemakG: { value: '0.300', unit: 'G', complete: true }, karbohidratG: { value: '39.800', unit: 'G', complete: true }, seratG: { value: '0.200', unit: 'G', complete: true } }, profilPorsiVersi: 1 },
      { profilPorsiId: '30000000-0000-4000-8000-000000000002', kode: 'BESAR', nama: 'Porsi besar', gramBersih: '87.500', gramKotor: '109.375', satuanPenukar: '1 centong', kandunganGizi: { energiKkal: { value: '315.000', unit: 'KKAL', complete: true }, proteinG: { value: '5.250', unit: 'G', complete: true }, lemakG: { value: '0.530', unit: 'G', complete: true }, karbohidratG: { value: '69.650', unit: 'G', complete: true }, seratG: { value: '0.350', unit: 'G', complete: true } }, profilPorsiVersi: 1 },
    ] },
    { urutan: 2, bahanId: '40000000-0000-4000-8000-000000000002', bahanNama: 'Tempe sintetis', kelompokPangan: 'PROTEIN_NABATI', porsi: [
      { profilPorsiId: '30000000-0000-4000-8000-000000000001', kode: 'KECIL', nama: 'Porsi kecil', gramBersih: '20.000', satuanPenukar: null, kandunganGizi: { energiKkal: { value: '40.000', unit: 'KKAL', complete: true }, proteinG: { value: null, unit: 'G', complete: false }, lemakG: { value: '1.760', unit: 'G', complete: true }, karbohidratG: { value: '2.700', unit: 'G', complete: true }, seratG: { value: null, unit: 'G', complete: false } }, profilPorsiVersi: 1 },
      { profilPorsiId: '30000000-0000-4000-8000-000000000002', kode: 'BESAR', nama: 'Porsi besar', gramBersih: '40.000', satuanPenukar: null, kandunganGizi: { energiKkal: { value: '80.000', unit: 'KKAL', complete: true }, proteinG: { value: '8.320', unit: 'G', complete: true }, lemakG: { value: '3.520', unit: 'G', complete: true }, karbohidratG: { value: '5.400', unit: 'G', complete: true }, seratG: { value: null, unit: 'G', complete: false } }, profilPorsiVersi: 1 },
    ] },
  ],
  rabAwal: { status: 'LENGKAP', label: 'Estimasi—belum direview Keuangan', biayaDasarExactRupiah: '2220.000000', biayaBufferExactRupiah: '44.400000', biayaTotalExactRupiah: '2264.400000', biayaDibulatkanRupiah: null, selisihPembulatanRupiah: null, statusPembulatan: 'BELUM_DITETAPKAN' },
  perbandinganPagu: { status: 'DALAM_PAGU', paguTotalRupiah: '45000', estimasiBiayaExactRupiah: '2264.400000', selisihExactRupiah: '42735.600000' },
  snapshotReferensi: { jadwal: { id: scheduleId, versi: 3, data: schedule }, menu: [{ id: menuId, versi: 1, data: { nama: 'Menu sintetis' } }], resep: [], bahan: [], profilPorsi: [], penerima: [], sumberPenerima: 'MASTER_PENERIMA' },
};

function response(body: unknown, status = 200) { return Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })); }
function setup(permissions: RolePermissions, options: { saved?: MenuCalculation; approvedFoodCost?: boolean; scheduleDate?: string; scheduleError?: boolean; calculateStatus?: number; delayed?: boolean; noSchedules?: boolean } = {}) {
  const activeSchedule = { ...schedule, items: [{ tanggalLayanan: options.scheduleDate ?? '2099-08-03' }] };
  const saved = options.saved ? { ...options.saved, tanggalLayanan: [options.scheduleDate ?? options.saved.tanggalLayanan[0]] } : undefined;
  useSession.getState().setSession('token', { id: 'user', name: 'Pengguna sintetis', username: 'synthetic', role: 'PG', permissions });
  vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
    const url = String(input);
    if (options.delayed) return new Promise(() => undefined);
    if (url.includes('/perencanaan/jadwal-menu?')) return options.scheduleError
      ? response({ statusCode: 403, code: 'TIDAK_DIIZINKAN', message: 'Ditolak', details: [], traceId: 'trace-synthetic' }, 403)
      : response({ items: options.noSchedules ? [] : [activeSchedule], total: options.noSchedules ? 0 : 1, limit: 50, offset: 0 });
    if (url.includes(`/perencanaan/menu/${menuId}/gizi`)) return response({ menuId, menuVersi: 1, profilPorsi: [
      { profilPorsiId: '30000000-0000-4000-8000-000000000001', kode: 'KECIL', nama: 'Porsi kecil', gramasiLengkap: true, kandunganGizi: calculation.kandunganGizi },
      { profilPorsiId: '30000000-0000-4000-8000-000000000002', kode: 'BESAR', nama: 'Porsi besar', gramasiLengkap: true, kandunganGizi: { ...calculation.kandunganGizi, energiKkal: { value: '560.000', unit: 'KKAL', complete: true } } },
    ], rincianBahan: calculation.rincianGiziBahan });
    if (url.includes('/pengadaan/kalkulasi-menu?')) return response({ items: saved ? [saved] : [], total: saved ? 1 : 0, limit: 50, offset: 0 });
    if (url.includes(`/pengadaan/kalkulasi-menu/${snapshotId}`)) return response(saved ?? calculation);
    if (url.includes('/perencanaan/food-cost?')) return response({
      items: options.approvedFoodCost ? [{
        id: '50000000-0000-4000-8000-000000000001', snapshotKalkulasiId: snapshotId,
        reviewTerbaru: { proyeksiFinal: {
          status: 'DISETUJUI_FINANCE', sumber: 'REVIEW_FOOD_COST_FINANCE', reviewId: '60000000-0000-4000-8000-000000000001', proposalId: '50000000-0000-4000-8000-000000000001',
          rabFinal: { status: 'LENGKAP', label: 'Food cost final—disetujui Finance', biayaDasarExactRupiah: '2950.000000', biayaBufferExactRupiah: '50.000000', biayaTotalExactRupiah: '3000.000000', biayaDibulatkanRupiah: null, selisihPembulatanRupiah: null, statusPembulatan: 'BELUM_DITETAPKAN' },
          perbandinganPaguFinal: { status: 'DALAM_PAGU', paguTotalRupiah: '45000', biayaFinalExactRupiah: '3000.000000', selisihExactRupiah: '42000.000000' },
        } },
      }] : [], total: options.approvedFoodCost ? 1 : 0, limit: 1, offset: 0,
    });
    if (url.includes('/pengadaan/kebutuhan/hitung')) return options.calculateStatus
      ? response({ statusCode: options.calculateStatus, code: 'TIDAK_DIIZINKAN', message: 'Ditolak', details: [], traceId: 'trace-calculate' }, options.calculateStatus)
      : response({ ...calculation, id: '', snapshotStatus: undefined });
    if (url.includes('/pengadaan/kalkulasi-menu/snapshot')) return response(calculation, 201);
    return response({ items: [], total: 0, limit: 50, offset: 0 });
  });
  return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}><MenuCalculationPage /></QueryClientProvider>);
}

describe('MenuCalculationPage', () => {
  beforeEach(() => { vi.restoreAllMocks(); useSession.getState().clear(); });

  it('menghitung otomatis setelah jadwal dan tanggal tersedia', async () => {
    setup({ menu: ['V', 'I'], rab: ['V'] });
    await waitFor(() => expect(screen.getByLabelText(/Tanggal layanan/)).toHaveValue('2099-08-03'));
    expect(await screen.findByText('Rp 2.264,4')).toBeVisible();
    expect(screen.getAllByText('Belum ditetapkan').length).toBeGreaterThan(0);
    expect(screen.getByText('Estimasi—belum direview Keuangan')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Simpan hasil kalkulasi' })).toBeEnabled();
    const call = vi.mocked(globalThis.fetch).mock.calls.find(([url]) => String(url).endsWith('/pengadaan/kebutuhan/hitung'));
    expect(JSON.parse(String(call?.[1]?.body))).toEqual({ data: { jadwalMenuId: scheduleId, tanggalLayanan: '2099-08-03', items: [] } });
  });

  it('tetap dapat meminta hitung ulang secara manual', async () => {
    setup({ menu: ['V', 'I'], rab: ['V'] });
    expect(await screen.findByText('Rp 2.264,4')).toBeVisible();
    const callsBefore = vi.mocked(globalThis.fetch).mock.calls.filter(([url]) => String(url).endsWith('/pengadaan/kebutuhan/hitung')).length;
    fireEvent.click(screen.getByRole('button', { name: 'Hitung ulang' }));
    expect(await screen.findByText('Kalkulasi berhasil diperbarui. Hasil ini belum disimpan sebagai versi.')).toBeVisible();
    const callsAfter = vi.mocked(globalThis.fetch).mock.calls.filter(([url]) => String(url).endsWith('/pengadaan/kebutuhan/hitung')).length;
    expect(callsAfter).toBe(callsBefore + 1);
  });

  it('menerapkan buffer per bahan beserta alasan melalui kalkulasi backend', async () => {
    setup({ menu: ['V', 'I'], rab: ['V'] });
    expect(await screen.findByText('Rp 2.264,4')).toBeVisible();
    fireEvent.click(screen.getByRole('tab', { name: 'Resep & bahan' }));
    fireEvent.change(screen.getByLabelText('Cadangan baru Beras sintetis'), { target: { value: '5.5' } });
    expect(screen.getByLabelText('Keterangan cadangan Beras sintetis')).not.toBeRequired();
    fireEvent.change(screen.getByLabelText('Keterangan cadangan Beras sintetis'), { target: { value: 'Susut saat pencucian' } });
    fireEvent.click(screen.getByRole('button', { name: 'Terapkan cadangan' }));

    await waitFor(() => {
      const calls = vi.mocked(globalThis.fetch).mock.calls.filter(([url]) => String(url).endsWith('/pengadaan/kebutuhan/hitung'));
      expect(JSON.parse(String(calls.at(-1)?.[1]?.body))).toEqual({ data: { jadwalMenuId: scheduleId, tanggalLayanan: '2099-08-03', items: [{ bahanId: '40000000-0000-4000-8000-000000000001', bufferPercent: '5.5', bufferReason: 'Susut saat pencucian' }] } });
    });
    expect(await screen.findByText('Cadangan diterapkan dan hasil kalkulasi telah diperbarui.')).toBeVisible();
    expect(screen.queryByText('Buffer per bahan diterapkan dan kalkulasi sedang diperbarui oleh server.')).not.toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: 'Simpan hasil kalkulasi' }));
    await waitFor(() => {
      const saveCall = vi.mocked(globalThis.fetch).mock.calls.find(([url]) => String(url).endsWith('/pengadaan/kalkulasi-menu/snapshot'));
      expect(JSON.parse(String(saveCall?.[1]?.body))).toEqual({ data: { jadwalMenuId: scheduleId, tanggalLayanan: '2099-08-03', items: [{ bahanId: '40000000-0000-4000-8000-000000000001', bufferPercent: '5.5', bufferReason: 'Susut saat pencucian' }] } });
    });
  });

  it('menerima override buffer tanpa keterangan', async () => {
    setup({ menu: ['V', 'I'], rab: ['V'] });
    expect(await screen.findByText('Rp 2.264,4')).toBeVisible();
    fireEvent.click(screen.getByRole('tab', { name: 'Resep & bahan' }));
    fireEvent.change(screen.getByLabelText('Cadangan baru Beras sintetis'), { target: { value: '4' } });
    fireEvent.click(screen.getByRole('button', { name: 'Terapkan cadangan' }));
    await waitFor(() => {
      const calls = vi.mocked(globalThis.fetch).mock.calls.filter(([url]) => String(url).endsWith('/pengadaan/kebutuhan/hitung'));
      expect(JSON.parse(String(calls.at(-1)?.[1]?.body))).toEqual({ data: { jadwalMenuId: scheduleId, tanggalLayanan: '2099-08-03', items: [{ bahanId: '40000000-0000-4000-8000-000000000001', bufferPercent: '4' }] } });
    });
  });

  it('membuka snapshot historis sebagai baca-saja', async () => {
    const historical = { ...calculation, tanggalLayanan: ['2000-01-01'], operationalDate: '2000-01-01' };
    setup({ menu: ['V', 'I'], rab: ['V'] }, { saved: historical, scheduleDate: '2000-01-01' });
    expect(await screen.findByText('Tersimpan · Versi 2')).toBeVisible();
    expect(screen.queryByLabelText('Hasil tersimpan')).not.toBeInTheDocument();
    expect(await screen.findByText(/Periode lampau hanya dapat dilihat/)).toBeVisible();
    expect(await screen.findByText('Rp 2.264,4')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Simpan hasil kalkulasi' })).toBeDisabled();
    expect(screen.getByText('3', { selector: '.calculation-kpis strong' })).toBeVisible();
  });

  it('memakai food cost final Finance untuk KPI snapshot yang telah disetujui', async () => {
    setup({ menu: ['V'], rab: ['V'], foodCost: ['V'] }, { saved: calculation, approvedFoodCost: true });
    expect(await screen.findByText('Tersimpan · Versi 2')).toBeVisible();
    expect(await screen.findByText('Biaya menu final')).toBeVisible();
    expect(screen.getByText('Rp 3.000')).toBeVisible();
    expect(screen.getByText('Disetujui Pengawas Keuangan')).toBeVisible();
    expect(screen.queryByText('Rp 2.264,4')).not.toBeInTheDocument();
    await waitFor(() => expect(vi.mocked(globalThis.fetch).mock.calls.some(([url]) => String(url).includes(`snapshotKalkulasiId=${snapshotId}`))).toBe(true));
  });

  it('menampilkan koreksi hanya untuk capability verifikasi RAB pada snapshot tersimpan', async () => {
    setup({ menu: ['V'], rab: ['V', 'K'], lampiranFinance: ['I'] }, { saved: calculation });
    expect(await screen.findByText('Tersimpan · Versi 2')).toBeVisible();
    expect(await screen.findByText('Rp 2.264,4')).toBeVisible();
    fireEvent.click(await screen.findByRole('tab', { name: 'Biaya menu' }));
    fireEvent.click(await screen.findByRole('button', { name: '+ Koreksi Pengawas Keuangan' }));
    expect(screen.getByRole('heading', { name: 'Koreksi perkiraan biaya menu' })).toBeVisible();
    expect(screen.getByText('Koreksi disimpan sebagai catatan baru. Resep, gramasi, dan catatan sebelumnya tidak berubah.')).toBeVisible();
    expect(screen.getAllByText('- Kolom bertanda', { exact: false })).toHaveLength(2);
    await waitFor(() => expect(vi.mocked(globalThis.fetch).mock.calls.some(([url]) => String(url).includes(`/keuangan/kalkulasi-menu/${snapshotId}/koreksi`))).toBe(true));
  });

  it('menampilkan status pemuatan kalkulasi dengan aria-live', () => {
    setup({ menu: ['V'], rab: ['V'] }, { delayed: true });
    expect(screen.getByRole('status')).toHaveTextContent('Memuat kalkulasi menu...');
  });

  it('membedakan empty state dari nilai nol', async () => {
    setup({ menu: ['V'], rab: ['V'] }, { noSchedules: true });
    expect(await screen.findByText('Pilih jadwal dan tanggal layanan')).toBeVisible();
    expect(screen.getByText(/Kalkulasi akan muncul otomatis/)).toBeVisible();
  });

  it('menampilkan denied state dan traceId dari backend', async () => {
    setup({ menu: ['V'], rab: ['V'] }, { scheduleError: true });
    expect(await screen.findByText('Anda tidak memiliki izin untuk tindakan ini.')).toBeVisible();
    expect(screen.getByText('Referensi dukungan: trace-synthetic')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Coba lagi' })).toBeVisible();
  });

  it('menampilkan BELUM_LENGKAP dan tidak mengubahnya menjadi nol', async () => {
    const incomplete = { ...calculation, rabAwal: { ...calculation.rabAwal!, status: 'BELUM_LENGKAP', biayaDasarExactRupiah: null, biayaBufferExactRupiah: null, biayaTotalExactRupiah: null }, perbandinganPagu: { status: 'BELUM_LENGKAP', paguTotalRupiah: null, estimasiBiayaExactRupiah: null, selisihExactRupiah: null } };
    setup({ menu: ['V'], rab: ['V'] }, { saved: incomplete });
    expect(await screen.findByText('Tersimpan · Versi 2')).toBeVisible();
    expect(await screen.findAllByText('Belum tersedia')).toHaveLength(2);
    expect(screen.getAllByText('Belum lengkap').length).toBeGreaterThan(0);
  });

  it('menampilkan lima gizi pokok dan membuka kandungan lainnya saat diminta', async () => {
    setup({ menu: ['V'], rab: ['V'] });
    expect(await screen.findByText('Rp 2.264,4')).toBeVisible();
    fireEvent.click(screen.getByRole('tab', { name: 'Gizi' }));

    expect(screen.getByRole('heading', { name: 'Nilai gizi dan persen pemenuhan zat gizi (AKG)' })).toBeVisible();
    const nutritionTable = await screen.findByRole('table', { name: 'Nilai gizi menu per bahan dan porsi' });
    expect(nutritionTable).toHaveTextContent('Sumber Pangan');
    expect(nutritionTable).toHaveTextContent('Nama Bahan Makanan');
    expect(nutritionTable).toHaveTextContent('Berat Porsi kecil (g)');
    expect(nutritionTable).toHaveTextContent('Berat Porsi besar (g)');
    expect(nutritionTable).toHaveTextContent('Nilai Gizi Porsi kecil');
    expect(nutritionTable).toHaveTextContent('Nilai Gizi Porsi besar');
    const headers = Array.from(nutritionTable.querySelectorAll('thead th')).map((header) => header.textContent);
    expect(headers.indexOf('Nilai Gizi Porsi kecil')).toBeLessThan(headers.indexOf('Nilai Gizi Porsi besar'));
    for (const label of ['Energi (kkal)', 'Protein (g)', 'Lemak (g)', 'Karbohidrat (g)', 'Serat (g)']) expect(nutritionTable).toHaveTextContent(label);
    for (const row of ['Total Zat Gizi', 'Kebutuhan zat gizi', '% Pemenuhan zat gizi']) expect(nutritionTable).toHaveTextContent(row);
    expect(nutritionTable).toHaveTextContent('Sumber Karbohidrat');
    expect(nutritionTable).toHaveTextContent('Beras sintetis');
    expect(nutritionTable).toHaveTextContent('Protein Nabati');
    expect(nutritionTable).toHaveTextContent('Tempe sintetis');
    expect(nutritionTable).toHaveTextContent('420');
    expect(nutritionTable).toHaveTextContent('385');
    expect(nutritionTable).toHaveTextContent('109,091%');
    expect(nutritionTable).toHaveTextContent('500–600');
    expect(nutritionTable).toHaveTextContent('93,333–112%');
    const fulfillmentRow = Array.from(nutritionTable.querySelectorAll('tfoot tr')).find((row) => row.textContent?.includes('% Pemenuhan zat gizi'));
    expect(fulfillmentRow?.querySelectorAll('td')).toHaveLength(10);
    expect(screen.queryByText('Kalsium')).not.toBeInTheDocument();
    const toggle = screen.getByRole('button', { name: 'Lihat nilai gizi selengkapnya' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(toggle);

    expect(screen.getByRole('heading', { name: 'Nilai gizi lainnya' })).toBeVisible();
    expect(screen.getByRole('rowheader', { name: 'Air' })).toBeVisible();
    expect(screen.getByRole('rowheader', { name: 'Kalsium' })).toBeVisible();
    expect(screen.getByRole('rowheader', { name: 'Vitamin C' })).toBeVisible();
    expect(screen.getByRole('table', { name: 'Nilai gizi lainnya per porsi' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Sembunyikan nilai gizi lengkap' })).toHaveAttribute('aria-expanded', 'true');
  });

  it('menampilkan sheet Porsi dari hasil backend tanpa menghitung ulang di browser', async () => {
    setup({ menu: ['V'], rab: ['V'] });
    expect(await screen.findByText('Rp 2.264,4')).toBeVisible();
    fireEvent.click(screen.getByRole('tab', { name: 'Porsi' }));
    const portionTable = screen.getByRole('table', { name: 'Kebutuhan bahan per profil porsi' });
    expect(portionTable).toHaveTextContent('Kebutuhan bahan makanan untuk Porsi kecil');
    expect(portionTable).toHaveTextContent('Kebutuhan bahan makanan untuk Porsi besar');
    expect(portionTable).toHaveTextContent('Nasi putih');
    expect(portionTable).toHaveTextContent('1/2 centong');
    expect(portionTable).toHaveTextContent('62,5 g');
    expect(portionTable).toHaveTextContent('109,375 g');
    expect(portionTable).toHaveTextContent('80%');
  });

  it('memuat rincian bahan untuk snapshot lama yang hanya memiliki perbandingan gizi', async () => {
    const legacySnapshot = { ...calculation, rincianGiziBahan: undefined };
    setup({ menu: ['V'], rab: ['V'] }, { saved: legacySnapshot });
    expect(await screen.findByText('Tersimpan · Versi 2')).toBeVisible();
    fireEvent.click(screen.getByRole('tab', { name: 'Gizi' }));

    const table = await screen.findByRole('table', { name: 'Nilai gizi menu per bahan dan porsi' });
    expect(table).toHaveTextContent('Beras sintetis');
    await waitFor(() => expect(vi.mocked(globalThis.fetch).mock.calls.some(([url]) => String(url).includes(`/perencanaan/menu/${menuId}/gizi`))).toBe(true));
  });

  it('menyimpan snapshot melalui backend dan menampilkan versi hasil server', async () => {
    setup({ menu: ['V', 'I'], rab: ['V'] });
    await screen.findByText('Rp 2.264,4');
    fireEvent.click(screen.getByRole('button', { name: 'Simpan hasil kalkulasi' }));
    expect(await screen.findByText('Hasil kalkulasi versi 2 berhasil disimpan.')).toBeVisible();
    const call = vi.mocked(globalThis.fetch).mock.calls.find(([url]) => String(url).endsWith('/pengadaan/kalkulasi-menu/snapshot'));
    expect(call?.[1]?.method).toBe('POST');
    expect(new Headers(call?.[1]?.headers).get('idempotency-key')).toBeTruthy();
  });

  it('menangani backend denial saat kalkulasi tanpa menampilkan hasil palsu', async () => {
    setup({ menu: ['V'], rab: ['V'] }, { calculateStatus: 403 });
    expect(await screen.findByText('Anda tidak memiliki izin untuk tindakan ini.')).toBeVisible();
    expect(screen.getByText('Pilih jadwal dan tanggal layanan')).toBeVisible();
  });
});
