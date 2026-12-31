import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FoodCostProposal, FoodCostPublication } from '../../lib/contract';
import { useSession } from '../../lib/session';
import { FinalRabAmounts, FoodCostReviewPage } from './FoodCostReviewPage';

const reviewId = '10000000-0000-4000-8000-000000000001';
const proposal: FoodCostProposal = {
  id: '20000000-0000-4000-8000-000000000001', version: 2, status: 'DISETUJUI_FINANCE', snapshotKalkulasiId: '30000000-0000-4000-8000-000000000001', snapshotKalkulasiVersi: 1,
  jadwalMenuId: '40000000-0000-4000-8000-000000000001', jadwalMenuVersi: 1, tanggalLayanan: '2099-08-03',
  totalBahanUtamaUsulanExactRupiah: '1000.000000', bumbuPersen: '5', biayaBumbuUsulanExactRupiah: '50.000000', totalUsulanExactRupiah: '1050.000000', jumlahPorsiTotal: 10, foodCostUsulanPerPorsiExactRupiah: '105.000000',
  statusProposal: 'DIAJUKAN_KE_FINANCE', statusReview: 'DISETUJUI_FINANCE', aktif: true, dibuatOleh: 'pg', dibuatOlehNama: 'Ahli Gizi Sintetis', dibuatPada: '2099-08-01T00:00:00Z',
  items: [{ bahanId: '50000000-0000-4000-8000-000000000001', bahanVersi: 1, bahanNama: 'Beras sintetis', kebutuhanKotorGram: '50.000', kebutuhanBufferGram: '0.000', kebutuhanDenganBufferGram: '50.000', hargaUsulanRupiah: '20000', satuanHarga: 'kg', gramPerSatuan: '1000', sumberHarga: 'Pemasok sintetis', biayaUsulanExactRupiah: '1000.000000' }],
  reviewTerbaru: { id: reviewId, version: 1, status: 'DISETUJUI_FINANCE', proposalId: '20000000-0000-4000-8000-000000000001', totalUsulanExactRupiah: '1050.000000', jumlahPorsiTotal: 10, foodCostDisetujuiPerPorsiExactRupiah: '105.000000', totalBahanUtamaDisetujuiExactRupiah: '1000.000000', biayaBumbuDisetujuiExactRupiah: '50.000000', totalDisetujuiExactRupiah: '1050.000000', selisihTotalExactRupiah: '0.000000', statusPagu: 'DALAM_PAGU', paguTotalRupiah: '15000', direviewOleh: 'pk', direviewOlehNama: 'Finance Sintetis', direviewPada: '2099-08-02T00:00:00Z', items: [] },
};
const publication: FoodCostPublication = {
  id: '60000000-0000-4000-8000-000000000001', reviewId, proposalId: proposal.id, tanggalLayanan: proposal.tanggalLayanan, awalMinggu: proposal.tanggalLayanan,
  sourceFingerprint: 'a'.repeat(64), publishedBy: 'pk', publishedAt: '2099-08-02T00:00:00Z', procurement: { status: 'DIPUBLIKASIKAN', jumlahBahan: 1 },
  rabFinal: { status: 'DIBLOKIR_PEMBULATAN', exactTotalRupiah: '1000.000000', realRupiah: null, roundedRupiah: null, roundingDifferenceRupiah: null, roundingRuleId: null, roundingRuleVersion: null },
};
const pendingProposal: FoodCostProposal = { ...proposal, status: 'MENUNGGU_REVIEW', statusReview: 'MENUNGGU_REVIEW', reviewTerbaru: null };
const weekly = { id: `${proposal.jadwalMenuId}:1`, jadwalMenuId: proposal.jadwalMenuId, jadwalMenuVersi: 1, namaJadwal: 'Jadwal Menu Pekan Pertama', tanggalMulai: proposal.tanggalLayanan, tanggalSelesai: '2099-08-07', jumlahHariLayanan: 5, jumlahUsulan: 5, jumlahMenungguReview: 5, jumlahSelesaiDiperiksa: 0, jumlahPerluRevisi: 0, jumlahDisetujui: 0, statusKelengkapan: 'LENGKAP', statusReview: 'MENUNGGU_REVIEW', dapatDisetujui: false, persetujuan: null, totalRabUsulanExactRupiah: '5250.000000', totalPaguRupiah: '5000.000000', selisihPaguExactRupiah: '-250.000000', statusPagu: 'MELEBIHI_PAGU', days: [0, 1, 2, 3, 4].map((offset) => ({ tanggalLayanan: `2099-08-0${offset + 3}`, proposalId: offset === 0 ? proposal.id : `20000000-0000-4000-8000-00000000000${offset + 1}`, statusProposal: 'DIAJUKAN_KE_FINANCE', statusReview: 'MENUNGGU_REVIEW', totalUsulanExactRupiah: '1050.000000', paguTotalRupiah: '1000.000000', selisihExactRupiah: '-50.000000', statusPagu: 'MELEBIHI_PAGU' })) };
function response(body: unknown, status = 200) { return Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })); }
function client() { return new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } }); }

