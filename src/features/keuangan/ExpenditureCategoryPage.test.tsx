import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ExpenditureCategory, RolePermissions } from '../../lib/contract';
import { useSession } from '../../lib/session';
import { ExpenditureCategoryPage } from './ExpenditureCategoryPage';

const allResources: RolePermissions = {
  master: [], resep: [], menu: [], pembelian: [], langsung: [], penerimaan: [], gudang: [], stokOpname: [], produksi: [], persiapanQc: [], sampel: [], distribusi: [], sisaPangan: [],
  keuangan: [], rab: [], dashboard: [], pembinaan: [], setting: [], pengguna: [], audit: [], pegawai: [], kategoriPengeluaran: ['V', 'I', 'U'], kategoriPengeluaranKeputusan: [], aturanPembulatan: [], aturanPembulatanKeputusan: [], identitasTerlindungi: [], identitasReveal: [], dokumenIdentitas: [], identitasRetensi: [], identitasKunci: [],
};
const record: ExpenditureCategory = { id: '20000000-0000-4000-8000-000000000001', categoryId: '10000000-0000-4000-8000-000000000001', code: 'BAHAN_PANGAN', name: 'Bahan pangan', fundingProgram: 'BANPER', fundComponentVersionId: '30000000-0000-4000-8000-000000000001', reportSection: 'Belanja bahan', needsItem: true, needsQuantity: true, needsUom: true, needsUnitPrice: true, needsCounterparty: true, needsTax: false, needsServicePeriod: false, needsSourceReference: true, needsEvidence: true, effectiveFrom: '2026-01-01', status: 'DRAFT', version: 1, revision: 7, createdBy: 'maker', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' };
const componentPage = { items: [{ id: record.fundComponentVersionId, componentId: '40000000-0000-4000-8000-000000000001', code: 'BAHAN_BAKU', version: 1, name: 'Bahan Baku', effectiveFrom: '2026-01-01', status: 'AKTIF', revision: 3 }], total: 1, limit: 50, offset: 0 };
const evidencePermissions: RolePermissions = { ...allResources, jenisBuktiFinance: ['V'], lampiranFinance: ['V', 'I', 'U'] };
const cashSource = { id: '40000000-0000-4000-8000-000000000001', code: 'BANK_DEMO', displayName: 'Bank sintetis', type: 'BANK', institutionName: 'Bank Uji', maskedIdentifier: '****1234', effectiveFrom: '2026-01-01', status: 'AKTIF', revision: 1 };
const evidenceType = { id: '50000000-0000-4000-8000-000000000001', evidenceTypeId: '50000000-0000-4000-8000-000000000002', code: 'BUKTI_TRANSFER', version: 1, name: 'Bukti Transfer', numberRequired: true, issuerRequired: true, evidenceDateRequired: true, attachmentRequired: true, allowedSourceKinds: ['CASH_SOURCE'], allowedTransactionDirections: ['PENGELUARAN'], minimumAttachments: 1, maximumAttachments: 20, inputGuidance: 'Gunakan bukti sintetis.', effectiveFrom: '2026-01-01', status: 'AKTIF', revision: 1 };

function evidenceFetch(other: ExpenditureCategory) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = String(input); const method = init?.method ?? 'GET';
    if (url.includes('/keuangan/kategori-pengeluaran?')) return new Response(JSON.stringify({ items: [other], total: 1, limit: 10, offset: 0 }), { status: 200 });
    if (url.includes(`/lampiran/finance/EXPENDITURE_CATEGORY_VERSION/${other.id}/sumber?sourceKind=CASH_SOURCE`)) return new Response(JSON.stringify({ items: [{ id: cashSource.id, sourceKind: 'CASH_SOURCE', label: `${cashSource.code} — ${cashSource.displayName}`, description: `${cashSource.institutionName} · ${cashSource.maskedIdentifier}` }], total: 1, limit: 50, offset: 0 }), { status: 200 });
    if (url.includes('/keuangan/jenis-bukti?')) return new Response(JSON.stringify({ items: [evidenceType], total: 1, limit: 50, offset: 0 }), { status: 200 });
    if (url.includes(`/lampiran/finance/EXPENDITURE_CATEGORY_VERSION/${other.id}`) && method === 'GET') return new Response(JSON.stringify([]), { status: 200 });
    if (url.endsWith('/lampiran/finance/eksternal') && method === 'POST') return new Response(JSON.stringify({ id: '60000000-0000-4000-8000-000000000001' }), { status: 201 });
    if (url.includes(`/lampiran/finance/EXPENDITURE_CATEGORY_VERSION/${other.id}?`) && method === 'POST') return new Response(JSON.stringify({ id: '70000000-0000-4000-8000-000000000001' }), { status: 201 });
    if (url.includes(`/keuangan/kategori-pengeluaran/${other.id}/ajukan`) && method === 'POST') return new Response(JSON.stringify({ ...other, status: 'DIAJUKAN' }), { status: 201 });
    throw new Error(`Request test tidak dikenali: ${method} ${url}`);
  });
}

