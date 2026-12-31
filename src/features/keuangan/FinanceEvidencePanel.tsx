import { SearchableSelect } from '../../shared/ui/SearchableSelect';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { ApiError, errorMessage, financeEvidenceApi, financeEvidenceTypeApi, makeIdempotencyKey } from '../../lib/api';
import type { FinanceEvidenceLink, FinanceEvidenceParentKind, FinanceEvidenceSourceKind, FinanceEvidenceType } from '../../lib/contract';
import { can } from '../../lib/permissions';
import { queryClient, queryKeys } from '../../lib/query-client';
import { useSession } from '../../lib/session';
import { EmptyState, ErrorState, LoadingState } from '../../shared/AsyncState';
import { Pagination } from '../../shared/Pagination';
import { StatusChip } from '../../shared/StatusChip';
import { Dialog as SharedDialog } from '../../shared/ui/Dialog';
import { enumLabel, formatDate, formatTimestamp } from '../../shared/format';

const sourceOptions = [
  ['SUPPLIER', 'Pemasok'], ['SUPPLIER_INVOICE', 'Tagihan pemasok'], ['CASH_SOURCE', 'Tempat penyimpanan dana'], ['PAYMENT_COUNTERPARTY', 'Penerima pembayaran'],
] as const;
const directionOptions = [['PENERIMAAN', 'Penerimaan'], ['PENGELUARAN', 'Pengeluaran']] as const;
const supportedSourceKinds = sourceOptions;
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());

