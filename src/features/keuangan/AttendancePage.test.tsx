import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { RolePermissions } from '../../lib/contract';
import { useSession } from '../../lib/session';
import { AttendancePage } from './AttendancePage';

const employeeId = '20000000-0000-4000-8000-000000000001';
const attendanceId = '30000000-0000-4000-8000-000000000001';
const employee = { id: employeeId, nama: 'Pegawai Sintetis', posisi: 'Petugas Persiapan', status: 'AKTIF' };
const draft = {
  id: attendanceId,
  employeeId,
  employeeName: 'Pegawai Sintetis',
  employeePosition: 'Petugas Persiapan',
  attendanceDate: '2026-11-10',
  version: 1,
  revision: 1,
  attendanceStatus: 'HADIR',
  workflowStatus: 'DRAFT',
  clockIn: '07:00',
  clockOut: '15:00',
  reason: 'Kehadiran sintetis',
  createdBy: 'pk-user',
  createdAt: '2026-11-10T00:00:00Z',
  updatedAt: '2026-11-10T00:00:00Z',
} as const;

function client() {
  return new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
}

function permissions(values: Partial<Record<'absensi', Array<'V' | 'I' | 'K' | 'A' | 'U'>>>): RolePermissions {
  return values as RolePermissions;
}

function page(items: unknown[]) {
  return { items, total: items.length, limit: 10, offset: 0 };
}

function summary() {
  return {
    periodStart: '2026-11-01',
    periodEnd: '2026-11-30',
    items: [{ employeeId, employeeName: employee.nama, employeePosition: employee.posisi, presentDays: 1, permitDays: 0, sickDays: 0, absentDays: 0, verifiedDays: 1 }],
  };
}

function response(url: string, records: unknown[] = [draft]) {
  if (url.includes('/master/pegawai')) return page([employee]);
  if (url.includes('/absensi/rekap')) return summary();
  return page(records);
}

