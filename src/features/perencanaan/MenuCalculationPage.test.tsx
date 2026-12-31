import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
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
  items: [{ bahanId: '40000000-0000-4000-8000-000000000001', bahanNama: 'Beras sintetis', bahanVersi: 1, kebutuhanBersihGram: '120.000', kebutuhanKotorGram: '150.000', kebutuhanBufferGram: '3.000', kebutuhanDenganBufferGram: '153.000', kebutuhanPoGram: '153.000', bufferPersen: '2', bufferSumber: 'SETTING_AKTIF', bddEfektifPersen: '80', bddSumber: 'BDD_REFERENSI_TKPI', estimasiBiaya: { status: 'LENGKAP', hargaRupiahPerSatuan: '14800', satuanHarga: 'kg', gramPerSatuan: '1000', biayaDasarExactRupiah: '2220.000000', biayaBufferExactRupiah: '44.400000', biayaTotalExactRupiah: '2264.400000', biayaDibulatkanRupiah: null, statusPembulatan: 'BELUM_DITETAPKAN' } }],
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
  rabAwal: { status: 'LENGKAP', label: 'Estimasi—belum direview Keuangan', biayaDasarExactRupiah: '2220.000000', biayaBufferExactRupiah: '44.400000', bumbuPersen: '5', biayaTotalExactRupiah: '2264.400000', biayaDibulatkanRupiah: null, selisihPembulatanRupiah: null, statusPembulatan: 'BELUM_DITETAPKAN' },
  perbandinganPagu: { status: 'DALAM_PAGU', paguTotalRupiah: '45000', estimasiBiayaExactRupiah: '2264.400000', selisihExactRupiah: '42735.600000' },
  snapshotReferensi: { jadwal: { id: scheduleId, versi: 3, data: schedule }, menu: [{ id: menuId, versi: 1, data: { nama: 'Menu sintetis' } }], resep: [], bahan: [], profilPorsi: [], penerima: [], sumberPenerima: 'MASTER_PENERIMA' },
};

