import { isPositiveDecimal } from '../../shared/decimal';
import { SearchableSelect } from '../../shared/ui/SearchableSelect';
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { useDeferredValue, useEffect, useState } from 'react';
import { Link, useLocation, useOutletContext, useSearchParams } from 'react-router-dom';
import { PoNeedSelection, poDraftRows } from './PoNeedSelection';
import { useListPosition, restoreSearch } from './useListPosition';
import { screens } from './registry';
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
import { RecordDetail, NutritionLimits, ScheduleMenuList } from './RecordDetail';
import { Dialog } from '../../shared/ui/Dialog';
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
import { mixedUnits, OrderCard, RecordCard, useRecordView, ViewSwitch } from './RecordViews';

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
  const location = useLocation();
  const recordView = useRecordView(screen.key);
  const needsPage = screen.key === 'kebutuhan';
  const published = needsPage && searchParams.get('sumber') === 'publikasi';
  const poScreen = screens.find((item) => item.key === 'po')!;
  const [draftNeeds, setDraftNeeds] = useState<DomainRecord[]>([]);
  const [query, setQuery] = useState(() => restoreSearch(location.state?.listPosition));
  const deferredQuery = useDeferredValue(query);
  const [limit, setLimit] = useState(() => [25, 50].includes(Number(searchParams.get('limit'))) ? Number(searchParams.get('limit')) : 10);
  const [offset, setOffset] = useState(() => Math.max(0, Number.parseInt(searchParams.get('offset') ?? location.state?.listPosition?.offset ?? '0', 10) || 0));
  const initialPeriod = searchParams.get('periode');
  const [period, setPeriod] = useState<'SEMUA' | 'AKTIF' | 'AKAN_DATANG' | 'RIWAYAT'>(initialPeriod === 'AKTIF' || initialPeriod === 'AKAN_DATANG' || initialPeriod === 'RIWAYAT' ? initialPeriod : 'SEMUA');
  useEffect(() => {
    const next = new URLSearchParams(searchParams);
    if (limit !== 10) next.set('limit', String(limit)); else next.delete('limit');
    if (offset && !query) next.set('offset', String(offset)); else next.delete('offset');
    if (screen.periodFilter && period !== 'SEMUA') next.set('periode', period); else next.delete('periode');
    if (next.toString() !== searchParams.toString()) setSearchParams(next, { replace: true, state: location.state });
  }, [limit, offset, period, query, screen.periodFilter, searchParams, setSearchParams]);
  const [showForm, setShowForm] = useState(false);
  const [copyId, setCopyId] = useState('');
  const [copySource, setCopySource] = useState<DomainRecord>();
  const preview = useQuery({
    queryKey: ['copy-preview', screen.key, copyId], enabled: Boolean(copyId),
    queryFn: ({ signal }) => resourceApi.detail(screen.endpoint, copyId, signal),
  });
  const [editRecord,setEditRecord]=useState<DomainRecord|null>(null);
  const [selected, setSelected] = useState<DomainRecord | null>(null);
  const [openActionMenuId, setOpenActionMenuId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');
  const [feedbackTone, setFeedbackTone] = useState<'success' | 'error'>('success');
  const [pendingAction, setPendingAction] = useState<ScreenAction | null>(null);
  const [showDetail, setShowDetail] = useState(false);
  const setDetail = useOutletContext<((open: boolean) => void) | null>();
  useEffect(() => {
    if (typeof setDetail !== 'function' || !showDetail) return;
    setDetail(true);
    return () => setDetail(false);
  }, [showDetail, setDetail]);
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
    queryKey: queryKeys.screen(screen.key, { limit, offset, q: deferredQuery, sort: screen.sort, periode: screen.periodFilter ? period : undefined, ...activeFilters, ...(needsPage && { published }) }),
    queryFn: ({ signal }) => resourceApi.list(published ? '/pengadaan/kebutuhan-terpublikasi' : screen.endpoint, params, signal),
    placeholderData: keepPreviousData,
  });
  const [actionLoading, setActionLoading] = useState(false);
  useEffect(() => {
    if (!queryState.data || queryState.isFetching || queryState.isPlaceholderData || !offset || offset < queryState.data.total) return;
    setOffset(Math.max(0, Math.floor((queryState.data.total - 1) / limit) * limit));
  }, [queryState.data, queryState.isFetching, queryState.isPlaceholderData, offset, limit]);
  const { table, remember, capture } = useListPosition(offset, query, Boolean(actionLoading || showDetail || editRecord || pendingAction || copyId || showForm || identitySubject || financialProfileEmployee || bddIngredient || draftNeeds.length), !queryState.isFetching && !queryState.isPlaceholderData && !queryState.error);
  const linkedDetail = useQuery({
    queryKey: ['detail', screen.key, linkedDetailId],
    queryFn: ({ signal }) => resourceApi.detail(screen.endpoint, linkedDetailId, signal),
    enabled: Boolean(linkedDetailId),
  });
  useEffect(() => {
    if (!linkedDetail.data) return;
    const linkedAction = searchParams.get('tindakan');
    if (linkedAction && ['penerimaan', 'klaim'].includes(screen.key)) {
      const action = actionsFor(linkedDetail.data).find((item) => item.key === linkedAction && (item.key === 'penggantian' || (item.key === 'qc' && linkedDetail.data?.statusQc === 'MENUNGGU_QC')));
      const next = new URLSearchParams(searchParams); next.delete('detail'); next.delete('tindakan');
      setSearchParams(next, { replace: true });
      if (action) { setSelected(linkedDetail.data); setPendingAction(action); return; }
      setFeedbackTone('error'); setFeedback('Tindakan tidak tersedia untuk status atau izin saat ini.'); return;
    }
    setSelected(linkedDetail.data);
    setShowDetail(true);
  }, [linkedDetail.data, linkedDetailId]);
  useEffect(() => {
    if (linkedDetail.error) { setFeedbackTone('error'); setFeedback(errorMessage(linkedDetail.error)); }
  }, [linkedDetail.error]);
  const actionMutation = useMutation({
    mutationFn: ({ record, action, submission }: { record: DomainRecord; action: ScreenAction; submission: ActionSubmission }) => {
      const body: Record<string, unknown> = { ...submission.data, ...(submission.reason ? { alasan: submission.reason } : {}), ...(submission.evidenceKey ? { bukti: submission.evidenceKey } : {}), ...(action.requiresVersion ? { parentVersion: record.version } : {}), ...(['qc', 'koreksi'].includes(action.key) && submission.data.parentVersion==null ? { parentVersion: record.version } : {}) };
      if (action.qcCorrection && typeof body.qcId === 'string') { const qcId=body.qcId; delete body.qcId; return resourceApi.customAction(`${screen.endpoint}/${record.id}/qc/${qcId}/koreksi`, body); }
      if (action.claimReplacement) return resourceApi.customAction(`${screen.endpoint}/${record.id}/penggantian`, body);
      if (screen.key === 'po' && action.key === 'setujui') body.parentVersion = record.version;
      return resourceApi.action(screen.endpoint, record.id, action.key, body);
    },
    onSuccess: (result, variables) => {
      setFeedbackTone('success'); setFeedback(`${variables.action.label} berhasil disimpan.`);
      setPendingAction(null);
      setSelected(result);
      void queryClient.invalidateQueries({ queryKey: ['screen', screen.key] });
      void queryClient.invalidateQueries({ queryKey: ['detail', screen.key, variables.record.id] });
      if (screen.key === 'po') {
        void queryClient.invalidateQueries({ queryKey: ['screen', 'kebutuhan'] });
        void queryClient.invalidateQueries({ queryKey: ['po-needs'] });
        void queryClient.invalidateQueries({ queryKey: ['history', 'po', variables.record.id] });
      }
      if (screen.key === 'langsung' || screen.key === 'persetujuan' || screen.key === 'penerimaan') {
        void queryClient.invalidateQueries({ queryKey: ['screen', 'batch'] });
        void queryClient.invalidateQueries({ queryKey: ['lookup', '/gudang/batch'] });
        void queryClient.invalidateQueries({ queryKey: ['screen', 'persetujuan'] });
      }
      if (screen.key === 'langsung' || screen.key === 'persetujuan') {
        void queryClient.invalidateQueries({ queryKey: ['screen', 'langsung'] });
        void queryClient.invalidateQueries({ queryKey: ['keuangan', 'payment', 'sumber', 'langsung'] });
      }
      if (screen.key === 'penerimaan' || screen.key === 'klaim') {
        void queryClient.invalidateQueries({ queryKey: ['detail', 'invoice'] });
        void queryClient.invalidateQueries({ queryKey: ['spm', 'detail'] });
        void queryClient.invalidateQueries({ queryKey: ['po-progress'] });
        void queryClient.invalidateQueries({ queryKey: ['screen', 'po'] });
        void queryClient.invalidateQueries({ queryKey: ['detail', 'po'] });
      }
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
    setActionLoading(true);
    setSelected(record);
    if (screen.key === 'po' && action.key === 'setujui') {
      try { setSelected(await resourceApi.poApprovalPreview(record.id)); }
      catch (error) { setFeedbackTone('error'); setFeedback(errorMessage(error)); setActionLoading(false); return; }
    } else if (action.receiptCorrection || action.receiptQc || action.supplierClaim || action.qcCorrection) {
      try {
        const detail = await resourceApi.detail(screen.endpoint, record.id);
        setSelected(detail);
      } catch (error) {
        setFeedbackTone('error'); setFeedback(errorMessage(error));
        setActionLoading(false);
        return;
      }
    }
    setPendingAction(action);
    setActionLoading(false);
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
  const receiptPoId = screen.key === 'penerimaan' && canCreate && searchParams.get('baru') === '1' ? searchParams.get('poId') : null;
  const receiptSource = useQuery({ queryKey: ['receipt-po', receiptPoId], enabled: Boolean(receiptPoId), queryFn: ({ signal }) => resourceApi.detail('/pengadaan/po', receiptPoId!, signal), staleTime: 0, refetchOnWindowFocus: false });
  const receiptIngredient = searchParams.get('bahanId');
  const receiptRows = Array.isArray(receiptSource.data?.receiptProgress) ? receiptSource.data.receiptProgress.filter((item) => !receiptIngredient || item.bahanId === receiptIngredient) : [];
  const closeReceipt = () => {
    const next = new URLSearchParams(searchParams); next.delete('baru'); next.delete('bahanId'); setSearchParams(next, { replace: true });
  };
  const mutationAction = screen.recordMutation === 'PATCH' && screen.key !== 'po' ? 'configure' : 'input';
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
    (screen.key !== 'persetujuan' || record.jenis !== 'PENGADAAN_LANGSUNG' || can('directPurchase', 'approve', permissions)) &&
    (action.key !== 'qc' || record.statusQc === 'MENUNGGU_QC') &&
    (!action.recordStatuses || action.recordStatuses.includes(String(record.recordStatus ?? record.status))) &&
    (!action.visibleWhen || action.visibleWhen.values.includes(String(record[action.visibleWhen.field]))) &&
    (can(screen.permission, action.permission, permissions) || action.alternativePermissions?.some((permission) => can(screen.permission, permission, permissions)))) ?? [];
  const recordLabel = (record: DomainRecord) => screen.key === 'target-gizi'
    ? String(record.profilPorsiNama ?? screen.title)
      : String(record.nama ?? record.bahanNama ?? record.nomor ?? record.nomorPo ?? record.judul ?? record.kelompok ?? record.komoditas ?? record.ringkas ?? record.titik ?? record.batch ?? screen.title);
  const renderRecord = (record: DomainRecord) => {
    const availableActions = actionsFor(record);
    const menuOpen = openActionMenuId === record.id;
    const openDetail = () => { setSelected(record); setShowDetail(true); };
    const menuItems: ActionPopoverItem[] = [
      { id: 'detail', label: 'Lihat detail', onAction: openDetail },
      ...(canCreate && ['jadwal-menu', 'target-gizi'].includes(screen.key) ? [{ id: 'copy', label: screen.key === 'jadwal-menu' ? 'Salin jadwal ke draf' : 'Salin kebutuhan gizi', onAction: () => setCopyId(record.id) }] : []),
      ...(canMutateRecord && !recordIsReadOnly(record) && (screen.key !== 'po' || (record.recordStatus ?? record.status) === 'DRAFT') ? [{ id: 'edit', label: screen.updateLabel ?? (screen.recordMutation === 'VERSION' && String(record.recordStatus ?? record.status) !== 'DRAFT' ? 'Versi baru' : 'Ubah data'), onAction: () => {
        if (screen.key !== 'po') { setEditRecord(record); return; }
        void resourceApi.detail(screen.endpoint, record.id).then(setEditRecord).catch((error) => { setFeedbackTone('error'); setFeedback(errorMessage(error)); });
      } }] : []),
      ...(canManageBdd ? [{ id: 'bdd-operasional', label: 'Atur BDD operasional', onAction: () => setBddIngredient(record) }] : []),
      ...(screen.key === 'pegawai' && canEditSalary(role) ? [{ id: 'salary', label: 'Ubah gaji', onAction: () => void editSalary(record) }] : []),
      ...(canManageIdentity ? [{ id: 'identity', label: 'Kelola NIK/NIP', onAction: () => setIdentitySubject(record) }] : []),
      ...(canManageFinancialProfile ? [{ id: 'financial-profile', label: 'Kelola rekening penggajian', onAction: () => setFinancialProfileEmployee(record) }] : []),
      ...availableActions.map((action) => ({ id: `action-${action.key}`, label: action.label, tone: action.tone === 'danger' ? 'danger' as const : 'default' as const, isDisabled: actionMutation.isPending, onAction: () => void performAction(record, action) })),
    ];
    const actions = <ActionPopover triggerLabel={`Buka aksi untuk ${recordLabel(record)}`} menuLabel={`Aksi untuk ${recordLabel(record)}`} items={menuItems.map(item => ({ ...item, onAction: () => { remember(record.id); item.onAction(); } }))} note={recordIsReadOnly(record) ? screen.recordReadOnlyWhen?.reason : undefined} isOpen={menuOpen} onOpenChange={(open) => { if (open) capture(record.id); setOpenActionMenuId(open ? record.id : null); }} />;
    const order = screen.key === 'po' || screen.key === 'penerimaan';
    const mixed = order && mixedUnits(record);
    const cell = (column: typeof visibleColumns[number]) => {
      if (column.key === 'jenisTenaga') return record.jenisTenaga === 'RELAWAN' ? 'Relawan' : record.jenisTenaga === 'PEGAWAI' ? 'Pegawai' : 'Perlu konfirmasi';
      if (mixed && ['progresPenerimaan', 'progresQc', 'jumlahMenungguQc', 'jumlahDitolakQc', 'qcPassedQuantity', 'qcRejectedQuantity'].includes(column.key)) return 'Per bahan';
      if (['nomor', 'nomorPo', 'kode', 'kodeInternal', 'kodeBatch', 'npwp', 'nomorBukti', 'batch'].includes(column.key)) return String(record[column.key] ?? '—');
      if (column.key === 'saldo' && screen.key === 'batch' && record.uom && record.saldo != null) return `${record.saldo} ${record.uom}`;
      if (column.format === 'settingName') return String(record.nama ?? settingLabel(record.key));
      if (column.format === 'settingValue') return settingValueLabel(record.value ?? record.nilai, record.key ?? record.nama);
      return formatCell(displayValue(record, column.key), column.format, column.key);
    };
    if (recordView.grid) {
      const onDetail = () => { capture(record.id, true); remember(record.id); openDetail(); };
      return order ? <OrderCard key={record.id} record={record} receipt={screen.key === 'penerimaan'} actions={actions} onDetail={onDetail} />
        : <RecordCard key={record.id} record={record} columns={visibleColumns} cell={cell} label={recordLabel(record)} actions={actions} onDetail={onDetail} />;
    }
    return <tr key={record.id} data-record={record.id} className={menuOpen ? 'actions-open' : ''}>{visibleColumns.map((column) => <td key={column.key} data-label={column.label} data-column={column.key} data-format={column.format}>{cell(column)}</td>)}<td className="action-cell" data-label="Aksi"><div className="row-actions">{actions}</div></td></tr>;
  };
  const closeDetail = () => {
    setShowDetail(false);
    if (!searchParams.has('detail')) return;
    const next = new URLSearchParams(searchParams);
    next.delete('detail');
    setSearchParams(next, { replace: true });
  };
  return <div className={`page-stack${recordView.enabled ? ' record-views' : ''}`}>
    <div className="page-heading"><div><span className="eyebrow">{screen.group}</span><h1>{screen.title}</h1>{recordView.enabled ? <details className="page-guide"><summary>Petunjuk</summary><p>{screen.description}</p></details> : <p>{screen.description}</p>}</div><div className="heading-actions">{screen.key==='invoice' && <Link className="button" to="/keuangan/spm">SPM pemasok</Link>}{queryState.isFetching && !queryState.isLoading && <span className="refreshing"><span className="spinner small" /> Memperbarui</span>}{screen.syncHet && <button type="button" className="button" disabled={hetSyncMutation.isPending} onClick={() => { setFeedback(''); hetSyncMutation.mutate(makeIdempotencyKey()); }}>{hetSyncMutation.isPending ? <><span className="spinner small" /> Menyinkronkan...</> : <><span aria-hidden="true">↻</span> Sinkronkan HET</>}</button>}{canCreate && <button className="button primary" onClick={() => setShowForm(true)}>+ {screen.createLabel ?? 'Data baru'}</button>}</div></div>
    <section className={`panel ${openActionMenuId ? 'action-menu-open' : ''}`}>
      {needsPage && <div className="po-need-tabs" role="group" aria-label="Sumber kebutuhan">{['Manual','Publikasi food cost'].map((label, index) => <button key={label} className="button" type="button" aria-pressed={published === Boolean(index)} onClick={() => {
        if (published === Boolean(index)) return;
        const next = new URLSearchParams(searchParams); if (index) next.set('sumber', 'publikasi'); else next.delete('sumber');
        next.delete('offset'); setOffset(0); setQuery(''); setSearchParams(next, { replace: true });
      }}>{label}</button>)}<span>Draf belum mengurangi sisa kebutuhan.</span></div>}
      <div className="list-toolbar"><label className="search-box"><SearchIcon /><input aria-label={`Cari ${screen.title}`} placeholder={`Cari ${screen.title.toLowerCase()}...`} value={query} onChange={(event) => { setQuery(event.target.value); setOffset(0); }} /></label>{screen.periodFilter && <label className="compact-filter"><span>Periode</span><SearchableSelect aria-label="Filter periode jadwal" value={period} onChange={(event) => { setPeriod(event.target.value as typeof period); setOffset(0); }}><option value="SEMUA">Semua periode</option><option value="AKTIF">Sedang aktif</option><option value="AKAN_DATANG">Akan datang</option><option value="RIWAYAT">Riwayat</option></SearchableSelect></label>}<button className="button compact" onClick={() => void queryState.refetch()}>Muat ulang</button>{recordView.enabled && <ViewSwitch {...recordView} />}</div>
      {(Object.keys(activeFilters).length > 0 || query || (screen.periodFilter && period !== 'SEMUA')) && <div className="active-filter-bar" aria-label="Filter aktif"><strong>Filter aktif</strong>{query && <button type="button" onClick={() => { setQuery(''); setOffset(0); }}>Pencarian <span aria-hidden="true">x</span></button>}{screen.periodFilter && period !== 'SEMUA' && <button type="button" onClick={() => { setPeriod('SEMUA'); setOffset(0); }}>Periode: {queryFilterValue(period)} <span aria-hidden="true">×</span></button>}{Object.entries(activeFilters).map(([key, value]) => <button type="button" key={key} onClick={() => { const next = new URLSearchParams(searchParams); next.delete(key); setSearchParams(next, { replace: true }); setOffset(0); }}>{queryFilterLabels[key] ?? key}: {queryFilterValue(value)} <span aria-hidden="true">×</span></button>)}<button type="button" className="clear" onClick={() => { const next = new URLSearchParams(searchParams); allowedQueryFilters.forEach((key) => next.delete(key)); setSearchParams(next, { replace: true }); setPeriod('SEMUA'); setOffset(0); setQuery(''); }}>Hapus semua</button></div>}
      {queryState.isLoading ? <TableSkeleton columns={Math.min(visibleColumns.length + 1, 6)} /> : queryState.error ? <ErrorState error={queryState.error} onRetry={() => void queryState.refetch()} /> : !queryState.data?.items.length ? <EmptyState {...(deferredQuery || Object.keys(activeFilters).length || (screen.periodFilter && period !== 'SEMUA') ? { title: 'Tidak ada hasil yang cocok', detail: 'Ubah pencarian atau pilih Hapus semua untuk melihat seluruh data.' } : { detail: canCreate ? 'Tambahkan data pertama untuk memulai.' : 'Data akan tampil setelah dicatat.' })} /> : <div className="data-content-enter">
        {needsPage ? queryState.isPlaceholderData ? <TableSkeleton columns={6} /> : <PoNeedSelection grid={recordView.grid} key={params.toString() + published} items={queryState.data.items} published={published} onDraft={can('po', 'input', permissions) ? setDraftNeeds : undefined} /> : recordView.grid ? <div ref={table} className="record-grid">{queryState.data.items.map(renderRecord)}</div> : <div ref={table} className="table-wrap"><table className="data-table"><thead><tr>{visibleColumns.map((column) => <th key={column.key} data-column={column.key} data-format={column.format}>{column.label}</th>)}<th className="action-column"><span className="sr-only">Aksi</span></th></tr></thead><tbody>{queryState.data.items.map(renderRecord)}
        </tbody></table></div>}
        <Pagination total={queryState.data.total} limit={limit} offset={offset} onChange={setOffset} onLimit={(next) => { setLimit(next); setOffset(0); }} />
      </div>}
    </section>
    {(screen.readOnlyReason || screen.note) && <aside className="context-note"><strong>{screen.readOnlyReason ? 'Fitur belum diaktifkan' : 'Catatan operasional'}</strong><span>{screen.readOnlyReason ?? screen.note}</span></aside>}
    {feedback && <div className={`toast ${feedbackTone === 'error' ? 'bad' : ''}`} role={feedbackTone === 'error' ? 'alert' : 'status'}><span>{feedback}</span><button aria-label="Tutup pesan" onClick={() => setFeedback('')}>×</button></div>}
    {copyId && <Dialog title="Pratinjau salinan" eyebrow={screen.title} onClose={() => setCopyId('')} closeLabel="Tutup pratinjau" wide>
      {preview.isFetching ? <p>Memuat data sumber…</p> : preview.error ? <ErrorState error={preview.error} onRetry={() => void preview.refetch()} /> : preview.data && <>
        <h3>{String(preview.data.profilPorsiNama ?? preview.data.nama)}</h3>
        {screen.key === 'jadwal-menu' ? <ScheduleMenuList value={preview.data.items} /> : <NutritionLimits value={preview.data.target} />}
        <p>{screen.key === 'jadwal-menu' ? 'Hanya menu yang disalin. Isi tanggal layanan dan periode baru.' : 'Hanya komponen, batas, dan satuan yang disalin. Pilih profil, tanggal berlaku, dan sumber baru.'}</p>
        <div className="button-row"><button type="button" className="button" onClick={() => setCopyId('')}>Batal</button><button type="button" className="button primary" onClick={() => { setCopySource(preview.data); setCopyId(''); setShowForm(true); }}>Lanjutkan ke formulir</button></div>
      </>}
    </Dialog>}
    {draftNeeds.length > 0 && <RecordForm screen={poScreen} copySource={{ id: 'draft', items: poDraftRows(draftNeeds), needs: draftNeeds }} onCancel={() => setDraftNeeds([])} onSaved={() => {
      setDraftNeeds([]); setFeedbackTone('success'); setFeedback('Draf PO tersimpan. Jumlah draf telah diperbarui.');
      void queryClient.invalidateQueries({ queryKey: ['screen', 'po'] }); void queryClient.invalidateQueries({ queryKey: ['screen', 'kebutuhan'] }); void queryClient.invalidateQueries({ queryKey: ['po-needs'] });
    }} />}
    {receiptPoId && (receiptSource.isFetching || receiptSource.error || receiptSource.data?.status !== 'DISETUJUI' || !receiptRows.some((item) => isPositiveDecimal(item.receivableQuantity)) ? <Dialog title="Penerimaan dari PO" onClose={closeReceipt} closeLabel="Tutup penerimaan">
      {receiptSource.isFetching ? <p>Memuat PO?</p> : receiptSource.error ? <ErrorState error={receiptSource.error} onRetry={() => void receiptSource.refetch()} /> : <p>PO atau bahan ini tidak lagi tersedia untuk penerimaan. Periksa progres PO terbaru.</p>}
    </Dialog> : <RecordForm screen={screen} copySource={{ ...receiptSource.data, receiptProgress: receiptRows }} onCancel={closeReceipt} onSaved={() => {
      closeReceipt(); setFeedbackTone('success'); setFeedback('Penerimaan tersimpan.'); void queryClient.invalidateQueries({ queryKey: ['screen', 'penerimaan'] }); void queryClient.invalidateQueries({ queryKey: ['po-progress'] }); void queryClient.invalidateQueries({ queryKey: ['detail', 'po'] }); void queryClient.invalidateQueries({ queryKey: ['screen', 'po'] });
    }} />)}
    {showForm && <RecordForm screen={screen} copySource={copySource} onCancel={() => { setCopySource(undefined); setShowForm(false); }} onSaved={() => { setCopySource(undefined); setShowForm(false); setFeedbackTone('success'); setFeedback('Data berhasil disimpan.'); if (screen.key === 'po') { void queryClient.invalidateQueries({queryKey:['screen','kebutuhan']}); void queryClient.invalidateQueries({queryKey:['po-needs']}); } void queryClient.invalidateQueries({ queryKey: ['screen', screen.key] }); }} />}
    {editRecord&&<RecordForm screen={screen.recordMutation === 'VERSION' && String(editRecord.recordStatus ?? editRecord.status) === 'DRAFT' ? { ...screen, recordMutation: 'PATCH', updateLabel: 'Ubah draft' } : screen} record={editRecord} onCancel={()=>setEditRecord(null)} onSaved={()=>{setEditRecord(null);setSelected(null);if(screen.key==='po'){void queryClient.invalidateQueries({queryKey:['screen','kebutuhan']});void queryClient.invalidateQueries({queryKey:['po-needs']});void queryClient.invalidateQueries({queryKey:['detail','po',editRecord.id]});}setFeedbackTone('success');setFeedback(screen.updateLabel?`${screen.updateLabel} berhasil disimpan sebagai versi baru.`:screen.recordMutation==='VERSION'&&String(editRecord.recordStatus??editRecord.status)!=='DRAFT'?'Versi baru berhasil disimpan.':'Data berhasil diperbarui.');void queryClient.invalidateQueries({queryKey:['screen',screen.key]});}}/>}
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
