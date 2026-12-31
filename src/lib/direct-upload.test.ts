import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { webcrypto } from 'node:crypto';
import { apiRequest } from './api';
import { useSession } from './session';

const gateway = 'https://scm-cgilabs-staging.shares.zrok.io';
const key = '10000000-0000-4000-8000-000000000001';
const fileForm = (length: number) => {
  const content = new Uint8Array(length);
  const file = new File([content], 'bukti.pdf', { type: 'application/pdf' });
  Object.defineProperty(file, 'arrayBuffer', { value: async () => content.buffer });
  const form = new FormData(); form.append('file', file); return form;
};

describe('Unggah dokumen melalui gateway', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_DIRECT_UPLOAD_ORIGIN', gateway);
    vi.stubGlobal('crypto', webcrypto);
    useSession.getState().setSession('local-access', { id: 'u1', name: 'User', username: 'user', role: 'PK' });
  });
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.restoreAllMocks(); useSession.getState().clear(); });

  it.each(['/lampiran/finance', `/lampiran/finance/FINANCE_PAYMENT/${key}?evidenceRole=BUKTI`, `/keuangan/spm/${key}/pindai`, `/keuangan/spm/${key}/ganti-pindai`])('mengirim dokumen 10 MiB hanya melalui jalur langsung: %s', async path => {
    const form = fileForm(10 * 1024 * 1024);
    const version = path.includes('spm') ? 7 : undefined;
    if (version) form.append('contentHash', 'a'.repeat(64));
    if (path.endsWith('ganti-pindai')) form.append('reason', 'Koreksi');
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(Response.json({ ticket: 'a'.repeat(43) })).mockResolvedValueOnce(Response.json({ id: key }));
    await expect(apiRequest(path, { method: 'POST', body: form, idempotencyKey: key, version })).resolves.toEqual({ id: key });
    const [[ticketUrl, ticketReq], [directUrl, directReq]] = fetchMock.mock.calls;
    expect(ticketUrl).toMatch(/\/api\/v1\/unggah-langsung\/tiket$/);
    expect(new Headers(ticketReq?.headers).get('Authorization')).toBe('Bearer local-access');
    expect(JSON.parse(String(ticketReq?.body))).toMatchObject({ path, key, size: 10485760, sha256: expect.stringMatching(/^[a-f0-9]{64}$/) });
    expect(directUrl).toBe(`${gateway}/unggah/v1${path}`);
    expect(directReq).toMatchObject({ credentials: 'omit', redirect: 'error', body: form });
    const headers = new Headers(directReq?.headers);
    expect(headers.get('Authorization')).toBeNull(); expect(headers.get('Cookie')).toBeNull();
    expect(headers.get('X-SCM-Proxy-Token')).toBeNull(); expect(headers.get('X-SCM-Upload-Ticket')).toBe('a'.repeat(43));
    expect(headers.get('Idempotency-Key')).toBe(key); expect(headers.get('If-Match')).toBe(version ? '7' : null);
  });

  it('mempertahankan unggahan kecil pada API biasa', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json({ id: key }));
    await apiRequest('/lampiran/finance', { method: 'POST', body: fileForm(4 * 1024 * 1024), idempotencyKey: key });
    expect(fetchMock).toHaveBeenCalledOnce(); expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/v1\/lampiran\/finance$/);
  });

  it('menolak tujuan yang tidak dikenal dan file terlalu besar tanpa mencoba proxy', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch');
    vi.stubEnv('VITE_DIRECT_UPLOAD_ORIGIN', 'https://other.invalid');
    for (const length of [4194305, 10485761]) await expect(apiRequest('/lampiran/finance', { method: 'POST', body: fileForm(length), idempotencyKey: key })).rejects.toMatchObject({ code: 'UNGGAH_LANGSUNG' });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