function client() { return new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } }); }

describe('ExpenditureCategoryPage', () => {
  afterEach(() => { vi.restoreAllMocks(); useSession.getState().clear(); });

  it('menampilkan aksi maker berdasarkan capability tanpa aksi checker', async () => {
    useSession.getState().setSession('token', { id: 'pk', name: 'Pengawas Keuangan', username: 'pk', role: 'PK', permissions: allResources });
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ items: [record], total: 1, limit: 10, offset: 0 }), { status: 200 }));
    render(<QueryClientProvider client={client()}><ExpenditureCategoryPage /></QueryClientProvider>);
    expect(await screen.findByText('BAHAN_PANGAN')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Tambah kategori' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Ajukan' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Aktifkan' })).not.toBeInTheDocument();
  });

  it('menghapus kode immutable dari payload PATCH dan mengirim If-Match', async () => {
    useSession.getState().setSession('token', { id: 'pk', name: 'Pengawas Keuangan', username: 'pk', role: 'PK', permissions: allResources });
    const fetchMock = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(JSON.stringify({ items: [record], total: 1, limit: 10, offset: 0 }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify(componentPage), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ ...record, name: 'Bahan pangan utama' }), { status: 200 }));
    render(<QueryClientProvider client={client()}><ExpenditureCategoryPage /></QueryClientProvider>);
    fireEvent.click(await screen.findByRole('button', { name: 'Ubah' }));
    await screen.findByRole('option', { name: 'BAHAN_BAKU — Bahan Baku · v1', hidden: true });
    fireEvent.change(screen.getByLabelText('Nama *'), { target: { value: 'Bahan pangan utama' } });
    fireEvent.click(screen.getByRole('button', { name: 'Simpan draft' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));
    const request = fetchMock.mock.calls[2][1]!;
    expect(JSON.parse(String(request.body))).not.toHaveProperty('code');
    expect(new Headers(request.headers).get('If-Match')).toBe('7');
  });

  it('memilih versi komponen aktif dengan label tanpa meminta UUID mentah', async () => {
    useSession.getState().setSession('token', { id: 'pk', name: 'Pengawas Keuangan', username: 'pk', role: 'PK', permissions: allResources });
    const fetchMock = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(JSON.stringify({ items: [record], total: 1, limit: 10, offset: 0 }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify(componentPage), { status: 200 }));
    render(<QueryClientProvider client={client()}><ExpenditureCategoryPage /></QueryClientProvider>);
    fireEvent.click(await screen.findByRole('button', { name: 'Ubah' }));
    expect(await screen.findByRole('option', { name: 'BAHAN_BAKU — Bahan Baku · v1', hidden: true })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: /Peruntukan dana aktif/ })).toHaveValue('BAHAN_BAKU — Bahan Baku · v1');
    expect(screen.queryByPlaceholderText(/UUID/i)).not.toBeInTheDocument();
    expect(fetchMock.mock.calls[1][0]).toContain('/keuangan/komponen-dana?limit=50&offset=0&status=AKTIF');
  });

  it('tidak menampilkan UUID komponen dana pada tabel dan detail', async () => {
    useSession.getState().setSession('token', { id: 'pk', name: 'Pengawas Keuangan', username: 'pk', role: 'PK', permissions: allResources });
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => String(input).includes('/riwayat') || String(input).includes('/keputusan')
      ? new Response(JSON.stringify([]), { status: 200 })
      : new Response(JSON.stringify({ items: [record], total: 1, limit: 10, offset: 0 }), { status: 200 }));
    render(<QueryClientProvider client={client()}><ExpenditureCategoryPage /></QueryClientProvider>);
    await screen.findByText('BAHAN_PANGAN');
    expect(screen.queryByText(record.fundComponentVersionId!)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Detail' }));
    expect(await screen.findByText('Sudah terpetakan')).toBeVisible();
    expect(screen.queryByText(record.fundComponentVersionId!)).not.toBeInTheDocument();
  });

  it('menautkan bukti typed parent-scoped sebelum mengajukan BIAYA_LAINNYA', async () => {
    useSession.getState().setSession('token', { id: 'pk', name: 'Pengawas Keuangan', username: 'pk', role: 'PK', permissions: evidencePermissions });
    const other = { ...record, code: 'BIAYA_LAINNYA', name: 'Biaya lainnya' };
    const fetchMock = evidenceFetch(other);
    render(<QueryClientProvider client={client()}><ExpenditureCategoryPage /></QueryClientProvider>);
    fireEvent.click(await screen.findByRole('button', { name: 'Bukti' }));
    const evidenceDialog = await screen.findByRole('dialog', { name: /Bukti keuangan/ });
    fireEvent.change(await within(evidenceDialog).findByLabelText('Jenis dokumen bukti *'), { target: { value: evidenceType.id } });
    fireEvent.change(await within(evidenceDialog).findByLabelText('Tempat penyimpanan dana resmi *'), { target: { value: cashSource.id } });
    fireEvent.change(within(evidenceDialog).getByLabelText('Nomor bukti *'), { target: { value: 'TRF-0001' } });
    const file = new File([new TextEncoder().encode('%PDF-1.4\n%%EOF\n')], 'bukti.pdf', { type: 'application/pdf' });
    fireEvent.change(within(evidenceDialog).getByLabelText(/File bukti/), { target: { files: [file] } });
    fireEvent.submit(evidenceDialog.querySelector('form')!);
    await waitFor(() => expect(fetchMock.mock.calls.some(([url, init]) => String(url).includes(`/lampiran/finance/EXPENDITURE_CATEGORY_VERSION/${other.id}?`) && init?.method === 'POST')).toBe(true));
    fireEvent.click(within(evidenceDialog).getByRole('button', { name: 'Tutup dialog' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Ajukan' }));
    fireEvent.change(screen.getByLabelText('Alasan *'), { target: { value: 'Review biaya sintetis' } });
    fireEvent.submit(screen.getByRole('dialog').querySelector('form')!);
    await waitFor(() => expect(fetchMock.mock.calls.some(([url]) => String(url).includes(`/keuangan/kategori-pengeluaran/${other.id}/ajukan`))).toBe(true));
    const submitCall = fetchMock.mock.calls.find(([url]) => String(url).includes(`/keuangan/kategori-pengeluaran/${other.id}/ajukan`));
    expect(JSON.parse(String(submitCall?.[1]?.body))).toEqual({ alasan: 'Review biaya sintetis' });
    const externalCall = fetchMock.mock.calls.find(([url]) => String(url).endsWith('/lampiran/finance/eksternal'));
    expect(JSON.parse(String(externalCall?.[1]?.body))).toMatchObject({ sourceKind: 'CASH_SOURCE', sourceId: cashSource.id, number: 'TRF-0001' });
  });

  it('menolak bukti typed lebih dari 10 MiB sebelum membuat metadata eksternal', async () => {
    useSession.getState().setSession('token', { id: 'pk', name: 'Pengawas Keuangan', username: 'pk', role: 'PK', permissions: evidencePermissions });
    const other = { ...record, code: 'BIAYA_LAINNYA', name: 'Biaya lainnya' };
    const fetchMock = evidenceFetch(other);
    render(<QueryClientProvider client={client()}><ExpenditureCategoryPage /></QueryClientProvider>);
    fireEvent.click(await screen.findByRole('button', { name: 'Bukti' }));
    const evidenceDialog = await screen.findByRole('dialog', { name: /Bukti keuangan/ });
    fireEvent.change(await within(evidenceDialog).findByLabelText('Jenis dokumen bukti *'), { target: { value: evidenceType.id } });
    fireEvent.change(await within(evidenceDialog).findByLabelText('Tempat penyimpanan dana resmi *'), { target: { value: cashSource.id } });
    fireEvent.change(within(evidenceDialog).getByLabelText('Nomor bukti *'), { target: { value: 'TRF-BESAR' } });
    const file = new File([new Uint8Array(10 * 1024 * 1024 + 1)], 'terlalu-besar.pdf', { type: 'application/pdf' });
    fireEvent.change(within(evidenceDialog).getByLabelText(/File bukti/), { target: { files: [file] } });
    fireEvent.submit(evidenceDialog.querySelector('form')!);
    expect(await within(evidenceDialog).findByRole('alert')).toHaveTextContent('maksimal 10 MiB');
    expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/lampiran/finance/eksternal'))).toBe(false);
  });
});
