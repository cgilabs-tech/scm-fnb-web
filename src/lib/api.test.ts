import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiRequest, errorMessage, hetApi, parseApiError, resourceApi } from './api';
import { useSession } from './session';

describe('API errors', () => {
  afterEach(() => { vi.restoreAllMocks(); useSession.getState().clear(); });

  it('parses the standard body and field details', () => {
    const error = parseApiError({ statusCode: 422, code: 'ATURAN_BISNIS', message: 'DITOLAK: BDD wajib', details: [{ field: 'bddPersen', rule: 'range' }], traceId: 'trace-12' }, 422);
    expect(error).toBeInstanceOf(ApiError);
    expect(error.code).toBe('ATURAN_BISNIS');
    expect(error.fieldMessage('bddPersen')).toBe('DITOLAK: BDD wajib');
    expect(error.traceId).toBe('trace-12');
  });

  it('keeps forbidden and conflicts distinct for the user', () => {
    expect(errorMessage(parseApiError({ statusCode: 403, code: 'TIDAK_DIIZINKAN', message: 'no' }, 403))).toContain('tidak memiliki izin');
    expect(errorMessage(parseApiError({ statusCode: 409, code: 'KONFLIK_VERSI', message: 'conflict' }, 409))).toContain('telah berubah');
  });

  it('sends authorization, idempotency, and version headers centrally', async () => {
    useSession.getState().setSession('access-1', { id: 'u1', name: 'User', username: 'user', role: 'KS' });
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(JSON.stringify({ id: '1' }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    await apiRequest('/test/1', { method: 'PATCH', body: { nama: 'A' }, idempotencyKey: 'idem-1', version: 4 });
    const headers = new Headers(fetchMock.mock.calls[0][1]?.headers);
    expect(headers.get('Authorization')).toBe('Bearer access-1');
    expect(headers.get('Idempotency-Key')).toBe('idem-1');
    expect(headers.get('If-Match')).toBe('4');
  });

  it('wraps generic record creates while preserving direct specialized contracts', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(JSON.stringify({ id: '1' }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    await resourceApi.create('/perencanaan/resep', { tanggal: '2026-07-14', nama: 'Resep' }, '00000000-0000-4000-8000-000000000001');
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({ operationalDate: '2026-07-14', data: { tanggal: '2026-07-14', nama: 'Resep' } });

    await resourceApi.create('/pengadaan/po', { nomor: 'PO-1', tanggal: '2026-07-14' }, '00000000-0000-4000-8000-000000000002', true);
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body))).toEqual({ nomor: 'PO-1', tanggal: '2026-07-14' });
  });

  it('mengirim Idempotency-Key yang sama untuk satu operasi sinkronisasi HET', async () => {
    const key = '00000000-0000-4000-8000-000000000003';
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(JSON.stringify({ status: 'BERHASIL' }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
    await hetApi.sync(key);
    expect(new Headers(fetchMock.mock.calls[0][1]?.headers).get('Idempotency-Key')).toBe(key);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/v1/master/het/sinkronkan');
  });
});
