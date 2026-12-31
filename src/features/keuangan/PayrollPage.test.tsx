import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { RolePermissions } from '../../lib/contract';
import { useSession } from '../../lib/session';
import { PayrollPage } from './PayrollPage';

const batchId = '10000000-0000-4000-8000-000000000001';
const employeeId = '20000000-0000-4000-8000-000000000001';
const assignmentId = '30000000-0000-4000-8000-000000000001';
const itemId = '40000000-0000-4000-8000-000000000001';
const batch = {
  id: batchId, periodStart: '2026-10-01', periodEnd: '2026-10-31', name: 'Payroll Oktober', reason: 'Payroll sintetis', status: 'DRAFT', revision: 1, itemRevision: 1, createdBy: 'maker', createdAt: '2026-10-31T00:00:00Z', updatedAt: '2026-10-31T00:00:00Z',
  setting: { id: '50000000-0000-4000-8000-000000000001', version: 1, frequency: 'MINGGUAN', slipTrigger: 'SETELAH_VERIFIKASI' },
  totals: { employeeCount: 1, grossRupiah: 2200000, totalDeductionRupiah: 175000, netRupiah: 2025000 },
  items: [{ id: itemId, rootRevision: 1, sequence: 1, employeeId, employeeName: 'Pegawai Sintetis', employeePosition: 'Petugas', dailyWageRupiah: 100000, attendanceDays: 20, attendanceSource: 'MANUAL', attendanceWageRupiah: 2000000, pjAllowanceRupiah: 200000, pjAssignmentId: assignmentId, grossRupiah: 2200000, pph21DeductionRupiah: 100000, bpjsHealthDeductionRupiah: 50000, bpjsEmploymentDeductionRupiah: 25000, totalDeductionRupiah: 175000, netRupiah: 2025000 }],
};
const employee = { id: employeeId, nama: 'Pegawai Sintetis', posisi: 'Petugas', gajiRupiah: 100000, status: 'AKTIF' };
const assignment = { id: assignmentId, employeeId, effectiveFrom: '2026-10-01', effectiveUntil: '2026-10-31', status: 'AKTIF' };
const finalBatch = { ...batch, status: 'DIVERIFIKASI', revision: 3, submittedBy: 'maker', finalizedBy: 'checker', finalizedAt: '2026-10-31T01:00:00Z', finalFingerprint: 'a'.repeat(64) };
const correctionId = '60000000-0000-4000-8000-000000000009';
const correction = {
  id: correctionId, batchId, sequence: 1, sourceFingerprint: 'a'.repeat(64), reason: 'Koreksi hadir sintetis', status: 'DRAFT', revision: 1, itemRevision: 1, createdBy: 'maker', createdAt: '2026-10-31T02:00:00Z', updatedAt: '2026-10-31T02:00:00Z',
  before: { totals: batch.totals, items: batch.items }, after: { totals: { ...batch.totals, grossRupiah: 2300000, netRupiah: 2125000 }, items: [{ ...batch.items[0], id: '70000000-0000-4000-8000-000000000001', attendanceDays: 21, attendanceWageRupiah: 2100000, grossRupiah: 2300000, netRupiah: 2125000 }] },
  delta: { employeeCount: 0, grossRupiah: 100000, totalDeductionRupiah: 0, netRupiah: 100000 }, itemDeltas: [{ employeeId, employeeName: 'Pegawai Sintetis', change: 'DIUBAH', grossRupiah: 100000, totalDeductionRupiah: 0, netRupiah: 100000 }], gates: { ledgerPosted: false, paid: false, slipIssued: false },
};

function client() { return new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } }); }
function permissions(values: Partial<Record<'payroll', Array<'V' | 'I' | 'K' | 'A' | 'U'>>>): RolePermissions { return values as RolePermissions; }
function page<T>(items: T[]) { return { items, total: items.length, limit: 10, offset: 0 }; }
function response(url: string, batches = [batch]) {
  if (url.includes('/master/pegawai')) return page([employee]);
  if (url.includes('/penugasan-pj')) return page([assignment]);
  if (url.includes('/slip/readiness')) return { ready: false, trigger: 'SETELAH_VERIFIKASI', finalSourceAvailable: true, paymentFinal: false, templateAvailable: false, blockers: ['template slip belum disetujui'], sourceFingerprint: 'a'.repeat(64) };
  if (url.includes('/slip?')) return page([]);
  if (url.includes('/event')) return [];
  return page(batches);
}

