import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { RbacMatrix, RbacResource, RolePermissions } from '../../lib/contract';
import { useSession } from '../../lib/session';
import { RbacPage } from './RbacPage';

const resources: RbacResource[] = ['master', 'resep', 'menu', 'pembelian', 'langsung', 'penerimaan', 'gudang', 'produksi', 'persiapanQc', 'sampel', 'distribusi', 'sisaPangan', 'keuangan', 'rab', 'dashboard', 'pembinaan', 'setting', 'pengguna', 'audit', 'pegawai'];
const matrix = Object.fromEntries(resources.map((resource) => [resource, { KS: 'V', PG: 'X', PK: 'X', GD: 'X', TM: 'X', AL: 'X', PY: resource === 'pengguna' ? 'U' : 'V' }])) as RbacMatrix;
const permissions = Object.fromEntries(resources.map((resource) => [resource, matrix[resource].PY])) as RolePermissions;

describe('RbacPage', () => {
  afterEach(() => { cleanup(); vi.restoreAllMocks(); useSession.getState().clear(); });

  it('loads persisted access and saves a managed change with its reason', async () => {
    useSession.getState().setSession('token', { id: 'owner', name: 'Pemilik', username: 'pemilik.py', role: 'PY', permissions });
    const fetchMock = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(JSON.stringify(matrix), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify([{ code: 'PY', nama: 'Pemilik Yayasan', aktif: true }]), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ ...matrix, audit: { ...matrix.audit, PG: 'V' } }), { status: 200 }));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
    render(<QueryClientProvider client={client}><RbacPage /></QueryClientProvider>);
    const select = await screen.findByLabelText('Audit log untuk Pengawas Gizi');
    fireEvent.change(select, { target: { value: 'V' } });
    fireEvent.change(screen.getByLabelText('Alasan perubahan'), { target: { value: 'Kebutuhan audit PG' } });
    fireEvent.click(screen.getByRole('button', { name: 'Simpan hak akses' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));
    const body = JSON.parse(String(fetchMock.mock.calls[2][1]?.body));
    expect(body).toEqual({ changes: [{ role: 'PG', resource: 'audit', permission: 'V' }], reason: 'Kebutuhan audit PG' });
  });

  it('shows a retryable error when the persisted matrix cannot be loaded', async () => {
    useSession.getState().setSession('token', { id: 'owner', name: 'Pemilik', username: 'pemilik.py', role: 'PY', permissions });
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(JSON.stringify({ statusCode: 503, code: 'GALAT_INTERNAL', message: 'Layanan belum tersedia' }), { status: 503 }))
      .mockResolvedValueOnce(new Response(JSON.stringify([{ code: 'PY', nama: 'Pemilik Yayasan', aktif: true }]), { status: 200 }));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
    render(<QueryClientProvider client={client}><RbacPage /></QueryClientProvider>);
    expect(await screen.findByText('Data belum dapat ditampilkan')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Coba lagi' })).toBeVisible();
  });
});
