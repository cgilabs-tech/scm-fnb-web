import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RolePermissions, StockOpname } from '../../lib/contract';
import { useSession } from '../../lib/session';
import { StockOpnamePage } from './StockOpnamePage';

const basePermissions: RolePermissions = {
  master: [], resep: [], menu: [], pembelian: [], langsung: [], penerimaan: [], gudang: [], stokOpname: [], produksi: [], persiapanQc: [], sampel: [], distribusi: [], sisaPangan: [],
  keuangan: [], rab: [], dashboard: [], pembinaan: [], setting: [], pengguna: [], audit: [], pegawai: [], kategoriPengeluaran: [], kategoriPengeluaranKeputusan: [], aturanPembulatan: [], aturanPembulatanKeputusan: [], identitasTerlindungi: [], identitasReveal: [], dokumenIdentitas: [], identitasRetensi: [], identitasKunci: [],
};
const record: StockOpname = { id: '10000000-0000-4000-8000-000000000001', mingguMulai: '2026-10-26', tanggal: '2026-10-30', status: 'DIVERIFIKASI', recordStatus: 'DIVERIFIKASI', version: 3,
  adaSelisih: true, jumlahBatch: 1, batchDihitung: 1, batchBerselisih: 1, dibuatOleh: 'maker', dibuatOlehNama: 'Gudang A', diverifikasiOleh: 'verifier', diverifikasiOlehNama: 'Gudang B', dibuatPada: '2026-10-30T00:00:00Z', diperbaruiPada: '2026-10-30T01:00:00Z',
  items: [{ id: 'item-1', batchId: '20000000-0000-4000-8000-000000000001', bahanId: '30000000-0000-4000-8000-000000000001', bahanNama: 'Beras sintetis', kodeBatch: 'BATCH-01', uomId: '40000000-0000-4000-8000-000000000001', jumlahSistem: '10.000', jumlahFisik: '9.000', selisih: '-1.000', alasan: 'Kemasan rusak', versiBatch: 1 }],
};

function setup(permissions: RolePermissions) {
  useSession.getState().setSession('token', { id: 'user', name: 'Pengguna sintetis', username: 'synthetic', role: 'KS', permissions });
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = String(input);
    return new Response(JSON.stringify(url.endsWith(record.id) ? record : { items: [record], total: 1, limit: 10, offset: 0 }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  });
  return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}><StockOpnamePage /></QueryClientProvider>);
}

describe('StockOpnamePage', () => {
  beforeEach(() => { vi.restoreAllMocks(); useSession.getState().clear(); });

  it('hanya menampilkan aksi approval bagi capability A', async () => {
    setup({ ...basePermissions, stokOpname: ['V', 'A'] });
    fireEvent.click(await screen.findByRole('button', { name: 'Buka' }));
    expect(await screen.findByRole('button', { name: 'Setujui penyesuaian' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Tolak' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Buat stok opname' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Isi hitung fisik' })).not.toBeInTheDocument();
  });

  it('tidak menurunkan approval dari capability maker/verifier', async () => {
    setup({ ...basePermissions, stokOpname: ['V', 'I', 'K', 'U'] });
    expect(await screen.findByRole('button', { name: 'Buat stok opname' })).toBeVisible();
    fireEvent.click(await screen.findByRole('button', { name: 'Buka' }));
    await screen.findByText('Beras sintetis');
    expect(screen.queryByRole('button', { name: 'Setujui penyesuaian' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Tolak' })).not.toBeInTheDocument();
  });

  it('mengirim If-Match dan mempertahankan idempotency key pada retry logis yang sama', async () => {
    setup({ ...basePermissions, stokOpname: ['V', 'A'] });
    fireEvent.click(await screen.findByRole('button', { name: 'Buka' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Setujui penyesuaian' }));
    fireEvent.change(screen.getByLabelText('Alasan *'), { target: { value: 'Selisih telah diperiksa' } });
    const fetchMock = vi.mocked(globalThis.fetch);
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ code: 'ATURAN_BISNIS', message: 'DITOLAK: gangguan sementara' }), { status: 422, headers: { 'Content-Type': 'application/json' } }));
    fireEvent.click(screen.getByRole('button', { name: 'Setujui penyesuaian stok' }));
    await screen.findByText('DITOLAK: gangguan sementara');
    const first = fetchMock.mock.calls.filter(([input]) => String(input).endsWith('/setujui'))[0]?.[1];
    fireEvent.click(screen.getByRole('button', { name: 'Setujui penyesuaian stok' }));
    await waitFor(() => expect(fetchMock.mock.calls.filter(([input]) => String(input).endsWith('/setujui'))).toHaveLength(2));
    const actionCalls = fetchMock.mock.calls.filter(([input]) => String(input).endsWith('/setujui'));
    const second = actionCalls[1]?.[1];
    expect(new Headers(first?.headers).get('If-Match')).toBe('3');
    expect(new Headers(second?.headers).get('If-Match')).toBe('3');
    expect(new Headers(second?.headers).get('Idempotency-Key')).toBe(new Headers(first?.headers).get('Idempotency-Key'));
  });
});
