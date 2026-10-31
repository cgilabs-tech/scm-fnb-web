import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { OutboxEntry } from '../lib/contract';
import { BACKOFF_MS, canSend, createOutboxEntry, operationBody, rebaseEntry, recoverInterrupted, retryEntry, transition } from './outbox';

describe('outbox transitions', () => {
  beforeEach(() => vi.stubGlobal('crypto', { randomUUID: vi.fn().mockReturnValueOnce('client-1').mockReturnValueOnce('idem-1') }));

  it('creates stable identifiers and starts pending', () => {
    const entry = createOutboxEntry({ kind: 'suhu', endpoint: '/produksi/suhu', method: 'POST', payload: { nilai: '54.0' }, ownerId: 'u1' });
    expect(entry.clientId).toBe('client-1');
    expect(entry.idempotencyKey).toBe('idem-1');
    expect(entry.status).toBe('TERTUNDA');
    expect(entry.attempts).toBe(0);
  });

  it('keeps outbox identifiers outside the direct receipt DTO body', () => {
    const receipt = { ...entry(), kind: 'penerimaan', payload: { sumberId: 'po-1', tanggal: '2026-07-20', items: [] } };
    expect(operationBody(receipt, ['attachment-1'])).toEqual({ sumberId: 'po-1', tanggal: '2026-07-20', items: [], receiptPhotoKey: 'attachment-1' });
    expect(operationBody({ ...entry(), payload: { tanggal: '2026-07-20' } }, [])).toEqual({ operationalDate: '2026-07-20', data: { tanggal: '2026-07-20', clientId: 'c1', lampiranIds: [] } });
  });

  it('increments attempts on send and schedules documented backoff', () => {
    const base = entry();
    const sending = transition(base, 'DIKIRIM');
    expect(sending.attempts).toBe(1);
    const retried = transition(sending, 'TERTUNDA', 'offline', 1_000);
    expect(Date.parse(retried.nextAttemptAt!)).toBe(1_000 + BACKOFF_MS[0]);
  });

  it('retains rejected and conflict states as actionable', () => {
    expect(transition(entry(), 'DITOLAK', 'DITOLAK: invalid').status).toBe('DITOLAK');
    expect(transition(entry(), 'KONFLIK', 'versi berbeda').status).toBe('KONFLIK');
  });

  it('allows a manual retry without changing logical operation identifiers', () => {
    const delayed = { ...entry(), attempts: 2, error: 'offline', nextAttemptAt: '2026-10-15T01:00:00Z' };
    expect(retryEntry(delayed)).toMatchObject({ clientId: 'c1', idempotencyKey: 'i1', attempts: 2, error: undefined, nextAttemptAt: undefined });
  });

  it('recovers an interrupted send using the same idempotency key', () => {
    const interrupted = { ...entry(), status: 'DIKIRIM' as const, attempts: 1 };
    expect(recoverInterrupted(interrupted, 1_000)).toMatchObject({ status: 'TERTUNDA', idempotencyKey: 'i1', attempts: 1 });
  });

  it('blocks dependencies and preserves FIFO eligibility rules', () => {
    const dependency = { ...entry(), clientId: 'po-1', status: 'DITOLAK' as const };
    const receipt = { ...entry(), clientId: 'receipt-1', dependencyIds: ['po-1'] };
    expect(canSend(receipt, [dependency, receipt])).toBe(false);
    expect(canSend({ ...receipt, dependencyIds: [] }, [receipt])).toBe(true);
  });

  it('does not let a rejected earlier entry block the rest of the kind queue', () => {
    const rejected = { ...entry(), clientId: 'bad', status: 'DITOLAK' as const, createdAt: '2026-10-15T00:00:00Z' };
    const next = { ...entry(), clientId: 'next', createdAt: '2026-10-15T00:01:00Z' };
    expect(canSend(next, [rejected, next])).toBe(true);
  });

  it('creates a stable UUID slot for each queued photo upload', () => {
    vi.stubGlobal('crypto', { randomUUID: vi.fn()
      .mockReturnValueOnce('client-photo').mockReturnValueOnce('operation-key').mockReturnValueOnce('photo-key') });
    const created = createOutboxEntry({ kind: 'penerimaan', endpoint: '/gudang/penerimaan', method: 'POST', payload: {}, ownerId: 'u1', photoIds: ['photo-1'] });
    expect(created.photoUploads?.['photo-1']).toEqual({ idempotencyKey: 'photo-key' });
  });

  it('holds a later entry of the same kind until the first is accepted', () => {
    const first = { ...entry(), clientId: 'first', createdAt: '2026-10-15T00:00:00Z' };
    const second = { ...entry(), clientId: 'second', createdAt: '2026-10-15T00:01:00Z' };
    expect(canSend(second, [first, second])).toBe(false);
    expect(canSend(second, [{ ...first, status: 'DITERIMA' }, second])).toBe(true);
  });

  it('rebases a conflict as a new logical operation with new identifiers', () => {
    vi.stubGlobal('crypto', { randomUUID: vi.fn().mockReturnValueOnce('client-new').mockReturnValueOnce('idem-new') });
    const conflicted = { ...entry(), status: 'KONFLIK' as const, idempotencyKey: 'idem-old', parentVersion: 2 };
    const rebased = rebaseEntry(conflicted, { jumlah: '3' }, { id: 'po-1', version: 3, status: 'SEBAGIAN' });
    expect(rebased).toMatchObject({ clientId: 'client-new', idempotencyKey: 'idem-new', parentVersion: 3, status: 'TERTUNDA', attempts: 0, payload: { jumlah: '3' } });
  });
});

function entry(): OutboxEntry {
  return { clientId: 'c1', idempotencyKey: 'i1', kind: 'suhu', endpoint: '/produksi/suhu', method: 'POST', payload: {}, photoIds: [], dependencyIds: [], ownerId: 'u1', status: 'TERTUNDA', attempts: 0, createdAt: '2026-10-15T00:00:00Z' };
}
