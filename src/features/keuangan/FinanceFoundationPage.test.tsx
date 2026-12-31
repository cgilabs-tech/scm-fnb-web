import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { RolePermissions } from '../../lib/contract';
import { useSession } from '../../lib/session';
import { FinanceFoundationPage } from './FinanceFoundationPage';

const financeResources = ['periodeFinance', 'komponenDanaFinance', 'sumberKasFinance', 'saldoAwalFinance', 'jenisBuktiFinance'] as const;
function permissions(component: Array<'V' | 'I' | 'U' | 'A'>): RolePermissions {
  const value: Record<string, string[]> = {};
  for (const resource of financeResources) value[resource] = resource === 'komponenDanaFinance' ? component : ['V'];
  return value as RolePermissions;
}
function selectedPermissions(values: Partial<Record<(typeof financeResources)[number] | 'lampiranFinance', Array<'V' | 'I' | 'U' | 'A'>>>): RolePermissions {
  return values as RolePermissions;
}
function client() { return new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } }); }
const component = { id: '10000000-0000-4000-8000-000000000001', componentId: '20000000-0000-4000-8000-000000000001', code: 'BAHAN_BAKU', version: 1, name: 'Bahan Baku', effectiveFrom: '2026-07-01', status: 'DIAJUKAN', revision: 2 };

