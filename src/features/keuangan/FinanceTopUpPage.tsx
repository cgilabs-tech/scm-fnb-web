import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { ApiError, errorMessage, financeCashSourceApi, financeFundComponentApi, financePeriodApi, financeTopUpApi, makeIdempotencyKey } from '../../lib/api';
import type { CreateFinanceTopUpInput, FinanceCashSource, FinanceCashSourceComponent, FinanceFundComponent, FinancePeriod, FinanceTopUp, FinanceTopUpReversal } from '../../lib/contract';
import { can } from '../../lib/permissions';
import { queryClient, queryKeys } from '../../lib/query-client';
import { useSession } from '../../lib/session';
import { EmptyState, ErrorState, LoadingState } from '../../shared/AsyncState';
import { Pagination } from '../../shared/Pagination';
import { StatusChip } from '../../shared/StatusChip';
import { FinanceEvidenceDialog } from './FinanceEvidencePanel';

const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
const rupiah = (value: number) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(value);
const timestamp = (value?: string) => value ? new Date(value).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' }) : '—';

function Modal({ title, children, onClose, wide = false }: { title: string; children: ReactNode; onClose: () => void; wide?: boolean }) {
  return <div className="dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><section className={`dialog ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}><div className="dialog-header"><h2>{title}</h2><button className="icon-button" onClick={onClose} aria-label="Tutup dialog">×</button></div>{children}</section></div>;
}

function Feedback({ error, onConflict }: { error: unknown; onConflict?: () => void }) {
  if (!error) return null;
  const conflict = error instanceof ApiError && error.code === 'KONFLIK_VERSI';
  return <div className="inline-alert" role="alert"><strong>{conflict ? 'Konflik perubahan' : 'Belum dapat diproses'}</strong><span>{errorMessage(error)}</span>{error instanceof ApiError && error.traceId && <small>Referensi dukungan: {error.traceId}</small>}{conflict && onConflict && <button type="button" className="button" onClick={onConflict}>Tutup dan muat data terbaru</button>}</div>;
}

interface TopUpReferences {
  sources: FinanceCashSource[];
  pairs: FinanceCashSourceComponent[];
  components: FinanceFundComponent[];
}

interface AllocationValue { cashSourceComponentId: string; amountRupiah: string; }
interface TopUpValue {
  receivedDate: string; destinationCashSourceId: string; externalReference: string; nominalRupiah: string;
  reason: string; backdateReason: string; allocations: AllocationValue[];
}

function valueFrom(record?: FinanceTopUp): TopUpValue {
  return {
    receivedDate: record?.receivedDate ?? today(), destinationCashSourceId: record?.destinationCashSourceId ?? '',
    externalReference: record?.externalReference ?? '', nominalRupiah: record ? String(record.nominalRupiah) : '', reason: record?.reason ?? '',
    backdateReason: record?.backdateReason ?? '', allocations: record?.allocations.map((item) => ({ cashSourceComponentId: item.cashSourceComponentId, amountRupiah: String(item.amountRupiah) })) ?? [{ cashSourceComponentId: '', amountRupiah: '' }],
  };
}

