import { SearchableSelect } from '../../shared/ui/SearchableSelect';
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { useDeferredValue, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ApiError, errorMessage, hetApi, makeIdempotencyKey, resourceApi } from '../../lib/api';
import type { DomainRecord } from '../../lib/contract';
import { can, canEditSalary, canViewSalary } from '../../lib/permissions';
import { queryClient, queryKeys } from '../../lib/query-client';
import { useSession } from '../../lib/session';
import { AsyncStatePlaceholder, formatCell } from './table-utils';
import { Pagination } from '../../shared/Pagination';
import { EmptyState, ErrorState } from '../../shared/AsyncState';
import { TableSkeleton } from '../../shared/RouteLoading';
import { SearchIcon } from '../../shared/SearchIcon';
import { RecordForm } from './RecordForm';
import type { ScreenAction, ScreenConfig } from './registry';
import { ActionDialog, type ActionSubmission } from './ActionDialog';
import { RecordDetail } from './RecordDetail';
import { ReceiptCorrectionDialog } from './ReceiptCorrectionDialog';
import { ReceiptQcDialog } from './ReceiptQcDialog';
import { SupplierClaimDialog } from './SupplierClaimDialog';
import { QcCorrectionDialog } from './QcCorrectionDialog';
import { ClaimReplacementDialog } from './ClaimReplacementDialog';
import { displayValue } from './reference-display';
import { ProtectedIdentityDialog } from '../fondasi/ProtectedIdentityDialog';
import { PayrollFinancialProfileDialog } from '../keuangan/PayrollFinancialProfileDialog';
import { settingLabel, settingValueLabel } from '../fondasi/setting-catalog';
import { ActionPopover, type ActionPopoverItem } from '../../shared/ui/ActionPopover';
import { BddOperationalDialog } from '../fondasi/BddOperationalDialog';

const queryFiltersByScreen: Record<string, readonly string[]> = {
  po: ['status', 'statusPenerimaan', 'statusPembayaran', 'pemasokId'],
  penerimaan: ['statusQc', 'poId'],
  klaim: ['status', 'overdue', 'poId'],
  'koreksi-qc': ['status'],
};

const queryFilterLabels: Record<string, string> = { status: 'Status', statusPenerimaan: 'Penerimaan', statusPembayaran: 'Pembayaran', statusQc: 'QC', pemasokId: 'Pemasok', poId: 'PO', overdue: 'Lewat tenggat' };
const queryFilterValues: Record<string, string> = { true: 'Ya', false: 'Tidak' };
function queryFilterValue(value: string) { return queryFilterValues[value] ?? value.toLowerCase().replaceAll('_', ' ').replace(/(^|\s)\S/g, (letter) => letter.toUpperCase()); }