function response(body: unknown, status = 200) { return Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })); }
function setup(permissions: RolePermissions, options: { saved?: MenuCalculation; approvedFoodCost?: boolean; foodCostStatus?: 'DRAFT_AG' | 'MENUNGGU_REVIEW' | 'PERLU_REVISI_AG'; scheduleDate?: string; schedules?: Array<typeof schedule>; scheduleError?: boolean; calculateStatus?: number; delayed?: boolean; noSchedules?: boolean; existingBdd?: boolean; bddSaveStatus?: number; recalculateBddPercent?: string; scheduleHistory?: Array<typeof schedule> } = {}) {
  const activeSchedule = { ...schedule, items: [{ tanggalLayanan: options.scheduleDate ?? '2099-08-03' }] };
  const schedules = options.schedules ?? [activeSchedule];
  const saved = options.saved ? { ...options.saved, tanggalLayanan: [options.scheduleDate ?? options.saved.tanggalLayanan[0]] } : undefined;
  let bddSaved = false;
  useSession.getState().setSession('token', { id: 'user', name: 'Pengguna sintetis', username: 'synthetic', role: 'PG', permissions });
  vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
    const url = String(input);
    if (options.delayed) return new Promise(() => undefined);
    if (url.includes('/perencanaan/jadwal-menu?')) return options.scheduleError
      ? response({ statusCode: 403, code: 'TIDAK_DIIZINKAN', message: 'Ditolak', details: [], traceId: 'trace-synthetic' }, 403)
      : response({ items: options.noSchedules ? [] : schedules, total: options.noSchedules ? 0 : schedules.length, limit: 50, offset: 0 });
    if (/\/perencanaan\/jadwal-menu\/[^/]+\/riwayat/.test(url)) {
      const requestedId = url.match(/\/perencanaan\/jadwal-menu\/([^/]+)\/riwayat/)?.[1];
      return response(options.scheduleHistory ?? schedules.filter((item) => item.id === requestedId));
    }
    if (url.includes(`/perencanaan/menu/${menuId}/gizi`)) return response({ menuId, menuVersi: 1, profilPorsi: [
      { profilPorsiId: '30000000-0000-4000-8000-000000000001', kode: 'KECIL', nama: 'Porsi kecil', gramasiLengkap: true, kandunganGizi: calculation.kandunganGizi },
      { profilPorsiId: '30000000-0000-4000-8000-000000000002', kode: 'BESAR', nama: 'Porsi besar', gramasiLengkap: true, kandunganGizi: { ...calculation.kandunganGizi, energiKkal: { value: '560.000', unit: 'KKAL', complete: true } } },
    ], rincianBahan: calculation.rincianGiziBahan });
    if (url.endsWith(`/perencanaan/menu/${menuId}/versi`) && init?.method === 'POST') return response({ id: '25000000-0000-4000-8000-000000000002', nama: 'Menu sintetis', version: 2, recordStatus: 'DRAFT' }, 201);
    if (url.includes('/master/bdd-operasional/bahan/') && url.endsWith('/aktif')) return response(options.existingBdd ? {
      id: '70000000-0000-4000-8000-000000000001', bahanId: calculation.items[0].bahanId, bahanRootId: calculation.items[0].bahanId,
      bahanNama: calculation.items[0].bahanNama, bahanVersi: 1, bddReferensiPersen: '80', bddOperasionalPersen: '88',
      berlakuDari: '2099-07-01', sumber: 'Uji sebelumnya', alasan: 'Susut sebelumnya', version: 2, aktif: true,
    } : null);
    if (url.endsWith('/master/bdd-operasional/70000000-0000-4000-8000-000000000001/versi') && init?.method === 'POST') return response({
      id: '70000000-0000-4000-8000-000000000002', bahanId: calculation.items[0].bahanId, bahanRootId: calculation.items[0].bahanId,
      bahanNama: calculation.items[0].bahanNama, bahanVersi: 1, bddReferensiPersen: '80', bddOperasionalPersen: '92',
      berlakuDari: '2099-08-03', sumber: 'Uji timbang ulang', alasan: 'Susut terbaru', version: 3, aktif: true,
    }, 201);
    if (url.endsWith('/master/bdd-operasional') && init?.method === 'POST') {
      if (options.bddSaveStatus) return response({ statusCode: options.bddSaveStatus, code: 'ATURAN_BISNIS', message: 'DITOLAK: BDD operasional gagal disimpan', details: [], traceId: 'trace-bdd' }, options.bddSaveStatus);
      bddSaved = true;
      return response({
      id: '70000000-0000-4000-8000-000000000001', bahanId: calculation.items[0].bahanId, bahanRootId: calculation.items[0].bahanId,
      bahanNama: calculation.items[0].bahanNama, bahanVersi: 1, bddReferensiPersen: '80', bddOperasionalPersen: '90',
      berlakuDari: '2099-08-03', sumber: 'Uji timbang dapur', alasan: 'Susut aktual sepuluh persen', version: 1, aktif: true,
      }, 201);
    }
    if (url.includes('/pengadaan/kalkulasi-menu?')) return response({ items: saved ? [saved] : [], total: saved ? 1 : 0, limit: 50, offset: 0 });
    if (url.includes(`/pengadaan/kalkulasi-menu/${snapshotId}`)) return response(saved ?? calculation);
    if (url.includes(`/perencanaan/food-cost/periode/`)) {
      const date = options.scheduleDate ?? '2099-08-03';
      const hasProposal = Boolean(options.approvedFoodCost || options.foodCostStatus);
      const periodStatus = options.approvedFoodCost ? 'DISETUJUI_FINANCE' : options.foodCostStatus === 'DRAFT_AG' ? 'SIAP_DIAJUKAN' : options.foodCostStatus === 'PERLU_REVISI_AG' ? 'PERLU_REVISI' : options.foodCostStatus === 'MENUNGGU_REVIEW' ? 'DIAJUKAN_KE_FINANCE' : 'BELUM_LENGKAP';
      return response({ id: `${scheduleId}:3`, jadwalMenuId: scheduleId, jadwalMenuVersi: 3, namaJadwal: 'Jadwal sintetis', tanggalMulai: date, tanggalSelesai: date,
        jumlahHariLayanan: 1, statusKelengkapan: hasProposal ? 'LENGKAP' : 'BELUM_LENGKAP', statusPengajuan: periodStatus,
        dapatDiajukan: options.foodCostStatus === 'DRAFT_AG', jumlahDraf: options.foodCostStatus === 'DRAFT_AG' ? 1 : 0,
        jumlahDiajukan: hasProposal && options.foodCostStatus !== 'DRAFT_AG' ? 1 : 0, jumlahMenungguReview: options.foodCostStatus === 'MENUNGGU_REVIEW' ? 1 : 0,
        jumlahPerluRevisi: options.foodCostStatus === 'PERLU_REVISI_AG' ? 1 : 0, jumlahDisetujui: options.approvedFoodCost ? 1 : 0,
        kekurangan: options.foodCostStatus === 'PERLU_REVISI_AG' ? [{ tanggalLayanan: date, kode: 'REVISI_BELUM_DILENGKAPI', bahanId: calculation.items[0].bahanId, bahanNama: calculation.items[0].bahanNama, pesan: 'Periksa harga' }] : hasProposal ? [] : [{ tanggalLayanan: date, kode: 'USULAN_BELUM_DIBUAT', pesan: 'Draf usulan biaya belum dibuat.' }],
        days: [{ tanggalLayanan: date, proposalId: hasProposal ? '50000000-0000-4000-8000-000000000001' : null, snapshotKalkulasiId: hasProposal ? snapshotId : null,
          status: options.approvedFoodCost ? 'DISETUJUI' : options.foodCostStatus === 'DRAFT_AG' ? 'DRAFT_SIAP' : options.foodCostStatus === 'PERLU_REVISI_AG' ? 'PERLU_REVISI' : options.foodCostStatus === 'MENUNGGU_REVIEW' ? 'MENUNGGU_REVIEW' : 'BELUM_DIBUAT',
          statusProposal: options.foodCostStatus === 'DRAFT_AG' ? 'DRAFT_AG' : hasProposal ? 'DIAJUKAN_KE_FINANCE' : 'BELUM_DIBUAT',
          statusReview: options.approvedFoodCost ? 'DISETUJUI_FINANCE' : options.foodCostStatus ?? 'BELUM_DIAJUKAN', tindakanBerikutnya: 'Tindakan authoritative',
          pemilikTahapBerikutnya: options.foodCostStatus === 'MENUNGGU_REVIEW' || options.approvedFoodCost ? 'PENGAWAS_KEUANGAN' : 'AHLI_GIZI' }] });
    }
    if (options.foodCostStatus === 'PERLU_REVISI_AG' && url.endsWith('/perencanaan/food-cost/50000000-0000-4000-8000-000000000001')) return response({
      id: '50000000-0000-4000-8000-000000000001', snapshotKalkulasiId: snapshotId, statusProposal: 'DIAJUKAN_KE_FINANCE', statusReview: 'PERLU_REVISI_AG',
      items: calculation.items.map((item) => ({ ...item, hargaUsulanRupiah: '1000', satuanHarga: 'kg', gramPerSatuan: '1000' })),
      reviewTerbaru: { items: [{ bahanId: calculation.items[0].bahanId, bahanNama: calculation.items[0].bahanNama, keputusan: 'PERLU_KONVERSI', alasan: 'Periksa harga' }] },
    });
    if (url.includes('/perencanaan/food-cost?')) return response({
      items: options.approvedFoodCost || options.foodCostStatus ? [{
        id: '50000000-0000-4000-8000-000000000001', snapshotKalkulasiId: snapshotId,
        statusProposal: options.foodCostStatus === 'DRAFT_AG' ? 'DRAFT_AG' : 'DIAJUKAN_KE_FINANCE',
        statusReview: options.approvedFoodCost ? 'DISETUJUI_FINANCE' : options.foodCostStatus === 'DRAFT_AG' ? 'BELUM_DIAJUKAN' : options.foodCostStatus,
        reviewTerbaru: options.approvedFoodCost ? { proyeksiFinal: {
          status: 'DISETUJUI_FINANCE', sumber: 'REVIEW_FOOD_COST_FINANCE', reviewId: '60000000-0000-4000-8000-000000000001', proposalId: '50000000-0000-4000-8000-000000000001',
          rabFinal: { status: 'LENGKAP', label: 'Food cost final—disetujui Finance', biayaDasarExactRupiah: '2950.000000', biayaBufferExactRupiah: '50.000000', biayaTotalExactRupiah: '3000.000000', biayaDibulatkanRupiah: null, selisihPembulatanRupiah: null, statusPembulatan: 'BELUM_DITETAPKAN' },
          perbandinganPaguFinal: { status: 'DALAM_PAGU', paguTotalRupiah: '45000', biayaFinalExactRupiah: '3000.000000', selisihExactRupiah: '42000.000000' },
        } } : null,
      }] : [], total: options.approvedFoodCost || options.foodCostStatus ? 1 : 0, limit: 1, offset: 0,
    });
    if (url.includes('/pengadaan/kebutuhan/hitung')) return options.calculateStatus
      ? response({ statusCode: options.calculateStatus, code: 'TIDAK_DIIZINKAN', message: 'Ditolak', details: [], traceId: 'trace-calculate' }, options.calculateStatus)
      : response({
        ...calculation,
        id: '',
        snapshotStatus: undefined,
        items: bddSaved && options.recalculateBddPercent
          ? calculation.items.map((item) => ({ ...item, bddEfektifPersen: options.recalculateBddPercent, bddSumber: 'BDD_OPERASIONAL', kebutuhanKotorGram: '133.333' }))
          : calculation.items,
        rincianGiziBahan: bddSaved && options.recalculateBddPercent
          ? calculation.rincianGiziBahan?.map((ingredient) => ingredient.bahanId === calculation.items[0].bahanId ? {
            ...ingredient,
            bddPersen: options.recalculateBddPercent,
            porsi: ingredient.porsi.map((portion) => ({
              ...portion,
              gramKotor: portion.kode === 'KECIL' ? '55.556' : '97.222',
            })),
          } : ingredient)
          : calculation.rincianGiziBahan,
      });
    if (url.includes('/pengadaan/kalkulasi-menu/snapshot')) return response(calculation, 201);
    return response({ items: [], total: 0, limit: 50, offset: 0 });
  });
  const view = render(<MemoryRouter><QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}><MenuCalculationPage /></QueryClientProvider></MemoryRouter>);
  return view;
}

