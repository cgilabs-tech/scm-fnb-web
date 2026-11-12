import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import type { DomainRecord } from '../../lib/contract';
import { errorMessage, resourceApi } from '../../lib/api';
import { screens, type ScreenConfig } from './registry';
import { StatusChip } from '../../shared/StatusChip';
import { formatDate, formatMoney, formatTimestamp, humanize } from '../../shared/format';
import { displayKey, displayValue, isDomainRecord, isTechnicalIdField, visibleEntries } from './reference-display';

function label(key: string) {
  const known: Record<string, string> = {
    po: 'Purchase order', receipt: 'Penerimaan sumber', items: 'Item', replacements: 'Penerimaan pengganti', payments: 'Riwayat pembayaran',
    replacementQc: 'QC pengganti', creditNotes: 'Nota kredit', adjustments: 'Penyesuaian komersial', audit: 'Jejak audit',
    sourceCreditNote: 'Nota kredit sumber', nominalRupiah: 'Nominal', totalRupiahSebelum: 'Nilai PO sebelum',
    totalRupiahSesudah: 'Nilai PO setelah', totalKreditRupiah: 'Total nota kredit', totalDibayarRupiah: 'Total dibayar', kewajibanBersihRupiah: 'Kewajiban bersih',
    sisaKewajibanRupiah: 'Sisa kewajiban', agingHari: 'Aging (hari)', nomorReferensi: 'Nomor referensi',
    dibuatOlehNama: 'Dibuat oleh', disetujuiOlehNama: 'Disetujui oleh', diajukanOlehNama: 'Diajukan oleh',
    approvedByNama: 'Penyetuju', rejectedByNama: 'Penolak', closedByNama: 'Ditutup oleh', verifiedByNama: 'Diverifikasi oleh',
    diubahOlehNama: 'Diubah oleh', bahanNama: 'Bahan', hidangan: 'Resep dalam menu', resepVersi: 'Versi resep',
    pemasokNama: 'Pemasok', penanggungJawabNama: 'Penanggung jawab', resepNama: 'Resep', penggunaNama: 'Pengguna',
    approvedBy: 'Penyetuju', rejectedBy: 'Penolak', closedBy: 'Ditutup oleh', verifiedBy: 'Diverifikasi oleh',
    dibuatOleh: 'Dibuat oleh', disetujuiOleh: 'Disetujui oleh',
    user_name: 'Pengguna', ingredient_name: 'Bahan', supplier_name: 'Pemasok',
    arah: 'Arah perubahan stok', saldoSebelum: 'Saldo sebelum', saldoSesudah: 'Saldo sesudah',
    referensiJenis: 'Jenis sumber', referensiKeterangan: 'Keterangan sumber', sumberTransaksi: 'Sumber transaksi',
    nomorPo: 'Nomor PO', poNomor: 'Nomor PO', batchCode: 'Kode batch', kodeBatch: 'Kode batch',
    logSuhuReferensi: 'Log suhu sumber', receiptReferensi: 'Penerimaan sumber', invoiceReferensi: 'Invoice sumber',
    claimReferensi: 'Klaim sumber', qcReferensi: 'QC sumber', kebutuhanReferensi: 'Kebutuhan bahan sumber',
  };
  if (known[key]) return known[key];
  if (isTechnicalIdField(key)) return 'Referensi';
  return key.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/^./, (value) => value.toUpperCase());
}

function Primitive({ field, value }: { field?: string; value: unknown }) {
  if (field && /Rupiah$/.test(field)) return <span>{formatMoney(value)}</span>;
  if (field && /^(tanggal|tenggat)$/.test(field)) return <span>{formatDate(value)}</span>;
  if (field && /(Pada|waktu)$/.test(field)) return <span>{formatTimestamp(value)}</span>;
  if (field && /status/i.test(field)) return <StatusChip value={String(value)} />;
  if (field && /(?:Keterangan|alasan|deskripsi|catatan)$/i.test(field)) return <span>{String(value)}</span>;
  if (field && /(id|nomor|kode|batch)/i.test(field)) return <span>{String(value)}</span>;
  if (field && /(?:Nama|nama|_name)$/.test(field)) return <span>{String(value)}</span>;
  return <span>{humanize(value)}</span>;
}