describe('PayrollPage', () => {
  afterEach(() => { vi.restoreAllMocks(); useSession.getState().clear(); });

  it('membedakan loading awal dan empty', async () => {
    useSession.getState().setSession('token', { id: 'viewer', name: 'Viewer', username: 'viewer', role: 'PY', permissions: permissions({ payroll: ['V'] }) });
    let resolveList: ((value: Response) => void) | undefined;
    vi.spyOn(globalThis, 'fetch').mockImplementation(() => new Promise<Response>((resolve) => { resolveList = resolve; }));
    render(<QueryClientProvider client={client()}><PayrollPage /></QueryClientProvider>);
    expect(screen.getByRole('status')).toHaveTextContent('Memuat daftar penggajian');
    resolveList?.(new Response(JSON.stringify(page([])), { status: 200 }));
    expect(await screen.findByText('Belum ada daftar penggajian')).toBeVisible();
  });

  it('menampilkan denied backend dengan trace dan retry', async () => {
    useSession.getState().setSession('token', { id: 'viewer', name: 'Viewer', username: 'viewer', role: 'PY', permissions: permissions({ payroll: ['V'] }) });
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ statusCode: 403, code: 'TIDAK_DIIZINKAN', message: 'DITOLAK: tidak diizinkan', traceId: 'trace-payroll-denied' }), { status: 403 }));
    render(<QueryClientProvider client={client()}><PayrollPage /></QueryClientProvider>);
    expect(await screen.findByText('Anda tidak memiliki izin untuk tindakan ini.')).toBeVisible();
    expect(screen.getByText('Referensi dukungan: trace-payroll-denied')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Coba lagi' })).toBeVisible();
  });

  it('viewer hanya mendapat detail tanpa affordance mutasi', async () => {
    useSession.getState().setSession('token', { id: 'viewer', name: 'Viewer', username: 'viewer', role: 'PY', permissions: permissions({ payroll: ['V'] }) });
    vi.spyOn(globalThis, 'fetch').mockImplementation((url) => Promise.resolve(new Response(JSON.stringify(response(String(url))), { status: 200 })));
    render(<QueryClientProvider client={client()}><PayrollPage /></QueryClientProvider>);
    expect(await screen.findByRole('button', { name: 'Detail' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Buat draf penggajian' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Penugasan PJ' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Pengaturan penggajian' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ajukan' })).not.toBeInTheDocument();
  });

  it('membuat draft dengan tiga nominal manual dan tanpa menghitung hasil di browser', async () => {
    useSession.getState().setSession('token', { id: 'maker', name: 'Maker', username: 'maker', role: 'PK', permissions: permissions({ payroll: ['V', 'I', 'U'] }) });
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation((url, init) => init?.method === 'POST' && !String(url).includes('/penugasan-pj') ? Promise.resolve(new Response(JSON.stringify(batch), { status: 201 })) : Promise.resolve(new Response(JSON.stringify(response(String(url), [])), { status: 200 })));
    render(<QueryClientProvider client={client()}><PayrollPage /></QueryClientProvider>);
    fireEvent.click(await screen.findByRole('button', { name: 'Buat draf penggajian' }));
    const dialog = screen.getByRole('dialog', { name: 'Draf penggajian baru' });
    await within(dialog).findByRole('option', { name: /Pegawai Sintetis/, hidden: true });
    fireEvent.change(within(dialog).getByLabelText('Nama daftar penggajian *'), { target: { value: 'Payroll Oktober' } });
    fireEvent.change(within(dialog).getByLabelText('Alasan / referensi *'), { target: { value: 'Payroll browser sintetis' } });
    fireEvent.change(within(dialog).getByLabelText('Pegawai *'), { target: { value: employeeId } });
    fireEvent.change(within(dialog).getByLabelText('Gaji harian (Rp) *'), { target: { value: '100000' } });
    fireEvent.change(within(dialog).getByLabelText('Sumber absensi *'), { target: { value: 'MANUAL' } });
    fireEvent.change(within(dialog).getByLabelText('Jumlah hadir *'), { target: { value: '20' } });
    fireEvent.change(within(dialog).getByLabelText('Tunjangan PJ (Rp) *'), { target: { value: '200000' } });
    await within(dialog).findByRole('option', { name: /2026-10-01/, hidden: true });
    fireEvent.change(within(dialog).getByLabelText('Penugasan PJ efektif *'), { target: { value: assignmentId } });
    fireEvent.change(within(dialog).getByLabelText('Potongan PPh 21 (Rp)'), { target: { value: '100000' } });
    fireEvent.change(within(dialog).getByLabelText('BPJS Kesehatan pekerja (Rp)'), { target: { value: '50000' } });
    fireEvent.change(within(dialog).getByLabelText('BPJS Ketenagakerjaan pekerja (Rp)'), { target: { value: '25000' } });
    expect(within(dialog).queryByText('Rp2.025.000')).not.toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Simpan draf' }));
    await waitFor(() => expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(true));
    const request = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST')?.[1];
    expect(new Headers(request?.headers).get('Idempotency-Key')).toMatch(/^[0-9a-f-]{36}$/);
    expect(JSON.parse(String(request?.body)).items[0]).toEqual(expect.objectContaining({ employeeId, dailyWageRupiah: 100000, attendanceDays: 20, attendanceSource: 'MANUAL', pjAllowanceRupiah: 200000, pph21DeductionRupiah: 100000, bpjsHealthDeductionRupiah: 50000, bpjsEmploymentDeductionRupiah: 25000 }));
  });

  it('mengimpor pratinjau Excel lalu memakai hanya baris siap sebagai input draft', async () => {
    useSession.getState().setSession('token', { id: 'maker', name: 'Maker', username: 'maker', role: 'PK', permissions: permissions({ payroll: ['V', 'I', 'U'] }) });
    const readyRowId = '60000000-0000-4000-8000-000000000001'; const reviewRowId = '60000000-0000-4000-8000-000000000002';
    const preview = { sessionId: '70000000-0000-4000-8000-000000000001', fileName: 'attendance-sintetis.xlsx', fileSha256: 'a'.repeat(64), createdAt: '2026-10-31T00:00:00Z', sheets: [{ name: 'DATA', headerRow: 1, readyCount: 1, reviewCount: 1, issues: [], rows: [
      { id: readyRowId, sourceRow: 2, employeeName: 'Pegawai Sintetis', employeeId, employeePosition: 'Petugas', attendanceDays: 9, dailyWageRupiah: 100000, pjAllowanceRupiah: 0, status: 'SIAP', issues: [] },
      { id: reviewRowId, sourceRow: 3, employeeName: 'Belum Ada', attendanceDays: 8, dailyWageRupiah: 90000, pjAllowanceRupiah: 0, status: 'PERLU_DITINJAU', issues: ['Nama belum cocok dengan pegawai aktif SCM.'] },
    ] }] };
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation((url, init) => String(url).includes('/impor-xlsx/pratinjau') ? Promise.resolve(new Response(JSON.stringify(preview), { status: 200 })) : Promise.resolve(new Response(JSON.stringify(response(String(url), [])), { status: 200 })));
    render(<QueryClientProvider client={client()}><PayrollPage /></QueryClientProvider>);
    fireEvent.click(await screen.findByRole('button', { name: 'Buat draf penggajian' }));
    const draftDialog = screen.getByRole('dialog', { name: 'Draf penggajian baru' });
    fireEvent.click(within(draftDialog).getByRole('button', { name: 'Impor Excel' }));
    const importDialog = screen.getByRole('dialog', { name: 'Impor data absensi dari Excel' });
    const file = new File(['xlsx-sintetis'], 'attendance-sintetis.xlsx', { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    fireEvent.change(within(importDialog).getByLabelText('File Excel (.xlsx, maks. 5 MB) *'), { target: { files: [file] } });
    fireEvent.click(within(importDialog).getByRole('button', { name: 'Baca pratinjau' }));
    expect(await within(importDialog).findByText('Nama belum cocok dengan pegawai aktif SCM.')).toBeVisible();
    expect(within(importDialog).getByRole('button', { name: 'Gunakan 0 baris' })).toBeDisabled();
    fireEvent.change(within(importDialog).getByLabelText('Keputusan baris 2'), { target: { value: 'MASUKKAN' } });
    fireEvent.change(within(importDialog).getByLabelText('Keputusan baris 3'), { target: { value: 'KELUARKAN' } });
    fireEvent.change(within(importDialog).getByLabelText('Catatan baris 3'), { target: { value: 'Tidak cocok dengan master aktif.' } });
    expect(within(importDialog).getByText('Semua baris sudah diputus.')).toBeVisible();
    expect(within(importDialog).getByRole('button', { name: 'Gunakan 1 baris' })).toBeEnabled();
    const importRequest = fetchMock.mock.calls.find(([url]) => String(url).includes('/impor-xlsx/pratinjau'))?.[1];
    expect(importRequest?.body).toBeInstanceOf(FormData);
    fireEvent.click(within(importDialog).getByRole('button', { name: 'Gunakan 1 baris' }));
    expect(within(draftDialog).getByLabelText('Pegawai *')).toHaveValue(employeeId);
    expect(within(draftDialog).getByLabelText('Jumlah hadir *')).toHaveValue(9);
    expect(within(draftDialog).getByLabelText('Gaji harian (Rp) *')).toHaveValue(100000);
    expect(within(draftDialog).getByLabelText('Tunjangan PJ (Rp) *')).toHaveValue(0);
  });

  it('membuat versi pengaturan payroll effective-dated dengan capability U', async () => {
    useSession.getState().setSession('token', { id: 'maker', name: 'Maker', username: 'maker', role: 'PK', permissions: permissions({ payroll: ['V', 'I', 'U'] }) });
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation((url, init) => String(url).includes('/setting/versi') && init?.method === 'POST' ? Promise.resolve(new Response(JSON.stringify({ id: '50000000-0000-4000-8000-000000000002', version: 2, frequency: 'BULANAN', slipTrigger: 'SETELAH_VERIFIKASI', effectiveFrom: '2026-11-01', reason: 'Versi sintetis', createdAt: '2026-10-31T00:00:00Z' }), { status: 201 })) : Promise.resolve(new Response(JSON.stringify(response(String(url), [])), { status: 200 })));
    render(<QueryClientProvider client={client()}><PayrollPage /></QueryClientProvider>);
    fireEvent.click(await screen.findByRole('button', { name: 'Pengaturan penggajian' }));
    const dialog = screen.getByRole('dialog', { name: 'Versi pengaturan penggajian' });
    fireEvent.change(within(dialog).getByLabelText('Frekuensi periode *'), { target: { value: 'BULANAN' } });
    expect(within(dialog).getByLabelText('Waktu penerbitan slip')).toHaveValue('Setelah verifikasi');
    expect(within(dialog).queryByText('Setelah pembayaran selesai')).not.toBeInTheDocument();
    expect(within(dialog).getByText(/Slip diperlukan sebelum penyerahan uang/)).toBeVisible();
    fireEvent.change(within(dialog).getByLabelText('Berlaku mulai *'), { target: { value: '2026-11-01' } });
    fireEvent.change(within(dialog).getByLabelText('Alasan versi *'), { target: { value: 'Versi sintetis' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Simpan versi' }));
    await waitFor(() => expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/setting/versi'))).toBe(true));
    const request = fetchMock.mock.calls.find(([url]) => String(url).includes('/setting/versi'))?.[1];
    expect(JSON.parse(String(request?.body))).toEqual({ frequency: 'BULANAN', slipTrigger: 'SETELAH_VERIFIKASI', effectiveFrom: '2026-11-01', reason: 'Versi sintetis' });
    expect(new Headers(request?.headers).get('Idempotency-Key')).toBeTruthy();
  });

  it('menjaga capability U pengaturan independen dari capability I', async () => {
    useSession.getState().setSession('token', { id: 'configurer', name: 'Configurer', username: 'configurer', role: 'PK', permissions: permissions({ payroll: ['V', 'U'] }) });
    vi.spyOn(globalThis, 'fetch').mockImplementation((url) => Promise.resolve(new Response(JSON.stringify(response(String(url), [])), { status: 200 })));
    render(<QueryClientProvider client={client()}><PayrollPage /></QueryClientProvider>);
    expect(await screen.findByRole('button', { name: 'Pengaturan penggajian' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Buat draf penggajian' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Penugasan PJ' })).not.toBeInTheDocument();
  });

  it('menampilkan readiness slip fail-closed dari backend tanpa derivasi browser', async () => {
    useSession.getState().setSession('token', { id: 'viewer', name: 'Viewer', username: 'viewer', role: 'PY', permissions: permissions({ payroll: ['V'] }) });
    vi.spyOn(globalThis, 'fetch').mockImplementation((url) => {
      const path = String(url);
      if (path.includes('/slip/readiness')) return Promise.resolve(new Response(JSON.stringify({ ready: false, trigger: 'SETELAH_VERIFIKASI', finalSourceAvailable: true, paymentFinal: false, templateAvailable: false, blockers: ['template slip yang disetujui belum tersedia untuk periode'], sourceFingerprint: 'a'.repeat(64) }), { status: 200 }));
      if (path.includes('/slip?')) return Promise.resolve(new Response(JSON.stringify(page([])), { status: 200 }));
      if (path.includes('/koreksi')) return Promise.resolve(new Response(JSON.stringify(page([])), { status: 200 }));
      if (path.includes('/event')) return Promise.resolve(new Response(JSON.stringify([]), { status: 200 }));
      return Promise.resolve(new Response(JSON.stringify(response(path, [finalBatch])), { status: 200 }));
    });
    render(<QueryClientProvider client={client()}><PayrollPage /></QueryClientProvider>);
    fireEvent.click(await screen.findByRole('button', { name: 'Detail' }));
    const detail = screen.getByRole('dialog', { name: 'Detail penggajian Payroll Oktober' });
    expect(await within(detail).findByText('Penerbitan diblokir')).toBeVisible();
    expect(within(detail).getByText(/template slip yang disetujui belum tersedia/)).toBeVisible();
    expect(within(detail).queryByRole('button', { name: 'Terbitkan' })).not.toBeInTheDocument();
  });

  it('mengelola template slip dengan capability U dan approval A independen', async () => {
    useSession.getState().setSession('token', { id: 'checker', name: 'Checker', username: 'checker', role: 'KS', permissions: permissions({ payroll: ['V', 'A'] }) });
    const template = { id: '80000000-0000-4000-8000-000000000001', version: 1, organizationName: 'Organisasi Sintetis', documentTitle: 'Slip Payroll', footer: 'Footer sintetis', effectiveFrom: '2026-01-01', status: 'DIAJUKAN', revision: 2, reason: 'Template sintetis', createdBy: 'maker', submittedBy: 'maker', createdAt: '2026-10-31T00:00:00Z', updatedAt: '2026-10-31T00:00:00Z' };
    vi.spyOn(globalThis, 'fetch').mockImplementation((url) => String(url).includes('/template-slip') ? Promise.resolve(new Response(JSON.stringify(page([template])), { status: 200 })) : Promise.resolve(new Response(JSON.stringify(response(String(url), [])), { status: 200 })));
    render(<QueryClientProvider client={client()}><PayrollPage /></QueryClientProvider>);
    fireEvent.click(await screen.findByRole('button', { name: 'Templat slip' }));
    const dialog = screen.getByRole('dialog', { name: 'Templat slip penggajian' });
    expect(await within(dialog).findByText('Organisasi Sintetis')).toBeVisible();
    expect(within(dialog).queryByRole('button', { name: 'Buat draf templat' })).not.toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Aktifkan' })).toBeVisible();
  });

  it('mengirim If-Match saat checker memverifikasi', async () => {
    useSession.getState().setSession('token', { id: 'checker', name: 'Checker', username: 'checker', role: 'KS', permissions: permissions({ payroll: ['V', 'K'] }) });
    const submitted = { ...batch, status: 'DIAJUKAN', revision: 2, submittedBy: 'maker' };
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation((url, init) => init?.method === 'POST' ? Promise.resolve(new Response(JSON.stringify({ ...submitted, status: 'DIVERIFIKASI', revision: 3 }), { status: 201 })) : Promise.resolve(new Response(JSON.stringify(response(String(url), [submitted])), { status: 200 })));
    render(<QueryClientProvider client={client()}><PayrollPage /></QueryClientProvider>);
    fireEvent.click(await screen.findByRole('button', { name: 'Verifikasi' }));
    const dialog = screen.getByRole('dialog', { name: 'Verifikasi penggajian' });
    expect(within(dialog).getByText(/Belum dicatat atau dibayar/)).toBeVisible();
    fireEvent.change(within(dialog).getByLabelText('Alasan tindakan *'), { target: { value: 'Snapshot diperiksa' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Verifikasi penggajian' }));
    await waitFor(() => expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(true));
    const request = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST')?.[1];
    expect(new Headers(request?.headers).get('If-Match')).toBe('2');
    expect(new Headers(request?.headers).get('Idempotency-Key')).toBeTruthy();
  });

  it('menawarkan muat data terbaru pada konflik versi', async () => {
    useSession.getState().setSession('token', { id: 'maker', name: 'Maker', username: 'maker', role: 'PK', permissions: permissions({ payroll: ['V', 'I', 'U'] }) });
    vi.spyOn(globalThis, 'fetch').mockImplementation((url, init) => init?.method === 'POST' ? Promise.resolve(new Response(JSON.stringify({ statusCode: 409, code: 'KONFLIK_VERSI', message: 'Versi berubah', traceId: 'trace-payroll-conflict', latest: { ...batch, revision: 2 } }), { status: 409 })) : Promise.resolve(new Response(JSON.stringify(response(String(url))), { status: 200 })));
    render(<QueryClientProvider client={client()}><PayrollPage /></QueryClientProvider>);
    fireEvent.click(await screen.findByRole('button', { name: 'Ajukan' }));
    const dialog = screen.getByRole('dialog', { name: 'Ajukan penggajian' });
    fireEvent.change(within(dialog).getByLabelText('Alasan tindakan *'), { target: { value: 'Ajukan revision lama' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Ajukan penggajian' }));
    expect(await within(dialog).findByText('Konflik perubahan')).toBeVisible();
    expect(within(dialog).getByText('Referensi dukungan: trace-payroll-conflict')).toBeVisible();
    expect(within(dialog).getByRole('button', { name: 'Muat data terbaru' })).toBeVisible();
  });

  it('membuat koreksi append-only tanpa menghitung delta di form browser', async () => {
    useSession.getState().setSession('token', { id: 'maker', name: 'Maker', username: 'maker', role: 'PK', permissions: permissions({ payroll: ['V', 'I', 'U'] }) });
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation((url, init) => {
      const path = String(url);
      if (path.includes('/koreksi') && init?.method === 'POST') return Promise.resolve(new Response(JSON.stringify(correction), { status: 201 }));
      if (path.includes('/koreksi')) return Promise.resolve(new Response(JSON.stringify(page([])), { status: 200 }));
      return Promise.resolve(new Response(JSON.stringify(response(path, [finalBatch])), { status: 200 }));
    });
    render(<QueryClientProvider client={client()}><PayrollPage /></QueryClientProvider>);
    fireEvent.click(await screen.findByRole('button', { name: 'Detail' }));
    const detail = screen.getByRole('dialog', { name: 'Detail penggajian Payroll Oktober' });
    fireEvent.click(await within(detail).findByRole('button', { name: 'Buat koreksi' }));
    const dialog = screen.getByRole('dialog', { name: 'Koreksi nominatif final' });
    await within(dialog).findByRole('option', { name: /2026-10-01/, hidden: true });
    fireEvent.change(within(dialog).getByLabelText('Alasan koreksi *'), { target: { value: 'Koreksi hadir sintetis' } });
    fireEvent.change(within(dialog).getByLabelText('Jumlah hadir *'), { target: { value: '21' } });
    expect(within(dialog).queryByText('Selisih bruto')).not.toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Simpan draf koreksi' }));
    await waitFor(() => expect(fetchMock.mock.calls.some(([url, init]) => String(url).includes('/koreksi') && init?.method === 'POST')).toBe(true));
    const request = fetchMock.mock.calls.find(([url, init]) => String(url).includes('/koreksi') && init?.method === 'POST')?.[1];
    expect(new Headers(request?.headers).get('Idempotency-Key')).toBeTruthy();
    expect(JSON.parse(String(request?.body))).toEqual(expect.objectContaining({ reason: 'Koreksi hadir sintetis', items: [expect.objectContaining({ employeeId, attendanceDays: 21 })] }));
  });

  it('menampilkan perbandingan backend dan mengirim If-Match saat verifikasi koreksi', async () => {
    useSession.getState().setSession('token', { id: 'checker', name: 'Checker', username: 'checker', role: 'KS', permissions: permissions({ payroll: ['V', 'K'] }) });
    const submittedCorrection = { ...correction, status: 'DIAJUKAN', revision: 2, submittedBy: 'maker' };
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation((url, init) => {
      const path = String(url);
      if (path.includes(`/koreksi/${correctionId}/verifikasi`) && init?.method === 'POST') return Promise.resolve(new Response(JSON.stringify({ ...submittedCorrection, status: 'DIVERIFIKASI', revision: 3, finalFingerprint: 'b'.repeat(64) }), { status: 201 }));
      if (path.includes('/koreksi') && path.includes('/event')) return Promise.resolve(new Response(JSON.stringify([]), { status: 200 }));
      if (path.includes('/koreksi')) return Promise.resolve(new Response(JSON.stringify(page([submittedCorrection])), { status: 200 }));
      return Promise.resolve(new Response(JSON.stringify(response(path, [finalBatch])), { status: 200 }));
    });
    render(<QueryClientProvider client={client()}><PayrollPage /></QueryClientProvider>);
    fireEvent.click(await screen.findByRole('button', { name: 'Detail' }));
    const detail = screen.getByRole('dialog', { name: 'Detail penggajian Payroll Oktober' });
    expect((await within(detail).findAllByText(/\+Rp.*100\.000/))[0]).toBeVisible();
    fireEvent.click(within(detail).getByRole('button', { name: 'Bandingkan' }));
    const comparison = screen.getByRole('dialog', { name: 'Detail koreksi 1' });
    expect(within(comparison).getByText('Neto sebelum')).toBeVisible();
    expect(within(comparison).getByText('Proses lanjutan')).toBeVisible();
    fireEvent.click(within(comparison).getByRole('button', { name: 'Tutup detail koreksi' }));
    fireEvent.click(within(detail).getByRole('button', { name: 'Verifikasi' }));
    const action = screen.getByRole('dialog', { name: 'Verifikasi koreksi' });
    fireEvent.change(within(action).getByLabelText('Alasan tindakan *'), { target: { value: 'Delta diperiksa' } });
    fireEvent.click(within(action).getByRole('button', { name: 'Verifikasi koreksi' }));
    await waitFor(() => expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/verifikasi'))).toBe(true));
    const request = fetchMock.mock.calls.find(([url]) => String(url).includes(`/koreksi/${correctionId}/verifikasi`))?.[1];
    expect(new Headers(request?.headers).get('If-Match')).toBe('2');
    expect(new Headers(request?.headers).get('Idempotency-Key')).toBeTruthy();
  });
});
