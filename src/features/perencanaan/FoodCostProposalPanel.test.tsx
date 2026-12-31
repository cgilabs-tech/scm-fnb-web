import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FoodCostProposal, MenuCalculation } from '../../lib/contract';
import { useSession } from '../../lib/session';
import { FoodCostProposalPanel } from './FoodCostProposalPanel';

const calculation: MenuCalculation = {
  id: '10000000-0000-4000-8000-000000000001', version: 1, status: 'TERCATAT', jadwalMenuId: '20000000-0000-4000-8000-000000000001', jadwalMenuVersi: 1,
  tanggalLayanan: ['2099-01-01'], jumlahPorsiTotal: 3, alokasiPorsi: [], labelHarga: 'Estimasi', kandunganGizi: {},
  items: [{ bahanId: '30000000-0000-4000-8000-000000000001', bahanNama: 'Beras sintetis', bahanVersi: 1, kebutuhanBersihGram: '80.000', kebutuhanKotorGram: '100.000', kebutuhanBufferGram: '2.000', kebutuhanDenganBufferGram: '102.000', kebutuhanPoGram: '102.000', bufferPersen: '2', bufferSumber: 'SETTING' }],
};
const proposal: FoodCostProposal = {
  id: '40000000-0000-4000-8000-000000000001', version: 2, status: 'PERLU_REVISI_AG', snapshotKalkulasiId: calculation.id, snapshotKalkulasiVersi: 1,
  jadwalMenuId: calculation.jadwalMenuId, jadwalMenuVersi: 1, tanggalLayanan: '2099-01-01', totalBahanUtamaUsulanExactRupiah: '2550.000000',
  bumbuPersen: '5', biayaBumbuUsulanExactRupiah: '127.500000', totalUsulanExactRupiah: '2677.500000',
  jumlahPorsiTotal: 3, foodCostUsulanPerPorsiExactRupiah: '892.500000',
  perbandinganPaguUsulan: { status: 'DALAM_PAGU', paguTotalRupiah: '15000', totalUsulanExactRupiah: '2677.500000', selisihExactRupiah: '12322.500000', kekurangan: [] },
  statusProposal: 'DIAJUKAN_KE_FINANCE', statusReview: 'PERLU_REVISI_AG', aktif: true, dibuatOleh: 'pg', dibuatPada: '2098-12-01T00:00:00Z',
  items: [{ id: '50000000-0000-4000-8000-000000000001', bahanId: calculation.items[0].bahanId, bahanVersi: 1, bahanNama: 'Beras sintetis', kebutuhanKotorGram: '100.000', kebutuhanBufferGram: '2.000', kebutuhanDenganBufferGram: '102.000', hargaUsulanRupiah: '25000', satuanHarga: 'kg', gramPerSatuan: '1000', sumberHarga: 'Pemasok sintetis', referensiSumber: 'REF-1', biayaUsulanExactRupiah: '2550.000000' }],
  reviewTerbaru: { id: '60000000-0000-4000-8000-000000000001', version: 1, status: 'PERLU_REVISI_AG', proposalId: '40000000-0000-4000-8000-000000000001', totalUsulanExactRupiah: '2550.000000', direviewOleh: 'pk', direviewOlehNama: 'Finance sintetis', direviewPada: '2098-12-02T00:00:00Z', items: [{ id: '70000000-0000-4000-8000-000000000001', bahanId: calculation.items[0].bahanId, bahanNama: 'Beras sintetis', keputusan: 'PERLU_KONVERSI', hargaUsulanRupiah: '25000', satuanUsulan: 'kg', biayaUsulanExactRupiah: '2550.000000', alasan: 'Konversi perlu diperjelas' }, { id: '70000000-0000-4000-8000-000000000002', bahanId: '30000000-0000-4000-8000-000000000099', bahanNama: 'Garam sintetis', keputusan: 'DISETUJUI_SESUAI_USULAN', hargaUsulanRupiah: '5000', satuanUsulan: 'kg', biayaUsulanExactRupiah: '50.000000' }] },
};

