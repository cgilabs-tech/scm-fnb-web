import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FoodCostProposal, MenuCalculation } from '../../lib/contract';
import { useSession } from '../../lib/session';
import { FoodCostProposalPanel } from './FoodCostProposalPanel';

const calculation: MenuCalculation = {
  id: '10000000-0000-4000-8000-000000000001', version: 1, status: 'TERCATAT', jadwalMenuId: '20000000-0000-4000-8000-000000000001', jadwalMenuVersi: 1,
  tanggalLayanan: ['2099-01-01'], jumlahPorsiTotal: 1, alokasiPorsi: [], labelHarga: 'Estimasi', kandunganGizi: {},
  items: [{ bahanId: '30000000-0000-4000-8000-000000000001', bahanNama: 'Beras sintetis', bahanVersi: 1, kebutuhanBersihGram: '80.000', kebutuhanKotorGram: '100.000', kebutuhanBufferGram: '2.000', kebutuhanDenganBufferGram: '102.000', kebutuhanPoGram: '102.000', bufferPersen: '2', bufferSumber: 'SETTING' }],
};
const proposal: FoodCostProposal = {
  id: '40000000-0000-4000-8000-000000000001', version: 2, status: 'PERLU_REVISI_AG', snapshotKalkulasiId: calculation.id, snapshotKalkulasiVersi: 1,
  jadwalMenuId: calculation.jadwalMenuId, jadwalMenuVersi: 1, tanggalLayanan: '2099-01-01', totalUsulanExactRupiah: '2550.000000',
  statusProposal: 'DIAJUKAN_KE_FINANCE', statusReview: 'PERLU_REVISI_AG', aktif: true, dibuatOleh: 'pg', dibuatPada: '2098-12-01T00:00:00Z',
  items: [{ id: '50000000-0000-4000-8000-000000000001', bahanId: calculation.items[0].bahanId, bahanVersi: 1, bahanNama: 'Beras sintetis', kebutuhanKotorGram: '100.000', kebutuhanBufferGram: '2.000', kebutuhanDenganBufferGram: '102.000', hargaUsulanRupiah: '25000', satuanHarga: 'kg', gramPerSatuan: '1000', sumberHarga: 'Pemasok sintetis', referensiSumber: 'REF-1', biayaUsulanExactRupiah: '2550.000000' }],
  reviewTerbaru: { id: '60000000-0000-4000-8000-000000000001', version: 1, status: 'PERLU_REVISI_AG', proposalId: '40000000-0000-4000-8000-000000000001', totalUsulanExactRupiah: '2550.000000', direviewOleh: 'pk', direviewOlehNama: 'Finance sintetis', direviewPada: '2098-12-02T00:00:00Z', items: [{ id: '70000000-0000-4000-8000-000000000001', bahanId: calculation.items[0].bahanId, bahanNama: 'Beras sintetis', keputusan: 'PERLU_KONVERSI', hargaUsulanRupiah: '25000', satuanUsulan: 'kg', biayaUsulanExactRupiah: '2550.000000', alasan: 'Konversi perlu diperjelas' }] },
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

    expect(await screen.findByRole('alert')).toHaveTextContent('Pengawas Keuangan meminta revisi');
    const priceInput = await screen.findByLabelText('Harga usulan Beras sintetis');
    expect(priceInput).toHaveValue('25000');
    fireEvent.change(priceInput, { target: { value: '26000' } });
    fireEvent.click(screen.getByRole('button', { name: 'Simpan versi revisi' }));

    await waitFor(() => expect(fetchMock.mock.calls.some(([url, init]) => String(url).endsWith('/perencanaan/food-cost') && init?.method === 'POST')).toBe(true));
    const call = fetchMock.mock.calls.find(([url, init]) => String(url).endsWith('/perencanaan/food-cost') && init?.method === 'POST');
    expect(JSON.parse(String(call?.[1]?.body))).toMatchObject({ snapshotKalkulasiId: calculation.id, items: [{ bahanId: calculation.items[0].bahanId, hargaUsulanRupiah: '26000', satuanHarga: 'kg', gramPerSatuan: '1000', sumberHarga: 'Pemasok sintetis' }] });
  });
});
