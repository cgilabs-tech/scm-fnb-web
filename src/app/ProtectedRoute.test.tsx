import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { useSession } from '../lib/session';
import { ProtectedRoute } from './ProtectedRoute';

const foundationPermissions = ['financeFundComponent', 'financeCashSource', 'financePeriod', 'financeOpeningBalance', 'financeEvidenceType'] as const;

function renderRoute() {
  render(<MemoryRouter initialEntries={['/keuangan/fondasi']}><Routes>
    <Route path="/keuangan/fondasi" element={<ProtectedRoute anyPermission={[...foundationPermissions]}><div>Fondasi diizinkan</div></ProtectedRoute>} />
    <Route path="/tidak-diizinkan" element={<div>Akses ditolak</div>} />
  </Routes></MemoryRouter>);
}

describe('ProtectedRoute anyPermission', () => {
  afterEach(() => useSession.getState().clear());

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

  it('menolak route bila tidak ada resource A1 yang dapat dilihat', () => {
    useSession.getState().setSession('token', { id: 'pk', name: 'PK', username: 'pk', role: 'PK', permissions: { sumberKasFinance: ['I'], dashboard: ['V'] } });
    renderRoute();
    expect(screen.getByText('Akses ditolak')).toBeVisible();
  });
});