export function OperationalPage({ screen }: { screen: ScreenConfig }) {
  const role = useSession((state) => state.user?.role);
  const [searchParams, setSearchParams] = useSearchParams();
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [limit, setLimit] = useState(10);
  const [offset, setOffset] = useState(0);
  const [period, setPeriod] = useState<'SEMUA' | 'AKTIF' | 'AKAN_DATANG' | 'RIWAYAT'>('SEMUA');
  const [showForm, setShowForm] = useState(false);
  const [editRecord,setEditRecord]=useState<DomainRecord|null>(null);
  const [selected, setSelected] = useState<DomainRecord | null>(null);
  const [openActionMenuId, setOpenActionMenuId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');
  const [feedbackTone, setFeedbackTone] = useState<'success' | 'error'>('success');
  const [pendingAction, setPendingAction] = useState<ScreenAction | null>(null);
  const [showDetail, setShowDetail] = useState(false);
  const [conflict, setConflict] = useState<DomainRecord | null>(null);
  const [identitySubject, setIdentitySubject] = useState<DomainRecord | null>(null);
  const [financialProfileEmployee, setFinancialProfileEmployee] = useState<DomainRecord | null>(null);
  const [bddIngredient, setBddIngredient] = useState<DomainRecord | null>(null);
  const linkedDetailId = searchParams.get('detail')?.trim() ?? '';
  const visibleColumns = screen.columns.filter((column) => column.sensitive !== 'salary' || canViewSalary(role));
  const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
  if (deferredQuery) params.set('q', deferredQuery);
  if (screen.sort) params.set('sort', screen.sort);
  if (screen.periodFilter && period !== 'SEMUA') params.set('periode', period);
  const allowedQueryFilters = queryFiltersByScreen[screen.key] ?? [];
  for (const key of allowedQueryFilters) {
    const value = searchParams.get(key);
    if (value) params.set(key, value);
  }
  const activeFilters = Object.fromEntries(allowedQueryFilters.flatMap((key) => {
    const value = searchParams.get(key);
    return value ? [[key, value]] : [];
  }));
  const queryState = useQuery({
    queryKey: queryKeys.screen(screen.key, { limit, offset, q: deferredQuery, sort: screen.sort, periode: screen.periodFilter ? period : undefined, ...activeFilters }),
    queryFn: ({ signal }) => resourceApi.list(screen.endpoint, params, signal),
    placeholderData: keepPreviousData,
  });
  const linkedDetail = useQuery({
    queryKey: ['detail', screen.key, linkedDetailId],
    queryFn: ({ signal }) => resourceApi.detail(screen.endpoint, linkedDetailId, signal),
    enabled: Boolean(linkedDetailId),
  });
  useEffect(() => {
    if (!linkedDetail.data) return;
    setSelected(linkedDetail.data);
    setShowDetail(true);
  }, [linkedDetail.data]);
  useEffect(() => {
    if (linkedDetail.error) { setFeedbackTone('error'); setFeedback(errorMessage(linkedDetail.error)); }
  }, [linkedDetail.error]);
  const actionMutation = useMutation({
    mutationFn: ({ record, action, submission }: { record: DomainRecord; action: ScreenAction; submission: ActionSubmission }) => {
      const body: Record<string, unknown> = { ...submission.data, ...(submission.reason ? { alasan: submission.reason } : {}), ...(submission.evidenceKey ? { bukti: submission.evidenceKey } : {}), ...(action.requiresVersion ? { parentVersion: record.version } : {}), ...(['qc', 'koreksi'].includes(action.key) && submission.data.parentVersion==null ? { parentVersion: record.version } : {}) };
      if (action.qcCorrection && typeof body.qcId === 'string') { const qcId=body.qcId; delete body.qcId; return resourceApi.customAction(`${screen.endpoint}/${record.id}/qc/${qcId}/koreksi`, body); }
      if (action.claimReplacement) return resourceApi.customAction(`${screen.endpoint}/${record.id}/penggantian`, body);
      return resourceApi.action(screen.endpoint, record.id, action.key, body);
    },
    onSuccess: (result, variables) => {
      setFeedbackTone('success'); setFeedback(`${variables.action.label} berhasil disimpan.`);
      setPendingAction(null);
      setSelected(result);
      void queryClient.invalidateQueries({ queryKey: ['screen', screen.key] });
      void queryClient.invalidateQueries({ queryKey: ['detail', screen.key, variables.record.id] });
    },
    onError: (error) => { if (error instanceof ApiError && error.code === 'KONFLIK_VERSI' && error.body.latest) setConflict(error.body.latest); setFeedbackTone('error'); setFeedback(errorMessage(error)); },
  });
  const hetSyncMutation = useMutation({
    mutationFn: (idempotencyKey: string) => hetApi.sync(idempotencyKey),
    onSuccess: (result) => {
      setFeedbackTone('success'); setFeedback(result.sudahDiproses
        ? `HET periode ${result.periodeSumber} sudah tersinkron. Tidak ada versi baru.`
        : `Sinkronisasi HET selesai: ${result.jumlahDipublikasikan} dari ${result.jumlahDitemukan} data dipublikasikan.`);
      void queryClient.invalidateQueries({ queryKey: ['screen', screen.key] });
    },
    onError: (error) => { setFeedbackTone('error'); setFeedback(errorMessage(error)); },
  });

  async function performAction(record: DomainRecord, action: ScreenAction) {
    setOpenActionMenuId(null);
    setSelected(record);
    if (action.receiptCorrection || action.receiptQc || action.supplierClaim || action.qcCorrection) {
      try {
        const detail = await resourceApi.detail(screen.endpoint, record.id);
        setSelected(detail);
      } catch (error) {
        setFeedbackTone('error'); setFeedback(errorMessage(error));
        return;
      }
    }
    setPendingAction(action);
  }

  async function editSalary(record: DomainRecord) {
    setOpenActionMenuId(null);
    if (!canEditSalary(role)) return;
    const input = window.prompt('Nominal gaji baru (rupiah):', String(record.gajiRupiah ?? ''));
    if (!input || !/^\d+$/.test(input)) return;
    try {
      await resourceApi.patch(screen.endpoint, record.id, record.version ?? 1, { gajiRupiah: Number(input) });
      setFeedbackTone('success'); setFeedback('Nominal gaji berhasil diperbarui. Akses ini dicatat di audit log server.');
      void queryClient.invalidateQueries({ queryKey: ['screen', screen.key] });
    } catch (error) { setFeedbackTone('error'); setFeedback(errorMessage(error)); }
  }

  const permissions = useSession((state) => state.user?.permissions);
  const settingValueScreen = screen.key === 'setting' || screen.key === 'stock-minimum';
  const canCreate = !settingValueScreen && !screen.readOnlyReason && !!screen.fields && (can(screen.permission, 'input', permissions) || can(screen.permission, 'configure', permissions));
  const mutationAction = screen.recordMutation === 'PATCH' ? 'configure' : 'input';
  const canMutateRecord = Boolean(!screen.readOnlyReason && (screen.recordMutation || settingValueScreen) && can(screen.permission, settingValueScreen ? 'configure' : mutationAction, permissions));
  const canManageIdentity = screen.key === 'pegawai' && Boolean(
    can('protectedIdentity', 'view', permissions) || can('protectedIdentity', 'input', permissions) ||
    can('protectedIdentity', 'configure', permissions) || can('protectedIdentity', 'verify', permissions) || can('identityReveal', 'view', permissions),
  );
  const canManageFinancialProfile = screen.key === 'pegawai' && Boolean(
    can('financialProfile', 'view', permissions) || can('financialProfile', 'input', permissions) ||
    can('financialProfile', 'configure', permissions) || can('financialProfile', 'verify', permissions) || can('financialProfileReveal', 'view', permissions),
  );
  const canManageBdd = screen.key === 'bahan' && can('master', 'view', permissions) && can('master', 'input', permissions);
  const recordIsReadOnly = (record: DomainRecord) => Boolean(screen.recordReadOnlyWhen?.values.includes(String(record[screen.recordReadOnlyWhen.field])));
  const actionsFor = (record: DomainRecord) => screen.readOnlyReason || recordIsReadOnly(record) ? [] : screen.actions?.filter((action) =>
    (!action.recordStatuses || action.recordStatuses.includes(String(record.recordStatus ?? record.status))) &&
    (!action.visibleWhen || action.visibleWhen.values.includes(String(record[action.visibleWhen.field]))) &&
    (can(screen.permission, action.permission, permissions) || action.alternativePermissions?.some((permission) => can(screen.permission, permission, permissions)))) ?? [];
  const recordLabel = (record: DomainRecord) => String(record.nama ?? record.bahanNama ?? record.nomor ?? record.judul ?? record.kelompok ?? 'catatan terpilih');
  const closeDetail = () => {
    setShowDetail(false);
    if (!searchParams.has('detail')) return;
    const next = new URLSearchParams(searchParams);
    next.delete('detail');
    setSearchParams(next, { replace: true });
  };
  return <div className="page-stack">
    <div className="page-heading"><div><span className="eyebrow">{screen.group}</span><h1>{screen.title}</h1><p>{screen.description}</p></div><div className="heading-actions">{queryState.isFetching && !queryState.isLoading && <span className="refreshing"><span className="spinner small" /> Memperbarui</span>}{screen.syncHet && <button type="button" className="button" disabled={hetSyncMutation.isPending} onClick={() => { setFeedback(''); hetSyncMutation.mutate(makeIdempotencyKey()); }}>{hetSyncMutation.isPending ? <><span className="spinner small" /> Menyinkronkan...</> : <><span aria-hidden="true">↻</span> Sinkronkan HET</>}</button>}{canCreate && <button className="button primary" onClick={() => setShowForm(true)}>+ {screen.createLabel ?? 'Data baru'}</button>}</div></div>
    <section className={`panel ${openActionMenuId ? 'action-menu-open' : ''}`}>
      <div className="list-toolbar"><label className="search-box"><SearchIcon /><input aria-label={`Cari ${screen.title}`} placeholder={`Cari ${screen.title.toLowerCase()}...`} value={query} onChange={(event) => { setQuery(event.target.value); setOffset(0); }} /></label>{screen.periodFilter && <label className="compact-filter"><span>Periode</span><SearchableSelect aria-label="Filter periode jadwal" value={period} onChange={(event) => { setPeriod(event.target.value as typeof period); setOffset(0); }}><option value="SEMUA">Semua periode</option><option value="AKTIF">Sedang aktif</option><option value="AKAN_DATANG">Akan datang</option><option value="RIWAYAT">Riwayat</option></SearchableSelect></label>}<button className="button compact" onClick={() => void queryState.refetch()}>Muat ulang</button></div>
      {(Object.keys(activeFilters).length > 0 || (screen.periodFilter && period !== 'SEMUA')) && <div className="active-filter-bar" aria-label="Filter aktif"><strong>Filter aktif</strong>{screen.periodFilter && period !== 'SEMUA' && <button type="button" onClick={() => { setPeriod('SEMUA'); setOffset(0); }}>Periode: {queryFilterValue(period)} <span aria-hidden="true">×</span></button>}{Object.entries(activeFilters).map(([key, value]) => <button type="button" key={key} onClick={() => { const next = new URLSearchParams(searchParams); next.delete(key); setSearchParams(next, { replace: true }); setOffset(0); }}>{queryFilterLabels[key] ?? key}: {queryFilterValue(value)} <span aria-hidden="true">×</span></button>)}<button type="button" className="clear" onClick={() => { const next = new URLSearchParams(searchParams); allowedQueryFilters.forEach((key) => next.delete(key)); setSearchParams(next, { replace: true }); setPeriod('SEMUA'); setOffset(0); }}>Hapus semua</button></div>}
      {queryState.isLoading ? <TableSkeleton columns={Math.min(visibleColumns.length + 1, 6)} /> : queryState.error ? <ErrorState error={queryState.error} onRetry={() => void queryState.refetch()} /> : !queryState.data?.items.length ? <EmptyState detail="Ubah filter atau tambahkan data pertama sesuai kewenangan Anda." /> : <div className="data-content-enter">
        <div className="table-wrap"><table className="data-table"><thead><tr>{visibleColumns.map((column) => <th key={column.key}>{column.label}</th>)}<th className="action-column"><span className="sr-only">Aksi</span></th></tr></thead><tbody>{queryState.data.items.map((record) => {
          const availableActions = actionsFor(record);
          const menuOpen = openActionMenuId === record.id;
          const menuItems: ActionPopoverItem[] = [
            { id: 'detail', label: 'Lihat detail', onAction: () => { setSelected(record); setShowDetail(true); } },
            ...(canMutateRecord && !recordIsReadOnly(record) ? [{ id: 'edit', label: screen.updateLabel ?? (screen.recordMutation === 'VERSION' && String(record.recordStatus ?? record.status) !== 'DRAFT' ? 'Versi baru' : 'Ubah data'), onAction: () => setEditRecord(record) }] : []),
            ...(canManageBdd ? [{ id: 'bdd-operasional', label: 'Atur BDD operasional', onAction: () => setBddIngredient(record) }] : []),
            ...(screen.key === 'pegawai' && canEditSalary(role) ? [{ id: 'salary', label: 'Ubah gaji', onAction: () => void editSalary(record) }] : []),
            ...(canManageIdentity ? [{ id: 'identity', label: 'Kelola NIK/NIP', onAction: () => setIdentitySubject(record) }] : []),
            ...(canManageFinancialProfile ? [{ id: 'financial-profile', label: 'Kelola rekening penggajian', onAction: () => setFinancialProfileEmployee(record) }] : []),
            ...availableActions.map((action) => ({ id: `action-${action.key}`, label: action.label, tone: action.tone === 'danger' ? 'danger' as const : 'default' as const, isDisabled: actionMutation.isPending, onAction: () => void performAction(record, action) })),
          ];
          return <tr key={record.id} className={menuOpen ? 'actions-open' : ''}>{visibleColumns.map((column) => <td key={column.key} data-label={column.label}>{column.format === 'settingName' ? String(record.nama ?? settingLabel(record.key)) : column.format === 'settingValue' ? settingValueLabel(record.value ?? record.nilai, record.key ?? record.nama) : formatCell(displayValue(record, column.key), column.format, column.key)}</td>)}<td className="action-cell" data-label="Aksi"><div className="row-actions">
            <ActionPopover triggerLabel={`Buka aksi untuk ${recordLabel(record)}`} menuLabel={`Aksi untuk ${recordLabel(record)}`} items={menuItems} note={recordIsReadOnly(record) ? screen.recordReadOnlyWhen?.reason : undefined} isOpen={menuOpen} onOpenChange={(open) => setOpenActionMenuId(open ? record.id : null)} />
          </div></td></tr>;
        })}</tbody></table></div>
        <Pagination total={queryState.data.total} limit={limit} offset={offset} onChange={setOffset} onLimit={(next) => { setLimit(next); setOffset(0); }} />
      </div>}
    </section>
    {(screen.readOnlyReason || screen.note) && <aside className="context-note"><strong>{screen.readOnlyReason ? 'Fitur belum diaktifkan' : 'Catatan operasional'}</strong><span>{screen.readOnlyReason ?? screen.note}</span></aside>}
    {feedback && <div className={`toast ${feedbackTone === 'error' ? 'bad' : ''}`} role={feedbackTone === 'error' ? 'alert' : 'status'}><span>{feedback}</span><button aria-label="Tutup pesan" onClick={() => setFeedback('')}>×</button></div>}
    {showForm && <RecordForm screen={screen} onCancel={() => setShowForm(false)} onSaved={() => { setShowForm(false); setFeedbackTone('success'); setFeedback('Data berhasil disimpan.'); void queryClient.invalidateQueries({ queryKey: ['screen', screen.key] }); }} />}
    {editRecord&&<RecordForm screen={screen.recordMutation === 'VERSION' && String(editRecord.recordStatus ?? editRecord.status) === 'DRAFT' ? { ...screen, recordMutation: 'PATCH', updateLabel: 'Ubah draft' } : screen} record={editRecord} onCancel={()=>setEditRecord(null)} onSaved={()=>{setEditRecord(null);setSelected(null);setFeedbackTone('success');setFeedback(screen.updateLabel?`${screen.updateLabel} berhasil disimpan sebagai versi baru.`:screen.recordMutation==='VERSION'&&String(editRecord.recordStatus??editRecord.status)!=='DRAFT'?'Versi baru berhasil disimpan.':'Data berhasil diperbarui.');void queryClient.invalidateQueries({queryKey:['screen',screen.key]});}}/>}
    {selected && pendingAction && (pendingAction.receiptCorrection ? <ReceiptCorrectionDialog record={selected} pending={actionMutation.isPending} onCancel={() => setPendingAction(null)} onSubmit={(submission) => actionMutation.mutate({ record: selected, action: pendingAction, submission })} /> : pendingAction.receiptQc ? <ReceiptQcDialog record={selected} pending={actionMutation.isPending} onCancel={() => setPendingAction(null)} onSubmit={(submission) => actionMutation.mutate({ record: selected, action: pendingAction, submission })} /> : pendingAction.supplierClaim ? <SupplierClaimDialog record={selected} pending={actionMutation.isPending} onCancel={() => setPendingAction(null)} onSubmit={(submission) => actionMutation.mutate({ record: selected, action: pendingAction, submission })} /> : pendingAction.claimReplacement ? <ClaimReplacementDialog claim={selected} pending={actionMutation.isPending} onCancel={() => setPendingAction(null)} onSubmit={(submission) => actionMutation.mutate({ record: selected, action: pendingAction, submission })} /> : pendingAction.qcCorrection ? <QcCorrectionDialog record={selected} pending={actionMutation.isPending} onCancel={() => setPendingAction(null)} onSubmit={(submission) => actionMutation.mutate({ record: selected, action: pendingAction, submission })} /> : <ActionDialog record={selected} action={pendingAction} pending={actionMutation.isPending} onCancel={() => setPendingAction(null)} onSubmit={(submission) => actionMutation.mutate({ record: selected, action: pendingAction, submission })} />)}
    {conflict && <div className="dialog-backdrop"><section className="dialog" role="alertdialog"><div className="dialog-header"><div><span className="eyebrow">Konflik versi</span><h2>Data server sudah berubah</h2></div></div><p>Versi terbaru: {conflict.version}. Status: {String(conflict.status ?? conflict.recordStatus)}.</p><p>Muat ulang progres, sesuaikan jumlah, lalu kirim ulang sebagai operasi baru.</p><div className="dialog-actions"><button className="button primary" onClick={() => { setConflict(null); setPendingAction(null); void queryState.refetch(); }}>Muat progres terbaru</button></div></section></div>}
    {selected && showDetail && <RecordDetail screen={screen} record={selected} onClose={closeDetail} />}
    {identitySubject && <ProtectedIdentityDialog subject={identitySubject} onClose={() => setIdentitySubject(null)} />}
    {financialProfileEmployee && <PayrollFinancialProfileDialog employee={financialProfileEmployee} onClose={() => setFinancialProfileEmployee(null)} />}
    {bddIngredient && <BddOperationalDialog ingredient={{ bahanId: bddIngredient.id, bahanNama: String(bddIngredient.nama ?? 'Bahan'), bddReferensiPersen: String(bddIngredient.bddPersen ?? '') }} effectiveDate={jakartaDate()} onClose={() => setBddIngredient(null)} onSaved={(record) => { setBddIngredient(null); setFeedbackTone('success'); setFeedback(`BDD operasional ${record.bahanNama} versi ${record.version} berhasil disimpan.`); void queryClient.invalidateQueries({ queryKey: ['screen', screen.key] }); }} />}
    <AsyncStatePlaceholder />
  </div>;
}

function jakartaDate(now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}