function TopUpForm({ record, references, onClose }: { record?: FinanceTopUp; references: TopUpReferences; onClose: () => void }) {
  const [value, setValue] = useState(() => valueFrom(record));
  const [idempotencyKey] = useState(makeIdempotencyKey);
  const sourceById = new Map(references.sources.map((item) => [item.id, item]));
  const componentById = new Map(references.components.map((item) => [item.id, item]));
  const eligibleSources = references.sources.filter((item) => item.status === 'AKTIF' && item.effectiveFrom <= value.receivedDate && (!item.effectiveUntil || item.effectiveUntil >= value.receivedDate));
  const eligiblePairs = references.pairs.filter((item) => item.cashSourceId === value.destinationCashSourceId && item.status === 'AKTIF' && item.effectiveFrom <= value.receivedDate && (!item.effectiveUntil || item.effectiveUntil >= value.receivedDate));
  const pairLabel = (pair: FinanceCashSourceComponent) => {
    const component = componentById.get(pair.fundComponentVersionId);
    return `${component?.code ?? 'Komponen'} — ${component?.name ?? 'akses label terbatas'}`;
  };
  const mutation = useMutation({
    mutationFn: () => {
      const body: CreateFinanceTopUpInput = {
        receivedDate: value.receivedDate, destinationCashSourceId: value.destinationCashSourceId, externalReference: value.externalReference.trim(),
        nominalRupiah: Number(value.nominalRupiah), reason: value.reason.trim(), ...(value.backdateReason.trim() ? { backdateReason: value.backdateReason.trim() } : {}),
        allocations: value.allocations.map((item) => ({ cashSourceComponentId: item.cashSourceComponentId, amountRupiah: Number(item.amountRupiah) })),
      };
      return record ? financeTopUpApi.update(record, body) : financeTopUpApi.create(body, idempotencyKey);
    },
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ['keuangan', 'top-up'] }); onClose(); },
  });
  const changeAllocation = (index: number, patch: Partial<AllocationValue>) => setValue((current) => ({ ...current, allocations: current.allocations.map((item, currentIndex) => currentIndex === index ? { ...item, ...patch } : item) }));
  return <Modal title={record ? `Ubah draft ${record.externalReference}` : 'Draft top-up baru'} onClose={onClose} wide><form onSubmit={(event) => { event.preventDefault(); mutation.mutate(); }}>
    <div className="form-grid">
      <label className="field"><span>Tanggal dana diterima *</span><input type="date" required max={today()} value={value.receivedDate} onChange={(event) => setValue({ ...value, receivedDate: event.target.value, destinationCashSourceId: '', allocations: [{ cashSourceComponentId: '', amountRupiah: '' }] })} /></label>
      <label className="field"><span>Tempat penyimpanan dana tujuan *</span><select required value={value.destinationCashSourceId} onChange={(event) => setValue({ ...value, destinationCashSourceId: event.target.value, allocations: [{ cashSourceComponentId: '', amountRupiah: '' }] })}><option value="">Pilih tempat dana...</option>{eligibleSources.map((item) => <option key={item.id} value={item.id}>{item.code} — {item.displayName}</option>)}</select></label>
      <label className="field"><span>Referensi eksternal *</span><input required maxLength={200} value={value.externalReference} onChange={(event) => setValue({ ...value, externalReference: event.target.value })} /></label>
      <label className="field"><span>Nominal root (Rp) *</span><input type="number" min="1" max={Number.MAX_SAFE_INTEGER} step="1" required value={value.nominalRupiah} onChange={(event) => setValue({ ...value, nominalRupiah: event.target.value })} /></label>
      <label className="field full"><span>Alasan *</span><textarea required maxLength={500} value={value.reason} onChange={(event) => setValue({ ...value, reason: event.target.value })} /></label>
      {value.receivedDate < today() && <label className="field full"><span>Alasan backdate *</span><textarea required maxLength={500} value={value.backdateReason} onChange={(event) => setValue({ ...value, backdateReason: event.target.value })} /></label>}
      <fieldset className="repeater"><legend>Alokasi peruntukan dana</legend><div className="repeater-list">{value.allocations.map((allocation, index) => <div className="repeater-row top-up-allocation" key={`${index}-${allocation.cashSourceComponentId}`}><div className="repeater-heading"><strong>Alokasi {index + 1}</strong>{value.allocations.length > 1 && <button type="button" className="text-button danger-text" onClick={() => setValue({ ...value, allocations: value.allocations.filter((_, current) => current !== index) })}>Hapus</button>}</div><label className="field"><span>Peruntukan per tempat dana *</span><select required value={allocation.cashSourceComponentId} onChange={(event) => changeAllocation(index, { cashSourceComponentId: event.target.value })}><option value="">Pilih peruntukan...</option>{eligiblePairs.map((pair) => <option key={pair.id} value={pair.id}>{pairLabel(pair)}</option>)}</select></label><label className="field"><span>Nominal alokasi (Rp) *</span><input type="number" min="1" max={Number.MAX_SAFE_INTEGER} step="1" required value={allocation.amountRupiah} onChange={(event) => changeAllocation(index, { amountRupiah: event.target.value })} /></label></div>)}</div><button type="button" className="button compact" disabled={value.allocations.length >= 20 || !value.destinationCashSourceId} onClick={() => setValue({ ...value, allocations: [...value.allocations, { cashSourceComponentId: '', amountRupiah: '' }] })}>Tambah alokasi</button></fieldset>
    </div>
    <aside className="context-note"><strong>Validasi nominal oleh server</strong><span>Backend memastikan total seluruh alokasi tepat sama dengan nominal root dan menolak pasangan duplikat. Browser tidak menghitung subtotal Finance.</span></aside>
    {record && <p className="form-help">Perubahan membuat revision alokasi append-only. Revision lama tidak dihapus.</p>}
    <Feedback error={mutation.error} onConflict={() => { void queryClient.invalidateQueries({ queryKey: ['keuangan', 'top-up'] }); onClose(); }} />
    <div className="dialog-actions"><button type="button" className="button" onClick={onClose}>Batal</button><button className="button primary" disabled={mutation.isPending || !sourceById.has(value.destinationCashSourceId)}>{mutation.isPending ? 'Menyimpan...' : 'Simpan draft'}</button></div>
  </form></Modal>;
}