function response(body: unknown, status = 200) { return Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })); }
function client() { return new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } }); }

describe('FoodCostProposalPanel', () => {
  afterEach(() => { vi.restoreAllMocks(); useSession.getState().clear(); });

  it('membuka revisi Finance sebagai versi baru dengan nilai usulan sebelumnya', async () => {
    useSession.getState().setSession('token', { id: 'pg', name: 'Ahli Gizi', username: 'pg', role: 'PG', permissions: { foodCost: ['V', 'I'] } });
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const url = String(input);
      if (url.includes('/perencanaan/food-cost?')) return response({ items: [proposal], total: 1, limit: 50, offset: 0 });
      if (url.endsWith(`/perencanaan/food-cost/${proposal.id}`)) return response(proposal);
      if (url.endsWith('/perencanaan/food-cost') && init?.method === 'POST') return response({ ...proposal, id: '80000000-0000-4000-8000-000000000001', version: 3, statusProposal: 'DRAFT_AG', statusReview: 'BELUM_DIAJUKAN', reviewTerbaru: null }, 201);
      throw new Error(`Request test tidak dikenali: ${init?.method ?? 'GET'} ${url}`);
    });
    render(<QueryClientProvider client={client()}><FoodCostProposalPanel calculation={calculation} /></QueryClientProvider>);

    const revisionRequest = await screen.findByRole('alert');
    expect(revisionRequest).toHaveTextContent('Perbaiki permintaan dari Pengawas Keuangan');
    expect(revisionRequest).toHaveTextContent('Beras sintetis');
    expect(revisionRequest).toHaveTextContent('Perlu konversi satuan · Konversi perlu diperjelas');
    expect(revisionRequest).not.toHaveTextContent('Garam sintetis');
    const guidance = screen.getByLabelText('Ringkasan alur usulan biaya');
    expect(guidance).toHaveTextContent('Perlu revisi Ahli Gizi');
    expect(guidance).toHaveTextContent('Pemilik tahap berikutnyaAhli Gizi');
    expect(await screen.findByText('Bahan utama usulan')).toBeVisible();
    expect(screen.getByRole('complementary', { name: 'Total biaya menu' })).toHaveTextContent('Rp 2.677,5');
    expect(screen.getByText('Biaya bumbu (5%)')).toBeVisible();
    expect(screen.getByText('Total paket usulan')).toBeVisible();
    expect(screen.getAllByText('Biaya menu usulan per porsi')).toHaveLength(2);
    expect(screen.getAllByText('Rp 892,5')).toHaveLength(2);
    expect(screen.getByText('Biaya menu disetujui per porsi')).toBeVisible();
    expect(screen.getByText('Selisih pemeriksaan vs usulan')).toBeVisible();
    expect(screen.getAllByText('Tersedia setelah pemeriksaan Keuangan')).toHaveLength(2);
    expect(screen.getByText('Selisih terhadap batas anggaran')).toBeVisible();
    expect(screen.getByText('Rp 12.322,5')).toBeVisible();
    expect(screen.getByText('Status batas anggaran')).toBeVisible();
    expect(screen.getByText('Dalam batas anggaran')).toBeVisible();
    const priceInput = await screen.findByLabelText('Harga usulan Beras sintetis');
    expect(priceInput).toHaveValue('25000');
    expect(screen.getByRole('status')).toHaveTextContent('4 dari 4 kolom wajib terisi');
    fireEvent.change(priceInput, { target: { value: '26000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Simpan versi revisi' }));

    await waitFor(() => expect(fetchMock.mock.calls.some(([url, init]) => String(url).endsWith('/perencanaan/food-cost') && init?.method === 'POST')).toBe(true));
    const call = fetchMock.mock.calls.find(([url, init]) => String(url).endsWith('/perencanaan/food-cost') && init?.method === 'POST');
    expect(JSON.parse(String(call?.[1]?.body))).toMatchObject({ snapshotKalkulasiId: calculation.id, items: [{ bahanId: calculation.items[0].bahanId, hargaUsulanRupiah: '26000', satuanHarga: 'kg', gramPerSatuan: '1000', sumberHarga: 'Pemasok sintetis' }] });
  });

  it('menjelaskan bahwa total authoritative muncul setelah draft disimpan', async () => {
    useSession.getState().setSession('token', { id: 'pg', name: 'Ahli Gizi', username: 'pg', role: 'PG', permissions: { foodCost: ['V', 'I'] } });
    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      if (String(input).includes('/perencanaan/food-cost?')) return response({ items: [], total: 0, limit: 50, offset: 0 });
      throw new Error(`Request test tidak dikenali: GET ${String(input)}`);
    });
    render(<QueryClientProvider client={client()}><FoodCostProposalPanel calculation={calculation} /></QueryClientProvider>);

    const total = await screen.findByRole('complementary', { name: 'Total biaya menu' });
    expect(total).toHaveTextContent('Belum tersedia');
    expect(total).toHaveTextContent('simpan draft');
  });

  it('menandai draf tanggal siap tanpa menawarkan pengajuan harian', async () => {
    useSession.getState().setSession('token', { id: 'pg', name: 'Ahli Gizi', username: 'pg', role: 'PG', permissions: { foodCost: ['V', 'I'] } });
    const draft = { ...proposal, status: 'BELUM_DIAJUKAN', statusProposal: 'DRAFT_AG' as const, statusReview: 'BELUM_DIAJUKAN', reviewTerbaru: null };
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
      const url = String(input);
      if (url.includes('/perencanaan/food-cost?')) return response({ items: [draft], total: 1, limit: 50, offset: 0 });
      if (url.endsWith(`/perencanaan/food-cost/${draft.id}`)) return response(draft);
      throw new Error(`Request test tidak dikenali: ${init?.method ?? 'GET'} ${url}`);
    });
    render(<QueryClientProvider client={client()}><FoodCostProposalPanel calculation={calculation} /></QueryClientProvider>);

    const guidance = await screen.findByLabelText('Ringkasan alur usulan biaya');
    expect(guidance).toHaveTextContent('Draf belum diajukan');
    expect(guidance).toHaveTextContent('Pemilik tahap berikutnyaAhli Gizi');
    expect(await screen.findByText('Draf tanggal ini siap')).toBeVisible();
    expect(screen.getByText(/Pengajuan dilakukan satu kali untuk seluruh periode/)).toBeVisible();
    expect(screen.queryByRole('button', { name: /Ajukan ke Pengawas Keuangan/ })).not.toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/ajukan'))).toBe(false);
  });

  it('menjelaskan profil porsi yang membuat perbandingan pagu belum lengkap', async () => {
    useSession.getState().setSession('token', { id: 'pg', name: 'Ahli Gizi', username: 'pg', role: 'PG', permissions: { foodCost: ['V'] } });
    const incomplete = { ...proposal, perbandinganPaguUsulan: {
      status: 'BELUM_LENGKAP', paguTotalRupiah: null, totalUsulanExactRupiah: proposal.totalUsulanExactRupiah,
      selisihExactRupiah: null, kekurangan: ['Pagu efektif Porsi besar'],
    } };
    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = String(input);
      if (url.includes('/perencanaan/food-cost?')) return response({ items: [incomplete], total: 1, limit: 50, offset: 0 });
      if (url.endsWith(`/perencanaan/food-cost/${proposal.id}`)) return response(incomplete);
      throw new Error(`Request test tidak dikenali: GET ${url}`);
    });

    render(<QueryClientProvider client={client()}><FoodCostProposalPanel calculation={calculation} /></QueryClientProvider>);

    expect(await screen.findByText('Status batas anggaran')).toBeVisible();
    expect(screen.getByText('Belum lengkap')).toBeVisible();
    expect(screen.getAllByText('Pagu efektif Porsi besar')).toHaveLength(2);
    expect(screen.getByText('Selisih terhadap batas anggaran').parentElement).toHaveTextContent('Belum tersedia');
  });
});