describe('FinanceFoundationPage', () => {
  afterEach(() => { vi.restoreAllMocks(); useSession.getState().clear(); });

  it('membuat draf pembulatan, mengubah dengan If-Match dan mengajukan tanpa menyetujui otomatis', async () => {
    useSession.getState().setSession('token', { id: 'pk', name: 'PK', username: 'pk', role: 'PK', permissions: { aturanPembulatan: ['V', 'I', 'U'] } });
    let rule: Record<string, unknown> | undefined;
    const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, options) => {
      if (String(url).includes('/efektif?')) return Response.json({ code: 'ATURAN_BISNIS', details: [{ field: 'tanggal', rule: 'effective_rounding_rule_required' }] }, { status: 422 });
      if (!options?.method) return Response.json({ items: rule ? [rule] : [], total: rule ? 1 : 0, limit: 10, offset: 0 });
      const body = JSON.parse(String(options.body));
      rule = String(url).endsWith('/ajukan') ? { ...rule, status: 'DIAJUKAN' } : { ...rule, ...body, id: component.id, revision: 1, status: 'DRAFT' };
      return Response.json(rule);
    });
    render(<QueryClientProvider client={client()}><FinanceFoundationPage /></QueryClientProvider>);
    expect(await screen.findByText(/Belum ada aturan yang berlaku/)).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Buat aturan' }));
    const fill = (name: RegExp, value: string) => fireEvent.change(screen.getByLabelText(name), { target: { value } });
    fill(/Kode versi/, 'uji-v1'); fill(/Mulai berlaku/, '2026-12-31'); fill(/Dasar kebijakan/, 'Uji lokal');
    fireEvent.click(screen.getByRole('button', { name: 'Simpan draf' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Ubah' }));
    expect(rule).toMatchObject({ version: 'UJI-V1', point: 'PER_TOTAL', effectiveFrom: '2026-12-31', status: 'DRAFT' });
    fill(/Dasar kebijakan/, 'Dasar baru');
    fireEvent.click(screen.getByRole('button', { name: 'Simpan draf' }));
    await screen.findByText('Dasar kebijakan: Dasar baru');
    fireEvent.click(screen.getByRole('button', { name: 'Ajukan' }));
    fill(/Alasan/, 'Siap diperiksa');
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Ajukan' }));
    await waitFor(() => expect(rule?.status).toBe('DIAJUKAN'));
    const writes = fetch.mock.calls.filter(([, options]) => options?.method);
    expect(writes.map(([, options]) => options?.method)).toEqual(['POST', 'PATCH', 'POST']);
    expect(writes[1][1]?.headers).toMatchObject({ 'If-Match': '1' });
    expect(writes[2][1]?.headers).toMatchObject({ 'Idempotency-Key': expect.any(String) });
    expect(screen.queryByRole('button', { name: 'Aktifkan' })).not.toBeInTheDocument();
  });

  it('menampilkan keputusan dan riwayat sesuai izin tanpa kontrol pembuat', async () => {
    useSession.getState().setSession('token', { id: 'ks', name: 'KS', username: 'ks', role: 'KS', permissions: { aturanPembulatan: ['V'], aturanPembulatanKeputusan: ['V', 'A'] } });
    const rule = { ...component, version: 'UJI-V2', reference: 'Uji', point: 'PER_COMPONENT' };
    vi.spyOn(globalThis, 'fetch').mockImplementation(async url => Response.json(String(url).endsWith('/keputusan') ? [{ id: '1', action: 'AJUKAN', occurredAt: '2026-12-31T00:00:00Z', reason: 'Periksa versi' }] : String(url).includes('/efektif?') ? { ...rule, status: 'AKTIF' } : { items: [rule], total: 1, limit: 10, offset: 0 }));
    render(<QueryClientProvider client={client()}><FinanceFoundationPage /></QueryClientProvider>);
    expect(await screen.findByRole('button', { name: 'Aktifkan' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Tolak' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Buat aturan' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Riwayat' }));
    expect(await screen.findByText('Periksa versi')).toBeVisible();
  });

  it('memisahkan affordance maker dari checker berdasarkan capability', async () => {
    useSession.getState().setSession('token', { id: 'pk', name: 'PK', username: 'pk', role: 'PK', permissions: permissions(['V', 'I', 'U']) });
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ items: [component], total: 1, limit: 50, offset: 0 }), { status: 200 }));
    render(<QueryClientProvider client={client()}><FinanceFoundationPage /></QueryClientProvider>);
    expect(await screen.findByText('BAHAN_BAKU')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Tambah peruntukan' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Aktifkan' })).not.toBeInTheDocument();
  });

  it('menampilkan keputusan checker tanpa kontrol input maker', async () => {
    useSession.getState().setSession('token', { id: 'ks', name: 'KS', username: 'ks', role: 'KS', permissions: permissions(['V', 'A']) });
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ items: [component], total: 1, limit: 50, offset: 0 }), { status: 200 }));
    render(<QueryClientProvider client={client()}><FinanceFoundationPage /></QueryClientProvider>);
    expect(await screen.findByRole('button', { name: 'Aktifkan' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Tolak' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Tambah peruntukan' })).not.toBeInTheDocument();
  });

  it('menampilkan empty state domain dan tab yang diizinkan', async () => {
    useSession.getState().setSession('token', { id: 'py', name: 'PY', username: 'py', role: 'PY', permissions: permissions(['V']) });
    vi.spyOn(globalThis, 'fetch').mockImplementation(() => Promise.resolve(new Response(JSON.stringify({ items: [], total: 0, limit: 50, offset: 0 }), { status: 200 })));
    render(<QueryClientProvider client={client()}><FinanceFoundationPage /></QueryClientProvider>);
    expect(await screen.findByText('Belum ada peruntukan dana')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Tempat Dana & Peruntukan' }));
    expect(await screen.findByText('Belum ada tempat penyimpanan dana')).toBeVisible();
  });

  it('tidak memanggil master komponen tanpa capability V pada tab sumber', async () => {
    useSession.getState().setSession('token', { id: 'pk', name: 'PK', username: 'pk', role: 'PK', permissions: selectedPermissions({ sumberKasFinance: ['V', 'I'] }) });
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(() => Promise.resolve(new Response(JSON.stringify({ items: [], total: 0, limit: 50, offset: 0 }), { status: 200 })));
    render(<QueryClientProvider client={client()}><FinanceFoundationPage /></QueryClientProvider>);
    expect(await screen.findByText('Belum ada tempat penyimpanan dana')).toBeVisible();
    expect(screen.getByText('Pengaturan peruntukan tidak tersedia')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Tambah Tempat Dana' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Atur Peruntukan Dana' })).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/komponen-dana'))).toBe(false);
  });

  it('menutup pembuatan baseline bila capability referensi atau lampiran tidak lengkap', async () => {
    useSession.getState().setSession('token', { id: 'pk', name: 'PK', username: 'pk', role: 'PK', permissions: selectedPermissions({ saldoAwalFinance: ['V', 'I'] }) });
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ items: [], total: 0, limit: 50, offset: 0 }), { status: 200 }));
    render(<QueryClientProvider client={client()}><FinanceFoundationPage /></QueryClientProvider>);
    expect(await screen.findByText('Pembuatan nilai awal belum tersedia')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Tambah nilai awal manual' })).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('meminta alasan pengguna saat checker memutus pembukaan kembali', async () => {
    const period = { id: '30000000-0000-4000-8000-000000000001', weekStart: '2026-07-06', weekEnd: '2026-07-12', status: 'DITUTUP', revision: 2, openedAt: '2026-07-06T00:00:00.000Z' };
    const reopening = { id: '40000000-0000-4000-8000-000000000001', periodId: period.id, reason: 'Koreksi bukti', correctionScope: 'Saldo awal', status: 'DIAJUKAN', revision: 1 };
    useSession.getState().setSession('token', { id: 'ks', name: 'KS', username: 'ks', role: 'KS', permissions: selectedPermissions({ periodeFinance: ['V', 'A'] }) });
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation((url, init) => {
      if (init?.method === 'POST') return Promise.resolve(new Response(JSON.stringify({ ...reopening, status: 'DISETUJUI' }), { status: 200 }));
      if (String(url).includes('/reopening')) return Promise.resolve(new Response(JSON.stringify([reopening]), { status: 200 }));
      return Promise.resolve(new Response(JSON.stringify({ items: [period], total: 1, limit: 50, offset: 0 }), { status: 200 }));
    });
    render(<QueryClientProvider client={client()}><FinanceFoundationPage /></QueryClientProvider>);
    fireEvent.click(await screen.findByRole('button', { name: 'Pembukaan kembali' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Setujui' }));
    const dialog = screen.getByRole('dialog', { name: 'Setujui pembukaan kembali' });
    fireEvent.change(within(dialog).getByLabelText('Alasan *'), { target: { value: 'Bukti dan scope telah diperiksa' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Setujui' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));
    expect(JSON.parse(String(fetchMock.mock.calls[2][1]?.body))).toEqual({ decision: 'SETUJUI', reason: 'Bukti dan scope telah diperiksa' });
  });

  it('membuka bukti typed pada parent pembukaan kembali tanpa mengekspos UUID sebagai input', async () => {
    const period = { id: '30000000-0000-4000-8000-000000000001', weekStart: '2026-07-06', weekEnd: '2026-07-12', status: 'DITUTUP', revision: 2, openedAt: '2026-07-06T00:00:00.000Z' };
    const reopening = { id: '40000000-0000-4000-8000-000000000001', periodId: period.id, reason: 'Koreksi bukti', correctionScope: 'Saldo awal', status: 'DIAJUKAN', revision: 1 };
    useSession.getState().setSession('token', { id: 'pk', name: 'PK', username: 'pk', role: 'PK', permissions: selectedPermissions({ periodeFinance: ['V', 'U'], jenisBuktiFinance: ['V'], lampiranFinance: ['V', 'I', 'U'] }) });
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation((url) => {
      if (String(url).includes(`/lampiran/finance/PERIOD_REOPENING/${reopening.id}`)) return Promise.resolve(new Response(JSON.stringify([]), { status: 200 }));
      if (String(url).includes('/keuangan/jenis-bukti')) return Promise.resolve(new Response(JSON.stringify({ items: [], total: 0, limit: 50, offset: 0 }), { status: 200 }));
      if (String(url).includes('/reopening')) return Promise.resolve(new Response(JSON.stringify([reopening]), { status: 200 }));
      return Promise.resolve(new Response(JSON.stringify({ items: [period], total: 1, limit: 50, offset: 0 }), { status: 200 }));
    });
    render(<QueryClientProvider client={client()}><FinanceFoundationPage /></QueryClientProvider>);
    fireEvent.click(await screen.findByRole('button', { name: 'Pembukaan kembali' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Bukti' }));
    expect(await screen.findByRole('dialog', { name: `Bukti keuangan · Pembukaan kembali 06/07/2026` })).toBeVisible();
    expect(screen.queryByPlaceholderText(/UUID/i)).not.toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes(`/lampiran/finance/PERIOD_REOPENING/${reopening.id}`))).toBe(true);
  });

  it('mengubah draft komponen dengan If-Match tanpa mengirim kode immutable', async () => {
    const draft = { ...component, status: 'DRAFT', revision: 4 };
    useSession.getState().setSession('token', { id: 'pk', name: 'PK', username: 'pk', role: 'PK', permissions: selectedPermissions({ komponenDanaFinance: ['V', 'U'] }) });
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation((_url, init) => Promise.resolve(new Response(JSON.stringify(init?.method === 'PATCH' ? { ...draft, name: 'Bahan Baku Utama', revision: 5 } : { items: [draft], total: 1, limit: 50, offset: 0 }), { status: 200 })));
    render(<QueryClientProvider client={client()}><FinanceFoundationPage /></QueryClientProvider>);
    fireEvent.click(await screen.findByRole('button', { name: 'Ubah' }));
    const dialog = screen.getByRole('dialog', { name: 'Ubah draf BAHAN_BAKU' });
    fireEvent.change(within(dialog).getByLabelText('Nama *'), { target: { value: 'Bahan Baku Utama' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Simpan perubahan' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    const request = fetchMock.mock.calls[1][1];
    expect(new Headers(request?.headers).get('If-Match')).toBe('4');
    expect(JSON.parse(String(request?.body))).toEqual(expect.objectContaining({ name: 'Bahan Baku Utama' }));
    expect(JSON.parse(String(request?.body))).not.toHaveProperty('code');
  });

  it('mempertahankan idempotency key ketika aksi yang sama dicoba ulang', async () => {
    useSession.getState().setSession('token', { id: 'ks', name: 'KS', username: 'ks', role: 'KS', permissions: selectedPermissions({ komponenDanaFinance: ['V', 'A'] }) });
    let actionAttempts = 0;
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation((_url, init) => {
      if (init?.method === 'POST') {
        actionAttempts += 1;
        if (actionAttempts === 1) return Promise.reject(new Error('jaringan sintetis terputus'));
        return Promise.resolve(new Response(JSON.stringify({ ...component, status: 'AKTIF', revision: 3 }), { status: 200 }));
      }
      return Promise.resolve(new Response(JSON.stringify({ items: [component], total: 1, limit: 50, offset: 0 }), { status: 200 }));
    });
    render(<QueryClientProvider client={client()}><FinanceFoundationPage /></QueryClientProvider>);
    fireEvent.click(await screen.findByRole('button', { name: 'Aktifkan' }));
    const dialog = screen.getByRole('dialog', { name: 'Aktifkan BAHAN_BAKU' });
    fireEvent.change(within(dialog).getByLabelText('Alasan *'), { target: { value: 'Konfigurasi telah diperiksa' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Proses' }));
    expect(await within(dialog).findByText('Tidak dapat terhubung ke server.')).toBeVisible();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Proses' }));
    await waitFor(() => expect(actionAttempts).toBe(2));
    const actionCalls = fetchMock.mock.calls.filter(([, init]) => init?.method === 'POST');
    expect(new Headers(actionCalls[0][1]?.headers).get('Idempotency-Key')).toBe(new Headers(actionCalls[1][1]?.headers).get('Idempotency-Key'));
  });

  it('menampilkan konflik versi dan referensi dukungan secara eksplisit', async () => {
    const draft = { ...component, status: 'DRAFT', revision: 4 };
    useSession.getState().setSession('token', { id: 'pk', name: 'PK', username: 'pk', role: 'PK', permissions: selectedPermissions({ komponenDanaFinance: ['V', 'U'] }) });
    vi.spyOn(globalThis, 'fetch').mockImplementation((_url, init) => Promise.resolve(init?.method === 'PATCH'
      ? new Response(JSON.stringify({ statusCode: 409, code: 'KONFLIK_VERSI', message: 'revision stale', traceId: 'trace-finance-a1' }), { status: 409 })
      : new Response(JSON.stringify({ items: [draft], total: 1, limit: 50, offset: 0 }), { status: 200 })));
    render(<QueryClientProvider client={client()}><FinanceFoundationPage /></QueryClientProvider>);
    fireEvent.click(await screen.findByRole('button', { name: 'Ubah' }));
    const dialog = screen.getByRole('dialog', { name: 'Ubah draf BAHAN_BAKU' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Simpan perubahan' }));
    expect(await within(dialog).findByText('Konflik perubahan')).toBeVisible();
    expect(within(dialog).getByText('Data telah berubah. Muat ulang atau simpan sebagai versi baru.')).toBeVisible();
    expect(within(dialog).getByText('Referensi dukungan: trace-finance-a1')).toBeVisible();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Tutup dan muat data terbaru' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Ubah draf BAHAN_BAKU' })).not.toBeInTheDocument());
  });

  it('menampilkan 403 backend sebagai akses ditolak, bukan galat jaringan', async () => {
    useSession.getState().setSession('token', { id: 'pk', name: 'PK', username: 'pk', role: 'PK', permissions: selectedPermissions({ komponenDanaFinance: ['V'] }) });
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ statusCode: 403, code: 'TIDAK_DIIZINKAN', message: 'stale grant', traceId: 'trace-denied-a1' }), { status: 403 }));
    render(<QueryClientProvider client={client()}><FinanceFoundationPage /></QueryClientProvider>);
    expect(await screen.findByText(/tidak memiliki izin/i)).toBeVisible();
    expect(screen.getByText('Referensi dukungan: trace-denied-a1')).toBeVisible();
  });

  it('menampilkan master jenis bukti dan menjaga lifecycle capability independen', async () => {
    const evidenceType = { id: '50000000-0000-4000-8000-000000000001', evidenceTypeId: '51000000-0000-4000-8000-000000000001', code: 'MUTASI_BANK', version: 1, name: 'Mutasi Bank', numberRequired: true, issuerRequired: true, evidenceDateRequired: true, attachmentRequired: true, allowedSourceKinds: ['CASH_SOURCE'], allowedTransactionDirections: ['PENERIMAAN', 'PENGELUARAN'], minimumAttachments: 1, maximumAttachments: 20, inputGuidance: 'Pilih sumber kas authoritative.', effectiveFrom: '2026-07-01', status: 'DIAJUKAN', revision: 2 };
    useSession.getState().setSession('token', { id: 'ks', name: 'KS', username: 'ks', role: 'KS', permissions: selectedPermissions({ jenisBuktiFinance: ['V', 'A'] }) });
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ items: [evidenceType], total: 1, limit: 50, offset: 0 }), { status: 200 }));
    render(<QueryClientProvider client={client()}><FinanceFoundationPage /></QueryClientProvider>);
    expect(await screen.findByText('MUTASI_BANK')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Aktifkan' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Tambah jenis dokumen' })).not.toBeInTheDocument();
  });

  it('membuat draft baseline dahulu tanpa upload blob legacy', async () => {
    const empty = JSON.stringify({ items: [], total: 0, limit: 50, offset: 0 });
    const period = { id: '30000000-0000-4000-8000-000000000001', weekStart: '2026-07-13', weekEnd: '2026-07-19', status: 'TERBUKA', revision: 1, openedAt: '2026-07-13T00:00:00.000Z' };
    const source = { id: '60000000-0000-4000-8000-000000000001', code: 'BANK_SYN', displayName: 'Bank Sintetis', type: 'BANK', status: 'AKTIF', effectiveFrom: '2026-07-01', revision: 1 };
    const pair = { id: '61000000-0000-4000-8000-000000000001', cashSourceId: source.id, fundComponentVersionId: component.id, effectiveFrom: '2026-07-01', status: 'AKTIF', revision: 1 };
    useSession.getState().setSession('token', { id: 'pk', name: 'PK', username: 'pk', role: 'PK', permissions: selectedPermissions({ saldoAwalFinance: ['V', 'I'], periodeFinance: ['V'], sumberKasFinance: ['V'], komponenDanaFinance: ['V'] }) });
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation((url, init) => {
      const value = String(url);
      if (init?.method === 'POST') return Promise.resolve(new Response(JSON.stringify({ id: '70000000-0000-4000-8000-000000000001', periodId: period.id, cashSourceComponentId: pair.id, manualBaselineRupiah: 1000, signedAdjustmentRupiah: 0, finalAmountRupiah: 1000, status: 'DRAFT', revision: 1 }), { status: 201 }));
      if (value.includes('/periode')) return Promise.resolve(new Response(JSON.stringify({ items: [period], total: 1, limit: 50, offset: 0 }), { status: 200 }));
      if (value.includes('/sumber-kas/pasangan')) return Promise.resolve(new Response(JSON.stringify({ items: [pair], total: 1, limit: 50, offset: 0 }), { status: 200 }));
      if (value.includes('/sumber-kas')) return Promise.resolve(new Response(JSON.stringify({ items: [source], total: 1, limit: 50, offset: 0 }), { status: 200 }));
      if (value.includes('/komponen-dana')) return Promise.resolve(new Response(JSON.stringify({ items: [{ ...component, status: 'AKTIF' }], total: 1, limit: 50, offset: 0 }), { status: 200 }));
      return Promise.resolve(new Response(empty, { status: 200 }));
    });
    render(<QueryClientProvider client={client()}><FinanceFoundationPage /></QueryClientProvider>);
    fireEvent.click(screen.getByRole('button', { name: 'Saldo Awal' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Tambah nilai awal manual' }));
    const dialog = screen.getByRole('dialog', { name: 'Nilai awal manual saldo awal' });
    fireEvent.change(within(dialog).getByLabelText('Periode terbuka *'), { target: { value: period.id } });
    fireEvent.change(within(dialog).getByLabelText('Peruntukan per tempat dana *'), { target: { value: pair.id } });
    fireEvent.change(within(dialog).getByLabelText('Nilai awal manual (Rp) *'), { target: { value: '1000' } });
    fireEvent.change(within(dialog).getByLabelText('Alasan *'), { target: { value: 'Baseline sintetis' } });
    expect(within(dialog).queryByLabelText(/Bukti Finance/)).not.toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Simpan draf' }));
    await waitFor(() => expect(fetchMock.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(true));
    const call = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST');
    expect(JSON.parse(String(call?.[1]?.body))).not.toHaveProperty('evidenceId');
  });
});
