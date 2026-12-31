import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { RolePermissions } from '../../lib/contract';
import { useSession } from '../../lib/session';
import { FinancePaymentPage } from './FinancePaymentPage';

const paymentId = '10000000-0000-4000-8000-000000000001';
const pairId = '20000000-0000-4000-8000-000000000001';
const sourceId = '30000000-0000-4000-8000-000000000001';
const componentId = '40000000-0000-4000-8000-000000000001';
const spmId = '50000000-0000-4000-8000-000000000002';
const invoiceId = '50000000-0000-4000-8000-000000000001';
const categoryId = '60000000-0000-4000-8000-000000000001';
const reversalId = '70000000-0000-4000-8000-000000000001';
const operationDate = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
const payment = {
  id: paymentId, periodId: '80000000-0000-4000-8000-000000000001', cashSourceComponentId: pairId, paymentDate: operationDate(), paymentMethod: 'TRANSFER_BANK', bankReference: 'SYN-BANK-001', nominalRupiah: 1000,
  recipientKind: 'SUPPLIER', recipientIdentity: 'SUPPLIER:SYN', recipientNameSnapshot: 'Pemasok Sintetis', reason: 'Payment sintetis', status: 'DRAFT', revision: 1, allocationRevision: 1,
  calculationRuleSnapshot: [], calculationRuleFingerprint: 'a'.repeat(64), calculationReviewRequired: false, createdBy: 'maker',
  allocations: [{ id: '90000000-0000-4000-8000-000000000001', rootRevision: 1, sequence: 1, sourceKind: 'SUPPLIER_INVOICE', sourceId: invoiceId, amountRupiah: 1000, sourceDateSnapshot: operationDate(), sourceReferenceSnapshot: 'INV-SYN-001', recipientIdentitySnapshot: 'SUPPLIER:SYN', recipientNameSnapshot: 'Pemasok Sintetis', classifications: [{ id: 'a0000000-0000-4000-8000-000000000001', sequence: 1, categoryVersionId: categoryId, amountRupiah: 1000, description: 'Realisasi sintetis', calculationBasisExact: '1000', nominalRiilRupiah: 1000, nominalPembulatanRupiah: 1000, selisihPembulatanRupiah: 0, roundingNotApplicableReason: 'NOT_APPLICABLE_PAYMENT_REALIZATION' }] }],
};
const source = { id: sourceId, code: 'BANK_SYN', displayName: 'Bank Sintetis', type: 'BANK', effectiveFrom: '2026-01-01', status: 'AKTIF', revision: 1 };
const pair = { id: pairId, cashSourceId: sourceId, fundComponentVersionId: componentId, effectiveFrom: '2026-01-01', status: 'AKTIF', revision: 1 };
const component = { id: componentId, componentId: 'component-root', code: 'OPERASIONAL', version: 1, name: 'Dana Operasional', effectiveFrom: '2026-01-01', status: 'AKTIF', revision: 1 };
const invoice = { id: invoiceId, poId: 'b0000000-0000-4000-8000-000000000001', nomor: 'INV-SYN-001', tanggal: operationDate(), nominalRupiah: 1000, totalKreditRupiah: 0, totalDibayarRupiah: 0, kewajibanBersihRupiah: 1000, sisaKewajibanRupiah: 1000, agingHari: 0, statusPembayaran: 'BELUM', status: 'TERCATAT', recordStatus: 'AKTIF' };
const category = { id: categoryId, categoryId: 'category-root', code: 'BAHAN', name: 'Bahan', fundingProgram: 'BANPER', fundComponentVersionId: componentId, reportSection: 'Bahan', needsItem: false, needsQuantity: false, needsUom: false, needsUnitPrice: false, needsCounterparty: true, needsTax: false, needsServicePeriod: false, needsSourceReference: true, needsEvidence: true, effectiveFrom: '2026-01-01', status: 'AKTIF', version: 1, revision: 1, createdBy: 'maker', createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' };

function client() { return new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } }); }
function permissions(values: Partial<Record<'paymentFinance' | 'sumberKasFinance' | 'komponenDanaFinance' | 'periodeFinance' | 'kategoriPengeluaran' | 'lampiranFinance' | 'jenisBuktiFinance', Array<'V' | 'I' | 'K' | 'U'>>>): RolePermissions { return values as RolePermissions; }
function page<T>(items: T[]) { return { items, total: items.length, limit: 50, offset: 0 }; }
function getResponse(url: string, records = [payment]) {
  if (url.includes('/payment/kewajiban/')) return { sourceKind: 'SUPPLIER_INVOICE', sourceId: invoiceId, grossObligationRupiah: 1000, approvedCreditRupiah: 0, pendingCreditReservationRupiah: 0, netObligationRupiah: 1000, legacyPaidRupiah: 0, normalizedPaidRupiah: 0, totalPaidRupiah: 0, outstandingRupiah: 1000, paymentReservationRupiah: 0, availableCapacityRupiah: 1000, legacyPaymentClassification: 'LEGACY_NON_LEDGER' };
  if (url.includes('/sumber-kas/pasangan')) return page([pair]);
  if (url.includes('/sumber-kas')) return page([source]);
  if (url.includes('/komponen-dana')) return page([component]);
  if (url.includes('/kategori-pengeluaran')) return page([category]);
  if (url.includes('/spm/siap-bayar/')) return [{id:spmId,number:'001/SYN/SPM/I/2026',pairId,remaining:1000,masked:'????1234'}];
  if (url.includes('/keuangan/invoice')) return page([invoice]);
  if (url.includes('/pengadaan/langsung')) return page([]);
  if (url.includes('/periode')) return page([]);
  return { ...page(records), limit: 10 };
}

