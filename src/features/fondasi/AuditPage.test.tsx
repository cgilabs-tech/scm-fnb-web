import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuditPage } from './AuditPage';

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={client}><AuditPage /></QueryClientProvider>);
}

describe('AuditPage', () => {
  afterEach(() => vi.restoreAllMocks());

  it('menampilkan audit dan detail perubahan sebelum-sesudah', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response(JSON.stringify({ items: [{
      id: '42', waktu: '2026-10-25T03:00:00.000Z', penggunaNama: 'Pemilik Sintetis', peran: 'PY',
      aksi: 'UBAH', modul: 'fondasi', entitas: 'hak-akses-peran', alasan: 'Kebutuhan tugas',
       requestId: 'request-1', entitasId: 'entity-1', hash: 'a'.repeat(64),
       sebelum: { permission: 'X', userId: 'user-1', nested: { bahanId: '4da65f41-2222-4444-8888-a16082351111', nama: 'Beras', referensi: '86f203f0-1111-4444-8888-3bc5cc59a234' }, anggota: ['Pemilik', '00000000-0000-4000-8000-000000000001'] },
       sesudah: { permission: 'V', userId: 'user-1', nested: { bahanId: '4da65f41-2222-4444-8888-a16082351111', nama: 'Beras' } },
    }], total: 1, limit: 10, offset: 0 }), { status: 200 }));
    renderPage();
    expect(await screen.findByText('Pemilik Sintetis')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Detail' }));
    expect(screen.getByText('Sebelum')).toBeVisible();
    expect(screen.getByText(/"permission": "X"/)).toBeVisible();
    expect(screen.getByText(/"permission": "V"/)).toBeVisible();
    expect(screen.queryByText('request-1')).not.toBeInTheDocument();
    expect(screen.queryByText('entity-1')).not.toBeInTheDocument();
    expect(screen.queryByText(/user-1/)).not.toBeInTheDocument();
    expect(screen.getAllByText(/"nama": "Beras"/)).toHaveLength(2);
    expect(screen.getByText(/"anggota": \[\s*"Pemilik"/)).toBeVisible();
    expect(screen.queryByText(/4da65f41|86f203f0|00000000-0000/)).not.toBeInTheDocument();
  });

  it('meneruskan filter audit ke endpoint', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ items: [], total: 0, limit: 10, offset: 0 }), { status: 200 }));
    renderPage();
    await screen.findByText('Audit tidak ditemukan');
    fireEvent.change(screen.getByLabelText('Filter modul'), { target: { value: 'gudang' } });
    await waitFor(() => expect(fetchMock.mock.calls.some(([url]) => String(url).includes('modul=gudang'))).toBe(true));
  });
});