describe('FoodCostReviewPage publication', () => {
  afterEach(() => { vi.restoreAllMocks(); useSession.getState().clear(); });

  it('menampilkan nominal asli dan total akhir dari server tanpa menghitung ulang', () => {
    render(<FinalRabAmounts rab={{ ...publication.rabFinal, status: 'FINAL', roundingPoint: 'PER_TOTAL', exactTotalRupiah: '1050.052500', roundedRupiah: '1051' }} />);
    expect(screen.getByText('Rp 1.050,0525')).toBeVisible();
    expect(screen.getByText('Rp 1.051')).toBeVisible();
    expect(screen.getByText('Total akhir')).toBeVisible();
  });

  it('menampilkan publikasi pengadaan dan status RAB yang terblokir', async () => {
    useSession.getState().setSession('token', { id: 'pk', name: 'Finance', username: 'pk', role: 'PK', permissions: { foodCostReview: ['V', 'K'], rab: ['V', 'K'] } });
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const url = String(input);
      if (url.includes('/keuangan/review-food-cost-mingguan?')) return response({ items: [weekly], total: 1, limit: 50, offset: 0 });
      if (url.includes('/keuangan/review-food-cost?')) return response({ items: [proposal], total: 1, limit: 50, offset: 0 });
      if (url.endsWith(`/keuangan/review-food-cost/${proposal.id}`)) return response(proposal);
      if (url.includes('/keuangan/mapping-het?')) return response({ items: [], total: 0, limit: 50, offset: 0 });
      if (url.includes('/keuangan/food-cost-publikasi?')) return response({ items: [publication], total: 1, limit: 50, offset: 0 });
      if (url.endsWith(`/keuangan/food-cost-publikasi/${publication.id}/bangun-rab-final`) && init?.method === 'POST') return response({ statusCode: 422, code: 'ATURAN_BISNIS', message: 'DITOLAK: aturan pembulatan belum tersedia' }, 422);
      throw new Error(`Request test tidak dikenali: ${init?.method ?? 'GET'} ${url}`);
    });
    render(<QueryClientProvider client={client()}><FoodCostReviewPage /></QueryClientProvider>);

    expect(await screen.findByText(/Kebutuhan pengadaan: Diterbitkan \(1 bahan\)/)).toBeVisible();
    expect(screen.getByText('Bahan utama diperiksa')).toBeVisible();
    expect(screen.getByText('Biaya bumbu (5%)')).toBeVisible();
    expect(screen.getByText('Total hasil pemeriksaan')).toBeVisible();
    expect(screen.getByText('Biaya menu usulan per porsi')).toBeVisible();
    expect(screen.getByText('Biaya menu hasil pemeriksaan per porsi')).toBeVisible();
    expect(screen.getAllByText('Rp 105')).toHaveLength(2);
    expect(screen.getByText('Dalam batas anggaran')).toBeVisible();
    expect(screen.getByText(/Biaya bumbu tidak menjadi item PO/)).toBeVisible();
    expect(screen.getByText(/RAB: Terblokir karena aturan pembulatan/)).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Unduh PDF' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Bangun RAB final' }));
    await waitFor(() => expect(fetchMock.mock.calls.some(([url, init]) => String(url).endsWith('/bangun-rab-final') && init?.method === 'POST')).toBe(true));
    expect(await screen.findByText('DITOLAK: aturan pembulatan belum tersedia')).toBeVisible();
  });

  it('tidak memilih keputusan bahan secara otomatis', async () => {
    useSession.getState().setSession('token', { id: 'pk', name: 'Finance', username: 'pk', role: 'PK', permissions: { foodCostReview: ['V', 'K'] } });
    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = String(input);
      if (url.includes('/keuangan/review-food-cost-mingguan?')) return response({ items: [weekly], total: 1, limit: 50, offset: 0 });
      if (url.includes('/keuangan/review-food-cost?')) return response({ items: [pendingProposal], total: 1, limit: 50, offset: 0 });
      if (url.endsWith(`/keuangan/review-food-cost/${pendingProposal.id}`)) return response(pendingProposal);
      if (url.includes('/keuangan/mapping-het?')) return response({ items: [], total: 0, limit: 50, offset: 0 });
      if (url.includes('/keuangan/food-cost-publikasi?')) return response({ items: [], total: 0, limit: 50, offset: 0 });
      throw new Error(`Request test tidak dikenali: ${url}`);
    });
    render(<QueryClientProvider client={client()}><FoodCostReviewPage /></QueryClientProvider>);

    const decision = await screen.findByLabelText('Keputusan Beras sintetis');
    expect(decision).toHaveValue('');
    expect(screen.getByText('0 dari 1 bahan diperiksa')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Simpan review Finance' })).toBeDisabled();
    fireEvent.change(decision, { target: { value: 'DISETUJUI_SESUAI_USULAN' } });
    expect(screen.getByText('1 dari 1 bahan diperiksa')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Simpan review Finance' })).toBeEnabled();
  });

  it('menyetujui seluruh periode hanya setelah semua tanggal selesai diperiksa', async () => {
    useSession.getState().setSession('token', { id: 'pk', name: 'Finance', username: 'pk', role: 'PK', permissions: { foodCostReview: ['V', 'K'] } });
    const reviewedProposal: FoodCostProposal = { ...proposal, status: 'SELESAI_DIPERIKSA', statusReview: 'SELESAI_DIPERIKSA',
      reviewTerbaru: { ...proposal.reviewTerbaru!, status: 'SELESAI_DIPERIKSA' } };
    const readyWeek = { ...weekly, jumlahMenungguReview: 0, jumlahSelesaiDiperiksa: 5, statusReview: 'SIAP_DISETUJUI', dapatDisetujui: true,
      days: weekly.days.map((day) => ({ ...day, statusReview: 'SELESAI_DIPERIKSA' })) };
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const url = String(input);
      if (url.includes(`/keuangan/review-food-cost/periode/${proposal.jadwalMenuId}/setujui`) && init?.method === 'POST') return response({ ...readyWeek, statusReview: 'DISETUJUI_FINANCE', dapatDisetujui: false });
      if (url.includes('/keuangan/review-food-cost-mingguan?')) return response({ items: [readyWeek], total: 1, limit: 50, offset: 0 });
      if (url.includes('/keuangan/review-food-cost?')) return response({ items: [reviewedProposal], total: 1, limit: 50, offset: 0 });
      if (url.endsWith(`/keuangan/review-food-cost/${reviewedProposal.id}`)) return response(reviewedProposal);
      if (url.includes('/keuangan/mapping-het?')) return response({ items: [], total: 0, limit: 50, offset: 0 });
      if (url.includes('/keuangan/food-cost-publikasi?')) return response({ items: [], total: 0, limit: 50, offset: 0 });
      throw new Error(`Request test tidak dikenali: ${init?.method ?? 'GET'} ${url}`);
    });
    render(<QueryClientProvider client={client()}><FoodCostReviewPage /></QueryClientProvider>);

    const approve = await screen.findByRole('button', { name: 'Setujui 1 periode' });
    expect(approve).toBeEnabled();
    expect(await screen.findByText(/menunggu persetujuan satu periode/)).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Setujui 1 periode' }));
    expect(screen.getByRole('dialog', { name: 'Konfirmasi persetujuan periode' })).toBeVisible();
    expect(fetchMock.mock.calls.some(([url, init]) => String(url).includes('/setujui') && init?.method === 'POST')).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Konfirmasi dan terbitkan' }));
    await waitFor(() => expect(fetchMock.mock.calls.some(([url, init]) => String(url).includes('/setujui') && init?.method === 'POST')).toBe(true));
    expect(await screen.findByText(/diterbitkan secara atomik/)).toBeVisible();
  });

  it('menampilkan total RAB, pagu mingguan, dan pagu setiap hari', async () => {
    useSession.getState().setSession('token', { id: 'pk', name: 'Finance', username: 'pk', role: 'PK', permissions: { foodCostReview: ['V', 'K'] } });
    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = String(input);
      if (url.includes('/keuangan/review-food-cost-mingguan?')) return response({ items: [weekly], total: 1, limit: 50, offset: 0 });
      if (url.includes('/keuangan/review-food-cost?')) return response({ items: [pendingProposal], total: 1, limit: 50, offset: 0 });
      if (url.endsWith(`/keuangan/review-food-cost/${pendingProposal.id}`)) return response(pendingProposal);
      if (url.includes('/keuangan/mapping-het?')) return response({ items: [], total: 0, limit: 50, offset: 0 });
      if (url.includes('/keuangan/food-cost-publikasi?')) return response({ items: [], total: 0, limit: 50, offset: 0 });
      throw new Error(`Request test tidak dikenali: ${url}`);
    });
    render(<QueryClientProvider client={client()}><FoodCostReviewPage /></QueryClientProvider>);
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Ringkasan RAB dan batas anggaran mingguan' })).toBeVisible();
      expect(screen.getByText('Total RAB usulan mingguan')).toBeVisible();
      expect(screen.getByText('Total batas anggaran mingguan')).toBeVisible();
      expect(screen.getByText('Rp 5.250')).toBeVisible();
      expect(screen.getByText('Rp 5.000')).toBeVisible();
      expect(screen.getAllByText('Melebihi batas anggaran').length).toBeGreaterThan(1);
      expect(screen.getAllByRole('button', { name: 'Periksa' })).toHaveLength(5);
    });
  });

  it('membuka usulan awal dan revisi sebagai riwayat baca-saja', async () => {
    useSession.getState().setSession('token', { id: 'pk', name: 'Finance', username: 'pk', role: 'PK', permissions: { foodCostReview: ['V', 'K'] } });
    const originalId = '20000000-0000-4000-8000-000000000099';
    const revised: FoodCostProposal = { ...proposal, version: 4, parentId: originalId, totalUsulanExactRupiah: '1000.000000',
      items: [{ ...proposal.items[0], hargaUsulanRupiah: '19000', sumberHarga: 'Catatan harga terbaru' }],
      riwayatProposal: [
        { id: proposal.id, version: 4, parentId: originalId, aktif: true, statusProposal: 'DIAJUKAN_KE_FINANCE', totalUsulanExactRupiah: '1000.000000', dibuatPada: proposal.dibuatPada },
        { id: originalId, version: 2, aktif: false, statusProposal: 'PERLU_REVISI_AG', totalUsulanExactRupiah: '1050.000000', dibuatPada: '2099-07-31T00:00:00Z' },
      ] };
    const original: FoodCostProposal = { ...proposal, id: originalId, version: 2, aktif: false, status: 'PERLU_REVISI_AG', statusProposal: 'DIAJUKAN_KE_FINANCE', statusReview: 'PERLU_REVISI_AG',
      items: [{ ...proposal.items[0], hargaUsulanRupiah: '20000', sumberHarga: 'Catatan harga awal' }],
      reviewTerbaru: { ...proposal.reviewTerbaru!, id: '10000000-0000-4000-8000-000000000099', proposalId: originalId, status: 'PERLU_REVISI_AG', catatan: 'Periksa kembali sumber harga.', totalDisetujuiExactRupiah: undefined, items: [{ id: '70000000-0000-4000-8000-000000000001', bahanId: proposal.items[0].bahanId, bahanNama: proposal.items[0].bahanNama, keputusan: 'DITOLAK_PERLU_REVISI', hargaUsulanRupiah: '20000', satuanUsulan: 'kg', biayaUsulanExactRupiah: '1000.000000', alasan: 'Sumber harga perlu diperbarui.' }] },
      riwayatProposal: revised.riwayatProposal };
    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = String(input);
      if (url.includes('/keuangan/review-food-cost-mingguan?')) return response({ items: [weekly], total: 1, limit: 50, offset: 0 });
      if (url.includes('/keuangan/review-food-cost?')) return response({ items: [revised], total: 1, limit: 50, offset: 0 });
      if (url.endsWith(`/keuangan/review-food-cost/${originalId}`)) return response(original);
      if (url.endsWith(`/keuangan/review-food-cost/${proposal.id}`)) return response(revised);
      if (url.includes('/keuangan/mapping-het?')) return response({ items: [], total: 0, limit: 50, offset: 0 });
      if (url.includes('/keuangan/food-cost-publikasi?')) return response({ items: [publication], total: 1, limit: 50, offset: 0 });
      throw new Error(`Request test tidak dikenali: ${url}`);
    });
    render(<QueryClientProvider client={client()}><FoodCostReviewPage /></QueryClientProvider>);

    expect(await screen.findByRole('heading', { name: 'Riwayat usulan awal dan revisi' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: /Versi 2 Usulan awal/ }));
    expect(await screen.findByText('Catatan harga awal')).toBeVisible();
    expect(screen.getByText('Ditolak, perlu revisi')).toBeVisible();
    expect(screen.getByText('Sumber harga perlu diperbarui.')).toBeVisible();
    expect(screen.queryByRole('textbox', { name: /Harga usulan Beras/ })).not.toBeInTheDocument();
  });
});