type RootAction = 'ajukan' | 'verifikasi' | 'tolak' | 'batalkan';
function ActionDialog({ record, action, onClose }: { record: FinanceTopUp; action: RootAction; onClose: () => void }) {
  const [reason, setReason] = useState(''); const [idempotencyKey] = useState(makeIdempotencyKey);
  const labels: Record<RootAction, string> = { ajukan: 'Ajukan top-up', verifikasi: 'Verifikasi dan posting', tolak: 'Tolak top-up', batalkan: 'Batalkan top-up' };
  const mutation = useMutation({ mutationFn: () => financeTopUpApi.action(record, action, reason, idempotencyKey), onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ['keuangan', 'top-up'] }); onClose(); } });
  return <Modal title={labels[action]} onClose={onClose}><form onSubmit={(event) => { event.preventDefault(); mutation.mutate(); }}><p><strong>{record.externalReference}</strong> · {rupiah(record.nominalRupiah)}</p>{action === 'verifikasi' && <aside className="context-note"><strong>Posting atomik</strong><span>Backend memvalidasi checker berbeda, bukti, saldo awal, pair lock, periode/hari, lalu membuat seluruh child penerimaan dan ledger dalam satu transaksi.</span></aside>}<label className="field"><span>Alasan tindakan *</span><textarea required maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} /></label><Feedback error={mutation.error} onConflict={() => { void queryClient.invalidateQueries({ queryKey: ['keuangan', 'top-up'] }); onClose(); }} /><div className="dialog-actions"><button type="button" className="button" onClick={onClose}>Batal</button><button className={`button ${['tolak', 'batalkan'].includes(action) ? 'danger' : 'primary'}`} disabled={mutation.isPending}>{mutation.isPending ? 'Memproses...' : labels[action]}</button></div></form></Modal>;
}

