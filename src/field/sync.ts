import { apiRequest } from '../lib/api';
import type { CachedPurchaseOrder, MasterChanges, Page } from '../lib/contract';
import { useSession } from '../lib/session';
import { applyMasterChanges, masterCursor, replaceOperationalCache } from './db';
import { syncOutbox } from './outbox';

export async function pullMaster() {
  const cursor = await masterCursor();
  const changes = await apiRequest<MasterChanges>(`/sync/perubahan?sejak=${encodeURIComponent(cursor)}&modul=master`);
  await applyMasterChanges(changes);
}

export async function pullOperationalReferences(ownerId: string) {
  const summaries: CachedPurchaseOrder[] = [];
  let offset = 0;
  let total = 0;
  do {
    const page = await apiRequest<Page<CachedPurchaseOrder>>(`/pengadaan/po?limit=50&offset=${offset}&status=DISETUJUI`);
    summaries.push(...page.items);
    total = page.total;
    offset += page.items.length;
    if (page.items.length === 0) break;
  } while (offset < total);
  const records = await Promise.all(summaries.map((po) => apiRequest<CachedPurchaseOrder>(`/pengadaan/po/${po.id}`)));
  if (useSession.getState().user?.id !== ownerId) return;
  await replaceOperationalCache(ownerId, records);
}

export async function synchronize() {
  const user = useSession.getState().user;
  if (!user || !navigator.onLine) return;
  await syncOutbox(user.id);
  await Promise.all([pullMaster(), pullOperationalReferences(user.id)]);
}

export function registerSyncTriggers() {
  const trigger = () => void synchronize();
  window.addEventListener('online', trigger);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') trigger();
  });
  navigator.serviceWorker?.addEventListener('message', (event) => {
    if (event.data?.type === 'SYNC_OUTBOX') trigger();
  });
}