function RecipeList({ value, onOpenRecipe }: { value: unknown; onOpenRecipe?: (recipe: DomainRecord) => void }) {
  if (!Array.isArray(value) || !value.length) return <span className="empty-value">Belum ada resep</span>;
  return <ul className="menu-recipe-list">{value.map((recipe, index) => {
    const item = recipe && typeof recipe === 'object' ? recipe as Record<string, unknown> : {};
    const name = item.resepNama || item.nama || 'Nama resep belum tersedia';
    const recipeId = item.resepId || item.id;
    const content = <><span>{String(name)}</span>{item.resepVersi != null && <small>Versi {String(item.resepVersi)}</small>}</>;
    return <li key={String(recipeId ?? `${String(name)}-${String(item.resepVersi ?? index)}`)}>{recipeId && onOpenRecipe
      ? <button type="button" className="menu-recipe-link" onClick={() => onOpenRecipe({ id: String(recipeId), nama: String(name), version: Number(item.resepVersi ?? 1) })}>{content}<span className="menu-recipe-arrow" aria-hidden="true">›</span></button>
      : <div className="menu-recipe-link static">{content}</div>}
    </li>;
  })}</ul>;
}

function Value({ value, field, onOpenRecipe }: { value: unknown; field?: string; onOpenRecipe?: (recipe: DomainRecord) => void }) {
  if (value == null || value === '') return <span className="empty-value">Belum ada data</span>;
  if (field === 'hidangan') return <RecipeList value={value} onOpenRecipe={onOpenRecipe} />;
  if (Array.isArray(value)) {
    if (!value.length) return <span className="empty-value">Belum ada data</span>;
    return <div className="detail-array">{value.map((item, index) => <div className="detail-array-item" key={String(isDomainRecord(item) ? item.id : index)}>{typeof item === 'object' && item ? visibleEntries(item as Record<string, unknown>).map(([key, child]) => <div key={key}><small>{label(key)}</small><Value field={key} value={child} /></div>) : <Value value={item} />}</div>)}</div>;
  }
  if (typeof value === 'object') return <div className="detail-array-item">{visibleEntries(value as Record<string, unknown>).map(([key, child]) => <div key={key}><small>{label(key)}</small><Value field={key} value={child} /></div>)}</div>;
  return <Primitive field={field} value={value} />;
}

function Fields({ item, fields, onOpenRecipe }: { item: DomainRecord; fields: string[]; onOpenRecipe?: (recipe: DomainRecord) => void }) {
  return <div className="detail-grid">{fields.map((field) => {
    const replacement = displayKey(field);
    const value = displayValue(item, field);
    if (value === undefined && (isTechnicalIdField(field) || ['referensi', 'reference', 'referensiId'].includes(field))) return null;
    const shownField = replacement && value !== item[field] ? replacement : field;
    return <section key={field}><small>{label(shownField)}</small><Value field={shownField} value={value} onOpenRecipe={onOpenRecipe} /></section>;
  })}</div>;
}

