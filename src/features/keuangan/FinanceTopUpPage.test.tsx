import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { RolePermissions } from '../../lib/contract';
import { useSession } from '../../lib/session';
import { FinanceTopUpPage } from './FinanceTopUpPage';

const sourceId = '10000000-0000-4000-8000-000000000001';
const componentId = '20000000-0000-4000-8000-000000000001';
const pairId = '30000000-0000-4000-8000-000000000001';
const topUpId = '40000000-0000-4000-8000-000000000001';
const operationDate = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
const source = { id: sourceId, code: 'BANK_SYN', displayName: 'Bank Sintetis', type: 'BANK', status: 'AKTIF', effectiveFrom: '2026-07-01', revision: 1 };
const component = { id: componentId, componentId: 'component-root', code: 'OPERASIONAL', version: 1, name: 'Dana Operasional', effectiveFrom: '2026-07-01', status: 'AKTIF', revision: 1 };
const pair = { id: pairId, cashSourceId: sourceId, fundComponentVersionId: componentId, effectiveFrom: '2026-07-01', status: 'AKTIF', revision: 1 };
const topUp = {
  id: topUpId, periodId: '50000000-0000-4000-8000-000000000001', destinationCashSourceId: sourceId, receivedDate: operationDate(),
  externalReference: 'TOPUP-SYN-001', nominalRupiah: 1000, reason: 'Dana sintetis', status: 'DIAJUKAN', revision: 2, allocationRevision: 1,
  createdBy: 'pk-maker', submittedBy: 'pk-maker', submittedAt: '2026-10-31T01:00:00.000Z', createdAt: '2026-10-31T00:00:00.000Z', updatedAt: '2026-10-31T01:00:00.000Z',
  allocations: [{ id: '60000000-0000-4000-8000-000000000001', rootRevision: 1, sequence: 1, cashSourceComponentId: pairId, amountRupiah: 1000 }],
};

function client() { return new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } }); }
function permissions(values: Partial<Record<'topUpFinance' | 'sumberKasFinance' | 'komponenDanaFinance' | 'periodeFinance' | 'lampiranFinance' | 'jenisBuktiFinance', Array<'V' | 'I' | 'K' | 'U'>>>): RolePermissions { return values as RolePermissions; }
function pageResponse<T>(items: T[]) { return { items, total: items.length, limit: 10, offset: 0 }; }
function references(url: string) {
  if (url.includes('/sumber-kas/pasangan')) return pageResponse([pair]);
  if (url.includes('/sumber-kas')) return pageResponse([source]);
  if (url.includes('/komponen-dana')) return pageResponse([component]);
  return pageResponse([topUp]);
}