function Modal({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  return <SharedDialog title={title} onClose={onClose} wide>{children}</SharedDialog>;
}

function Feedback({ error, onConflict }: { error: unknown; onConflict?: () => void }) {
  const conflict = error instanceof ApiError && error.code === 'KONFLIK_VERSI';
  const message = error instanceof ApiError ? errorMessage(error) : error instanceof Error ? error.message : errorMessage(error);
  return error ? <div className="inline-alert" role="alert"><strong>{conflict ? 'Konflik perubahan' : 'Belum dapat diproses'}</strong><span>{message}</span>{error instanceof ApiError && error.traceId && <small>Referensi dukungan: {error.traceId}</small>}{conflict && onConflict && <button type="button" className="button" onClick={onConflict}>Muat data terbaru</button>}</div> : null;
}

interface EvidenceTypeValue {
  code: string; name: string; description: string; numberRequired: boolean; issuerRequired: boolean; evidenceDateRequired: boolean;
  attachmentRequired: boolean; allowedSourceKinds: string[]; allowedTransactionDirections: string[]; minimumAttachments: string;
  maximumAttachments: string; inputGuidance: string; effectiveFrom: string; effectiveUntil: string;
}

function typeValue(record?: FinanceEvidenceType): EvidenceTypeValue {
  return {
    code: record?.code ?? '', name: record?.name ?? '', description: record?.description ?? '', numberRequired: record?.numberRequired ?? true,
    issuerRequired: record?.issuerRequired ?? true, evidenceDateRequired: record?.evidenceDateRequired ?? true, attachmentRequired: record?.attachmentRequired ?? true,
    allowedSourceKinds: record?.allowedSourceKinds ?? [], allowedTransactionDirections: record?.allowedTransactionDirections ?? [],
    minimumAttachments: String(record?.minimumAttachments ?? 1), maximumAttachments: String(record?.maximumAttachments ?? 20),
    inputGuidance: record?.inputGuidance ?? '', effectiveFrom: record?.effectiveFrom ?? today(), effectiveUntil: record?.effectiveUntil ?? '',
  };
}

function EvidenceTypeForm({ record, onClose }: { record?: FinanceEvidenceType; onClose: () => void }) {
  const [value, setValue] = useState(() => typeValue(record));
  const [idempotencyKey] = useState(makeIdempotencyKey);
  const toggle = (field: 'allowedSourceKinds' | 'allowedTransactionDirections', item: string) => setValue((current) => ({ ...current, [field]: current[field].includes(item) ? current[field].filter((entry) => entry !== item) : [...current[field], item] }));
  const mutation = useMutation({
    mutationFn: () => {
      const rules = {
        name: value.name, ...(value.description ? { description: value.description } : {}), numberRequired: value.numberRequired,
        issuerRequired: value.issuerRequired, evidenceDateRequired: value.evidenceDateRequired, attachmentRequired: value.attachmentRequired,
        allowedSourceKinds: value.allowedSourceKinds as Array<'SUPPLIER' | 'SUPPLIER_INVOICE' | 'CASH_SOURCE' | 'PAYMENT_COUNTERPARTY'>,
        allowedTransactionDirections: value.allowedTransactionDirections as Array<'PENERIMAAN' | 'PENGELUARAN'>,
        minimumAttachments: Number(value.minimumAttachments), maximumAttachments: Number(value.maximumAttachments), inputGuidance: value.inputGuidance,
        effectiveFrom: value.effectiveFrom, ...(value.effectiveUntil ? { effectiveUntil: value.effectiveUntil } : {}),
      };
      return record ? financeEvidenceTypeApi.update(record, rules) : financeEvidenceTypeApi.create({ code: value.code, ...rules, activateImmediately: false }, idempotencyKey);
    },
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ['keuangan', 'jenis-bukti'] }); onClose(); },
  });
  return <Modal title={record ? `${record.status === 'AKTIF' ? 'Buat versi pengganti' : 'Ubah draft'} ${record.code}` : 'Jenis dokumen bukti baru'} onClose={onClose}><form onSubmit={(event) => { event.preventDefault(); mutation.mutate(); }}>
    <div className="form-grid">
      <label className="field"><span>Kode *</span><input required disabled={Boolean(record)} pattern="[A-Z][A-Z0-9_]{2,49}" value={value.code} onChange={(event) => setValue({ ...value, code: event.target.value.toUpperCase() })} /></label>
      <label className="field"><span>Nama *</span><input required maxLength={160} value={value.name} onChange={(event) => setValue({ ...value, name: event.target.value })} /></label>
      <label className="field full"><span>Deskripsi</span><textarea maxLength={1000} value={value.description} onChange={(event) => setValue({ ...value, description: event.target.value })} /></label>
      <fieldset className="repeater"><legend>Field wajib</legend><div className="evidence-checks">
        <label className="check-field"><input type="checkbox" checked={value.numberRequired} onChange={(event) => setValue({ ...value, numberRequired: event.target.checked })} />Nomor bukti</label>
        <label className="check-field"><input type="checkbox" checked={value.issuerRequired} onChange={(event) => setValue({ ...value, issuerRequired: event.target.checked })} />Penerbit resmi</label>
        <label className="check-field"><input type="checkbox" checked={value.evidenceDateRequired} onChange={(event) => setValue({ ...value, evidenceDateRequired: event.target.checked })} />Tanggal bukti</label>
        <label className="check-field"><input type="checkbox" checked={value.attachmentRequired} onChange={(event) => setValue({ ...value, attachmentRequired: event.target.checked, minimumAttachments: event.target.checked && Number(value.minimumAttachments) < 1 ? '1' : '0' })} />Lampiran</label>
      </div></fieldset>
      <fieldset className="repeater"><legend>Sumber resmi yang diizinkan</legend><div className="evidence-checks">{sourceOptions.map(([code, label]) => <label className="check-field" key={code}><input type="checkbox" checked={value.allowedSourceKinds.includes(code)} onChange={() => toggle('allowedSourceKinds', code)} />{label}</label>)}</div></fieldset>
      <fieldset className="repeater"><legend>Arah transaksi</legend><div className="evidence-checks">{directionOptions.map(([code, label]) => <label className="check-field" key={code}><input type="checkbox" checked={value.allowedTransactionDirections.includes(code)} onChange={() => toggle('allowedTransactionDirections', code)} />{label}</label>)}</div></fieldset>
      <label className="field"><span>Minimum lampiran *</span><input type="number" required min="0" max="20" value={value.minimumAttachments} onChange={(event) => setValue({ ...value, minimumAttachments: event.target.value })} /></label>
      <label className="field"><span>Maksimum lampiran *</span><input type="number" required min="0" max="20" value={value.maximumAttachments} onChange={(event) => setValue({ ...value, maximumAttachments: event.target.value })} /></label>
      <label className="field full"><span>Panduan input *</span><textarea required maxLength={1000} value={value.inputGuidance} onChange={(event) => setValue({ ...value, inputGuidance: event.target.value })} /></label>
      <label className="field"><span>Berlaku dari *</span><input type="date" required value={value.effectiveFrom} onChange={(event) => setValue({ ...value, effectiveFrom: event.target.value })} /></label>
      <label className="field"><span>Berlaku sampai</span><input type="date" min={value.effectiveFrom} value={value.effectiveUntil} onChange={(event) => setValue({ ...value, effectiveUntil: event.target.value })} /></label>
    </div>
    {record?.status === 'AKTIF' && <p className="form-help">Versi aktif tidak ditimpa. Penyimpanan membuat draft pengganti.</p>}
    <Feedback error={mutation.error} onConflict={() => { void queryClient.invalidateQueries({ queryKey: ['keuangan', 'jenis-bukti'] }); onClose(); }} />
    <div className="dialog-actions"><button type="button" className="button" onClick={onClose}>Batal</button><button className="button primary" disabled={mutation.isPending}>{mutation.isPending ? 'Menyimpan...' : 'Simpan'}</button></div>
  </form></Modal>;
}