describe('AttendancePage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    useSession.getState().clear();
  });

  it('membedakan loading awal dan empty', async () => {
    useSession.getState().setSession('token', { id: 'viewer', name: 'Viewer', username: 'viewer', role: 'PY', permissions: permissions({ absensi: ['V'] }) });
    let resolveList: ((value: Response) => void) | undefined;
    vi.spyOn(globalThis, 'fetch').mockImplementation((url) => {
      if (String(url).includes('/absensi/rekap')) return Promise.resolve(new Response(JSON.stringify({ ...summary(), items: [] }), { status: 200 }));
      return new Promise<Response>((resolve) => { resolveList = resolve; });
    });

    render(<QueryClientProvider client={client()}><AttendancePage /></QueryClientProvider>);
    expect(screen.getByRole('status')).toHaveTextContent('Memuat absensi harian');
    resolveList?.(new Response(JSON.stringify(page([])), { status: 200 }));
    expect(await screen.findByText('Belum ada catatan absensi')).toBeVisible();
  });

  it('PK dapat mencatat draft dan payload tetap berasal dari form, bukan hitungan browser', async () => {
    useSession.getState().setSession('token', { id: 'pk-user', name: 'PK', username: 'pk', role: 'PK', permissions: permissions({ absensi: ['V', 'I', 'U'] }) });
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation((url, init) => {
      if (init?.method === 'POST') return Promise.resolve(new Response(JSON.stringify(draft), { status: 201 }));
      return Promise.resolve(new Response(JSON.stringify(response(String(url))), { status: 200 }));
    });

    render(<QueryClientProvider client={client()}><AttendancePage /></QueryClientProvider>);
    expect(await screen.findByRole('button', { name: 'Catat absensi' })).toBeVisible();
    expect(await screen.findByRole('button', { name: 'Ubah' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Ajukan' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Batalkan' })).toBeVisible();

    fireEvent.click(screen.getByRole('button', { name: 'Catat absensi' }));
    const dialog = screen.getByRole('dialog', { name: 'Catat absensi harian' });
    fireEvent.change(within(dialog).getByLabelText('Pegawai *'), { target: { value: employeeId } });
    fireEvent.change(within(dialog).getByLabelText('Tanggal *'), { target: { value: '2026-11-11' } });
    fireEvent.change(within(dialog).getByLabelText('Jam masuk'), { target: { value: '07:15' } });
    fireEvent.change(within(dialog).getByLabelText('Jam pulang'), { target: { value: '15:10' } });
    fireEvent.change(within(dialog).getByLabelText('Alasan / referensi *'), { target: { value: 'Catatan kehadiran sintetis' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Simpan draft' }));

    await waitFor(() => expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(true));
    const request = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST')?.[1];
    expect(request?.headers).toEqual(expect.objectContaining({ 'Idempotency-Key': expect.any(String) }));
    expect(JSON.parse(String(request?.body))).toEqual({ employeeId, attendanceDate: '2026-11-11', attendanceStatus: 'HADIR', clockIn: '07:15', clockOut: '15:10', reason: 'Catatan kehadiran sintetis' });
  });

  it('status selain HADIR mengosongkan dan menonaktifkan input jam', async () => {
    useSession.getState().setSession('token', { id: 'pk-user', name: 'PK', username: 'pk', role: 'PK', permissions: permissions({ absensi: ['V', 'I', 'U'] }) });
    vi.spyOn(globalThis, 'fetch').mockImplementation((url) => Promise.resolve(new Response(JSON.stringify(response(String(url))), { status: 200 })));
    render(<QueryClientProvider client={client()}><AttendancePage /></QueryClientProvider>);
    fireEvent.click(await screen.findByRole('button', { name: 'Catat absensi' }));
    const dialog = screen.getByRole('dialog', { name: 'Catat absensi harian' });
    const clockIn = within(dialog).getByLabelText('Jam masuk');
    fireEvent.change(clockIn, { target: { value: '07:00' } });
    fireEvent.change(within(dialog).getByLabelText('Status *'), { target: { value: 'SAKIT' } });
    expect(clockIn).toBeDisabled();
    expect(clockIn).toHaveValue('');
    expect(within(dialog).getByLabelText('Jam pulang')).toBeDisabled();
  });

  it('KS hanya mendapat tindakan verifikasi dan penolakan untuk data DIAJUKAN', async () => {
    useSession.getState().setSession('token', { id: 'ks-user', name: 'KS', username: 'ks', role: 'KS', permissions: permissions({ absensi: ['V', 'K'] }) });
    const submitted = { ...draft, workflowStatus: 'DIAJUKAN', revision: 2, submittedBy: 'pk-user', submittedAt: '2026-11-10T01:00:00Z' };
    vi.spyOn(globalThis, 'fetch').mockImplementation((url) => Promise.resolve(new Response(JSON.stringify(response(String(url), [submitted])), { status: 200 })));

    render(<QueryClientProvider client={client()}><AttendancePage /></QueryClientProvider>);
    expect(await screen.findByRole('button', { name: 'Verifikasi' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Tolak' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Catat absensi' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ubah' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ajukan' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Batalkan' })).not.toBeInTheDocument();
  });

  it('menampilkan penolakan backend beserta trace dan retry', async () => {
    useSession.getState().setSession('token', { id: 'viewer', name: 'Viewer', username: 'viewer', role: 'PY', permissions: permissions({ absensi: ['V'] }) });
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ statusCode: 403, code: 'TIDAK_DIIZINKAN', message: 'DITOLAK: tidak diizinkan', traceId: 'trace-attendance-denied' }), { status: 403 }));
    render(<QueryClientProvider client={client()}><AttendancePage /></QueryClientProvider>);
    expect(await screen.findByText('Anda tidak memiliki izin untuk tindakan ini.')).toBeVisible();
    expect(screen.getByText('Referensi dukungan: trace-attendance-denied')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Coba lagi' })).toBeVisible();
  });
});
