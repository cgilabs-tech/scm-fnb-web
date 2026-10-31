import { ApiError, apiRequest, makeIdempotencyKey } from '../lib/api';
import type { DomainRecord, OutboxEntry, OutboxStatus } from '../lib/contract';
import { getPhoto, listOutbox, removeOutbox, removePhoto, saveOutbox } from './db';

export const BACKOFF_MS = [5_000, 30_000, 120_000, 600_000];

export function createOutboxEntry(input: Pick<OutboxEntry, 'kind' | 'endpoint' | 'method' | 'payload' | 'ownerId'> & Partial<Pick<OutboxEntry, 'photoIds' | 'dependencyIds' | 'parentId' | 'parentVersion' | 'parentKind'>>): OutboxEntry {
  const photoIds = input.photoIds ?? [];
  return {
    ...input,
    clientId: crypto.randomUUID(),
    idempotencyKey: makeIdempotencyKey(),
    photoIds,
    photoUploads: Object.fromEntries(photoIds.map((id) => [id, { idempotencyKey: makeIdempotencyKey() }])),
    dependencyIds: input.dependencyIds ?? [],
    status: 'TERTUNDA',
    attempts: 0,
    createdAt: new Date().toISOString(),
  };
}

export function rebaseEntry(entry: OutboxEntry, payload: Record<string, unknown>, latest: DomainRecord): OutboxEntry {
  return {
    ...entry,
    clientId: crypto.randomUUID(),
    idempotencyKey: makeIdempotencyKey(),
    photoUploads: Object.fromEntries(entry.photoIds.map((id) => [id, { idempotencyKey: makeIdempotencyKey() }])),
    payload,
    parentVersion: latest.version,
    latestServerState: undefined,
    status: 'TERTUNDA',
    attempts: 0,
    createdAt: new Date().toISOString(),
    nextAttemptAt: undefined,
    error: undefined,
  };
}

export function transition(entry: OutboxEntry, status: OutboxStatus, error?: string, now = Date.now()): OutboxEntry {
  const attempts = status === 'DIKIRIM' ? entry.attempts + 1 : entry.attempts;
  const delay = BACKOFF_MS[Math.min(Math.max(attempts - 1, 0), BACKOFF_MS.length - 1)];
  return {
    ...entry,
    status,
    attempts,
    error,
    nextAttemptAt: status === 'TERTUNDA' && attempts > 0 ? new Date(now + delay).toISOString() : undefined,
  };
}

export function canSend(entry: OutboxEntry, all: OutboxEntry[], now = Date.now()) {
  if (entry.status !== 'TERTUNDA') return false;
  if (entry.nextAttemptAt && Date.parse(entry.nextAttemptAt) > now) return false;
  const dependenciesAccepted = entry.dependencyIds.every((id) => {
    const dependency = all.find((candidate) => candidate.clientId === id);
    return !dependency || dependency.status === 'DITERIMA';
  });
  const earlierSameKindPending = all.some((candidate) => candidate.kind === entry.kind && candidate.createdAt < entry.createdAt && ['TERTUNDA', 'DIKIRIM'].includes(candidate.status));
  return dependenciesAccepted && !earlierSameKindPending;
}

export function retryEntry(entry: OutboxEntry): OutboxEntry {
  if (entry.status !== 'TERTUNDA') return entry;
  return { ...entry, nextAttemptAt: undefined, error: undefined };
}

export function recoverInterrupted(entry: OutboxEntry, now = Date.now()): OutboxEntry {
  return entry.status === 'DIKIRIM' ? transition(entry, 'TERTUNDA', 'Pengiriman sebelumnya terputus; operasi aman untuk dicoba kembali.', now) : entry;
}

async function uploadPhotos(entry: OutboxEntry, onChange?: (entry: OutboxEntry) => void) {
  let current = entry;
  const uploadedIds: string[] = [];
  for (const photoId of current.photoIds) {
    const existing = current.photoUploads?.[photoId];
    if (existing?.serverId) { uploadedIds.push(existing.serverId); continue; }
    const photo = await getPhoto(photoId, current.ownerId);
    if (!photo) throw new Error('Foto antrean tidak ditemukan.');
    const upload = existing ?? { idempotencyKey: makeIdempotencyKey() };
    if (!existing) {
      current = { ...current, photoUploads: { ...current.photoUploads, [photoId]: upload } };
      await saveOutbox(current);
    }
    const form = new FormData();
    form.append('file', photo.blob, `${photo.id}.jpg`);
    const result = await apiRequest<{ id: string }>('/lampiran', { method: 'POST', body: form, idempotencyKey: upload.idempotencyKey });
    current = { ...current, photoUploads: { ...current.photoUploads, [photoId]: { ...upload, serverId: result.id } } };
    await saveOutbox(current);
    onChange?.(current);
    uploadedIds.push(result.id);
  }
  return { entry: current, uploadedIds };
}