function ReversalForm({ record, candidates, onClose }: { record: FinanceTopUp; candidates: FinanceTopUp[]; onClose: () => void }) {
  const [value, setValue] = useState({ reversalDate: today(), reasonCode: '', reason: '', backdateReason: '', replacementTopUpId: '' });
  const [idempotencyKey] = useState(makeIdempotencyKey);
  const mutation = useMutation({ mutationFn: () => financeTopUpApi.requestReversal(record, { reversalDate: value.reversalDate, reasonCode: value.reasonCode, reason: value.reason, ...(value.backdateReason ? { backdateReason: value.backdateReason } : {}), ...(value.replacementTopUpId ? { replacementTopUpId: value.replacementTopUpId } : {}) }, idempotencyKey), onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ['keuangan', 'top-up'] }); onClose(); } });
  return <Modal title="Ajukan full reversal top-up" onClose={onClose}><form onSubmit={(event) => { event.preventDefault(); mutation.mutate(); }}><aside className="context-note"><strong>Seluruh alokasi dibalik</strong><span>Partial reversal tidak tersedia. Verifikasi gagal atomik bila satu pasangan tidak memiliki saldo cukup.</span></aside><div className="form-grid"><label className="field"><span>Tanggal reversal *</span><input type="date" max={today()} required value={value.reversalDate} onChange={(event) => setValue({ ...value, reversalDate: event.target.value })} /></label><label className="field"><span>Kode alasan *</span><input required pattern="[A-Z][A-Z0-9_]{2,59}" maxLength={60} value={value.reasonCode} onChange={(event) => setValue({ ...value, reasonCode: event.target.value.toUpperCase() })} /></label><label className="field full"><span>Alasan *</span><textarea required maxLength={500} value={value.reason} onChange={(event) => setValue({ ...value, reason: event.target.value })} /></label>{value.reversalDate < today() && <label className="field full"><span>Alasan backdate *</span><textarea required maxLength={500} value={value.backdateReason} onChange={(event) => setValue({ ...value, backdateReason: event.target.value })} /></label>}<label className="field full"><span>Top-up pengganti (opsional)</span><select value={value.replacementTopUpId} onChange={(event) => setValue({ ...value, replacementTopUpId: event.target.value })}><option value="">Tanpa replacement</option>{candidates.filter((item) => item.id !== record.id && item.status !== 'DIREVERSAL').map((item) => <option key={item.id} value={item.id}>{item.externalReference} · {item.receivedDate} · {rupiah(item.nominalRupiah)}</option>)}</select></label></div><Feedback error={mutation.error} /><div className="dialog-actions"><button type="button" className="button" onClick={onClose}>Batal</button><button className="button danger" disabled={mutation.isPending}>{mutation.isPending ? 'Mengajukan...' : 'Ajukan full reversal'}</button></div></form></Modal>;
}

function ReversalDecisionDialog({ reversal, action, onClose }: { reversal: FinanceTopUpReversal; action: 'verifikasi' | 'tolak'; onClose: () => void }) {
  const [reason, setReason] = useState(''); const [idempotencyKey] = useState(makeIdempotencyKey);
  const label = action === 'verifikasi' ? 'Verifikasi full reversal' : 'Tolak reversal';
  const mutation = useMutation({ mutationFn: () => financeTopUpApi.decideReversal(reversal, action, reason, idempotencyKey), onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ['keuangan', 'top-up'] }); onClose(); } });
  return <Modal title={label} onClose={onClose}><form onSubmit={(event) => { event.preventDefault(); mutation.mutate(); }}><label className="field"><span>Alasan keputusan *</span><textarea required maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} /></label><Feedback error={mutation.error} onConflict={() => { void queryClient.invalidateQueries({ queryKey: ['keuangan', 'top-up'] }); onClose(); }} /><div className="dialog-actions"><button type="button" className="button" onClick={onClose}>Batal</button><button className={`button ${action === 'tolak' ? 'danger' : 'primary'}`} disabled={mutation.isPending}>{mutation.isPending ? 'Memproses...' : label}</button></div></form></Modal>;
}

