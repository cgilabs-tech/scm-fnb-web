import { SearchableSelect } from '../../shared/ui/SearchableSelect';
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { useDeferredValue, useState } from 'react';
import { auditApi, errorMessage } from '../../lib/api';
import type { AuditEntry } from '../../lib/contract';
import { queryKeys } from '../../lib/query-client';
import { EmptyState, ErrorState, LoadingState } from '../../shared/AsyncState';
import { Pagination } from '../../shared/Pagination';
import { StatusChip } from '../../shared/StatusChip';
import { formatTimestamp, humanize } from '../../shared/format';

const modules = ['', 'fondasi', 'perencanaan', 'pengadaan', 'gudang', 'produksi', 'distribusi', 'keuangan', 'monitoring'];

export function AuditPage() {
  const [search, setSearch] = useState('');
  const q = useDeferredValue(search);
  const [modul, setModul] = useState('');
  const [aksi, setAksi] = useState('');
  const [dari, setDari] = useState('');
  const [sampai, setSampai] = useState('');
  const [limit, setLimit] = useState(10);
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState<AuditEntry | null>(null);
  const [feedback, setFeedback] = useState('');
  const filters = { q, modul, aksi, dari, sampai, limit, offset };
  const params = createParams(filters);
  const query = useQuery({
    queryKey: queryKeys.audit(filters),
    queryFn: ({ signal }) => auditApi.list(params, signal),
    placeholderData: keepPreviousData,
  });
  const exportMutation = useMutation({
    mutationFn: () => auditApi.exportCsv(createParams({ ...filters, limit: undefined, offset: undefined })),
    onSuccess: (result) => {
      const blob = new Blob([result.content], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a'); link.href = url; link.download = result.fileName; link.click(); URL.revokeObjectURL(url);
      setFeedback(result.truncated ? 'Ekspor dibatasi 5.000 baris. Persempit filter untuk hasil lengkap.' : 'Audit berhasil diekspor.');
    },
    onError: (error) => setFeedback(errorMessage(error)),
  });

  function resetPage() { setOffset(0); }

  return <div className="page-stack">
    <div className="page-heading"><div><span className="eyebrow">Tata kelola</span><h1>Pusat audit</h1><p>Telusuri seluruh aktivitas yang tersimpan permanen, lihat perubahan sebelum dan sesudah, lalu ekspor hasil sesuai filter.</p></div><div className="heading-actions"><button className="button primary" disabled={exportMutation.isPending} onClick={() => exportMutation.mutate()}>{exportMutation.isPending ? 'Mengekspor...' : 'Ekspor CSV'}</button></div></div>
    <section className="panel">
      <div className="audit-filters">
        <label className="field"><span>Pencarian</span><input aria-label="Cari audit" placeholder="Pengguna, aksi, entitas, alasan..." value={search} onChange={(event) => { setSearch(event.target.value); resetPage(); }} /></label>
        <label className="field"><span>Modul</span><SearchableSelect aria-label="Filter modul" value={modul} onChange={(event) => { setModul(event.target.value); resetPage(); }}>{modules.map((item) => <option key={item} value={item}>{item ? humanize(item) : 'Semua modul'}</option>)}</SearchableSelect></label>
        <label className="field"><span>Aksi</span><input aria-label="Filter aksi" placeholder="Contoh: SETUJUI" value={aksi} onChange={(event) => { setAksi(event.target.value); resetPage(); }} /></label>
        <label className="field"><span>Dari tanggal</span><input aria-label="Dari tanggal" type="date" value={dari} onChange={(event) => { setDari(event.target.value); resetPage(); }} /></label>
        <label className="field"><span>Sampai tanggal</span><input aria-label="Sampai tanggal" type="date" value={sampai} onChange={(event) => { setSampai(event.target.value); resetPage(); }} /></label>
      </div>
      {query.isLoading ? <LoadingState label="Memuat jejak audit" /> : query.error ? <ErrorState error={query.error} onRetry={() => void query.refetch()} /> : !query.data?.items.length ? <EmptyState title="Audit tidak ditemukan" detail="Ubah filter atau rentang tanggal untuk melihat aktivitas lain." /> : <>
        <div className="table-wrap"><table className="data-table audit-table"><thead><tr><th>Waktu</th><th>Pengguna</th><th>Aksi</th><th>Modul / entitas</th><th>Alasan</th><th /></tr></thead><tbody>{query.data.items.map((item) => <tr key={item.id}><td data-label="Waktu">{formatTimestamp(item.waktu)}</td><td data-label="Pengguna"><strong>{item.penggunaNama ?? 'Sistem'}</strong><small className="table-secondary">{item.peran ?? 'Otomasi'}</small></td><td data-label="Aksi"><StatusChip value={item.aksi} /></td><td data-label="Modul / entitas"><strong>{humanize(item.modul)}</strong><small className="table-secondary">{humanize(item.entitas)}</small></td><td data-label="Alasan">{item.alasan || <span className="empty-value">Tidak dicantumkan</span>}</td><td className="action-cell" data-label="Detail"><button className="button compact" onClick={() => setSelected(item)}>Detail</button></td></tr>)}</tbody></table></div>
        <Pagination total={query.data.total} limit={limit} offset={offset} onChange={setOffset} onLimit={(next) => { setLimit(next); setOffset(0); }} />
      </>}
    </section>
    {feedback && <div className={`toast ${exportMutation.error ? 'bad' : ''}`} role="status"><span>{feedback}</span><button aria-label="Tutup pesan" onClick={() => setFeedback('')}>×</button></div>}
    {selected && <AuditDetail item={selected} onClose={() => setSelected(null)} />}
  </div>;
}

function createParams(filters: { q?: string; modul?: string; aksi?: string; dari?: string; sampai?: string; limit?: number; offset?: number }) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) if (value !== '' && value !== undefined) params.set(key, String(value));
  return params;
}

