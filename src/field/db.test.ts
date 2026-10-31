import { beforeEach, describe, expect, it } from 'vitest';
import type { OutboxEntry } from '../lib/contract';
import { applyMasterChanges, dbPromise, fieldStorageErrorMessage, getPhoto, listMaster, listOperationalPurchaseOrders, listOutbox, masterCursor, replaceOperationalCache, saveOutbox, savePhoto } from './db';

function queued(clientId: string, ownerId: string, createdAt: string): OutboxEntry {
  return { clientId, ownerId, createdAt, idempotencyKey: `idem-${clientId}`, kind: 'suhu', endpoint: '/produksi/suhu', method: 'POST', payload: {}, photoIds: [], dependencyIds: [], status: 'TERTUNDA', attempts: 0 };
}

describe('field IndexedDB isolation', () => {
  beforeEach(async () => {
    const db = await dbPromise;
    if (!db) throw new Error('IndexedDB test tidak tersedia');
    const tx = db.transaction(['outbox', 'master', 'meta', 'photos'], 'readwrite');
    await Promise.all([tx.objectStore('outbox').clear(), tx.objectStore('master').clear(), tx.objectStore('meta').clear(), tx.objectStore('photos').clear()]);
    await tx.done;
  });

  it('returns only the active owner queue in FIFO order', async () => {
    await saveOutbox(queued('late', 'u1', '2026-10-15T00:02:00Z'));
    await saveOutbox(queued('other-user', 'u2', '2026-10-15T00:00:00Z'));
    await saveOutbox(queued('early', 'u1', '2026-10-15T00:01:00Z'));
    expect((await listOutbox('u1')).map((entry) => entry.clientId)).toEqual(['early', 'late']);
    expect((await listOutbox('u2')).map((entry) => entry.clientId)).toEqual(['other-user']);
  });

  it('persists master records and advances the server cursor', async () => {
    await applyMasterChanges({ cursor: '42', records: [{ kind: 'bahan', id: 'b1', version: 2, value: { nama: 'Beras' } }] });
    expect(await masterCursor()).toBe('42');
    expect(await listMaster('bahan')).toEqual([expect.objectContaining({ key: 'bahan:b1', version: 2, cursor: '42' })]);
  });

  it('atomically replaces operational PO references per owner without changing the master cursor', async () => {
    await replaceOperationalCache('u1', [{ id: 'po-1', nomor: 'PO-001', version: 2, receiptProgress: [] }]);
    await replaceOperationalCache('u2', [{ id: 'po-other', nomor: 'PO-OTHER', version: 1, receiptProgress: [] }]);
    await replaceOperationalCache('u1', [{ id: 'po-2', nomor: 'PO-002', version: 3, receiptProgress: [] }]);
    expect((await listOperationalPurchaseOrders('u1')).map((record) => record.id)).toEqual(['po-2']);
    expect((await listOperationalPurchaseOrders('u2')).map((record) => record.id)).toEqual(['po-other']);
    expect(await masterCursor()).toBe('0');
  });

  it('isolates photos by queue owner and rejects photos above 1 MB', async () => {
    const id = await savePhoto(new Blob(['photo']), 'u1');
    expect(await getPhoto(id, 'u1')).toBeDefined();
    expect(await getPhoto(id, 'u2')).toBeUndefined();
    await expect(savePhoto(new Blob([new Uint8Array(1024 * 1024 + 1)]), 'u1')).rejects.toThrow('Foto melebihi 1 MB');
  });
});

describe('field storage errors', () => {
  it('shows an actionable message when Android reports an empty quota error', () => {
    expect(fieldStorageErrorMessage(new DOMException('', 'QuotaExceededError')))
      .toBe('Penyimpanan perangkat penuh. Kosongkan ruang, lalu coba simpan kembali.');
  });

  it('preserves a useful storage error message', () => {
    expect(fieldStorageErrorMessage(new Error('IndexedDB tidak tersedia.'))).toBe('IndexedDB tidak tersedia.');
  });
});
