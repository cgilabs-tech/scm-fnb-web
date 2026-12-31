import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { useSession } from '../lib/session';
import { ProtectedRoute } from './ProtectedRoute';
import { financeFoundationPermissions } from '../lib/permissions';

function renderRoute() {
  render(<MemoryRouter initialEntries={['/keuangan/fondasi']}><Routes>
    <Route path="/keuangan/fondasi" element={<ProtectedRoute anyPermission={financeFoundationPermissions}><div>Fondasi diizinkan</div></ProtectedRoute>} />
    <Route path="/tidak-diizinkan" element={<div>Akses ditolak</div>} />
  </Routes></MemoryRouter>);
}

describe('ProtectedRoute anyPermission', () => {
  afterEach(() => { vi.restoreAllMocks(); useSession.getState().clear(); });

  it('tetap membuka halaman aktif setelah refresh browser ketika cookie sesi masih valid', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({
      accessToken: 'access-restored',
      user: { id: 'ks', name: 'KS', username: 'ks', role: 'KS', permissions: { sumberKasFinance: ['V'] } },
    }), { status: 201, headers: { 'Content-Type': 'application/json' } }));

    render(<MemoryRouter initialEntries={['/keuangan/fondasi']}><Routes>
      <Route path="/login" element={<div>Halaman login</div>} />
      <Route path="/keuangan/fondasi" element={<ProtectedRoute anyPermission={financeFoundationPermissions}><div>Fondasi dipulihkan</div></ProtectedRoute>} />
    </Routes></MemoryRouter>);

    expect(screen.getByText(/Memulihkan sesi/)).toBeVisible();
    expect(await screen.findByText('Fondasi dipulihkan')).toBeVisible();
    expect(screen.queryByText('Halaman login')).not.toBeInTheDocument();
  });

  it('membuka pusat fondasi bila satu resource A1/A2 memiliki capability V', () => {
    useSession.getState().setSession('token', { id: 'pk', name: 'PK', username: 'pk', role: 'PK', permissions: { sumberKasFinance: ['V'] } });
    renderRoute();
    expect(screen.getByText('Fondasi diizinkan')).toBeVisible();
  });

  it('membuka pusat fondasi hanya dengan view master jenis bukti A2', () => {
    useSession.getState().setSession('token', { id: 'ks', name: 'KS', username: 'ks', role: 'KS', permissions: { jenisBuktiFinance: ['V'] } });
    renderRoute();
    expect(screen.getByText('Fondasi diizinkan')).toBeVisible();
  });

  it('membuka pusat fondasi jika hanya memiliki izin Lihat tarik tunai', () => {
    useSession.getState().setSession('token', { id: 'ks', name: 'KS', username: 'ks', role: 'KS', permissions: { transferFinance: ['V'] } });
    renderRoute();
    expect(screen.getByText('Fondasi diizinkan')).toBeVisible();
  });

  it('membuka pengaturan dengan izin Lihat pembulatan saja', () => {
    useSession.getState().setSession('token', { id: 'pk', name: 'PK', username: 'pk', role: 'PK', permissions: { aturanPembulatan: ['V'] } });
    renderRoute();
    expect(screen.getByText('Fondasi diizinkan')).toBeVisible();
  });

  it('menolak route bila tidak ada resource fondasi yang dapat dilihat', () => {
    useSession.getState().setSession('token', { id: 'pk', name: 'PK', username: 'pk', role: 'PK', permissions: { sumberKasFinance: ['I'], dashboard: ['V'] } });
    renderRoute();
    expect(screen.getByText('Akses ditolak')).toBeVisible();
  });
});