function AuditDetail({ item, onClose }: { item: AuditEntry; onClose: () => void }) {
  return <div className="detail-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><aside className="detail-drawer audit-detail" role="dialog" aria-modal="true" aria-labelledby="audit-detail-title"><header><div><span className="eyebrow">Jejak audit</span><h2 id="audit-detail-title">{humanize(item.aksi)} {humanize(item.entitas)}</h2><div className="detail-meta"><span>{formatTimestamp(item.waktu)}</span><StatusChip value={item.modul} /></div></div><button className="icon-button" aria-label="Tutup detail audit" onClick={onClose}>×</button></header><dl className="profile-details"><div><dt>Pengguna</dt><dd>{item.penggunaNama ?? 'Sistem'} {item.peran ? `(${item.peran})` : ''}</dd></div><div><dt>Alasan</dt><dd>{item.alasan ?? 'Tidak dicantumkan'}</dd></div></dl><div className="audit-diff"><section><h3>Sebelum</h3><pre>{pretty(item.sebelum)}</pre></section><section><h3>Sesudah</h3><pre>{pretty(item.sesudah)}</pre></section></div><details className="audit-integrity"><summary>Integritas rantai audit</summary><dl><dt>Hash sebelumnya</dt><dd><code>{item.prevHash ?? 'Awal rantai'}</code></dd><dt>Hash catatan</dt><dd><code>{item.hash}</code></dd></dl></details></aside></div>;
}

const technicalAuditKeys = /^(?:id|ID|.*Id|.*Ids|.*ID|.*IDs|.*_id|.*_ids|requestId|sesiId|penggunaId|actorId|createdBy|updatedBy|referensi|reference)$/;
const uuidValue = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const hiddenAuditValue = Symbol('hidden-audit-value');
function readableAuditValue(value: unknown): unknown {
  if (typeof value === 'string' && uuidValue.test(value)) return hiddenAuditValue;
  if (Array.isArray(value)) return value.map(readableAuditValue).filter((child) => child !== hiddenAuditValue);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value as Record<string, unknown>)
    .filter(([key]) => !technicalAuditKeys.test(key))
    .map(([key, child]) => [key, readableAuditValue(child)])
    .filter(([, child]) => child !== hiddenAuditValue));
}
function pretty(value: unknown) { return value ? JSON.stringify(readableAuditValue(value), null, 2) : 'Tidak ada data'; }