function TopUpDetail({ record, references, onClose }: { record: FinanceTopUp; references: TopUpReferences; onClose: () => void }) {
  const detail = useQuery({ queryKey: queryKeys.financeTopUp(record.id), queryFn: ({ signal }) => financeTopUpApi.detail(record.id, signal), initialData: record });
  const events = useQuery({ queryKey: queryKeys.financeTopUpEvents(record.id), queryFn: ({ signal }) => financeTopUpApi.events(record.id, signal) });
  const item = detail.data; const source = references.sources.find((entry) => entry.id === item.destinationCashSourceId);
  const componentByPair = new Map(references.pairs.map((pair) => [pair.id, references.components.find((component) => component.id === pair.fundComponentVersionId)]));
  return <div className="detail-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><aside className="detail-drawer" role="dialog" aria-modal="true" aria-label={`Detail top-up ${item.externalReference}`}><header><div><span className="eyebrow">Top-up Finance</span><h2>{item.externalReference}</h2><div className="detail-meta"><StatusChip value={item.status} /><span>Root rev {item.revision} · alokasi rev {item.allocationRevision}</span></div></div><button className="icon-button" onClick={onClose} aria-label="Tutup detail">×</button></header><div className="detail-grid"><section><small>Tanggal diterima</small><strong>{item.receivedDate}</strong></section><section><small>Nominal</small><strong>{rupiah(item.nominalRupiah)}</strong></section><section><small>Sumber tujuan</small><strong>{source ? `${source.code} — ${source.displayName}` : 'Label sumber tidak tersedia'}</strong></section><section><small>Dibuat</small><strong>{timestamp(item.createdAt)}</strong></section></div><section className="top-up-detail-section"><h3>Alokasi aktif</h3><div className="foundation-cards">{item.allocations.map((allocation) => <article className="foundation-card" key={allocation.id}><div><strong>{componentByPair.get(allocation.cashSourceComponentId)?.name ?? `Alokasi ${allocation.sequence}`}</strong><span>{rupiah(allocation.amountRupiah)}</span></div><small>Revision root {allocation.rootRevision}{allocation.receiptTransactionId ? ' · child penerimaan terposting' : ''}{allocation.reversalTransactionId ? ' · child reversal terposting' : ''}</small></article>)}</div></section>{item.reversal && <section className="top-up-detail-section"><h3>Full reversal</h3><article className="foundation-card"><div><strong>{item.reversal.reasonCode}</strong><StatusChip value={item.reversal.status} /></div><p>{item.reversal.reason}</p><small>{item.reversal.reversalDate} · rev {item.reversal.revision}</small></article></section>}<section className="history-section"><h3>Timeline root</h3>{events.isLoading ? <LoadingState /> : events.isError ? <ErrorState error={events.error} onRetry={() => void events.refetch()} /> : <ol>{events.data?.map((event) => <li key={event.id}><span><strong>{event.action}</strong><small>{event.reason}</small></span><span>#{event.sequence}</span><time>{timestamp(event.occurredAt)}</time></li>)}</ol>}</section></aside></div>;
}

