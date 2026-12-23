import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useSession } from '../../lib/session';
import { FinanceEvidenceDialog } from './FinanceEvidencePanel';

const parentId = '10000000-0000-4000-8000-000000000001';
const typeId = '20000000-0000-4000-8000-000000000001';
const evidenceType = {
  id: typeId, evidenceTypeId: '20000000-0000-4000-8000-000000000002', code: 'BUKTI_MULTI', version: 1, name: 'Bukti multisumber',
  numberRequired: true, issuerRequired: true, evidenceDateRequired: true, attachmentRequired: true,
  allowedSourceKinds: ['SUPPLIER', 'CASH_SOURCE'], allowedTransactionDirections: ['PENGELUARAN'], minimumAttachments: 1, maximumAttachments: 20,
  inputGuidance: 'Pilih sumber authoritative.', effectiveFrom: '2026-07-01', status: 'AKTIF', revision: 1,
};

function page(items: unknown[], total = items.length, limit = 10, offset = 0) { return { items, total, limit, offset }; }
function response(body: unknown, status = 200) { return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }); }
function client() { return new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } }); }
function renderDialog() {
  useSession.getState().setSession('token', { id: 'pk', name: 'PK', username: 'pk', role: 'PK', permissions: { jenisBuktiFinance: ['V'], lampiranFinance: ['V', 'I', 'U'] } });
  return render(<QueryClientProvider client={client()}><FinanceEvidenceDialog parentKind="OPENING_BALANCE" parentId={parentId} parentLabel="Saldo awal uji" onClose={vi.fn()} /></QueryClientProvider>);
}
function baseFetch(source: (url: string) => Promise<Response> | Response) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
    const url = String(input);
    if (url.includes('/keuangan/jenis-bukti?')) return response(page([evidenceType], 1, 50));
    if (url.endsWith(`/lampiran/finance/OPENING_BALANCE/${parentId}`)) return response([]);
    if (url.includes(`/lampiran/finance/OPENING_BALANCE/${parentId}/sumber?`)) return source(url);
    throw new Error(`Request test tidak dikenali: ${url}`);
  });
}
async function selectSourceKind(kind: 'SUPPLIER' | 'CASH_SOURCE') {
  const dialog = await screen.findByRole('dialog', { name: /Bukti keuangan/ });
  fireEvent.change(await within(dialog).findByLabelText('Jenis dokumen bukti *'), { target: { value: typeId } });
  fireEvent.change(within(dialog).getByLabelText('Jenis sumber resmi *'), { target: { value: kind } });
  return dialog;
}

describe('FinanceEvidenceDialog selector sumber', () => {
  afterEach(() => { vi.restoreAllMocks(); useSession.getState().clear(); });

  it('membedakan loading dan hasil kosong tanpa menawarkan sumber nonaktif atau di luar masa berlaku', async () => {
    let resolveSource!: (value: Response) => void;
    baseFetch(() => new Promise<Response>((resolve) => { resolveSource = resolve; }));
    renderDialog();
    const dialog = await selectSourceKind('CASH_SOURCE');
    expect(await within(dialog).findByRole('status')).toHaveTextContent('Memuat sumber resmi');
    resolveSource(response(page([], 0)));
    expect(await within(dialog).findByText('Sumber resmi tidak tersedia')).toBeVisible();
    expect(within(dialog).getByText(/Tidak ada pilihan aktif dan berlaku/)).toBeVisible();
    expect(within(dialog).queryByRole('option', { name: /BANK_NONAKTIF|BANK_KEDALUWARSA/ })).not.toBeInTheDocument();
  });

  it('menampilkan 403 sebagai penolakan izin yang aman, bukan galat jaringan generik', async () => {
    baseFetch(() => response({ statusCode: 403, code: 'TIDAK_DIIZINKAN', message: 'detail internal', traceId: 'trace-source-403' }, 403));
    renderDialog();
    const dialog = await selectSourceKind('SUPPLIER');
    expect(await within(dialog).findByText('Akses sumber ditolak')).toBeVisible();
    expect(within(dialog).getByText(/Hak Lihat pada lampiran keuangan/)).toBeVisible();
    expect(within(dialog).queryByText('detail internal')).not.toBeInTheDocument();
  });

  it('menyediakan retry setelah gagal dan menampilkan pilihan saat retry berhasil', async () => {
    let attempts = 0;
    baseFetch(() => {
      attempts += 1;
      return attempts === 1 ? response({ statusCode: 500, code: 'GALAT_INTERNAL', message: 'Gangguan sementara', traceId: 'trace-source-500' }, 500) : response(page([{ id: '30000000-0000-4000-8000-000000000001', sourceKind: 'SUPPLIER', label: 'PT Pangan Sintetis', description: 'Pemasok aktif' }]));
    });
    renderDialog();
    const dialog = await selectSourceKind('SUPPLIER');
    fireEvent.click(await within(dialog).findByRole('button', { name: 'Coba lagi' }));
    expect(await within(dialog).findByRole('option', { name: /PT Pangan Sintetis/, hidden: true })).toBeInTheDocument();
    expect(attempts).toBe(2);
  });

  it('mencari, memaginasi, dan mereset filter ketika jenis sumber diganti', async () => {
    const fetchMock = baseFetch((url) => {
      const params = new URL(url, 'http://localhost').searchParams;
      const kind = params.get('sourceKind'); const offset = Number(params.get('offset'));
      return response(page([{ id: kind === 'SUPPLIER' ? '40000000-0000-4000-8000-000000000001' : '50000000-0000-4000-8000-000000000001', sourceKind: kind, label: kind === 'SUPPLIER' ? 'PT Pangan Sintetis' : 'BANK_DEMO — Bank Sintetis' }], 11, 10, offset));
    });
    renderDialog();
    const dialog = await selectSourceKind('SUPPLIER');
    await within(dialog).findByRole('option', { name: 'PT Pangan Sintetis', hidden: true });
    fireEvent.change(within(dialog).getByLabelText('Cari sumber resmi'), { target: { value: 'Pangan' } });
    await waitFor(() => expect(fetchMock.mock.calls.some(([url]) => String(url).includes('sourceKind=SUPPLIER') && String(url).includes('q=Pangan'))).toBe(true));
    await within(dialog).findByRole('option', { name: 'PT Pangan Sintetis', hidden: true });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Halaman berikutnya' }));
    await waitFor(() => expect(fetchMock.mock.calls.some(([url]) => String(url).includes('sourceKind=SUPPLIER') && String(url).includes('offset=10') && String(url).includes('q=Pangan'))).toBe(true));
    fireEvent.change(within(dialog).getByLabelText('Jenis sumber resmi *'), { target: { value: 'CASH_SOURCE' } });
    expect(within(dialog).getByLabelText('Cari sumber resmi')).toHaveValue('');
    await waitFor(() => expect(fetchMock.mock.calls.some(([url]) => String(url).includes('sourceKind=CASH_SOURCE') && String(url).includes('offset=0') && !String(url).includes('&q='))).toBe(true));
    expect(await within(dialog).findByRole('option', { name: 'BANK_DEMO — Bank Sintetis', hidden: true })).toBeInTheDocument();
  });
});