describe('MenuCalculationPage', () => {
  beforeEach(() => { vi.restoreAllMocks(); useSession.getState().clear(); });

  it('menghitung otomatis setelah jadwal dan tanggal tersedia', async () => {
    setup({ menu: ['V', 'I'], rab: ['V'] });
    await waitFor(() => expect(screen.getByLabelText('Tanggal layanan')).toHaveValue('2099-08-03'));
    expect(await screen.findByText('Rp 2.264,4')).toBeVisible();
    expect(screen.getAllByText('Belum ditetapkan').length).toBeGreaterThan(0);
    expect(screen.getByText('Estimasi—belum direview Keuangan')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Simpan hasil kalkulasi' })).toBeEnabled();
    const call = vi.mocked(globalThis.fetch).mock.calls.find(([url]) => String(url).endsWith('/pengadaan/kebutuhan/hitung'));
    expect(JSON.parse(String(call?.[1]?.body))).toEqual({ data: { jadwalMenuId: scheduleId, tanggalLayanan: '2099-08-03', items: [], seasoningPercent: '5' } });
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
    fireEvent.click(screen.getByRole('tab', { name: 'Bahan & BDD' }));
    expect(screen.queryByRole('columnheader', { name: 'Cadangan baru (%)' })).not.toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Total kebutuhan bahan' })).toBeVisible();
    const ingredientTable = screen.getByRole('table', { name: 'Kebutuhan bahan menu' });
    const ingredientRow = within(ingredientTable).getByText('Beras sintetis').closest('tr');
    expect(ingredientRow).toHaveTextContent('153.000 g');
    expect(ingredientRow).toHaveTextContent('Kotor + cadangan');
    fireEvent.click(screen.getByRole('button', { name: 'Sesuaikan cadangan Beras sintetis' }));
    fireEvent.change(screen.getByLabelText('Cadangan Beras sintetis'), { target: { value: '5.5' } });
    expect(screen.getByLabelText('Keterangan cadangan Beras sintetis')).not.toBeRequired();
    fireEvent.change(screen.getByLabelText('Keterangan cadangan Beras sintetis'), { target: { value: 'Susut saat pencucian' } });
    fireEvent.click(screen.getByRole('button', { name: 'Terapkan cadangan' }));

    await waitFor(() => {
      const calls = vi.mocked(globalThis.fetch).mock.calls.filter(([url]) => String(url).endsWith('/pengadaan/kebutuhan/hitung'));
      expect(JSON.parse(String(calls.at(-1)?.[1]?.body))).toEqual({ data: { jadwalMenuId: scheduleId, tanggalLayanan: '2099-08-03', items: [{ bahanId: '40000000-0000-4000-8000-000000000001', bufferPercent: '5.5', bufferReason: 'Susut saat pencucian' }], seasoningPercent: '5' } });
    });
    expect(await screen.findByText('Cadangan diterapkan dan hasil kalkulasi telah diperbarui.')).toBeVisible();
    expect(screen.queryByText('Buffer per bahan diterapkan dan kalkulasi sedang diperbarui oleh server.')).not.toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: 'Simpan hasil kalkulasi' }));
    await waitFor(() => {
      const saveCall = vi.mocked(globalThis.fetch).mock.calls.find(([url]) => String(url).endsWith('/pengadaan/kalkulasi-menu/snapshot'));
      expect(JSON.parse(String(saveCall?.[1]?.body))).toEqual({ data: { jadwalMenuId: scheduleId, tanggalLayanan: '2099-08-03', items: [{ bahanId: '40000000-0000-4000-8000-000000000001', bufferPercent: '5.5', bufferReason: 'Susut saat pencucian' }], seasoningPercent: '5' } });
    });
  });

  it('menerima override buffer tanpa keterangan', async () => {
    setup({ menu: ['V', 'I'], rab: ['V'] });
    expect(await screen.findByText('Rp 2.264,4')).toBeVisible();
    fireEvent.click(screen.getByRole('tab', { name: 'Bahan & BDD' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sesuaikan cadangan Beras sintetis' }));
    fireEvent.change(screen.getByLabelText('Cadangan Beras sintetis'), { target: { value: '4' } });
    fireEvent.click(screen.getByRole('button', { name: 'Terapkan cadangan' }));
    await waitFor(() => {
      const calls = vi.mocked(globalThis.fetch).mock.calls.filter(([url]) => String(url).endsWith('/pengadaan/kebutuhan/hitung'));
      expect(JSON.parse(String(calls.at(-1)?.[1]?.body))).toEqual({ data: { jadwalMenuId: scheduleId, tanggalLayanan: '2099-08-03', items: [{ bahanId: '40000000-0000-4000-8000-000000000001', bufferPercent: '4' }], seasoningPercent: '5' } });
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
    expect(vi.mocked(globalThis.fetch).mock.calls.some(([url]) => String(url).includes('tanggal=2000-01-01'))).toBe(true);
  });

  it('mengunci kontrol versi kalkulasi yang sudah tersimpan', async () => {
    setup({ menu: ['V', 'I'], rab: ['V'], foodCost: ['V'] }, { saved: calculation, approvedFoodCost: true });
    expect(await screen.findByText('Tersimpan · Versi 2')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Simpan hasil kalkulasi' })).toBeDisabled();
    fireEvent.click(screen.getByRole('tab', { name: 'Biaya menu' }));
    expect(await screen.findByLabelText('Persentase alokasi bumbu')).toHaveAttribute('readonly');
    expect(screen.getByText(/Nilai ini terkunci pada versi kalkulasi tersimpan/)).toBeVisible();
  });

  it('menemukan snapshot historis dari versi induk Jadwal Menu', async () => {
    const parentScheduleId = '10000000-0000-4000-8000-000000000099';
    const historicalItems = [{ tanggalLayanan: '2000-01-01' }];
    const child = { ...schedule, parentId: parentScheduleId, items: historicalItems };
    const parent = { ...schedule, id: parentScheduleId, version: 2, items: historicalItems };
    const historicalSnapshot = { ...calculation, jadwalMenuId: parentScheduleId, tanggalLayanan: ['2000-01-01'], operationalDate: '2000-01-01' };
    setup({ menu: ['V', 'I'], rab: ['V'] }, { saved: historicalSnapshot, scheduleDate: '2000-01-01', schedules: [child], scheduleHistory: [child, parent] });
    expect(await screen.findByText('Tersimpan · Versi 2')).toBeVisible();
    await waitFor(() => expect(screen.getByLabelText('Jadwal Menu')).toHaveValue(scheduleId));
    expect(screen.queryByText('Pratinjau belum disimpan')).not.toBeInTheDocument();
    expect(vi.mocked(globalThis.fetch).mock.calls.some(([url]) => String(url).includes(`/jadwal-menu/${parentScheduleId}/riwayat`))).toBe(false);
  });

  it('memakai food cost final Finance untuk KPI snapshot yang telah disetujui', async () => {
    setup({ menu: ['V'], rab: ['V'], foodCost: ['V'] }, { saved: calculation, approvedFoodCost: true });
    expect(await screen.findByText('Tersimpan · Versi 2')).toBeVisible();
    expect(await screen.findByText('Pemeriksaan biaya telah disetujui')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Lihat hasil review' })).toBeVisible();
    expect(await screen.findByText('Biaya menu final')).toBeVisible();
    expect(screen.getByText('Rp 3.000')).toBeVisible();
    expect(screen.getAllByText('Disetujui Pengawas Keuangan').length).toBeGreaterThan(0);
    expect(screen.queryByText('Rp 2.264,4')).not.toBeInTheDocument();
    await waitFor(() => expect(vi.mocked(globalThis.fetch).mock.calls.some(([url]) => String(url).includes(`snapshotKalkulasiId=${snapshotId}`))).toBe(true));
  });

  it('tidak meminta food cost ketika pengguna tidak memiliki izin lihat food cost', async () => {
    setup({ menu: ['V'], rab: ['V'] }, { saved: calculation });
    expect(await screen.findByText('Tersimpan · Versi 2')).toBeVisible();
    await waitFor(() => expect(vi.mocked(globalThis.fetch).mock.calls.some(([url]) => String(url).includes('/perencanaan/food-cost'))).toBe(false));
  });

  it('mengarahkan Ahli Gizi untuk menunggu saat usulan sedang diperiksa', async () => {
    setup({ menu: ['V'], rab: ['V'], foodCost: ['V', 'I'] }, { saved: calculation, foodCostStatus: 'MENUNGGU_REVIEW' });
    expect(await screen.findByText('Usulan sedang menunggu Pengawas Keuangan')).toBeVisible();
    expect(screen.getByText('Tidak ada tindakan Ahli Gizi saat ini. Isi usulan tetap tersimpan selama pemeriksaan berlangsung.')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Lihat usulan terkirim' })).toBeVisible();
    expect(screen.getByText('Menunggu pemeriksaan', { selector: '.calculation-workflow small' }).closest('.current')).toBeTruthy();
  });

  it('menjadikan revisi Finance sebagai tindakan berikutnya', async () => {
    setup({ menu: ['V'], rab: ['V'], foodCost: ['V', 'I'] }, { saved: calculation, foodCostStatus: 'PERLU_REVISI_AG' });
    expect(await screen.findByText('Usulan dikembalikan untuk direvisi')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Perbaiki usulan' })).toBeVisible();
    expect(screen.getByText('Perlu versi revisi', { selector: '.calculation-workflow small' }).closest('.current')).toBeTruthy();
    expect(screen.getByText('Dikembalikan untuk revisi', { selector: '.calculation-workflow small' }).closest('.upcoming')).toBeTruthy();
  });

  it('membuka tab biaya dan memindahkan fokus ke bahan yang diminta Keuangan', async () => {
    setup({ menu: ['V'], rab: ['V'], foodCost: ['V', 'I'] }, { saved: calculation, foodCostStatus: 'PERLU_REVISI_AG' });
    fireEvent.click(await screen.findByRole('button', { name: /Buka bahan/ }));
    await waitFor(() => expect(document.activeElement).toHaveAttribute('data-cost-ingredient', calculation.items[0].bahanId));
  });

  it('mengajukan satu periode melalui satu endpoint authoritative', async () => {
    setup({ menu: ['V'], rab: ['V'], foodCost: ['V', 'I'] }, { saved: calculation, foodCostStatus: 'DRAFT_AG' });
    const submit = await screen.findByRole('button', { name: 'Ajukan 1 periode ke Keuangan' });
    expect(screen.getByRole('heading', { name: 'Satu periode siap diajukan' })).toBeVisible();
    fireEvent.click(submit);

    expect(await screen.findByText(/Satu periode berhasil diajukan/)).toBeVisible();
    const call = vi.mocked(globalThis.fetch).mock.calls.find(([url, init]) => String(url).endsWith(`/perencanaan/food-cost/periode/${scheduleId}/ajukan`) && init?.method === 'POST');
    expect(call).toBeTruthy();
    expect(JSON.parse(String(call?.[1]?.body))).toEqual({ jadwalMenuVersi: 3 });
    expect(new Headers(call?.[1]?.headers).get('idempotency-key')).toBeTruthy();
    expect(vi.mocked(globalThis.fetch).mock.calls.some(([url]) => /\/perencanaan\/food-cost\/[^/]+\/ajukan$/.test(String(url)))).toBe(false);
  });

  it('menampilkan koreksi hanya untuk capability verifikasi RAB pada snapshot tersimpan', async () => {
    setup({ menu: ['V'], rab: ['V', 'K'], lampiranFinance: ['I'] }, { saved: calculation });
    expect(await screen.findByText('Tersimpan · Versi 2')).toBeVisible();
    expect(await screen.findByText('Rp 2.264,4')).toBeVisible();
    fireEvent.click(await screen.findByRole('tab', { name: 'Biaya menu' }));
    fireEvent.click(await screen.findByRole('button', { name: '+ Koreksi Pengawas Keuangan' }));
    expect(screen.getByRole('button', { name: 'Tutup' })).toHaveTextContent('×');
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
    expect(screen.getByText(/isi persentase bumbu pada tab Biaya menu/)).toBeVisible();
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

  it('mencari, menavigasi, dan mengganti Jadwal Menu dari banyak pilihan', async () => {
    const secondSchedule = {
      ...schedule,
      id: '10000000-0000-4000-8000-000000000002',
      nama: 'Jadwal Balita Pekan Dua',
      version: 4,
      items: [{ tanggalLayanan: '2099-08-10' }],
    };
    setup({ menu: ['V', 'I'], rab: ['V'] }, { schedules: [schedule, secondSchedule] });
    const input = await screen.findByRole('combobox', { name: 'Cari dan pilih Jadwal Menu' });
    await waitFor(() => expect((input as HTMLInputElement).value).toContain('Jadwal sintetis'));

    fireEvent.change(input, { target: { value: 'tidak ada' } });
    expect(screen.getByText('Pilihan tidak ditemukan.')).toBeVisible();

    fireEvent.change(input, { target: { value: 'balita pekan' } });
    const options = within(screen.getByRole('listbox'));
    expect(options.queryByRole('option', { name: /Jadwal sintetis/ })).not.toBeInTheDocument();
    expect(options.getByRole('option', { name: /Jadwal Balita Pekan Dua/ })).toBeVisible();
    fireEvent.keyDown(input, { key: 'Enter' });

    await waitFor(() => expect((input as HTMLInputElement).value).toContain('Jadwal Balita Pekan Dua'));
    await waitFor(() => expect(screen.getByLabelText('Tanggal layanan')).toHaveValue('2099-08-10'));
    await waitFor(() => {
      const calls = vi.mocked(globalThis.fetch).mock.calls.filter(([url]) => String(url).endsWith('/pengadaan/kebutuhan/hitung'));
      expect(JSON.parse(String(calls.at(-1)?.[1]?.body))).toEqual(expect.objectContaining({ data: expect.objectContaining({ jadwalMenuId: secondSchedule.id, tanggalLayanan: '2099-08-10' }) }));
    });
  });

  it('membuat BDD operasional dari bahan menu lalu meminta kalkulasi ulang', async () => {
    setup({ menu: ['V', 'I'], master: ['V', 'I'], rab: ['V'] }, { recalculateBddPercent: '90' });
    expect(await screen.findByText('Rp 2.264,4')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Ubah BDD Beras sintetis' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Bahan & BDD' }));
    expect(screen.getByRole('heading', { name: 'Kebutuhan bahan dan BDD' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Ubah BDD Beras sintetis' }));

    expect(await screen.findByRole('heading', { name: 'Ubah BDD Beras sintetis' })).toBeVisible();
    expect(await screen.findByDisplayValue('80% · BDD referensi TKPI')).toHaveAttribute('readonly');
    fireEvent.change(screen.getByLabelText('BDD operasional baru (%)'), { target: { value: '90' } });
    fireEvent.change(screen.getByLabelText('Sumber pengukuran *'), { target: { value: 'Uji timbang dapur' } });
    fireEvent.change(screen.getByLabelText('Alasan penyesuaian *'), { target: { value: 'Susut aktual sepuluh persen' } });
    fireEvent.click(screen.getByRole('button', { name: 'Simpan BDD operasional' }));

    await waitFor(() => {
      const call = vi.mocked(globalThis.fetch).mock.calls.find(([url, init]) => String(url).endsWith('/master/bdd-operasional') && init?.method === 'POST');
      expect(JSON.parse(String(call?.[1]?.body))).toEqual({
        bahanId: calculation.items[0].bahanId, bddOperasionalPersen: '90', berlakuDari: '2099-08-03',
        sumber: 'Uji timbang dapur', alasan: 'Susut aktual sepuluh persen',
      });
      expect(new Headers(call?.[1]?.headers).get('idempotency-key')).toBeTruthy();
    });
    expect(await screen.findByText(/BDD operasional Beras sintetis versi 1 disimpan dan kalkulasi diperbarui/)).toBeVisible();
    const ingredientTable = screen.getByRole('table', { name: 'Kebutuhan bahan menu' });
    const ingredientRow = within(ingredientTable).getByText('Beras sintetis').closest('tr');
    expect(ingredientRow).toHaveTextContent('90%');
    expect(ingredientRow).toHaveTextContent('BDD operasional');
    expect(ingredientRow).toHaveTextContent('133.333 g');

    fireEvent.click(screen.getByRole('tab', { name: 'Porsi' }));
    const smallPortion = screen.getByRole('article', { name: 'Porsi kecil' });
    const largePortion = screen.getByRole('article', { name: 'Porsi besar' });
    expect(smallPortion).toHaveTextContent('90%');
    expect(smallPortion).toHaveTextContent('55,556 g');
    expect(largePortion).toHaveTextContent('90%');
    expect(largePortion).toHaveTextContent('97,222 g');
  });

  it('memvalidasi persentase BDD dan mempertahankan idempotency key saat retry gagal', async () => {
    setup({ menu: ['V', 'I'], master: ['V', 'I'], rab: ['V'] }, { bddSaveStatus: 422 });
    expect(await screen.findByText('Rp 2.264,4')).toBeVisible();
    fireEvent.click(screen.getByRole('tab', { name: 'Bahan & BDD' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ubah BDD Beras sintetis' }));

    const percent = await screen.findByLabelText('BDD operasional baru (%)');
    const saveButton = screen.getByRole('button', { name: 'Simpan BDD operasional' });
    fireEvent.change(screen.getByLabelText('Sumber pengukuran *'), { target: { value: 'Uji timbang dapur' } });
    fireEvent.change(screen.getByLabelText('Alasan penyesuaian *'), { target: { value: 'Susut aktual' } });
    fireEvent.change(percent, { target: { value: '0' } });
    expect(percent).toHaveAttribute('aria-invalid', 'true');
    expect(saveButton).toBeDisabled();
    fireEvent.change(percent, { target: { value: '100.01' } });
    expect(saveButton).toBeDisabled();
    fireEvent.change(percent, { target: { value: '90' } });
    expect(saveButton).toBeEnabled();

    fireEvent.click(saveButton);
    expect(await screen.findByText(/BDD operasional gagal disimpan/)).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Ubah BDD Beras sintetis' })).toBeVisible();
    fireEvent.click(saveButton);
    await waitFor(() => expect(vi.mocked(globalThis.fetch).mock.calls.filter(([url, init]) => String(url).endsWith('/master/bdd-operasional') && init?.method === 'POST')).toHaveLength(2));
    const calls = vi.mocked(globalThis.fetch).mock.calls.filter(([url, init]) => String(url).endsWith('/master/bdd-operasional') && init?.method === 'POST');
    expect(new Headers(calls[0][1]?.headers).get('idempotency-key')).toBeTruthy();
    expect(new Headers(calls[1][1]?.headers).get('idempotency-key')).toBe(new Headers(calls[0][1]?.headers).get('idempotency-key'));
  });

  it('menampilkan BDD baca-saja tanpa izin input master', async () => {
    setup({ menu: ['V', 'I'], master: ['V'], rab: ['V'] });
    expect(await screen.findByText('Rp 2.264,4')).toBeVisible();
    expect(screen.queryByRole('table', { name: 'Kebutuhan bahan menu' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Bahan & BDD' }));
    expect(screen.getByRole('heading', { name: 'Kebutuhan bahan dan BDD' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Ubah BDD Beras sintetis' })).not.toBeInTheDocument();
    expect(screen.getByText('Hanya dapat dilihat')).toBeVisible();
  });

  it('mengedit BDD yang sudah ada sebagai versi baru tanpa menimpa lineage', async () => {
    setup({ menu: ['V', 'I'], master: ['V', 'I'], rab: ['V'] }, { existingBdd: true });
    expect(await screen.findByText('Rp 2.264,4')).toBeVisible();
    fireEvent.click(screen.getByRole('tab', { name: 'Bahan & BDD' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ubah BDD Beras sintetis' }));

    expect(await screen.findByText(/Versi lineage terbaru: 88% berlaku mulai/)).toBeVisible();
    expect(screen.getByLabelText('BDD operasional baru (%)')).toHaveValue('80');
    fireEvent.change(screen.getByLabelText('BDD operasional baru (%)'), { target: { value: '92' } });
    fireEvent.change(screen.getByLabelText('Sumber pengukuran *'), { target: { value: 'Uji timbang ulang' } });
    fireEvent.change(screen.getByLabelText('Alasan penyesuaian *'), { target: { value: 'Susut terbaru' } });
    fireEvent.click(screen.getByRole('button', { name: 'Simpan versi BDD' }));

    await waitFor(() => {
      const call = vi.mocked(globalThis.fetch).mock.calls.find(([url, init]) => String(url).endsWith('/master/bdd-operasional/70000000-0000-4000-8000-000000000001/versi') && init?.method === 'POST');
      expect(JSON.parse(String(call?.[1]?.body))).toEqual({
        bahanId: calculation.items[0].bahanId, bddOperasionalPersen: '92', berlakuDari: '2099-08-03', sumber: 'Uji timbang ulang', alasan: 'Susut terbaru',
      });
    });
    expect(await screen.findByText(/BDD operasional Beras sintetis versi 3 disimpan dan kalkulasi diperbarui/)).toBeVisible();
  });

  it('memakai default 5 persen dan tetap mewajibkan satu persentase alokasi bumbu', async () => {
    setup({ menu: ['V', 'I'], rab: ['V'] });
    expect(await screen.findByText('Rp 2.264,4')).toBeVisible();
    fireEvent.click(screen.getByRole('tab', { name: 'Biaya menu' }));
    const input = await screen.findByLabelText('Persentase alokasi bumbu');
    expect(screen.getByRole('region', { name: 'Alokasi biaya bumbu' })).toContainElement(input);
    expect(document.querySelector('.calculation-controls')).not.toContainElement(input);
    expect(input).toHaveValue('5');
    expect(screen.getByText(/Nilai awal 5%/)).toBeVisible();
    fireEvent.change(input, { target: { value: '' } });
    expect(screen.getByRole('button', { name: 'Hitung ulang' })).toBeDisabled();
    expect(screen.queryByLabelText(/alasan override/i)).not.toBeInTheDocument();

    fireEvent.change(input, { target: { value: '7.5' } });
    await waitFor(() => {
      const calls = vi.mocked(globalThis.fetch).mock.calls.filter(([url]) => String(url).endsWith('/pengadaan/kebutuhan/hitung'));
      expect(JSON.parse(String(calls.at(-1)?.[1]?.body))).toEqual({ data: { jadwalMenuId: scheduleId, tanggalLayanan: '2099-08-03', items: [], seasoningPercent: '7.5' } });
    });
    expect(await screen.findByRole('button', { name: 'Simpan hasil kalkulasi' })).toBeEnabled();
  });

  it('menampilkan lima gizi pokok dan membuka kandungan lainnya saat diminta', async () => {
    setup({ menu: ['V'], rab: ['V'] });
    expect(await screen.findByText('Rp 2.264,4')).toBeVisible();
    fireEvent.click(screen.getByRole('tab', { name: 'Gizi' }));

    expect(screen.getByRole('heading', { name: 'Nilai gizi dan persen pemenuhan zat gizi (AKG)' })).toBeVisible();
    expect(screen.queryByText(/Gizi memakai snapshot versi Menu/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Angka kebutuhan harian dapat diubah per komponen/)).not.toBeInTheDocument();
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
    for (const row of ['Total gizi menu', 'Kebutuhan zat gizi', '% Pemenuhan zat gizi']) expect(nutritionTable).toHaveTextContent(row);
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

  it('mengedit nilai gizi bahan dan menyimpannya agar total dihitung backend pada versi Menu baru', async () => {
    setup({ menu: ['V', 'I'], rab: ['V'] });
    expect(await screen.findByText('Rp 2.264,4')).toBeVisible();
    fireEvent.click(screen.getByRole('tab', { name: 'Gizi' }));

    expect(screen.queryByLabelText('Energi total Porsi kecil')).not.toBeInTheDocument();
    const energy = screen.getByLabelText('Energi Beras sintetis Porsi kecil');
    expect(energy).toHaveValue('180.000');
    fireEvent.change(energy, { target: { value: '185.5' } });
    fireEvent.change(screen.getByLabelText('Alasan perubahan *'), { target: { value: 'Hasil uji menu matang sintetis' } });
    fireEvent.click(screen.getByRole('button', { name: 'Simpan sebagai versi Menu baru' }));

    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Menu versi 2 berstatus draf'));
    const call = vi.mocked(globalThis.fetch).mock.calls.find(([url]) => String(url).endsWith(`/perencanaan/menu/${menuId}/versi`));
    expect(JSON.parse(String(call?.[1]?.body))).toEqual({ data: { penyesuaianGizi: [{
      urutan: 1, bahanId: '40000000-0000-4000-8000-000000000001', profilPorsiId: '30000000-0000-4000-8000-000000000001', komponen: 'energiKkal', nilai: '185.5', unit: '', sumber: 'Kalkulasi Menu', alasan: 'Hasil uji menu matang sintetis',
    }] } });
  });

  it('menampilkan total parsial dan alasan kebutuhan zat gizi belum tersedia', async () => {
    const withoutTarget: MenuCalculation = {
      ...calculation,
      perbandinganGizi: (calculation.perbandinganGizi ?? []).map((comparison, index) => index === 0 ? {
        ...comparison,
        targetGiziStatus: 'BELUM_LENGKAP',
        kandunganGizi: { ...comparison.kandunganGizi, proteinG: { value: '3.000', unit: 'G', complete: false } },
        kebutuhanGizi: { ...comparison.kebutuhanGizi, proteinG: { min: null, max: null, unit: 'G', complete: false } },
        pemenuhanGizi: { ...comparison.pemenuhanGizi, proteinG: { terhadapMinimumPersen: null, terhadapMaksimumPersen: null, complete: false } },
      } : comparison),
    };
    setup({ menu: ['V'], rab: ['V'] }, { saved: withoutTarget });
    expect(await screen.findByText('Rp 2.264,4')).toBeVisible();
    fireEvent.click(screen.getByRole('tab', { name: 'Gizi' }));

    expect(screen.getByText('Target gizi efektif belum tersedia')).toBeVisible();
    expect(screen.getByText(/Lengkapi master Kebutuhan zat gizi untuk Porsi kecil/)).toBeVisible();
    const table = screen.getByRole('table', { name: 'Nilai gizi menu per bahan dan porsi' });
    const totalRow = Array.from(table.querySelectorAll('tfoot tr')).find((row) => row.textContent?.includes('Total gizi menu'));
    expect(totalRow).toHaveTextContent('3');
    expect(totalRow).toHaveTextContent('Data sebagian');
    const targetRow = Array.from(table.querySelectorAll('tfoot tr')).find((row) => row.textContent?.includes('Kebutuhan zat gizi'));
    expect(targetRow).toHaveTextContent('Target belum tersedia');
    const fulfillmentRow = Array.from(table.querySelectorAll('tfoot tr')).find((row) => row.textContent?.includes('% Pemenuhan zat gizi'));
    expect(fulfillmentRow).toHaveTextContent('Target belum tersedia');
  });

  it('menampilkan nilai gizi tambahan parsial dan tidak menggantinya dengan tanda kosong', async () => {
    const partialAdditional: MenuCalculation = {
      ...calculation,
      perbandinganGizi: (calculation.perbandinganGizi ?? []).map((comparison, index) => index === 0 ? {
        ...comparison,
        kandunganGizi: { ...comparison.kandunganGizi, vitaminCMg: { value: '7.500', unit: 'MG', complete: false } },
      } : comparison),
    };
    setup({ menu: ['V'], rab: ['V'] }, { saved: partialAdditional });
    expect(await screen.findByText('Rp 2.264,4')).toBeVisible();
    fireEvent.click(screen.getByRole('tab', { name: 'Gizi' }));
    fireEvent.click(screen.getByRole('button', { name: 'Lihat nilai gizi selengkapnya' }));

    const table = screen.getByRole('table', { name: 'Nilai gizi lainnya per porsi' });
    const vitaminRow = Array.from(table.querySelectorAll('tbody tr')).find((row) => row.textContent?.includes('Vitamin C'));
    expect(vitaminRow).toHaveTextContent('7,5 mg');
    expect(vitaminRow).toHaveTextContent('Data sebagian');
  });

  it('memindahkan pilihan dan fokus tab dengan tombol panah, Home, dan End', async () => {
    setup({ menu: ['V'], rab: ['V'] });
    expect(await screen.findByText('Rp 2.264,4')).toBeVisible();
    const summary = screen.getByRole('tab', { name: 'Ringkasan' });
    summary.focus();

    fireEvent.keyDown(summary, { key: 'ArrowRight' });
    expect(screen.getByRole('tab', { name: 'Porsi' })).toHaveFocus();
    expect(screen.getByRole('tab', { name: 'Porsi' })).toHaveAttribute('aria-selected', 'true');
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Porsi' }), { key: 'End' });
    expect(screen.getByRole('tab', { name: 'Riwayat versi' })).toHaveFocus();
    fireEvent.keyDown(screen.getByRole('tab', { name: 'Riwayat versi' }), { key: 'Home' });
    expect(summary).toHaveFocus();
    expect(screen.getByRole('tabpanel')).toHaveAttribute('aria-labelledby', summary.id);
  });

  it('menampilkan sheet Porsi dari hasil backend tanpa menghitung ulang di browser', async () => {
    setup({ menu: ['V'], rab: ['V'] });
    expect(await screen.findByText('Rp 2.264,4')).toBeVisible();
    fireEvent.click(screen.getByRole('tab', { name: 'Porsi' }));
    const smallPortion = screen.getByRole('article', { name: 'Porsi kecil' });
    const largePortion = screen.getByRole('article', { name: 'Porsi besar' });
    expect(smallPortion).toHaveTextContent('2 porsi');
    expect(smallPortion).toHaveTextContent('Nasi putih');
    expect(smallPortion).toHaveTextContent('1/2 centong');
    expect(smallPortion).toHaveTextContent('62,5 g');
    expect(smallPortion).toHaveTextContent('80%');
    expect(largePortion).toHaveTextContent('1 porsi');
    expect(largePortion).toHaveTextContent('109,375 g');
    expect(largePortion).toHaveTextContent('80%');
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
    expect(screen.getByText('Referensi dukungan: trace-calculate')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Coba lagi' })).toBeVisible();
    expect(screen.queryByText('Menghitung menu...')).not.toBeInTheDocument();
    expect(screen.getAllByText('Anda tidak memiliki izin untuk tindakan ini.')).toHaveLength(1);
  });
});
import { MemoryRouter } from 'react-router-dom';