export function RecordDetail({ screen, record, onClose }: { screen: ScreenConfig; record: DomainRecord; onClose: () => void }) {
  const detail = useQuery({ queryKey: ['detail', screen.key, record.id], queryFn: ({ signal }) => resourceApi.detail(screen.endpoint, record.id, signal), enabled: screen.fetchDetail === true, placeholderData: record });
  const supportsHistory = ['bahan', 'gizi', 'penerima', 'het', 'sp-kelompok', 'menu', 'jadwal-menu', 'resep', 'po'].includes(screen.key);
  const history = useQuery({ queryKey: ['history', screen.key, record.id], queryFn: ({ signal }) => resourceApi.history(screen.endpoint, record.id, signal), enabled: supportsHistory });
  const poProgress = useQuery({ queryKey: ['po-progress', record.id], queryFn: ({ signal }) => resourceApi.poReceiptProgress(record.id, signal), enabled: screen.key === 'po' });
  const supportsTimeline = ['po', 'penerimaan'].includes(screen.key);
  const timeline = useQuery({ queryKey: ['timeline', screen.key, record.id], queryFn: ({ signal }) => resourceApi.timeline(screen.endpoint, record.id, signal), enabled: supportsTimeline });
  const [tab, setTab] = useState('ringkasan');
  const [relatedRecipe, setRelatedRecipe] = useState<DomainRecord | null>(null);
  const item = detail.data ?? record;
  const configuredTabs = screen.detail?.tabs;
  const configuredFields = screen.detail?.fields;
  const tabs = configuredTabs ?? (supportsTimeline ? [{ key: 'ringkasan', label: 'Ringkasan', fields: [] }, ...Object.keys(timeline.data ?? {}).map((key) => ({ key, label: label(key), fields: [] }))] : []);
  const activeTab = configuredTabs?.find((candidate) => candidate.key === tab);
  const titleKey = screen.detail?.titleKey;
  const title = titleKey ? item[titleKey] : item.nama ?? item.nomor ?? item.judul;
  const recipeScreen = screens.find((candidate) => candidate.key === 'resep');

  return <div className="detail-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <aside className="detail-drawer" role="dialog" aria-modal="true" aria-labelledby="detail-title">
      <header><div><span className="eyebrow">{screen.group}</span><h2 id="detail-title">{String(title ?? screen.title)}</h2><div className="detail-meta"><StatusChip value={String(item.status ?? item.recordStatus ?? 'TERCATAT')} />{item.version != null && <span>Versi {item.version}</span>}</div></div><button className="icon-button" aria-label="Tutup detail" onClick={onClose}>×</button></header>
      {tabs.length > 0 && <nav className="detail-tabs" role="tablist" aria-label={`Detail ${screen.title}`}>{tabs.map((candidate) => <button role="tab" aria-selected={tab === candidate.key} className={tab === candidate.key ? 'active' : ''} key={candidate.key} onClick={() => setTab(candidate.key)}>{candidate.label}</button>)}</nav>}
      {detail.isFetching && <p className="refreshing"><span className="spinner small" /> Memperbarui detail</p>}
      {detail.error ? <div className="inline-alert">{errorMessage(detail.error)}</div> : configuredTabs ? <section className="detail-tab-content" role="tabpanel"><Fields item={item} fields={activeTab?.fields ?? configuredTabs[0].fields} /></section> : configuredFields ? <Fields item={item} fields={configuredFields} onOpenRecipe={setRelatedRecipe} /> : tab === 'ringkasan' ? <div className="detail-grid">{visibleEntries(item).filter(([key]) => key !== 'status' && key !== 'version').map(([key, value]) => <section key={key}><small>{label(key)}</small><Value field={key} value={value} /></section>)}</div> : <section className="detail-tab-content" role="tabpanel"><h3>{label(tab)}</h3>{timeline.isLoading ? <p>Memuat timeline...</p> : timeline.error ? <p className="field-error">{errorMessage(timeline.error)}</p> : <Value value={timeline.data?.[tab] ?? []} />}</section>}
      {screen.key === 'po' && tab === 'ringkasan' && <section className="po-progress"><h3>Progres penerimaan per item</h3>{poProgress.isLoading ? <p>Memuat progres...</p> : poProgress.error ? <p className="field-error">{errorMessage(poProgress.error)}</p> : <div className="progress-list">{(poProgress.data?.items ?? []).map((progress) => <article key={String(progress.bahanId)}><header><strong>{String(progress.bahanNama ?? 'Nama bahan belum tersedia')}</strong><StatusChip value={String(progress.overReceived ? 'MELEBIHI' : progress.complete ? 'LENGKAP' : 'SEBAGIAN')} /></header><p>{String(progress.receivedQuantity)} / {String(progress.orderedQuantity)} · sisa {String(progress.remainingQuantity)} · {String(progress.persentase)}%</p><div className="bar"><i style={{ width: `${Math.min(Number(progress.persentase), 100)}%` }} /></div><details><summary>{Array.isArray(progress.penerimaan) ? progress.penerimaan.length : 0} penerimaan, {Array.isArray(progress.koreksi) ? progress.koreksi.length : 0} koreksi</summary><Value value={{ penerimaan: progress.penerimaan, koreksi: progress.koreksi }} /></details></article>)}</div>}</section>}
      {supportsHistory && <section className="history-section"><h3>Riwayat versi</h3>{history.isLoading ? <p>Memuat riwayat...</p> : history.error ? <p className="field-error">{errorMessage(history.error)}</p> : <ol>{history.data?.map((version) => <li key={version.id}><span>Versi {version.version}</span><StatusChip value={String(version.status ?? version.recordStatus)} /><time>{version.diperbaruiPada ? formatTimestamp(version.diperbaruiPada) : '-'}</time></li>)}</ol>}</section>}
      {relatedRecipe && recipeScreen && <RecordDetail screen={recipeScreen} record={relatedRecipe} onClose={() => setRelatedRecipe(null)} />}
    </aside>
  </div>;
}