describe('FinancePaymentPage', () => {
  afterEach(() => { vi.restoreAllMocks(); useSession.getState().clear(); });

  it('menampilkan state loading awal dan empty secara berbeda', async () => {
    useSession.getState().setSession('token', { id: 'viewer', name: 'Viewer', username: 'viewer', role: 'PY', permissions: permissions({ paymentFinance: ['V'] }) });
    let resolveList: ((response: Response) => void) | undefined;
    vi.spyOn(globalThis, 'fetch').mockImplementation(() => new Promise<Response>((resolve) => { resolveList = resolve; }));
    render(<QueryClientProvider client={client()}><MemoryRouter><FinancePaymentPage /></MemoryRouter></QueryClientProvider>);
    expect(screen.getByRole('status')).toHaveTextContent('Memuat pembayaran');
    resolveList?.(new Response(JSON.stringify(page([])), { status: 200 }));
    expect(await screen.findByText('Belum ada pembayaran')).toBeVisible();
    expect(screen.getByText('Ubah filter atau buat draf pembayaran pertama.')).toBeVisible();
  });

  it('menampilkan penolakan backend dengan referensi dukungan dan retry', async () => {
    useSession.getState().setSession('token', { id: 'viewer', name: 'Viewer', username: 'viewer', role: 'PY', permissions: permissions({ paymentFinance: ['V'] }) });
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ statusCode: 403, code: 'TIDAK_DIIZINKAN', message: 'DITOLAK: capability tidak tersedia', traceId: 'trace-payment-denied' }), { status: 403 }));
    render(<QueryClientProvider client={client()}><MemoryRouter><FinancePaymentPage /></MemoryRouter></QueryClientProvider>);
    expect(await screen.findByText('Anda tidak memiliki izin untuk tindakan ini.')).toBeVisible();
    expect(screen.getByText('Referensi dukungan: trace-payment-denied')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Coba lagi' })).toBeVisible();
  });

  it('menyembunyikan seluruh affordance mutasi tanpa capability independen', async () => {
    useSession.getState().setSession('token', { id: 'maker', name: 'Viewer', username: 'viewer', role: 'PK', permissions: permissions({ paymentFinance: ['V'] }) });
    vi.spyOn(globalThis, 'fetch').mockImplementation((url) => Promise.resolve(new Response(JSON.stringify(getResponse(String(url))), { status: 200 })));
    render(<QueryClientProvider client={client()}><MemoryRouter><FinancePaymentPage /></MemoryRouter></QueryClientProvider>);
    expect(await screen.findByRole('button', { name: 'Detail' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Buat draf pembayaran' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ubah' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ajukan' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Batalkan' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Bukti' })).not.toBeInTheDocument();
  });

  it('membuat draft hanya setelah kewajiban backend tersedia dan mengirim idempotency key', async () => {
    useSession.getState().setSession('token', { id: 'maker', name: 'Maker', username: 'maker', role: 'PK', permissions: permissions({ paymentFinance: ['V', 'I', 'U'], sumberKasFinance: ['V'], komponenDanaFinance: ['V'], kategoriPengeluaran: ['V'] }) });
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation((url, init) => init?.method === 'POST' ? Promise.resolve(new Response(JSON.stringify(payment), { status: 201 })) : Promise.resolve(new Response(JSON.stringify(getResponse(String(url), [])), { status: 200 })));
    render(<QueryClientProvider client={client()}><MemoryRouter><FinancePaymentPage /></MemoryRouter></QueryClientProvider>);
    fireEvent.click(await screen.findByRole('button', { name: 'Buat draf pembayaran' }));
    const dialog = screen.getByRole('dialog', { name: 'Draf pembayaran baru' });
    await within(dialog).findByRole('option', { name: /BANK_SYN/, hidden: true });
    fireEvent.focus(within(dialog).getByRole('combobox', { name: /Peruntukan per tempat dana/ }));
    fireEvent.click(within(dialog).getByRole('option', { name: /BANK_SYN/ }));
    fireEvent.change(within(dialog).getByLabelText('Referensi bank *'), { target: { value: 'SYN-BANK-002' } });
    fireEvent.change(within(dialog).getByLabelText('Total pembayaran (Rp) *'), { target: { value: '1000' } });
    fireEvent.change(within(dialog).getByLabelText('Alasan *'), { target: { value: 'Payment browser sintetis' } });
    fireEvent.change(within(dialog).getByLabelText('Tagihan yang dibayar *'), { target: { value: invoiceId } });
    expect(await within(dialog).findByText(/Maksimum yang dapat dibayar/)).toBeVisible();
    expect(within(dialog).getByRole('button', { name:'Simpan draf' })).toBeDisabled();
    await within(dialog).findByRole('option',{name:/001\/SYN/,hidden:true});
    fireEvent.change(within(dialog).getByLabelText('SPM terbit dan bertanda tangan *'),{target:{value:spmId}});
    fireEvent.change(within(dialog).getByLabelText('Nominal alokasi (Rp) *'), { target: { value: '1000' } });
    fireEvent.change(within(dialog).getByLabelText('Kategori aktif *'), { target: { value: categoryId } });
    fireEvent.change(within(dialog).getByLabelText('Nominal klasifikasi (Rp) *'), { target: { value: '1000' } });
    fireEvent.change(within(dialog).getByLabelText('Deskripsi *'), { target: { value: 'Realisasi sintetis' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Simpan draf' }));
    await waitFor(() => expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(true));
    const request = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST')?.[1];
    expect(new Headers(request?.headers).get('Idempotency-Key')).toMatch(/^[0-9a-f-]{36}$/);
    expect(JSON.parse(String(request?.body))).toEqual(expect.objectContaining({ nominalRupiah: 1000, allocations: [{ spmId, sourceKind: 'SUPPLIER_INVOICE', sourceId: invoiceId, amountRupiah: 1000, classifications: [{ categoryVersionId: categoryId, amountRupiah: 1000, description: 'Realisasi sintetis' }] }] }));
  });

  it('menutup submit ketika review aturan masih wajib', async () => {
    useSession.getState().setSession('token', { id: 'maker', name: 'Maker', username: 'maker', role: 'PK', permissions: permissions({ paymentFinance: ['V', 'I', 'U'], sumberKasFinance: ['V'], komponenDanaFinance: ['V'], kategoriPengeluaran: ['V'] }) });
    vi.spyOn(globalThis, 'fetch').mockImplementation((url) => Promise.resolve(new Response(JSON.stringify(getResponse(String(url), [{ ...payment, calculationReviewRequired: true }])), { status: 200 })));
    render(<QueryClientProvider client={client()}><MemoryRouter><FinancePaymentPage /></MemoryRouter></QueryClientProvider>);
    expect(await screen.findByText('WAJIB DIPERIKSA')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Tinjau aturan' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Ajukan' })).not.toBeInTheDocument();
  });

  it('menawarkan muat data terbaru pada KONFLIK_VERSI', async () => {
    useSession.getState().setSession('token', { id: 'maker', name: 'Maker', username: 'maker', role: 'PK', permissions: permissions({ paymentFinance: ['V', 'I', 'U'] }) });
    vi.spyOn(globalThis, 'fetch').mockImplementation((url, init) => init?.method === 'POST'
      ? Promise.resolve(new Response(JSON.stringify({ statusCode: 409, code: 'KONFLIK_VERSI', message: 'Versi payment telah berubah', traceId: 'trace-payment-conflict', latest: { ...payment, revision: 2 } }), { status: 409 }))
      : Promise.resolve(new Response(JSON.stringify(getResponse(String(url))), { status: 200 })));
    render(<QueryClientProvider client={client()}><MemoryRouter><FinancePaymentPage /></MemoryRouter></QueryClientProvider>);
    fireEvent.click(await screen.findByRole('button', { name: 'Ajukan' }));
    const dialog = screen.getByRole('dialog', { name: 'Ajukan pembayaran' });
    fireEvent.change(within(dialog).getByLabelText('Alasan tindakan *'), { target: { value: 'Ajukan dengan revision lama' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Ajukan pembayaran' }));
    expect(await within(dialog).findByText('Konflik perubahan')).toBeVisible();
    expect(within(dialog).getByText('Referensi dukungan: trace-payment-conflict')).toBeVisible();
    expect(within(dialog).getByRole('button', { name: 'Muat data terbaru' })).toBeVisible();
  });

  it('menampilkan galat referensi dan menutup penyimpanan draft', async () => {
    useSession.getState().setSession('token', { id: 'maker', name: 'Maker', username: 'maker', role: 'PK', permissions: permissions({ paymentFinance: ['V', 'I', 'U'], sumberKasFinance: ['V'], komponenDanaFinance: ['V'], kategoriPengeluaran: ['V'] }) });
    vi.spyOn(globalThis, 'fetch').mockImplementation((url) => String(url).includes('/keuangan/invoice') ? Promise.resolve(new Response(JSON.stringify({ statusCode: 503, code: 'LAYANAN_TIDAK_TERSEDIA', message: 'Referensi invoice tidak tersedia' }), { status: 503, headers: { 'content-type': 'application/json' } })) : Promise.resolve(new Response(JSON.stringify(getResponse(String(url), [])), { status: 200 })));
    render(<QueryClientProvider client={client()}><MemoryRouter><FinancePaymentPage /></MemoryRouter></QueryClientProvider>);
    fireEvent.click(await screen.findByRole('button', { name: 'Buat draf pembayaran' }));
    const dialog = screen.getByRole('dialog', { name: 'Draf pembayaran baru' });
    expect(await within(dialog).findByText('Referensi invoice tidak tersedia')).toBeVisible();
    expect(within(dialog).getByRole('button', { name: 'Simpan draf' })).toBeDisabled();
  });

  it('mengirim If-Match ketika capability K memverifikasi payment', async () => {
    useSession.getState().setSession('token', { id: 'checker', name: 'Checker', username: 'checker', role: 'KS', permissions: permissions({ paymentFinance: ['V', 'K'], sumberKasFinance: ['V'], komponenDanaFinance: ['V'], kategoriPengeluaran: ['V'] }) });
    const submitted = { ...payment, status: 'DIAJUKAN', revision: 2, createdBy: 'maker', submittedBy: 'maker' };
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation((url, init) => init?.method === 'POST' ? Promise.resolve(new Response(JSON.stringify({ ...submitted, status: 'DIVERIFIKASI', revision: 3 }), { status: 201 })) : Promise.resolve(new Response(JSON.stringify(getResponse(String(url), [submitted])), { status: 200 })));
    render(<QueryClientProvider client={client()}><MemoryRouter><FinancePaymentPage /></MemoryRouter></QueryClientProvider>);
    fireEvent.click(await screen.findByRole('button', { name: 'Verifikasi' }));
    const dialog = screen.getByRole('dialog', { name: 'Verifikasi pembayaran' });
    fireEvent.change(within(dialog).getByLabelText('Alasan tindakan *'), { target: { value: 'Bukti dan kewajiban diperiksa' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Verifikasi pembayaran' }));
    await waitFor(() => expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(true));
    const request = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST')?.[1];
    expect(new Headers(request?.headers).get('If-Match')).toBe('2');
    expect(new Headers(request?.headers).get('Idempotency-Key')).toBeTruthy();
  });

  it('menampilkan gate bukti baru untuk verifikasi reversal backdate', async () => {
    useSession.getState().setSession('token', { id: 'checker', name: 'Checker', username: 'checker', role: 'KS', permissions: permissions({ paymentFinance: ['V', 'K'], sumberKasFinance: ['V'], komponenDanaFinance: ['V'], kategoriPengeluaran: ['V'], lampiranFinance: ['V'], jenisBuktiFinance: ['V'] }) });
    const backdate = '2026-10-01'; const withReversal = { ...payment, status: 'DIVERIFIKASI', createdBy: 'maker', reversal: { id: reversalId, paymentId, reversalDate: backdate, reasonCode: 'KOREKSI', reason: 'Koreksi sintetis', backdateReason: 'Periode lalu', status: 'DIAJUKAN', revision: 1, createdBy: 'maker' } };
    vi.spyOn(globalThis, 'fetch').mockImplementation((url) => Promise.resolve(new Response(JSON.stringify(getResponse(String(url), [withReversal])), { status: 200 })));
    render(<QueryClientProvider client={client()}><MemoryRouter><FinancePaymentPage /></MemoryRouter></QueryClientProvider>);
    expect(await screen.findByRole('button', { name: 'Bukti pembalikan' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Verifikasi pembalikan' }));
    expect(screen.getByText(/tidak dapat diselesaikan sebelum bukti baru ditambahkan/)).toBeVisible();
  });
});