function ReasonDialog({ item, action, onClose }: { item: FinanceEvidenceType; action: 'ajukan' | 'aktifkan' | 'tolak' | 'nonaktifkan'; onClose: () => void }) {
  const [reason, setReason] = useState(''); const [idempotencyKey] = useState(makeIdempotencyKey);
  const mutation = useMutation({ mutationFn: () => financeEvidenceTypeApi[action === 'ajukan' ? 'submit' : action === 'aktifkan' ? 'activate' : action === 'tolak' ? 'reject' : 'nonactivate'](item.id, reason, idempotencyKey), onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ['keuangan', 'jenis-bukti'] }); onClose(); } });
  return <Modal title={`${action === 'ajukan' ? 'Ajukan' : action === 'aktifkan' ? 'Aktifkan' : action === 'tolak' ? 'Tolak' : 'Nonaktifkan'} ${item.code}`} onClose={onClose}><form onSubmit={(event) => { event.preventDefault(); mutation.mutate(); }}><label className="field"><span>Alasan *</span><textarea required maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} /></label><Feedback error={mutation.error} /><div className="dialog-actions"><button type="button" className="button" onClick={onClose}>Batal</button><button className="button primary" disabled={mutation.isPending}>Proses</button></div></form></Modal>;
}

export function FinanceEvidenceTypesTab() {
  const permissions = useSession((state) => state.user?.permissions);
  const query = useQuery({ queryKey: queryKeys.financeEvidenceTypes(), queryFn: ({ signal }) => financeEvidenceTypeApi.list('SEMUA', signal) });
  const [form, setForm] = useState<FinanceEvidenceType | 'new'>(); const [action, setAction] = useState<{ item: FinanceEvidenceType; action: 'ajukan' | 'aktifkan' | 'tolak' | 'nonaktifkan' }>();
  const input = can('financeEvidenceType', 'input', permissions); const update = can('financeEvidenceType', 'configure', permissions); const approve = can('financeEvidenceType', 'approve', permissions);
  if (query.isLoading) return <LoadingState label="Memuat jenis dokumen bukti" />; if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  const items = query.data?.items ?? [];
  return <><div className="foundation-toolbar"><div><strong>Daftar jenis dokumen bukti</strong><span>Setiap perubahan memiliki masa berlaku dan riwayat versi serta memerlukan persetujuan; tidak ada jenis “lain-lain”.</span></div>{input && <button className="button primary" onClick={() => setForm('new')}>Tambah jenis dokumen</button>}</div>
    {items.length === 0 ? <EmptyState title="Belum ada jenis dokumen bukti" /> : <div className="table-wrap"><table className="data-table"><thead><tr><th>Kode / nama</th><th>Aturan wajib</th><th>Sumber</th><th>Jumlah file</th><th>Masa berlaku</th><th>Status</th><th>Aksi</th></tr></thead><tbody>{items.map((item) => <tr key={item.id}>
      <td data-label="Jenis"><strong>{item.code}</strong><small className="table-secondary">{item.name} · v{item.version} / rev {item.revision}</small></td>
      <td data-label="Aturan">{[item.numberRequired && 'nomor', item.issuerRequired && 'penerbit', item.evidenceDateRequired && 'tanggal', item.attachmentRequired && 'lampiran'].filter(Boolean).join(', ') || 'Tidak ada field wajib'}</td>
      <td data-label="Sumber">{item.allowedSourceKinds.map(enumLabel).join(', ') || '—'}<small className="table-secondary">{item.allowedTransactionDirections.map(enumLabel).join(', ') || 'Tanpa arah'}</small></td>
      <td data-label="Jumlah file">{item.minimumAttachments}–{item.maximumAttachments}</td><td data-label="Masa berlaku">{formatDate(item.effectiveFrom)}<small className="table-secondary">s.d. {item.effectiveUntil ? formatDate(item.effectiveUntil) : 'seterusnya'}</small></td><td data-label="Status"><StatusChip value={item.status} /></td>
      <td data-label="Aksi"><div className="category-actions">{update && ['DRAFT', 'AKTIF'].includes(item.status) && <button className="text-button" onClick={() => setForm(item)}>{item.status === 'AKTIF' ? 'Buat versi' : 'Ubah'}</button>}{input && item.status === 'DRAFT' && <button className="text-button" onClick={() => setAction({ item, action: 'ajukan' })}>Ajukan</button>}{approve && item.status === 'DIAJUKAN' && <><button className="text-button" onClick={() => setAction({ item, action: 'aktifkan' })}>Aktifkan</button><button className="text-button danger-text" onClick={() => setAction({ item, action: 'tolak' })}>Tolak</button></>}{approve && item.status === 'AKTIF' && <button className="text-button danger-text" onClick={() => setAction({ item, action: 'nonaktifkan' })}>Nonaktifkan</button>}</div></td>
    </tr>)}</tbody></table></div>}
    {form && <EvidenceTypeForm record={form === 'new' ? undefined : form} onClose={() => setForm(undefined)} />}{action && <ReasonDialog {...action} onClose={() => setAction(undefined)} />}
  </>;
}