export function FinanceTopUpPage() {
  const user = useSession((state) => state.user); const permissions = user?.permissions;
  const [status, setStatus] = useState('SEMUA'); const [periodId, setPeriodId] = useState(''); const [limit, setLimit] = useState(10); const [offset, setOffset] = useState(0);
  const [form, setForm] = useState<FinanceTopUp | 'new'>(); const [detail, setDetail] = useState<FinanceTopUp>(); const [evidence, setEvidence] = useState<{ kind: 'FINANCE_TOP_UP' | 'FINANCE_TOP_UP_REVERSAL'; id: string; label: string }>();
  const [action, setAction] = useState<{ record: FinanceTopUp; kind: RootAction }>(); const [reversal, setReversal] = useState<FinanceTopUp>(); const [reversalDecision, setReversalDecision] = useState<{ reversal: FinanceTopUpReversal; action: 'verifikasi' | 'tolak' }>();
  const mayViewSources = can('financeCashSource', 'view', permissions); const mayViewComponents = can('financeFundComponent', 'view', permissions); const mayViewPeriods = can('financePeriod', 'view', permissions);
  const canInput = can('financeTopUp', 'input', permissions); const canUpdate = can('financeTopUp', 'configure', permissions); const canVerify = can('financeTopUp', 'verify', permissions); const canViewEvidence = can('financeEvidence', 'view', permissions);
  const params = new URLSearchParams({ limit: String(limit), offset: String(offset), status, ...(periodId ? { periodId } : {}) });
  const queryParams = { limit, offset, status, periodId };
  const topUps = useQuery({ queryKey: queryKeys.financeTopUps(queryParams), queryFn: ({ signal }) => financeTopUpApi.list(params, signal), placeholderData: keepPreviousData });
  const sources = useQuery({ queryKey: queryKeys.financeCashSources(), queryFn: ({ signal }) => financeCashSourceApi.list('SEMUA', signal), enabled: mayViewSources });
  const pairs = useQuery({ queryKey: queryKeys.financeCashSourceComponents(), queryFn: ({ signal }) => financeCashSourceApi.listPairs('SEMUA', signal), enabled: mayViewSources });
  const components = useQuery({ queryKey: queryKeys.financeFundComponents(), queryFn: ({ signal }) => financeFundComponentApi.list('SEMUA', signal), enabled: mayViewComponents });
  const periods = useQuery({ queryKey: queryKeys.financePeriods(), queryFn: ({ signal }) => financePeriodApi.list('SEMUA', signal), enabled: mayViewPeriods });
  const references = { sources: sources.data?.items ?? [], pairs: pairs.data?.items ?? [], components: components.data?.items ?? [] };
  const canCreate = canInput && mayViewSources && mayViewComponents; const referenceError = sources.error ?? pairs.error ?? components.error;
  return <div className="page-stack finance-top-ups"><div className="page-heading"><div><span className="eyebrow">Finance F2-A4</span><h1>Top-up dana</h1><p>Root top-up, alokasi sumber–komponen, bukti typed, verifikasi checker berbeda, child penerimaan, dan full reversal atomik.</p></div>{canCreate && <button className="button primary" onClick={() => setForm('new')}>Buat draft top-up</button>}</div>
    <aside className="context-note"><strong>Payment dan transfer tetap tertutup</strong><span>Layar ini hanya mengelola top-up normalized. Tidak ada fallback ke transaksi legacy, payment, transfer internal, atau input saldo langsung.</span></aside>
    {!canCreate && canInput && <aside className="context-note"><strong>Pembuatan draft belum tersedia</strong><span>Hak lihat tempat penyimpanan dana dan peruntukan dana diperlukan agar alokasi memakai pilihan resmi, bukan kode teknis bebas.</span></aside>}
    <section className="panel"><div className="top-up-filters"><label className="field"><span>Status</span><select value={status} onChange={(event) => { setStatus(event.target.value); setOffset(0); }}>{['SEMUA', 'DRAFT', 'DIAJUKAN', 'DIVERIFIKASI', 'DITOLAK', 'DIBATALKAN', 'DIREVERSAL'].map((item) => <option key={item}>{item}</option>)}</select></label>{mayViewPeriods && <label className="field"><span>Periode</span><select value={periodId} onChange={(event) => { setPeriodId(event.target.value); setOffset(0); }}><option value="">Semua periode</option>{periods.data?.items.map((item: FinancePeriod) => <option key={item.id} value={item.id}>{item.weekStart} — {item.weekEnd}</option>)}</select></label>}</div>
      {topUps.isLoading ? <LoadingState label="Memuat top-up Finance" /> : topUps.isError ? <ErrorState error={topUps.error} onRetry={() => void topUps.refetch()} /> : !topUps.data?.items.length ? <EmptyState title="Belum ada top-up" detail="Ubah filter atau buat draft top-up pertama." /> : <div className="table-wrap"><table className="data-table"><thead><tr><th>Referensi / tanggal</th><th>Sumber tujuan</th><th>Nominal</th><th>Alokasi</th><th>Revision</th><th>Status</th><th>Aksi</th></tr></thead><tbody>{topUps.data.items.map((item) => {
        const source = references.sources.find((entry) => entry.id === item.destinationCashSourceId); const owner = item.createdBy === user?.id; const submittedBySelf = item.submittedBy === user?.id; const pendingReversal = item.reversal?.status === 'DIAJUKAN';
        return <tr key={item.id}><td data-label="Referensi"><strong>{item.externalReference}</strong><small className="table-secondary">{item.receivedDate}</small></td><td data-label="Sumber">{source ? <><strong>{source.code}</strong><small className="table-secondary">{source.displayName}</small></> : 'Label tidak tersedia'}</td><td data-label="Nominal"><strong>{rupiah(item.nominalRupiah)}</strong></td><td data-label="Alokasi">{item.allocations.length}<small className="table-secondary">revision {item.allocationRevision}</small></td><td data-label="Revision">{item.revision}</td><td data-label="Status"><StatusChip value={item.status} />{pendingReversal && <small className="table-secondary">Reversal menunggu verifikasi</small>}</td><td data-label="Aksi"><div className="category-actions"><button className="text-button" onClick={() => setDetail(item)}>Detail</button>{canViewEvidence && <button className="text-button" onClick={() => setEvidence({ kind: 'FINANCE_TOP_UP', id: item.id, label: item.externalReference })}>Bukti</button>}{owner && canUpdate && item.status === 'DRAFT' && <button className="text-button" onClick={() => setForm(item)}>Ubah</button>}{owner && canInput && item.status === 'DRAFT' && <button className="text-button" onClick={() => setAction({ record: item, kind: 'ajukan' })}>Ajukan</button>}{owner && canUpdate && ['DRAFT', 'DIAJUKAN'].includes(item.status) && <button className="text-button danger-text" onClick={() => setAction({ record: item, kind: 'batalkan' })}>Batalkan</button>}{canVerify && item.status === 'DIAJUKAN' && !owner && !submittedBySelf && <><button className="text-button" onClick={() => setAction({ record: item, kind: 'verifikasi' })}>Verifikasi</button><button className="text-button danger-text" onClick={() => setAction({ record: item, kind: 'tolak' })}>Tolak</button></>}{canInput && canUpdate && item.status === 'DIVERIFIKASI' && !item.reversal && <button className="text-button danger-text" onClick={() => setReversal(item)}>Ajukan reversal</button>}{pendingReversal && canViewEvidence && <button className="text-button" onClick={() => setEvidence({ kind: 'FINANCE_TOP_UP_REVERSAL', id: item.reversal!.id, label: `Reversal ${item.externalReference}` })}>Bukti reversal</button>}{pendingReversal && canVerify && item.reversal!.createdBy !== user?.id && <><button className="text-button" onClick={() => setReversalDecision({ reversal: item.reversal!, action: 'verifikasi' })}>Verifikasi reversal</button><button className="text-button danger-text" onClick={() => setReversalDecision({ reversal: item.reversal!, action: 'tolak' })}>Tolak reversal</button></>}</div></td></tr>;
      })}</tbody></table></div>}
      {topUps.data && <Pagination total={topUps.data.total} limit={limit} offset={offset} onChange={setOffset} onLimit={(value) => { setLimit(value); setOffset(0); }} />}
    </section>
    {referenceError && <div className="inline-alert" role="alert">Label referensi tidak lengkap: {errorMessage(referenceError)}</div>}
    {form && <TopUpForm record={form === 'new' ? undefined : form} references={references} onClose={() => setForm(undefined)} />}{detail && <TopUpDetail record={detail} references={references} onClose={() => setDetail(undefined)} />}{evidence && <FinanceEvidenceDialog parentKind={evidence.kind} parentId={evidence.id} parentLabel={evidence.label} onClose={() => setEvidence(undefined)} />}{action && <ActionDialog {...action} action={action.kind} onClose={() => setAction(undefined)} />}{reversal && <ReversalForm record={reversal} candidates={topUps.data?.items ?? []} onClose={() => setReversal(undefined)} />}{reversalDecision && <ReversalDecisionDialog {...reversalDecision} onClose={() => setReversalDecision(undefined)} />}
  </div>;
}
