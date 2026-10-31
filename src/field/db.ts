import { openDB, type DBSchema } from 'idb';
import type { CachedPurchaseOrder, MasterChanges, OutboxEntry } from '../lib/contract';

interface ScmDb extends DBSchema {
  outbox: {
    key: string;
    value: OutboxEntry;
    indexes: { 'by-created': string; 'by-owner': string; 'by-status': string };
  };
  master: {
    key: string;
    value: { key: string; kind: string; version: number; value: unknown; cursor: string };
    indexes: { 'by-kind': string };
  };
  meta: { key: string; value: { key: string; value: string } };
  photos: { key: string; value: { id: string; blob: Blob; createdAt: string; ownerId: string } };
}

const DB_NAME = 'scm-field-v1';
export const MAX_STORED_PHOTO_BYTES = 1024 * 1024;

export function fieldStorageErrorMessage(error: unknown) {
  if (error && typeof error === 'object' && 'name' in error && error.name === 'QuotaExceededError') {
    return 'Penyimpanan perangkat penuh. Kosongkan ruang, lalu coba simpan kembali.';
  }
  if (error instanceof Error && error.message.trim()) return error.message;
  return 'Data belum dapat disimpan.';
}

export const dbPromise = typeof indexedDB === 'undefined' ? null : openDB<ScmDb>(DB_NAME, 1, {
  upgrade(db) {
    if (!db.objectStoreNames.contains('outbox')) {
      const outbox = db.createObjectStore('outbox', { keyPath: 'clientId' });
      outbox.createIndex('by-created', 'createdAt');
      outbox.createIndex('by-owner', 'ownerId');
      outbox.createIndex('by-status', 'status');
    }
    if (!db.objectStoreNames.contains('master')) {
      const master = db.createObjectStore('master', { keyPath: 'key' });
      master.createIndex('by-kind', 'kind');
    }
    if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta', { keyPath: 'key' });
    if (!db.objectStoreNames.contains('photos')) db.createObjectStore('photos', { keyPath: 'id' });
  },
});

export async function saveOutbox(entry: OutboxEntry) {
  const db = await dbPromise;
  if (!db) throw new Error('IndexedDB tidak tersedia.');
  await db.put('outbox', entry);
}

export async function listOutbox(ownerId?: string) {
  const db = await dbPromise;
  if (!db) return [];
  const items = ownerId ? await db.getAllFromIndex('outbox', 'by-owner', ownerId) : await db.getAll('outbox');
  return items.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export async function removeOutbox(clientId: string) {
  const db = await dbPromise;
  await db?.delete('outbox', clientId);
}

export async function replaceOutbox(clientId: string, entry: OutboxEntry) {
  const db = await dbPromise;
  if (!db) throw new Error('IndexedDB tidak tersedia.');
  const tx = db.transaction('outbox', 'readwrite');
  await tx.store.delete(clientId);
  await tx.store.put(entry);
  await tx.done;
}

export async function savePhoto(blob: Blob, ownerId?: string) {
  const db = await dbPromise;
  if (!db) throw new Error('IndexedDB tidak tersedia.');
  if (!ownerId) throw new Error('Pemilik foto tidak tersedia. Silakan masuk ulang.');
  if (blob.size > MAX_STORED_PHOTO_BYTES) throw new Error('Foto melebihi 1 MB. Kompres atau ambil ulang foto.');
  const id = crypto.randomUUID();
  await db.put('photos', { id, blob, createdAt: new Date().toISOString(), ownerId } as ScmDb['photos']['value']);
  return id;
}

export async function getPhoto(id: string, ownerId?: string) {
  if (!ownerId) return undefined;
  const photo = await (await dbPromise)?.get('photos', id) as (ScmDb['photos']['value'] & { ownerId?: string }) | undefined;
  return photo?.ownerId === ownerId ? photo : undefined;
}

export async function removePhoto(id: string, ownerId?: string) {
  const db = await dbPromise;
  const photo = await db?.get('photos', id) as (ScmDb['photos']['value'] & { ownerId?: string }) | undefined;
  if (photo && ownerId && photo.ownerId !== ownerId) return;
  await db?.delete('photos', id);
}

export async function applyMasterChanges(changes: MasterChanges) {
  const db = await dbPromise;
  if (!db) return;
  const tx = db.transaction(['master', 'meta'], 'readwrite');
  for (const record of changes.records) {
    await tx.objectStore('master').put({ key: `${record.kind}:${record.id}`, ...record, cursor: changes.cursor });
  }
  await tx.objectStore('meta').put({ key: 'master-cursor', value: changes.cursor });
  await tx.done;
}

export async function masterCursor() {
  return (await dbPromise)?.get('meta', 'master-cursor').then((item) => item?.value ?? '0') ?? '0';
}

export async function listMaster(kind: string) {
  return (await dbPromise)?.getAllFromIndex('master', 'by-kind', kind) ?? [];
}

function operationalPoKind(ownerId: string) {
  return `operational-po:${ownerId}`;
}

export async function listOperationalPurchaseOrders(ownerId: string): Promise<CachedPurchaseOrder[]> {
  const records = await listMaster(operationalPoKind(ownerId));
  return records.map((record) => record.value).filter((value): value is CachedPurchaseOrder =>
    Boolean(value && typeof value === 'object' && 'id' in value && 'version' in value && 'receiptProgress' in value));
}

export async function replaceOperationalCache(ownerId: string, records: CachedPurchaseOrder[]) {
  const db = await dbPromise;
  if (!db) return;
  const kind = operationalPoKind(ownerId);
  const tx = db.transaction('master', 'readwrite');
  const existing = await tx.store.index('by-kind').getAllKeys(kind);
  await Promise.all(existing.map((key) => tx.store.delete(key)));
  const cursor = new Date().toISOString();
  await Promise.all(records.map((value) => tx.store.put({ key: `${kind}:${value.id}`, kind, version: value.version, value, cursor })));
  await tx.done;
}
