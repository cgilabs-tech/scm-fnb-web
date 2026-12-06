import { useEffect, useState } from 'react';
import type { OutboxEntry } from '../lib/contract';
import { useSession } from '../lib/session';
import { StatusChip } from '../shared/StatusChip';
import { enumLabel, formatTimestamp } from '../shared/format';
import { listOutbox, removeOutbox, removePhoto, replaceOutbox } from './db';
import { rebaseEntry, retryAllOutbox, retryOutboxEntry } from './outbox';
import { Link } from 'react-router-dom';

export function OutboxPage() {
  const user = useSession((state) => state.user)!;
  const [items, setItems] = useState<OutboxEntry[]>([]);
  const [syncing, setSyncing] = useState(false);
  const load = async () => setItems(await listOutbox(user.id));
  useEffect(() => { void load(); }, [user.id]);
  async function sync() { setSyncing(true); try { await retryAllOutbox(user.id, load); await load(); } finally { setSyncing(false); } }
  async function retry(item: OutboxEntry) { setSyncing(true); try { await retryOutboxEntry(user.id, item.clientId, load); await load(); } finally { setSyncing(false); } }
  async function discard(item: OutboxEntry) {
    if (!window.confirm('Batalkan data ini? Data lokal akan dihapus secara eksplisit.')) return;
    await removeOutbox(item.clientId); await Promise.all(item.photoIds.map((id) => removePhoto(id, user.id))); load();
  }
  async function rebase(item: OutboxEntry) {
    if (!item.latestServerState) return;
    const latest = item.latestServerState;
    const remaining = Array.isArray(latest.receiptProgress) ? latest.receiptProgress as Array<Record<string, unknown>> : [];
    const payload = { ...item.payload };
    if (Array.isArray(payload.items) && remaining.length) payload.items = (payload.items as Array<Record<string, unknown>>).map((entry) => { const current = remaining.find((candidate) => candidate.bahanId === entry.bahanId); return current ? { ...entry, quantity: current.receivableQuantity ?? current.remainingQuantity ?? entry.quantity } : entry; });
    const next = rebaseEntry(item, payload, latest);
    await replaceOutbox(item.clientId, next); await load();
  }
  return <div className="field-page"><div className="field-form-heading"><span className="eyebrow">Penyimpanan perangkat</span><h1>Antrean pengiriman</h1><p>Data tetap tersimpan di perangkat sampai diterima sistem atau penolakannya Anda tindak lanjuti.</p></div><button className="button primary large" disabled={syncing || !navigator.onLine} onClick={() => void sync()}>{syncing ? 'Mengirim...' : navigator.onLine ? 'Coba kirim semua' : 'Menunggu jaringan'}</button><div className="outbox-list">{items.length === 0 ? <div className="field-empty"><span>✓</span><strong>Semua data terkirim</strong><p>Tidak ada data yang menunggu di perangkat ini.</p></div> : items.map((item) => <article key={item.clientId}><div><strong>{enumLabel(item.kind)}</strong><small>{formatTimestamp(item.createdAt)}</small></div><StatusChip value={item.status} /><p>{item.error ?? `Jumlah percobaan kirim: ${item.attempts}`}</p>{item.nextAttemptAt && <small>Otomatis dicoba lagi {formatTimestamp(item.nextAttemptAt)}</small>}{item.parentVersion && <small>Versi data sumber saat dicatat: {item.parentVersion}</small>}{item.latestServerState && <small>Versi terbaru di sistem: {item.latestServerState.version} · {enumLabel(item.latestServerState.status ?? item.latestServerState.recordStatus)}</small>}{item.dependencyIds.length > 0 && <small>Menunggu {item.dependencyIds.length} data terkait</small>}{item.status === 'TERTUNDA' && <div className="outbox-actions"><button className="button primary compact" disabled={syncing || !navigator.onLine} onClick={() => void retry(item)}>Coba sekarang</button></div>}{(item.status === 'DITOLAK' || item.status === 'KONFLIK') && <div className="outbox-actions">{item.status === 'KONFLIK' && item.latestServerState && <button className="button primary compact" onClick={() => void rebase(item)}>Sesuaikan dengan data terbaru</button>}<Link className="button compact" to="/">Periksa data terbaru</Link><button className="button danger compact" onClick={() => void discard(item)}>Batalkan data</button></div>}</article>)}</div></div>;
}