describe('FinanceTopUpPage', () => {
  afterEach(() => { vi.restoreAllMocks(); useSession.getState().clear(); });

  it('membuat draft dari referensi authoritative dengan idempotency key', async () => {
    useSession.getState().setSession('token', { id: 'pk-maker', name: 'PK Maker', username: 'pk', role: 'PK', permissions: permissions({ topUpFinance: ['V', 'I', 'U'], sumberKasFinance: ['V'], komponenDanaFinance: ['V'] }) });
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation((url, init) => {
      if (init?.method === 'POST') return Promise.resolve(new Response(JSON.stringify({ ...topUp, status: 'DRAFT', revision: 1, submittedBy: undefined }), { status: 201 }));
      return Promise.resolve(new Response(JSON.stringify(references(String(url))), { status: 200 }));
    });
    render(<QueryClientProvider client={client()}><FinanceTopUpPage /></QueryClientProvider>);
    fireEvent.click(await screen.findByRole('button', { name: 'Buat draf penerimaan dana' }));
    const dialog = screen.getByRole('dialog', { name: 'Draf penerimaan dana baru' });
    fireEvent.change(within(dialog).getByLabelText('Tempat penyimpanan dana tujuan *'), { target: { value: sourceId } });
    fireEvent.change(within(dialog).getByLabelText('Referensi eksternal *'), { target: { value: 'TOPUP-SYN-002' } });
    fireEvent.change(within(dialog).getByLabelText('Total dana diterima (Rp) *'), { target: { value: '2500' } });
    fireEvent.change(within(dialog).getByLabelText('Alasan *'), { target: { value: 'Top-up sintetis browser' } });
    fireEvent.change(within(dialog).getByLabelText('Peruntukan per tempat dana *'), { target: { value: pairId } });
    fireEvent.change(within(dialog).getByLabelText('Nominal alokasi (Rp) *'), { target: { value: '2500' } });
    expect(within(dialog).getByText(/Nilai tidak dihitung ulang di browser/)).toBeVisible();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Simpan draf' }));
    await waitFor(() => expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(true));
    const request = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST')?.[1];
    expect(new Headers(request?.headers).get('Idempotency-Key')).toMatch(/^[0-9a-f-]{36}$/);
    expect(JSON.parse(String(request?.body))).toEqual(expect.objectContaining({ destinationCashSourceId: sourceId, nominalRupiah: 2500, allocations: [{ cashSourceComponentId: pairId, amountRupiah: 2500 }] }));
  });

  it.each([true, false])('mengatur verifikasi dan penolakan pengajuan sendiri berdasarkan izin K: %s', async (canVerify) => {
    useSession.getState().setSession('token', { id: 'pk-maker', name: 'Maker', username: 'maker', role: 'PK', permissions: permissions({ topUpFinance: canVerify ? ['V', 'I', 'K', 'U'] : ['V', 'I', 'U'], sumberKasFinance: ['V'], komponenDanaFinance: ['V'] }) });
    vi.spyOn(globalThis, 'fetch').mockImplementation((url) => Promise.resolve(new Response(JSON.stringify(references(String(url))), { status: 200 })));
    render(<QueryClientProvider client={client()}><FinanceTopUpPage /></QueryClientProvider>);
    expect(await screen.findByText('TOPUP-SYN-001')).toBeVisible();
    expect(Boolean(screen.queryByRole('button', { name: 'Verifikasi' }))).toBe(canVerify);
    expect(Boolean(screen.queryByRole('button', { name: 'Tolak' }))).toBe(canVerify);
  });

  it('mengirim If-Match dan idempotency key saat checker berbeda memverifikasi', async () => {
    useSession.getState().setSession('token', { id: 'ks-checker', name: 'KS Checker', username: 'ks', role: 'KS', permissions: permissions({ topUpFinance: ['V', 'K'], sumberKasFinance: ['V'], komponenDanaFinance: ['V'] }) });
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation((url, init) => {
      if (init?.method === 'POST') return Promise.resolve(new Response(JSON.stringify({ ...topUp, status: 'DIVERIFIKASI', revision: 3 }), { status: 201 }));
      return Promise.resolve(new Response(JSON.stringify(references(String(url))), { status: 200 }));
    });
    render(<QueryClientProvider client={client()}><FinanceTopUpPage /></QueryClientProvider>);
    fireEvent.click(await screen.findByRole('button', { name: 'Verifikasi' }));
    const dialog = screen.getByRole('dialog', { name: 'Verifikasi penerimaan dana' });
    fireEvent.change(within(dialog).getByLabelText('Alasan tindakan *'), { target: { value: 'Bukti dan alokasi telah diperiksa' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Verifikasi penerimaan dana' }));
    await waitFor(() => expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(true));
    const request = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST')?.[1];
    expect(new Headers(request?.headers).get('If-Match')).toBe('2');
    expect(new Headers(request?.headers).get('Idempotency-Key')).toBeTruthy();
  });

  it('membuka bukti dengan parent FINANCE_TOP_UP dan tanpa UUID bebas', async () => {
    useSession.getState().setSession('token', { id: 'py-viewer', name: 'Viewer', username: 'py', role: 'PY', permissions: permissions({ topUpFinance: ['V'], lampiranFinance: ['V'], jenisBuktiFinance: ['V'] }) });
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation((url) => {
      if (String(url).includes(`/lampiran/finance/FINANCE_TOP_UP/${topUpId}`)) return Promise.resolve(new Response(JSON.stringify([]), { status: 200 }));
      if (String(url).includes('/jenis-bukti')) return Promise.resolve(new Response(JSON.stringify(pageResponse([])), { status: 200 }));
      return Promise.resolve(new Response(JSON.stringify(pageResponse([topUp])), { status: 200 }));
    });
    render(<QueryClientProvider client={client()}><FinanceTopUpPage /></QueryClientProvider>);
    fireEvent.click(await screen.findByRole('button', { name: 'Bukti' }));
    expect(await screen.findByRole('dialog', { name: 'Bukti keuangan · TOPUP-SYN-001' })).toBeVisible();
    expect(screen.queryByPlaceholderText(/UUID/i)).not.toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes(`/lampiran/finance/FINANCE_TOP_UP/${topUpId}`))).toBe(true);
  });
});