export function operationBody(entry: OutboxEntry, uploadedIds: string[]) {
  const attachmentFields = entry.kind === 'penerimaan' && uploadedIds[0] ? { receiptPhotoKey: uploadedIds[0] } :
    entry.kind === 'pengadaan-langsung' && uploadedIds[0] ? { receiptPhotoKey: uploadedIds[0] } : {};
  if (entry.kind === 'penerimaan') return { ...entry.payload, ...attachmentFields };
  return {
    operationalDate: typeof entry.payload.tanggal === 'string' ? entry.payload.tanggal : undefined,
    data: { ...entry.payload, ...attachmentFields, clientId: entry.clientId, lampiranIds: uploadedIds },
  };
}

const activeSyncs = new Map<string, Promise<void>>();

async function entryBytes(entry: OutboxEntry): Promise<number> {
  let bytes = new Blob([JSON.stringify(entry.payload)]).size;
  for (const photoId of entry.photoIds) {
    if (entry.photoUploads?.[photoId]?.serverId) continue;
    const photo = await getPhoto(photoId, entry.ownerId);
    if (photo) bytes += photo.blob.size;
  }
  return bytes;
}

async function runSync(ownerId: string, onChange?: (entry: OutboxEntry) => void) {
  const all = await listOutbox(ownerId);
  for (let index = 0; index < all.length; index += 1) {
    const recovered = recoverInterrupted(all[index]);
    if (recovered !== all[index]) {
      all[index] = recovered;
      await saveOutbox(recovered);
      onChange?.(recovered);
    }
  }
  let bytes = 0;
  let sent = 0;
  for (let index = 0; index < all.length; index += 1) {
    const entry = all[index];
    const payloadBytes = await entryBytes(entry);
    if (sent >= 200 || !canSend(entry, all)) continue;
    if (payloadBytes > 1024 * 1024) {
      const rejected = transition(entry, 'DITOLAK', 'Ukuran operasi melebihi batas antrean 1 MB. Kurangi lampiran lalu buat entri baru.');
      all[index] = rejected;
      await saveOutbox(rejected);
      onChange?.(rejected);
      continue;
    }
    if (bytes + payloadBytes > 1024 * 1024) break;
    let current = transition(entry, 'DIKIRIM');
    await saveOutbox(current);
    onChange?.(current);
    try {
      const uploaded = await uploadPhotos(current, onChange);
      current = uploaded.entry;
      const body = operationBody(current, uploaded.uploadedIds);
      await apiRequest(current.endpoint, {
        method: current.method,
        body,
        idempotencyKey: current.idempotencyKey,
        version: current.parentVersion,
      });
      current = transition(current, 'DITERIMA');
      all[index] = current;
      onChange?.(current);
      await removeOutbox(current.clientId);
      await Promise.all(current.photoIds.map((id) => removePhoto(id, current.ownerId)));
    } catch (error) {
      if (error instanceof ApiError && error.code === 'KONFLIK_VERSI') current = { ...transition(current, 'KONFLIK', error.message), latestServerState: error.body.latest };
      else if (error instanceof ApiError && (error.code === 'ATURAN_BISNIS' || error.code === 'VALIDASI_GAGAL')) current = transition(current, 'DITOLAK', error.message);
      else current = transition(current, 'TERTUNDA', error instanceof Error ? error.message : 'Jaringan tidak tersedia.');
      all[index] = current;
      await saveOutbox(current);
      onChange?.(current);
    }
    sent += 1;
    bytes += payloadBytes;
  }
}

export function syncOutbox(ownerId: string, onChange?: (entry: OutboxEntry) => void) {
  const running = activeSyncs.get(ownerId);
  if (running) return running;
  const locks = (navigator as unknown as { locks?: { request(name: string, callback: () => Promise<void>): Promise<void> } }).locks;
  const task = (locks ? locks.request(`scm-outbox:${ownerId}`, () => runSync(ownerId, onChange)) : runSync(ownerId, onChange))
    .finally(() => activeSyncs.delete(ownerId));
  activeSyncs.set(ownerId, task);
  return task;
}

export async function retryOutboxEntry(ownerId: string, clientId: string, onChange?: (entry: OutboxEntry) => void) {
  const entry = (await listOutbox(ownerId)).find((candidate) => candidate.clientId === clientId);
  if (!entry || entry.status !== 'TERTUNDA') return;
  const retried = retryEntry(entry);
  await saveOutbox(retried);
  onChange?.(retried);
  return syncOutbox(ownerId, onChange);
}

export async function retryAllOutbox(ownerId: string, onChange?: (entry: OutboxEntry) => void) {
  const items = await listOutbox(ownerId);
  await Promise.all(items.filter((entry) => entry.status === 'TERTUNDA').map((entry) => saveOutbox(retryEntry(entry))));
  return syncOutbox(ownerId, onChange);
}
