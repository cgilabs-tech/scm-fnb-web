import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useSession } from '../lib/session';
import { FieldTaskPage } from './FieldTaskPage';

const ingredientId = '4da65f41-2222-4444-8888-a16082351111';
const purchaseOrderId = '86f203f0-1111-4444-8888-3bc5cc59a234';

const { listMaster, listOperationalPurchaseOrders } = vi.hoisted(() => ({
  listMaster: vi.fn(),
  listOperationalPurchaseOrders: vi.fn(),
}));

vi.mock('./db', () => ({
  fieldStorageErrorMessage: vi.fn(() => 'Data belum dapat disimpan.'),
  listMaster,
  listOperationalPurchaseOrders,
  removePhoto: vi.fn(),
  saveOutbox: vi.fn(),
  savePhoto: vi.fn(),
}));
vi.mock('./outbox', () => ({ createOutboxEntry: vi.fn(), syncOutbox: vi.fn() }));
vi.mock('./photos', () => ({ compressPhoto: vi.fn() }));

function renderTask(kind: string) {
  return render(
    <MemoryRouter initialEntries={[`/field/${kind}`]}>
      <Routes><Route path="/field/:kind" element={<FieldTaskPage />} /></Routes>
    </MemoryRouter>,
  );
}

describe('FieldTaskPage reference labels', () => {
  beforeEach(() => {
    listMaster.mockReset();
    listOperationalPurchaseOrders.mockReset();
    listMaster.mockResolvedValue([]);
    listOperationalPurchaseOrders.mockResolvedValue([]);
  });

  afterEach(() => useSession.getState().clear());

  it('menampilkan pilihan bahan pengadaan langsung dengan nama, bukan ID atau kode internal', async () => {
    useSession.getState().setSession('token', { id: 'al-1', name: 'Asisten Lapangan', username: 'al', role: 'AL', permissions: { langsung: ['I'] } });
    listMaster.mockResolvedValue([{ value: { id: ingredientId, nama: 'Beras medium', kodeInternal: 'BHN-001' } }]);

    const { container } = renderTask('langsung');

    await waitFor(() => expect(screen.getByLabelText('Bahan *')).toHaveTextContent('Beras medium'));
    expect(screen.getByLabelText('Bahan *')).toBeInstanceOf(HTMLSelectElement);
    expect(container).not.toHaveTextContent(ingredientId);
    expect(container).not.toHaveTextContent('BHN-001');
  });

  it('menampilkan nomor PO dan nama bahan penerimaan tanpa fallback ID internal', async () => {
    useSession.getState().setSession('token', { id: 'gd-1', name: 'Staf Gudang', username: 'gd', role: 'GD', permissions: { penerimaan: ['I'] } });
    listOperationalPurchaseOrders.mockResolvedValue([{ id: purchaseOrderId, nomor: 'PO-2026-001', version: 1, pemasokNama: 'Pemasok Sintetis', receiptProgress: [{ bahanId: ingredientId, bahanNama: 'Beras medium' }] }]);

    const { container } = renderTask('penerimaan');

    await waitFor(() => expect(screen.getByLabelText('Nomor PO / sumber *')).toHaveTextContent('PO-2026-001 · Pemasok Sintetis'));
    await userEvent.selectOptions(screen.getByLabelText('Nomor PO / sumber *'), purchaseOrderId);
    expect(screen.getByLabelText('Bahan *')).toHaveTextContent('Beras medium');
    await waitFor(() => expect(container).not.toHaveTextContent(purchaseOrderId));
    expect(container).not.toHaveTextContent(ingredientId);
  });
});