interface UploadOperation { keys: string[]; externalKey: string; }

export function FinanceEvidenceDialog({ parentKind, parentId, parentLabel, onClose, withdrawal = false, readOnly = false }: { withdrawal?: boolean; readOnly?: boolean; parentKind: FinanceEvidenceParentKind; parentId: string; parentLabel: string; onClose: () => void }) {
  const permissions = useSession((state) => state.user?.permissions);
  const uploadHeading = useRef<HTMLHeadingElement>(null);
  const mayView = can('financeEvidence', 'view', permissions); const mayUpload = !readOnly && can('financeEvidence', 'input', permissions) && can('financeEvidence', 'configure', permissions);
  const links = useQuery({ queryKey: queryKeys.financeEvidenceLinks(parentKind, parentId), queryFn: ({ signal }) => financeEvidenceApi.links(parentKind, parentId, signal), enabled: mayView });
  const types = useQuery({ queryKey: queryKeys.financeEvidenceTypes('AKTIF'), queryFn: ({ signal }) => financeEvidenceTypeApi.list('AKTIF', signal), enabled: can('financeEvidenceType', 'view', permissions) });
  const [typeId, setTypeId] = useState(''); const [files, setFiles] = useState<File[]>([]); const [role, setRole] = useState('BUKTI_UTAMA');
  const [sourceKind, setSourceKind] = useState<FinanceEvidenceSourceKind | ''>(''); const [sourceId, setSourceId] = useState(''); const [number, setNumber] = useState(''); const [evidenceDate, setEvidenceDate] = useState(today());
  const [sourceSearch, setSourceSearch] = useState(''); const [sourceLimit, setSourceLimit] = useState(10); const [sourceOffset, setSourceOffset] = useState(0);
  const [supersedes, setSupersedes] = useState(''); const [reason, setReason] = useState(''); const [operation, setOperation] = useState<UploadOperation>();
  const [downloadError, setDownloadError] = useState<unknown>();
  const selectedType = types.data?.items.find((item) => item.id === typeId); const allLinks = links.data ?? []; const supersededIds = new Set(allLinks.flatMap((item) => item.supersedesLinkId ? [item.supersedesLinkId] : []));
  const compatibleSourceKinds = supportedSourceKinds.filter(([kind]) => selectedType?.allowedSourceKinds.includes(kind));
  const sourceParams = { sourceKind, q: sourceSearch, limit: sourceLimit, offset: sourceOffset };
  const sources = useQuery({ queryKey: queryKeys.financeEvidenceSources(parentKind, parentId, sourceParams), queryFn: ({ signal }) => financeEvidenceApi.sources(parentKind, parentId, sourceKind as FinanceEvidenceSourceKind, { q: sourceSearch, limit: sourceLimit, offset: sourceOffset }, signal), enabled: mayView && Boolean(selectedType?.issuerRequired && sourceKind) });
  const sourceDenied = sources.error instanceof ApiError && (sources.error.body.statusCode === 403 || sources.error.code === 'TIDAK_DIIZINKAN');
  const resetSource = (kind: FinanceEvidenceSourceKind | '' = '') => { setSourceKind(kind); setSourceId(''); setSourceSearch(''); setSourceOffset(0); };
  const activeLinks = allLinks.filter((item) => !supersededIds.has(item.id)); const availableTypes = (types.data?.items ?? []).filter(item => !withdrawal || (['MUTASI_BANK','BUKTI_TRANSFER'].includes(item.code) && item.allowedTransactionDirections.includes('PENGELUARAN'))).filter((item) => !item.issuerRequired || supportedSourceKinds.some(([kind]) => item.allowedSourceKinds.includes(kind)));
  const mutation = useMutation({
    mutationFn: async () => {
      if (!selectedType) throw new Error('Jenis dokumen bukti aktif wajib dipilih.');
      if (files.length === 0) throw new Error('Pilih minimal satu file bukti.');
      if (files.length + allLinks.length > 20) throw new Error('Maksimum 20 file termasuk seluruh versi untuk data ini.');
      if (supersedes && files.length !== 1) throw new Error('Penggantian bukti hanya menerima satu file baru.');
      for (const file of files) if (!['application/pdf', 'image/jpeg', 'image/png'].includes(file.type) || file.size === 0 || file.size > 10 * 1024 * 1024) throw new Error('Setiap file harus PDF/JPEG/PNG, tidak kosong, dan maksimal 10 MiB.');
      const currentOperation = operation ?? { keys: files.map(() => makeIdempotencyKey()), externalKey: makeIdempotencyKey() }; if (!operation) setOperation(currentOperation);
      let externalEvidenceId: string | undefined;
      if (selectedType.issuerRequired || selectedType.numberRequired || selectedType.evidenceDateRequired) {
        if (selectedType.issuerRequired && compatibleSourceKinds.length === 0) throw new Error('Jenis dokumen bukti ini belum memiliki sumber resmi yang didukung pada tahap ini.');
        if ((selectedType.issuerRequired && (!sourceKind || !sourceId)) || (selectedType.numberRequired && !number) || (selectedType.evidenceDateRequired && !evidenceDate)) throw new Error('Sumber, nomor, dan tanggal wajib dilengkapi sesuai aturan jenis dokumen bukti.');
        externalEvidenceId = (await financeEvidenceApi.createExternal({ evidenceTypeVersionId: selectedType.id, ...(selectedType.issuerRequired && sourceKind ? { sourceKind, sourceId } : {}), ...(number ? { number } : {}), ...(evidenceDate ? { evidenceDate } : {}) }, currentOperation.externalKey)).id;
      }
      for (let index = 0; index < files.length; index += 1) await financeEvidenceApi.upload(parentKind, parentId, files[index], { evidenceTypeVersionId: selectedType.id, evidenceRole: role, ...(externalEvidenceId ? { externalEvidenceId } : {}), ...(supersedes ? { supersedesLinkId: supersedes, reason } : {}) }, currentOperation.keys[index]);
    },
    onSuccess: async () => {
      setFiles([]); setSupersedes(''); setReason(''); setOperation(undefined);
      await queryClient.invalidateQueries({ queryKey: queryKeys.financeEvidenceLinks(parentKind, parentId) });
      uploadHeading.current?.focus();
    },
  });
  const changeFiles = (selected: FileList | null) => { setFiles(Array.from(selected ?? [])); setOperation(undefined); };
  const download = async (item: FinanceEvidenceLink) => { setDownloadError(undefined); try { const blob = await financeEvidenceApi.content(parentKind, parentId, item.id); const url = URL.createObjectURL(blob); const anchor = document.createElement('a'); anchor.href = url; anchor.download = item.filename; anchor.click(); URL.revokeObjectURL(url); } catch (error) { setDownloadError(error); } };
  return <Modal title={`Bukti keuangan · ${parentLabel}`} onClose={onClose}>
    {!mayView ? <aside className="context-note"><strong>Bukti tidak dapat dilihat</strong><span>Hak Lihat pada lampiran keuangan diperlukan secara khusus.</span></aside> : links.isLoading ? <LoadingState label="Memuat bukti" /> : links.isError ? <ErrorState error={links.error} onRetry={() => void links.refetch()} /> : <>
      <section className="evidence-timeline"><div className="foundation-toolbar"><div><strong>Riwayat bukti</strong><span>{activeLinks.length} aktif · {allLinks.length} total dari batas 20 file.</span></div></div>{allLinks.length === 0 ? <EmptyState title="Belum ada bukti untuk data ini" /> : <div className="foundation-cards">{allLinks.map((item) => <EvidenceLinkCard key={item.id} item={item} superseded={supersededIds.has(item.id)} type={types.data?.items.find((entry) => entry.id === item.evidenceTypeVersionId)} onDownload={() => void download(item)} onReplace={mayUpload && !supersededIds.has(item.id) ? () => { const replacementType = types.data?.items.find((entry) => entry.id === item.evidenceTypeVersionId); const replacementKinds = supportedSourceKinds.filter(([kind]) => replacementType?.allowedSourceKinds.includes(kind)); setSupersedes(item.id); setTypeId(item.evidenceTypeVersionId); resetSource(replacementKinds.length === 1 ? replacementKinds[0][0] : ''); setRole(item.evidenceRole); } : undefined} />)}</div>}<Feedback error={downloadError} /></section>
      {mayUpload && <form className="evidence-upload" onSubmit={(event) => { event.preventDefault(); mutation.mutate(); }}><h3 ref={uploadHeading} tabIndex={-1}>{supersedes ? 'Unggah versi pengganti' : 'Tambahkan bukti'}</h3>
        {types.isLoading ? <LoadingState label="Memuat aturan jenis dokumen bukti" /> : types.isError ? <ErrorState error={types.error} /> : availableTypes.length === 0 ? <aside className="context-note"><strong>Tidak ada jenis yang kompatibel</strong><span>Data ini hanya dapat memakai jenis aktif tanpa penerbit atau yang memiliki sumber resmi yang tersedia.</span></aside> : <div className="form-grid">
          <label className="field"><span>Jenis dokumen bukti *</span><SearchableSelect required value={typeId} onChange={(event) => { const next = types.data?.items.find((item) => item.id === event.target.value); const nextKinds = supportedSourceKinds.filter(([kind]) => next?.allowedSourceKinds.includes(kind)); setTypeId(event.target.value); resetSource(nextKinds.length === 1 ? nextKinds[0][0] : ''); setOperation(undefined); }}><option value="">Pilih jenis...</option>{availableTypes.map((item) => <option key={item.id} value={item.id}>{item.code} — {item.name}</option>)}</SearchableSelect></label>
          <label className="field"><span>Peran bukti *</span><input required pattern="[A-Z][A-Z0-9_]{1,39}" value={role} onChange={(event) => setRole(event.target.value.toUpperCase())} /></label>
          {selectedType?.issuerRequired && compatibleSourceKinds.length > 1 && <label className="field"><span>Jenis sumber resmi *</span><SearchableSelect required value={sourceKind} onChange={(event) => resetSource(event.target.value as FinanceEvidenceSourceKind)}><option value="">Pilih jenis sumber...</option>{compatibleSourceKinds.map(([kind, label]) => <option key={kind} value={kind}>{label}</option>)}</SearchableSelect></label>}
          {selectedType?.issuerRequired && sourceKind && <div className="field full source-selector"><label className="field"><span>Cari sumber resmi</span><input type="search" maxLength={160} value={sourceSearch} onChange={(event) => { setSourceSearch(event.target.value); setSourceId(''); setSourceOffset(0); }} placeholder="Cari nama, kode, atau nomor..." /></label>
            {sources.isLoading ? <LoadingState label="Memuat sumber resmi" /> : sources.isError ? sourceDenied ? <aside className="context-note"><strong>Akses sumber ditolak</strong><span>Hak Lihat pada lampiran keuangan diperlukan untuk melihat pilihan sumber data ini.</span></aside> : <ErrorState error={sources.error} onRetry={() => void sources.refetch()} /> : (sources.data?.items.length ?? 0) === 0 ? <aside className="context-note"><strong>Sumber resmi tidak tersedia</strong><span>Tidak ada pilihan aktif dan berlaku yang sesuai data, jenis bukti, serta pencarian ini.</span></aside> : <><label className="field"><span>{sourceOptions.find(([kind]) => kind === sourceKind)?.[1] ?? 'Sumber'} resmi *</span><SearchableSelect required value={sourceId} onChange={(event) => setSourceId(event.target.value)}><option value="">Pilih sumber...</option>{sources.data!.items.map((item) => <option key={item.id} value={item.id}>{item.label}{item.description ? ` · ${item.description}` : ''}</option>)}</SearchableSelect></label><Pagination total={sources.data!.total} limit={sources.data!.limit} offset={sources.data!.offset} onChange={(offset) => { setSourceId(''); setSourceOffset(offset); }} onLimit={(limit) => { setSourceId(''); setSourceLimit(limit); setSourceOffset(0); }} /></>}
          </div>}
          {selectedType?.numberRequired && <label className="field"><span>Nomor bukti *</span><input required maxLength={200} value={number} onChange={(event) => setNumber(event.target.value)} /></label>}
          {selectedType?.evidenceDateRequired && <label className="field"><span>Tanggal bukti *</span><input type="date" required value={evidenceDate} onChange={(event) => setEvidenceDate(event.target.value)} /></label>}
          <label className="field full"><span>File bukti * {supersedes ? '(satu file)' : '(dapat memilih beberapa)'}</span><input type="file" required accept="application/pdf,image/jpeg,image/png" multiple={!supersedes} onChange={(event) => changeFiles(event.target.files)} /><small>PDF/JPEG/PNG, maksimum 10 MiB per file. Browser tidak menyimpan file setelah dialog ditutup.</small></label>
          {selectedType && <aside className="context-note field full"><strong>Panduan {selectedType.code}</strong><span>{selectedType.inputGuidance} Batas jenis: {selectedType.minimumAttachments}–{selectedType.maximumAttachments} file aktif.</span></aside>}
          {supersedes && <label className="field full"><span>Alasan penggantian *</span><textarea required maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} /></label>}
        </div>}
        <Feedback error={mutation.error} /><div className="dialog-actions">{supersedes && <button type="button" className="button" onClick={() => { setSupersedes(''); setReason(''); setFiles([]); setOperation(undefined); }}>Batalkan penggantian</button>}<button className="button primary" disabled={mutation.isPending || availableTypes.length === 0}>{mutation.isPending ? 'Mengunggah...' : `Unggah ${files.length || ''} file`}</button></div>
      </form>}
      {!mayUpload && <aside className="context-note"><strong>Mode baca</strong><span>{readOnly ? 'Bukti tidak dapat diubah setelah pengajuan.' : 'Unggah memerlukan hak Input dan Ubah pada lampiran keuangan.'}</span></aside>}
    </>}
  </Modal>;
}

function EvidenceLinkCard({ item, superseded, type, onReplace, onDownload }: { item: FinanceEvidenceLink; superseded: boolean; type?: FinanceEvidenceType; onReplace?: () => void; onDownload: () => void }) {
  return <article className={`foundation-card evidence-link ${superseded ? 'superseded' : ''}`}><div><strong>#{item.sequence} · {item.filename}</strong><StatusChip value={superseded ? 'DIGANTIKAN' : 'AKTIF'} tone={superseded ? 'warn' : 'ok'} /></div><p>{type?.code ?? 'Jenis tidak terlihat'} · {enumLabel(item.evidenceRole)} · {(item.size / 1024).toLocaleString('id-ID', { maximumFractionDigits: 1 })} KiB</p><small>Kode integritas {item.sha256} · {formatTimestamp(item.createdAt)}</small>{item.reason && <p>Alasan: {item.reason}</p>}<div className="category-actions"><button type="button" className="text-button" onClick={onDownload}>Unduh</button>{onReplace && <button type="button" className="text-button" onClick={onReplace}>Ganti dengan versi baru</button>}</div></article>;
}
