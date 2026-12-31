import { additionalNutrients } from '../../shared/nutritionComponents';
import { useSearchParams } from 'react-router-dom';
import { SearchableSelect } from '../../shared/ui/SearchableSelect';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useEffect, useState, type KeyboardEvent } from 'react';
import { ApiError, errorMessage, foodCostApi, menuCalculationApi, resourceApi } from '../../lib/api';
import type { BddOperationalRecord, DomainRecord, MenuCalculation, MenuCalculationItem, MenuCalculationNutritionComparison, MenuNutrition, MenuNutritionAdjustment } from '../../lib/contract';
import { can } from '../../lib/permissions';
import { queryClient } from '../../lib/query-client';
import { useSession } from '../../lib/session';
import { EmptyState, ErrorState, LoadingState } from '../../shared/AsyncState';
import { StatusChip, type StatusTone } from '../../shared/StatusChip';
import { FoodCostProposalPanel } from './FoodCostProposalPanel';
import { FoodCostPeriodPanel } from './FoodCostPeriodPanel';
import { enumLabel, formatDate } from '../../shared/format';
import { decimalValue, MenuNutritionSheet } from '../../shared/MenuNutritionSheet';
import { Dialog } from '../../shared/ui/Dialog';
import { BddOperationalDialog } from '../fondasi/BddOperationalDialog';
import { UI_TERMS } from '../../shared/terms';

type Tab = 'ringkasan' | 'porsi' | 'resep' | 'gizi' | 'biaya' | 'belanja' | 'versi';
type BufferOption = { bahanId: string; bufferPercent: string; bufferReason?: string };
const DEFAULT_SEASONING_PERCENT = '5';
const tabs: Array<{ key: Tab; label: string }> = [
  { key: 'ringkasan', label: 'Ringkasan' }, { key: 'porsi', label: 'Porsi' }, { key: 'resep', label: 'Bahan & BDD' }, { key: 'gizi', label: 'Gizi' },
  { key: 'biaya', label: 'Biaya menu' }, { key: 'belanja', label: 'Rencana belanja' }, { key: 'versi', label: 'Riwayat versi' },
];
function nextTab(current: Tab, key: string): Tab | null {
  const index = tabs.findIndex((item) => item.key === current);
  if (key === 'Home') return tabs[0].key;
  if (key === 'End') return tabs[tabs.length - 1].key;
  if (key === 'ArrowRight') return tabs[(index + 1) % tabs.length].key;
  if (key === 'ArrowLeft') return tabs[(index - 1 + tabs.length) % tabs.length].key;
  return null;
}
function records(value: unknown): DomainRecord[] { return Array.isArray(value) ? value.filter((item): item is DomainRecord => Boolean(item) && typeof item === 'object' && 'id' in item) : []; }
function objects(value: unknown): Array<Record<string, unknown>> { return Array.isArray(value) ? value.filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object' && !Array.isArray(item)) : []; }
function formatExactMoney(value: string | null | undefined): string {
  if (value == null) return 'Belum tersedia';
  const [whole, fraction] = value.split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const usefulFraction = fraction?.replace(/0+$/, '');
  return `Rp ${grouped}${usefulFraction ? `,${usefulFraction}` : ''}`;
}
function formatTimestamp(value?: string): string { return value ? new Intl.DateTimeFormat('id-ID', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Jakarta' }).format(new Date(value)) : '—'; }
function jakartaDate(now = new Date()): string { const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now); const values = Object.fromEntries(parts.map((part) => [part.type, part.value])); return `${values.year}-${values.month}-${values.day}`; }
function calculationTone(status?: string): StatusTone { return status === 'LENGKAP' || status === 'DALAM_PAGU' || status === 'TERSIMPAN' || status === 'DISETUJUI_FINANCE' ? 'ok' : status === 'MELEBIHI_PAGU' ? 'bad' : 'warn'; }
function bddSourceLabel(source?: string): string { return source === 'BDD_OPERASIONAL' ? 'BDD operasional' : source === 'BDD_REFERENSI_TKPI' ? 'BDD referensi TKPI' : enumLabel(source ?? ''); }
function Status({ value }: { value?: string }) { const status = value ?? 'BELUM_LENGKAP'; return <StatusChip value={status} tone={calculationTone(value)} displayLabel={enumLabel(status)} />; }

export function MenuCalculationPage() {
  const permissions = useSession((state) => state.user?.permissions);
  const [params, setParams] = useSearchParams();
  const [scheduleId, setScheduleId] = useState(params.get('jadwal') ?? '');
  const [serviceDate, setServiceDate] = useState(params.get('tanggal') ?? '');
  const [tab, setTab] = useState<Tab>(tabs.find((item) => item.key === params.get('tab'))?.key ?? 'ringkasan');
  const [result, setResult] = useState<MenuCalculation | null>(null);
  const [feedback, setFeedback] = useState('');
  const [bufferOptions, setBufferOptions] = useState<Record<string, BufferOption>>({});
  const [bufferIngredient, setBufferIngredient] = useState<MenuCalculationItem | null>(null);
  const [seasoningPercent, setSeasoningPercent] = useState(DEFAULT_SEASONING_PERCENT);
  const [selectedSnapshotId, setSelectedSnapshotId] = useState('');
  const [focusIngredient, setFocusIngredient] = useState<{ id: string; snapshotId: string; proposalId?: string }>();
  const [calculateLive, setCalculateLive] = useState(false);
  const [bufferUpdatePending, setBufferUpdatePending] = useState(false);
  const [bufferUpdateStarted, setBufferUpdateStarted] = useState(false);
  const [showCorrection, setShowCorrection] = useState(false);
  const [correctionAmount, setCorrectionAmount] = useState('');
  const [correctionReason, setCorrectionReason] = useState('');
  const [evidence, setEvidence] = useState<File | null>(null);
  const [bddIngredient, setBddIngredient] = useState<MenuCalculationItem | null>(null);
  const [nutritionDrafts, setNutritionDrafts] = useState<Record<string, string>>({});
  const [nutritionSource, setNutritionSource] = useState('Kalkulasi Menu');
  const [nutritionReason, setNutritionReason] = useState('');
  const scheduleQuery = useQuery({ queryKey: ['menu-calculation', 'schedules'], queryFn: ({ signal }) => resourceApi.list('/perencanaan/jadwal-menu', new URLSearchParams({ limit: '50', offset: '0' }), signal) });
  const snapshotQuery = useQuery({
    queryKey: ['menu-calculation', 'snapshots', serviceDate],
    queryFn: ({ signal }) => menuCalculationApi.list(serviceDate, signal),
    enabled: Boolean(serviceDate),
  });
  const selectedSchedule = scheduleQuery.data?.items.find((item) => item.id === scheduleId);
  useEffect(() => {
    if (!selectedSchedule || !serviceDate) return;
    const next = new URLSearchParams(params);
    next.set('jadwal', scheduleId); next.set('tanggal', serviceDate); next.set('tab', tab);
    if (params.toString() !== next.toString()) setParams(next, { replace: true });
  }, [selectedSchedule, scheduleId, serviceDate, tab, params, setParams]);
  const scheduleHistoryQuery = useQuery({
    queryKey: ['menu-calculation', 'schedule-history', scheduleId],
    queryFn: ({ signal }) => resourceApi.history('/perencanaan/jadwal-menu', scheduleId, signal),
    enabled: Boolean(scheduleId),
  });
  const scheduleLineageIds = new Set([scheduleId, ...(scheduleHistoryQuery.data?.map((item) => item.id) ?? [])].filter(Boolean));
  const scheduleDates = objects(selectedSchedule?.items).map((item) => String(item.tanggalLayanan ?? '')).filter(Boolean);
  const latestSnapshot = snapshotQuery.data?.items
    .filter((snapshot) => scheduleLineageIds.has(snapshot.jadwalMenuId) && (snapshot.tanggalLayanan?.includes(serviceDate) || snapshot.operationalDate === serviceDate))
    .sort((left, right) => Number(right.version ?? right.snapshotVersion ?? 0) - Number(left.version ?? left.snapshotVersion ?? 0))[0];
  const currentDate = jakartaDate();
  const historical = Boolean(serviceDate && serviceDate < currentDate);
  const canInputMenu = can('menu', 'input', permissions);
  const canViewFoodCost = can('foodCost', 'view', permissions);
  const canSave = canInputMenu && !historical && !selectedSnapshotId;
  const canEditBuffer = canInputMenu && !historical && !selectedSnapshotId;
  const canCorrect = can('rab', 'verify', permissions);
  const canManageBdd = can('master', 'view', permissions) && can('master', 'input', permissions) && !historical;
  const calculationItems = Object.values(bufferOptions);
  const bufferSignature = `${calculationItems.map((item) => `${item.bahanId}:${item.bufferPercent}:${item.bufferReason ?? ''}`).sort().join('|')}|bumbu:${seasoningPercent}`;
  const validSeasoningPercent = /^\d+(?:\.\d+)?$/.test(seasoningPercent) && Number(seasoningPercent) <= 100;
  const calculationInput = { jadwalMenuId: scheduleId, tanggalLayanan: serviceDate, items: calculationItems, seasoningPercent };

  useEffect(() => {
    if (!scheduleId && scheduleQuery.data?.items.length) setScheduleId(scheduleQuery.data.items.find((item) => String(item.recordStatus ?? item.status) === 'DISETUJUI')?.id ?? scheduleQuery.data.items[0].id);
  }, [scheduleId, scheduleQuery.data]);
  useEffect(() => {
    if (scheduleId && scheduleQuery.data && !selectedSchedule) { setScheduleId(''); setServiceDate(''); return; }
    if (selectedSchedule && !scheduleDates.includes(serviceDate)) setServiceDate(scheduleDates[0] ?? '');
  }, [scheduleId, scheduleQuery.data, selectedSchedule, scheduleDates.join('|'), serviceDate]);
  useEffect(() => {
    if (!scheduleId || !serviceDate || calculateLive || selectedSnapshotId) return;
    setSelectedSnapshotId(latestSnapshot?.id ?? '');
  }, [scheduleId, serviceDate, calculateLive, selectedSnapshotId, latestSnapshot?.id]);

  const calculationQuery = useQuery({
    queryKey: ['menu-calculation', 'calculate', scheduleId, serviceDate, bufferSignature],
    queryFn: ({ signal }) => menuCalculationApi.calculate(calculationInput, signal),
    enabled: Boolean(scheduleId && serviceDate && validSeasoningPercent && !selectedSnapshotId && snapshotQuery.isSuccess && scheduleHistoryQuery.isSuccess && (calculateLive || !latestSnapshot)),
  });
  const save = useMutation({
    mutationFn: () => menuCalculationApi.save(calculationInput),
    onSuccess: (data) => { setResult(data); setCalculateLive(false); setSelectedSnapshotId(data.id); setFeedback(`Hasil kalkulasi versi ${data.version ?? 1} berhasil disimpan.`); void queryClient.invalidateQueries({ queryKey: ['menu-calculation', 'snapshots'] }); },
    onError: (error) => setFeedback(errorMessage(error)),
  });
  const detailQuery = useQuery({ queryKey: ['menu-calculation', 'detail', selectedSnapshotId], queryFn: ({ signal }) => menuCalculationApi.detail(selectedSnapshotId, signal), enabled: Boolean(selectedSnapshotId) });
  const historyQuery = useQuery({ queryKey: ['menu-calculation', 'history', selectedSnapshotId], queryFn: ({ signal }) => menuCalculationApi.history(selectedSnapshotId, signal), enabled: Boolean(selectedSnapshotId) && tab === 'versi' });
  const correctionQuery = useQuery({ queryKey: ['menu-calculation', 'corrections', selectedSnapshotId], queryFn: ({ signal }) => menuCalculationApi.corrections(selectedSnapshotId, signal), enabled: Boolean(selectedSnapshotId) && tab === 'biaya' });
  const correction = useMutation({
    mutationFn: async () => {
      if (!evidence) throw new Error('Bukti koreksi wajib dipilih.');
      const uploaded = await menuCalculationApi.uploadEvidence(evidence);
      return menuCalculationApi.correct(selectedSnapshotId, { koreksiBiayaExactRupiah: correctionAmount, alasan: correctionReason, buktiIds: [uploaded.id] });
    },
    onSuccess: () => { setShowCorrection(false); setCorrectionAmount(''); setCorrectionReason(''); setEvidence(null); setFeedback('Koreksi Pengawas Keuangan berhasil dicatat tanpa mengubah resep atau gramasi.'); void correctionQuery.refetch(); },
    onError: (error) => setFeedback(errorMessage(error)),
  });

  async function recalculate() {
    if (!validSeasoningPercent) { setFeedback('Persentase alokasi bumbu wajib berupa angka 0 sampai 100 persen.'); return; }
    setCalculateLive(true); setSelectedSnapshotId(''); setResult(null); setFeedback('');
    const refreshed = await calculationQuery.refetch();
    if (!refreshed.error) setFeedback('Kalkulasi berhasil diperbarui. Hasil ini belum disimpan sebagai versi.');
  }

  async function refreshAfterBdd(record: BddOperationalRecord) {
    setBddIngredient(null); setCalculateLive(true); setSelectedSnapshotId(''); setResult(null); setFeedback('');
    const refreshed = await calculationQuery.refetch();
    const message = record.berlakuDari <= serviceDate
      ? `BDD operasional ${record.bahanNama} versi ${record.version} disimpan dan kalkulasi diperbarui. Hasil baru belum disimpan sebagai versi.`
      : `BDD operasional ${record.bahanNama} versi ${record.version} dijadwalkan mulai ${formatDate(record.berlakuDari)}. Kalkulasi tanggal ${formatDate(serviceDate)} tetap memakai BDD yang berlaku pada tanggal tersebut.`;
    if (!refreshed.error) setFeedback(message);
  }

  function applyBuffer(item: MenuCalculationItem, percentValue: string, reasonValue: string) {
    const next = { ...bufferOptions };
    const percent = percentValue.trim();
    const reason = reasonValue.trim();
    if (!percent) delete next[item.bahanId];
    else {
      if (!/^\d+(?:\.\d+)?$/.test(percent) || Number(percent) > 100) {
        setFeedback(`Cadangan ${item.bahanNama} harus berupa angka 0 sampai 100 persen.`); return;
      }
      next[item.bahanId] = { bahanId: item.bahanId, bufferPercent: percent, ...(reason ? { bufferReason: reason } : {}) };
    }
    setBufferIngredient(null); setResult(null); setFeedback(''); setBufferUpdateStarted(false); setBufferUpdatePending(true); setBufferOptions(next);
  }

  function clearCalculationSelection() {
    setFocusIngredient(undefined);
    setCalculateLive(false); setSelectedSnapshotId(''); setResult(null); setBufferOptions({}); setBufferIngredient(null); setNutritionDrafts({}); setNutritionReason(''); setSeasoningPercent(DEFAULT_SEASONING_PERCENT); setBufferUpdatePending(false); setBufferUpdateStarted(false); setFeedback('');
  }

  function updateSeasoningPercent(value: string) {
    setSeasoningPercent(value); setCalculateLive(true); setSelectedSnapshotId(''); setResult(null); setFeedback('');
  }

  useEffect(() => {
    if (bufferUpdatePending && calculationQuery.isFetching) setBufferUpdateStarted(true);
  }, [bufferUpdatePending, calculationQuery.isFetching]);
  useEffect(() => {
    if (!bufferUpdatePending || !bufferUpdateStarted || calculationQuery.isFetching) return;
    setBufferUpdatePending(false);
    setBufferUpdateStarted(false);
    if (!calculationQuery.error) setFeedback('Cadangan diterapkan dan hasil kalkulasi telah diperbarui.');
  }, [bufferUpdatePending, bufferUpdateStarted, calculationQuery.isFetching, calculationQuery.dataUpdatedAt, calculationQuery.error]);

  useEffect(() => { if (detailQuery.data) { setServiceDate(detailQuery.data.tanggalLayanan[0] ?? ''); setSeasoningPercent(detailQuery.data.rabAwal?.bumbuPersen ?? ''); } }, [detailQuery.data]);
  const selectedSnapshot = snapshotQuery.data?.items.find((item) => item.id === selectedSnapshotId);
  const shown = (selectedSnapshotId ? detailQuery.data : undefined) ?? selectedSnapshot ?? result ?? calculationQuery.data;
  const nutritionVersion = useMutation({
    mutationFn: () => {
      const menu = shown?.snapshotReferensi?.menu?.[0];
      if (!menu) throw new Error('Versi Menu sumber tidak tersedia.');
      const changedKeys = new Set(Object.keys(nutritionDrafts));
      const existing = objects(menu.data.penyesuaianGizi) as unknown as MenuNutritionAdjustment[];
       const adjustments = existing.filter((adjustment) => !changedKeys.has(`${adjustment.urutan}::${adjustment.bahanId}::${adjustment.profilPorsiId}::${adjustment.komponen}`));
       for (const [key, value] of Object.entries(nutritionDrafts)) {
         const [order, bahanId, profilPorsiId, komponen] = key.split('::');
         adjustments.push({ urutan: Number(order), bahanId, profilPorsiId, komponen, nilai: value.trim(), unit: '', sumber: nutritionSource.trim(), alasan: nutritionReason.trim() });
      }
      return resourceApi.version('/perencanaan/menu', menu.id, { penyesuaianGizi: adjustments });
    },
    onSuccess: (data) => {
      setNutritionDrafts({}); setNutritionReason('');
      setFeedback(`Nilai gizi disimpan sebagai Menu versi ${data.version} berstatus draf. Setujui versi Menu tersebut sebelum digunakan pada jadwal baru.`);
      void queryClient.invalidateQueries({ queryKey: ['menu-calculation', 'schedules'] });
    },
    onError: (error) => setFeedback(errorMessage(error)),
  });
  const nutritionMenuId = shown?.snapshotReferensi?.menu?.[0]?.id ?? '';
  const needsNutritionFallback = !shown?.perbandinganGizi?.length || !shown?.rincianGiziBahan?.length;
  const portionNutritionQuery = useQuery({
    queryKey: ['menu-calculation', 'nutrition-by-portion', nutritionMenuId],
    queryFn: ({ signal }) => resourceApi.menuNutrition(nutritionMenuId, signal),
    enabled: tab === 'gizi' && Boolean(nutritionMenuId) && needsNutritionFallback,
  });
  const shownSnapshotId = shown?.snapshotStatus === 'TERSIMPAN' && shown.id ? shown.id : '';
  const foodCostQuery = useQuery({
    queryKey: ['food-cost', 'snapshot', shownSnapshotId],
    queryFn: ({ signal }) => foodCostApi.bySnapshot(shownSnapshotId, signal),
    enabled: canViewFoodCost && Boolean(shownSnapshotId),
  });
  const activeFoodCostProposal = foodCostQuery.data?.items[0];
  const approvedFoodCost = activeFoodCostProposal?.reviewTerbaru?.proyeksiFinal;
  const shownRab = approvedFoodCost?.status === 'DISETUJUI_FINANCE' ? approvedFoodCost.rabFinal : shown?.rabAwal;
  const shownPagu = approvedFoodCost?.status === 'DISETUJUI_FINANCE' ? approvedFoodCost.perbandinganPaguFinal : shown?.perbandinganPagu;
  const displayedFeedback = feedback;
  const previewUnsaved = Boolean(shown && !selectedSnapshotId);
  const proposalNeedsRevision = activeFoodCostProposal?.statusReview === 'PERLU_REVISI_AG';
  const proposalWaitingReview = activeFoodCostProposal?.statusReview === 'MENUNGGU_REVIEW';
  const proposalApproved = activeFoodCostProposal?.statusReview === 'DISETUJUI_FINANCE';
  const proposalDraft = activeFoodCostProposal?.statusProposal === 'DRAFT_AG';
  const workflowSteps = [
    { label: 'Resep & menu', detail: 'Sumber jadwal tersedia', state: scheduleId ? 'done' : 'current' },
    { label: 'Jadwal layanan', detail: serviceDate ? formatDate(serviceDate) : 'Pilih tanggal', state: serviceDate ? 'done' : scheduleId ? 'current' : 'upcoming' },
    { label: 'Kalkulasi', detail: shown ? (selectedSnapshotId ? 'Versi tersimpan' : 'Pratinjau siap') : 'Belum dihitung', state: shown ? 'done' : serviceDate ? 'current' : 'upcoming' },
    { label: 'Usulan biaya', detail: foodCostQuery.isError ? 'Status belum tersedia' : proposalNeedsRevision ? 'Perlu versi revisi' : proposalDraft ? 'Draf belum diajukan' : activeFoodCostProposal ? 'Sudah diajukan' : selectedSnapshotId ? 'Belum dibuat' : 'Simpan kalkulasi dahulu', state: activeFoodCostProposal && !proposalDraft && !proposalNeedsRevision ? 'done' : selectedSnapshotId ? 'current' : 'upcoming' },
    { label: 'Review Keuangan', detail: proposalApproved ? 'Disetujui' : proposalNeedsRevision ? 'Dikembalikan untuk revisi' : proposalWaitingReview ? 'Menunggu pemeriksaan' : 'Menunggu usulan', state: proposalApproved ? 'done' : proposalWaitingReview ? 'current' : 'upcoming' },
  ] as const;
  function handleTabKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    const target = nextTab(tab, event.key);
    if (!target) return;
    event.preventDefault();
    document.getElementById(`menu-calculation-tab-${target}`)?.focus();
    setTab(target);
  }

  return <div className="page-stack menu-calculation-page">
    <div className="page-heading"><div><span className="eyebrow">Perencanaan / Ahli Gizi</span><h1>Kalkulasi Menu</h1><p>Hitung porsi, gizi, perkiraan biaya HET, {UI_TERMS.budgetLimit.toLowerCase()}, kebutuhan bahan, dan rencana belanja untuk satu tanggal layanan.</p></div><div className="heading-actions">{shown?.snapshotStatus && <Status value={shown.snapshotStatus} />}{shown && <button className="button" disabled={!canSave || !validSeasoningPercent || save.isPending} onClick={() => save.mutate()}>{save.isPending ? 'Menyimpan...' : 'Simpan hasil kalkulasi'}</button>}<button className="button primary" disabled={!scheduleId || !serviceDate || !validSeasoningPercent || calculationQuery.isFetching} onClick={() => void recalculate()}>{calculationQuery.isFetching ? 'Menghitung...' : 'Hitung ulang'}</button></div></div>
    <nav className="calculation-workflow" aria-label="Tahapan perencanaan menu">{workflowSteps.map((step, index) => <div className={step.state} key={step.label} aria-current={step.state === 'current' ? 'step' : undefined}><span>{step.state === 'done' ? '✓' : index + 1}</span><div><strong>{step.label}</strong><small>{step.detail}</small></div></div>)}</nav>
    <section className="panel calculation-controls"><div className="calculation-control-grid"><label className="field"><span>Jadwal Menu <b className="required-marker">*</b></span><SearchableSelect aria-label="Jadwal Menu" value={scheduleId} onChange={(event) => { setScheduleId(event.target.value); setServiceDate(''); clearCalculationSelection(); }}><option value="">Pilih jadwal</option>{scheduleQuery.data?.items.map((schedule) => <option key={schedule.id} value={schedule.id}>{String(schedule.nama ?? 'Nama jadwal belum tersedia')} · v{String(schedule.version ?? 1)} · {enumLabel(schedule.recordStatus ?? schedule.status ?? '')}</option>)}</SearchableSelect></label><label className="field"><span>Tanggal layanan <b className="required-marker">*</b></span><SearchableSelect aria-label="Tanggal layanan" value={serviceDate} onChange={(event) => { setServiceDate(event.target.value); clearCalculationSelection(); }} disabled={!scheduleId}><option value="">Pilih tanggal</option>{scheduleDates.map((date) => <option key={date} value={date}>{formatDate(date)}</option>)}</SearchableSelect></label><div className="calculation-source"><span>Hasil kalkulasi</span><strong>{selectedSnapshotId ? `Tersimpan · Versi ${shown?.version ?? shown?.snapshotVersion ?? latestSnapshot?.version ?? 1}` : 'Pratinjau belum disimpan'}</strong><small>{selectedSnapshotId ? 'Versi sebelumnya tersedia di tab Riwayat versi.' : 'Simpan hasil untuk melanjutkan ke usulan biaya menu.'}</small></div><div className="calculation-source"><span>Sumber porsi</span><strong>Data penerima yang berlaku</strong><small>Jumlah dihitung otomatis sesuai profil porsi pada tanggal layanan.</small></div></div><p className="required-fields-note">- Kolom bertanda <b className="required-marker">*</b> wajib diisi. Persentase bumbu diatur pada tab Biaya menu.</p>{historical && <div className="inline-alert">Periode lampau hanya dapat dilihat. Anda tetap dapat membuka versi lama, tetapi tidak dapat menyimpan kalkulasi baru.</div>}</section>
    {selectedSchedule && canViewFoodCost && <FoodCostPeriodPanel jadwalMenuId={scheduleId} jadwalMenuVersi={Number(selectedSchedule.version ?? 1)} selectedDate={serviceDate} onSelectDate={(date, bahanId, snapshotId, proposalId) => {
      setServiceDate(date); clearCalculationSelection();
      if (bahanId && snapshotId) { setSelectedSnapshotId(snapshotId); setTab('biaya'); setFocusIngredient({ id: bahanId, snapshotId, proposalId }); }
    }} />}
    {displayedFeedback && <div className={`inline-alert ${calculationQuery.error instanceof ApiError || save.error instanceof ApiError || correction.error || nutritionVersion.error ? '' : 'success'}`} role="status">{displayedFeedback}</div>}
    {previewUnsaved && <aside className="calculation-next-step"><div><strong>Pratinjau siap, tetapi belum tersimpan</strong><span>Simpan hasil kalkulasi agar usulan harga dapat dibuat dan diteruskan ke Pengawas Keuangan.</span></div><button type="button" className="button primary" disabled={!canSave || save.isPending} onClick={() => save.mutate()}>{save.isPending ? 'Menyimpan...' : 'Simpan & lanjut ke biaya'}</button></aside>}
    {selectedSnapshotId && shown && tab !== 'biaya' && foodCostQuery.isError && <aside className="calculation-next-step"><div><strong>Status usulan belum dapat dimuat</strong><span>Halaman tidak menyimpulkan status proses sampai data dari backend tersedia. Coba muat ulang status usulan.</span></div><button type="button" className="button primary" onClick={() => void foodCostQuery.refetch()}>Coba lagi</button></aside>}
    {selectedSnapshotId && shown && tab !== 'biaya' && !foodCostQuery.isLoading && !foodCostQuery.isError && <aside className={`calculation-next-step ${proposalNeedsRevision ? 'revision' : 'ready'}`}><div><strong>{proposalApproved ? 'Pemeriksaan biaya telah disetujui' : proposalWaitingReview ? 'Usulan sedang menunggu Pengawas Keuangan' : proposalNeedsRevision ? 'Usulan dikembalikan untuk direvisi' : proposalDraft ? 'Draf usulan belum diajukan' : 'Kalkulasi sudah tersimpan'}</strong><span>{proposalApproved ? 'Tidak ada revisi yang diminta. Hasil dan nilai final dapat dilihat pada tab Biaya menu.' : proposalWaitingReview ? 'Tidak ada tindakan Ahli Gizi saat ini. Isi usulan tetap tersimpan selama pemeriksaan berlangsung.' : proposalNeedsRevision ? 'Buka alasan per bahan, perbaiki data yang diminta, lalu simpan dan ajukan versi baru.' : proposalDraft ? 'Periksa kembali draf, lalu ajukan kepada Pengawas Keuangan.' : 'Langkah berikutnya: lengkapi usulan harga setiap bahan pada tab Biaya menu.'}</span></div><button type="button" className="button primary" onClick={() => setTab('biaya')}>{proposalApproved ? 'Lihat hasil review' : proposalWaitingReview ? 'Lihat usulan terkirim' : proposalNeedsRevision ? 'Perbaiki usulan' : proposalDraft ? 'Lanjutkan draf' : 'Buat usulan biaya'}</button></aside>}
    {(scheduleQuery.isLoading || snapshotQuery.isLoading || scheduleHistoryQuery.isLoading) ? <section className="panel"><LoadingState label="Memuat kalkulasi menu" /></section> : (scheduleQuery.error || snapshotQuery.error || scheduleHistoryQuery.error) ? <section className="panel"><ErrorState error={scheduleQuery.error ?? snapshotQuery.error ?? scheduleHistoryQuery.error} onRetry={() => { void scheduleQuery.refetch(); void snapshotQuery.refetch(); void scheduleHistoryQuery.refetch(); }} /></section> : <>
      <section className="calculation-kpis">
        <article><span>Total porsi</span><strong>{shown?.jumlahPorsiTotal ?? '—'}</strong><small>{shown?.alokasiPorsi?.length ?? 0} profil porsi</small></article>
        <article><span>{approvedFoodCost?.status === 'DISETUJUI_FINANCE' ? 'Biaya menu final' : 'Perkiraan biaya berdasarkan HET'}</span><strong>{formatExactMoney(shownRab?.biayaTotalExactRupiah)}</strong><Status value={approvedFoodCost?.status === 'DISETUJUI_FINANCE' ? 'DISETUJUI_FINANCE' : shownRab?.status} /></article>
        <article><span>{UI_TERMS.budgetLimit}</span><strong>{formatExactMoney(shownPagu?.paguTotalRupiah)}</strong><Status value={shownPagu?.status} />{can('master', 'view', permissions) && <small><a className="text-button calculation-master-link" href="/master/pagu-porsi">Atur batas per porsi</a></small>}</article>
        <article><span>Pembulatan RAB</span><strong>{shownRab?.biayaDibulatkanRupiah == null ? 'Belum ditetapkan' : formatExactMoney(String(shownRab.biayaDibulatkanRupiah))}</strong><Status value={shownRab?.statusPembulatan} /></article>
      </section>
      <section className="panel calculation-workspace"><div className="calculation-tabs" role="tablist" aria-label="Rincian kalkulasi menu">{tabs.map((item) => <button type="button" id={`menu-calculation-tab-${item.key}`} role="tab" aria-controls="menu-calculation-tabpanel" aria-selected={tab === item.key} tabIndex={tab === item.key ? 0 : -1} className={tab === item.key ? 'active' : ''} key={item.key} onKeyDown={handleTabKeyDown} onClick={() => setTab(item.key)}>{item.label}</button>)}</div>
        <div id="menu-calculation-tabpanel" role="tabpanel" aria-labelledby={`menu-calculation-tab-${tab}`} className={tab === 'biaya' ? 'calculation-tab-content food-cost-stack' : 'calculation-tab-content'}>{tab === 'biaya' ? <><SeasoningCostSetting value={seasoningPercent} readOnly={historical || Boolean(selectedSnapshotId)} onChange={updateSeasoningPercent} />{!shown && calculationQuery.isFetching && scheduleId && serviceDate && validSeasoningPercent ? <LoadingState label="Menghitung biaya menu" /> : !shown && calculationQuery.error ? <ErrorState error={calculationQuery.error} onRetry={() => void calculationQuery.refetch()} /> : !shown ? <EmptyState title="Lengkapi alokasi biaya bumbu" detail="Isi satu persentase bumbu untuk paket menu ini agar backend dapat menghitung total biaya menu." /> : <><FoodCostProposalPanel calculation={shown} focusIngredient={focusIngredient?.snapshotId === shown.id ? focusIngredient : undefined} /><details className="legacy-cost-estimate"><summary>Perkiraan HET sebelumnya dan koreksi total</summary><Cost calculation={shown} corrections={correctionQuery.data?.items ?? []} canCorrect={canCorrect && Boolean(selectedSnapshotId)} onCorrect={() => { setCorrectionAmount(shown.rabAwal?.biayaTotalExactRupiah ?? ''); setShowCorrection(true); }} /></details></>}</> : !shown && calculationQuery.isFetching && scheduleId && serviceDate && validSeasoningPercent ? <LoadingState label="Menghitung menu" /> : !shown && calculationQuery.error ? <ErrorState error={calculationQuery.error} onRetry={() => void calculationQuery.refetch()} /> : !shown ? <EmptyState title="Pilih jadwal dan tanggal layanan" detail="Pilih jadwal dan tanggal layanan, lalu isi persentase bumbu pada tab Biaya menu. Kalkulasi memakai referensi yang efektif pada tanggal layanan." /> : <>
          {tab === 'ringkasan' && <Summary calculation={shown} />}
          {tab === 'porsi' && <PortionSheet calculation={shown} />}
          {tab === 'resep' && <RecipeSnapshot calculation={shown} editable={canEditBuffer} canManageBdd={canManageBdd} bddReadOnlyLabel={historical ? 'Periode lampau' : 'Hanya dapat dilihat'} applying={bufferUpdatePending} onManageBuffer={setBufferIngredient} onManageBdd={setBddIngredient} />}
          {tab === 'gizi' && <Nutrition calculation={shown} nutrition={portionNutritionQuery.data} loading={portionNutritionQuery.isLoading} error={portionNutritionQuery.error} editable={canInputMenu && !historical} drafts={nutritionDrafts} source={nutritionSource} reason={nutritionReason} saving={nutritionVersion.isPending} onDraft={(order, ingredientId, profileId, component, value) => setNutritionDrafts((current) => ({ ...current, [`${order}::${ingredientId}::${profileId}::${component}`]: value }))} onSource={setNutritionSource} onReason={setNutritionReason} onSave={() => nutritionVersion.mutate()} />}
          {tab === 'belanja' && <Shopping calculation={shown} />}
          {tab === 'versi' && <Versions snapshots={snapshotQuery.data?.items ?? []} history={historyQuery.data ?? []} currentId={shown.id} onSelect={(id) => { setCalculateLive(false); setSelectedSnapshotId(id); setTab('ringkasan'); }} />}
        </>}</div>
      </section>
    </>}
    {showCorrection && <div className="dialog-backdrop"><form className="dialog" onSubmit={(event) => { event.preventDefault(); correction.mutate(); }}><div className="dialog-header"><div><span className="eyebrow">Koreksi Pengawas Keuangan</span><h2>Koreksi perkiraan biaya menu</h2></div><button type="button" className="icon-button" aria-label="Tutup" onClick={() => setShowCorrection(false)}>×</button></div><p className="context-note">Koreksi disimpan sebagai catatan baru. Resep, gramasi, dan catatan sebelumnya tidak berubah.</p><label className="field"><span>Nilai koreksi (rupiah) <b className="required-marker">*</b></span><input required inputMode="decimal" pattern="\d+(\.\d{1,6})?" value={correctionAmount} onChange={(event) => setCorrectionAmount(event.target.value)} /></label><label className="field"><span>Alasan <b className="required-marker">*</b></span><textarea required maxLength={500} value={correctionReason} onChange={(event) => setCorrectionReason(event.target.value)} /></label><label className="field"><span>Bukti PDF/JPEG/PNG <b className="required-marker">*</b></span><input required type="file" accept="application/pdf,image/jpeg,image/png" onChange={(event) => setEvidence(event.target.files?.[0] ?? null)} /></label><p className="required-fields-note">- Kolom bertanda <b className="required-marker">*</b> wajib diisi.</p><div className="dialog-actions"><button type="button" className="button" onClick={() => setShowCorrection(false)}>Batal</button><button className="button primary" disabled={correction.isPending}>{correction.isPending ? 'Menyimpan...' : 'Simpan koreksi'}</button></div></form></div>}
    {bddIngredient && <BddOperationalDialog ingredient={bddIngredient} effectiveDate={serviceDate} onClose={() => setBddIngredient(null)} onSaved={(record) => void refreshAfterBdd(record)} />}
    {bufferIngredient && <BufferAdjustmentDialog item={bufferIngredient} pending={bufferUpdatePending} onClose={() => setBufferIngredient(null)} onApply={(percent, reason) => applyBuffer(bufferIngredient, percent, reason)} />}
  </div>;
}

function SeasoningCostSetting({ value, readOnly, onChange }: { value: string; readOnly: boolean; onChange: (value: string) => void }) {
  const invalid = value.length > 0 && (!/^\d+(?:\.\d+)?$/.test(value) || Number(value) > 100);
  return <section className="seasoning-cost-setting" aria-labelledby="seasoning-cost-title"><div><h2 id="seasoning-cost-title">Alokasi biaya bumbu</h2><p>Persentase dihitung backend dari biaya bahan utama termasuk cadangan, lalu dimasukkan ke total biaya satu paket menu.</p></div><label className="field"><span>Persentase alokasi bumbu (%) <b className="required-marker">*</b></span><input required aria-label="Persentase alokasi bumbu" inputMode="decimal" pattern="\d+(\.\d+)?" aria-invalid={invalid} value={value} readOnly={readOnly} onChange={(event) => onChange(event.target.value)} /><small>{readOnly ? 'Nilai ini terkunci pada versi kalkulasi tersimpan. Pilih Hitung ulang untuk membuat pratinjau baru.' : 'Nilai awal 5% dan dapat diubah antara 0–100%. Nilai disimpan bersama versi kalkulasi; bumbu tidak dirinci sebagai item PO.'}</small></label></section>;
}

function Summary({ calculation }: { calculation: MenuCalculation }) { const notes = calculation.snapshotReferensi?.menu?.flatMap((menu) => typeof menu.data.catatan === 'string' && menu.data.catatan.trim() ? [menu.data.catatan.trim()] : []) ?? []; return <div className="summary-layout"><section><h2>Alokasi porsi</h2><div className="allocation-list">{calculation.alokasiPorsi.map((item) => <article key={item.profilPorsiId ?? item.kode}><div><strong>{item.nama}</strong><small>{item.kode} · {enumLabel(item.sumber)}</small></div><b>{item.jumlahPorsi} porsi</b><Status value={item.paguStatus} /></article>)}</div>{notes.length > 0 && <div className="context-note"><strong>Catatan menu</strong>{notes.map((note, index) => <span key={index}>{note}</span>)}</div>}</section><section><h2>Kelengkapan referensi</h2><dl className="reference-summary"><div><dt>Jadwal</dt><dd>v{calculation.jadwalMenuVersi}</dd></div><div><dt>Menu</dt><dd>{calculation.snapshotReferensi?.menu?.length ?? 0} versi</dd></div><div><dt>Resep</dt><dd>{calculation.snapshotReferensi?.resep?.length ?? 0} versi</dd></div><div><dt>Bahan utama</dt><dd>{calculation.items.length} item</dd></div><div><dt>Sumber penerima</dt><dd>{calculation.snapshotReferensi?.sumberPenerima ? enumLabel(calculation.snapshotReferensi.sumberPenerima) : '—'}</dd></div><div><dt>Harga</dt><dd>{calculation.labelHarga}</dd></div></dl></section></div>; }

function PortionSheet({ calculation }: { calculation: MenuCalculation }) {
  const profiles = [...new Map(calculation.alokasiPorsi.map((allocation) => [allocation.kode, allocation])).values()]
    .sort((left, right) => (left.kode === 'KECIL' ? 0 : left.kode === 'BESAR' ? 1 : 2) - (right.kode === 'KECIL' ? 0 : right.kode === 'BESAR' ? 1 : 2));
  const ingredients = calculation.rincianGiziBahan ?? [];
  if (!profiles.length || !ingredients.length) return <EmptyState title="Rincian porsi belum tersedia" detail="Hitung ulang agar backend menyediakan URT, berat bersih, BDD, dan berat kotor per profil porsi." />;
  return <div><div className="section-heading"><div><h2>Kebutuhan bahan makanan per porsi</h2><p>Setiap profil porsi dipisahkan agar URT, berat bersih, BDD, dan berat kotor lebih mudah diperiksa. Seluruh hasil bisnis berasal dari backend.</p></div></div>
    <div className="portion-profile-grid">{profiles.map((profile, profileIndex) => {
      const titleId = `portion-profile-${profileIndex}`;
      return <article className="portion-profile-card" aria-labelledby={titleId} key={profile.profilPorsiId ?? profile.kode}>
        <header className="portion-profile-header"><div><span>Profil porsi</span><h3 id={titleId}>{profile.nama}</h3><small>{profile.kode}</small></div><strong>{profile.jumlahPorsi} porsi</strong></header>
        <ul className="portion-ingredient-list">{ingredients.map((ingredient) => {
          const portion = ingredient.porsi.find((item) => item.kode === profile.kode);
          return <li className="portion-ingredient-row" key={`${profile.kode}-${ingredient.urutan}-${ingredient.bahanId}`}>
            <div className="portion-ingredient-identity"><strong>{ingredient.bahanNama}</strong><span>{ingredient.menuNama ?? '-'}</span><small>{enumLabel(ingredient.kelompokPangan)}</small></div>
            <dl className="portion-measurements">
              <div><dt>URT</dt><dd>{portion?.satuanPenukar ?? '-'}</dd></div>
              <div><dt>Berat bersih</dt><dd>{portion?.gramBersih != null ? `${decimalValue(portion.gramBersih)} g` : '-'}</dd></div>
              <div><dt>BDD</dt><dd>{ingredient.bddPersen != null ? `${decimalValue(ingredient.bddPersen)}%` : '-'}</dd></div>
              <div><dt>Berat kotor</dt><dd>{portion?.gramKotor != null ? `${decimalValue(portion.gramKotor)} g` : '-'}</dd></div>
            </dl>
          </li>;
        })}</ul>
      </article>;
    })}</div><p className="menu-nutrition-note">Tanda “-” berarti data belum tersedia. Browser tidak menghitung berat kotor dari BDD.</p></div>;
}
function RecipeSnapshot({ calculation, editable, canManageBdd, bddReadOnlyLabel, applying, onManageBuffer, onManageBdd }: { calculation: MenuCalculation; editable: boolean; canManageBdd: boolean; bddReadOnlyLabel: string; applying: boolean; onManageBuffer: (item: MenuCalculationItem) => void; onManageBdd: (item: MenuCalculationItem) => void }) {
  const recipes = calculation.snapshotReferensi?.resep ?? [];
  return <div className="ingredient-bdd-tab">
    <section className="ingredient-needs" aria-labelledby="ingredient-needs-title">
      <div className="section-heading"><div><h2 id="ingredient-needs-title">Kebutuhan bahan dan BDD</h2><p>Ubah BDD atau cadangan langsung dari baris bahan. Total kebutuhan bahan merupakan kebutuhan kotor ditambah cadangan dari hasil kalkulasi backend.</p></div>{applying && <span className="inline-progress"><span className="spinner small" /> Menghitung ulang...</span>}</div>
      <div className="snapshot-recipes">{recipes.map((recipe) => <article key={recipe.id}><strong>{String(recipe.data.nama ?? 'Nama resep belum tersedia')}</strong><span>Versi {recipe.versi}</span><small>{objects(recipe.data.ingredients ?? recipe.data.bahan).length} bahan</small></article>)}</div>
      <ItemTable items={calculation.items} editable={editable} canManageBdd={canManageBdd} bddReadOnlyLabel={bddReadOnlyLabel} onManageBuffer={onManageBuffer} onManageBdd={onManageBdd} />
    </section>
  </div>;
}
function ItemTable({ items, editable, canManageBdd, bddReadOnlyLabel, onManageBuffer, onManageBdd }: { items: MenuCalculationItem[]; editable: boolean; canManageBdd: boolean; bddReadOnlyLabel: string; onManageBuffer: (item: MenuCalculationItem) => void; onManageBdd: (item: MenuCalculationItem) => void }) {
  return <div className="table-wrap"><table aria-label="Kebutuhan bahan menu" className="data-table calculation-table buffer-table"><thead><tr><th>Bahan</th><th>Bersih</th><th>BDD efektif</th><th>Kotor</th><th>Cadangan</th><th>Total kebutuhan bahan</th></tr></thead><tbody>{items.map((item) => <tr key={item.bahanId}><td data-label="Bahan"><strong>{item.bahanNama}</strong><small>v{item.bahanVersi}</small></td><td data-label="Bersih">{item.kebutuhanBersihGram} g</td><td data-label="BDD efektif" className="bdd-table-cell"><strong>{item.bddEfektifPersen ?? '—'}%</strong><small>{bddSourceLabel(item.bddSumber)}</small>{canManageBdd ? <button type="button" className="text-button bdd-inline-action" aria-label={`Ubah BDD ${item.bahanNama}`} onClick={() => onManageBdd(item)}>Ubah BDD</button> : <small className="bdd-inline-read-only">{bddReadOnlyLabel}</small>}</td><td data-label="Kotor">{item.kebutuhanKotorGram} g</td><td data-label="Cadangan" className="buffer-table-cell"><strong>{item.kebutuhanBufferGram} g</strong><small>{item.bufferPersen}% · {enumLabel(item.bufferSumber)}</small>{item.bufferAlasan && <small>{item.bufferAlasan}</small>}{editable && <button type="button" className="text-button buffer-inline-action" aria-label={`Sesuaikan cadangan ${item.bahanNama}`} onClick={() => onManageBuffer(item)}>Sesuaikan cadangan</button>}</td><td data-label="Total kebutuhan bahan"><strong>{item.kebutuhanDenganBufferGram} g</strong><small>Kotor + cadangan</small></td></tr>)}</tbody></table></div>;
}

function BufferAdjustmentDialog({ item, pending, onClose, onApply }: { item: MenuCalculationItem; pending: boolean; onClose: () => void; onApply: (percent: string, reason: string) => void }) {
  const [percent, setPercent] = useState(item.bufferPersen);
  const [reason, setReason] = useState(item.bufferAlasan ?? '');
  const valid = /^\d+(?:\.\d+)?$/.test(percent) && Number(percent) <= 100;
  return <Dialog title={`Sesuaikan cadangan ${item.bahanNama}`} eyebrow="Kebutuhan bahan" onClose={onClose} isDismissDisabled={pending}>
    <form onSubmit={(event) => { event.preventDefault(); if (valid) onApply(percent, reason); }}>
      <aside className="context-note"><strong>Nilai saat ini: {item.kebutuhanBufferGram} g ({item.bufferPersen}%)</strong><span>Total kebutuhan bahan akan dihitung ulang oleh backend dari kebutuhan kotor ditambah cadangan.</span></aside>
      <div className="form-grid">
        <label className="field"><span>Cadangan (%) <b className="required-marker">*</b></span><input required autoFocus aria-label={`Cadangan ${item.bahanNama}`} inputMode="decimal" pattern="\d+(\.\d+)?" aria-invalid={percent.length > 0 && !valid} value={percent} onChange={(event) => setPercent(event.target.value)} /><small>Masukkan nilai 0 sampai 100.</small></label>
        <label className="field full"><span>Keterangan</span><textarea aria-label={`Keterangan cadangan ${item.bahanNama}`} maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Tambahkan alasan penyesuaian jika diperlukan" /></label>
      </div>
      <div className="dialog-actions split"><button type="button" className="text-button" disabled={pending} onClick={() => onApply('', '')}>Gunakan cadangan default</button><div><button type="button" className="button" disabled={pending} onClick={onClose}>Batal</button><button className="button primary" disabled={pending || !valid}>{pending ? 'Menghitung ulang...' : 'Terapkan cadangan'}</button></div></div>
    </form>
  </Dialog>;
}

function legacyComparisons(calculation: MenuCalculation, nutrition?: MenuNutrition): MenuCalculationNutritionComparison[] {
  const allocationByCode = new Map(calculation.alokasiPorsi.map((allocation) => [allocation.kode, allocation]));
  return nutrition?.profilPorsi.flatMap((profile): MenuCalculationNutritionComparison[] => {
    const allocation = allocationByCode.get(profile.kode);
    if (!allocation) return [];
    return [{ profilPorsiId: profile.profilPorsiId, kode: profile.kode, nama: profile.nama, jumlahPorsi: allocation.jumlahPorsi,
      kandunganGizi: profile.kandunganGizi, kebutuhanGizi: {}, pemenuhanGizi: {}, targetGiziStatus: allocation.targetGiziStatus }];
  }) ?? [];
}
function Nutrition({ calculation, nutrition, loading, error, editable, drafts, source, reason, saving, onDraft, onSource, onReason, onSave }: { calculation: MenuCalculation; nutrition?: MenuNutrition; loading: boolean; error: unknown; editable: boolean; drafts: Record<string, string>; source: string; reason: string; saving: boolean; onDraft: (order: number, ingredientId: string, profileId: string, component: string, value: string) => void; onSource: (value: string) => void; onReason: (value: string) => void; onSave: () => void }) {
  const [showAll, setShowAll] = useState(false);
  const comparisons = calculation.perbandinganGizi?.length ? calculation.perbandinganGizi : legacyComparisons(calculation, nutrition);
  const needsFallback = !calculation.perbandinganGizi?.length || !calculation.rincianGiziBahan?.length;
  const waitingForLegacy = needsFallback && loading;
  const legacyError = needsFallback ? error : null;
  const profiles = comparisons.map((comparison) => ({ ...comparison, gramasiLengkap: Object.values(comparison.kandunganGizi).every((value) => value.complete) }));
  const ingredients = calculation.rincianGiziBahan ?? nutrition?.rincianBahan ?? [];
  const menuName = String(calculation.snapshotReferensi?.menu?.[0]?.data?.nama ?? 'Menu');
  const profilesWithoutTargets = comparisons.filter((comparison) => comparison.targetGiziStatus === 'BELUM_LENGKAP').map((comparison) => comparison.nama);
  const changed = Object.keys(drafts).length > 0;
  const valuesValid = Object.values(drafts).every((value) => /^\d+(?:\.\d+)?$/.test(value.trim()));
  const canSave = changed && valuesValid && Boolean(source.trim()) && Boolean(reason.trim()) && !saving;
  return <div>
    <div className="section-heading"><div><h2>Nilai gizi dan persen pemenuhan zat gizi (AKG)</h2><p>Nilai gizi dapat disesuaikan pada setiap bahan. Total gizi menu, kebutuhan, dan persentase pemenuhan selalu dihitung ulang oleh backend.</p></div></div>
    {waitingForLegacy ? <LoadingState label="Memuat nilai gizi per porsi" /> : legacyError ? <ErrorState error={legacyError} /> : !profiles.length || !ingredients.length ? <EmptyState title="Rincian nilai gizi belum tersedia" detail="Hitung ulang setelah backend menyediakan rincian bahan dan target gizi efektif." /> : <>
      {profilesWithoutTargets.length > 0 && <aside className="context-note"><strong>Target gizi efektif belum tersedia</strong><span>Lengkapi master Kebutuhan zat gizi untuk {profilesWithoutTargets.join(', ')} pada tanggal layanan ini. Nilai total bahan tetap ditampilkan, tetapi persentase memerlukan target sebagai pembanding.</span></aside>}
      <MenuNutritionSheet title={`${formatDate(calculation.tanggalLayanan[0])} · ${menuName}`} profiles={profiles} ingredients={ingredients} comparisons={comparisons} editable={editable} drafts={drafts} onDraftChange={(ingredient, profile, component, value) => { if (profile.profilPorsiId) onDraft(ingredient.urutan, ingredient.bahanId, profile.profilPorsiId, component, value); }} />
      {editable && changed && <form className="nutrition-adjustment-actions" onSubmit={(event) => { event.preventDefault(); if (canSave) onSave(); }}>
        <label className="field"><span>Sumber nilai <b className="required-marker">*</b></span><input required value={source} onChange={(event) => onSource(event.target.value)} /></label>
        <label className="field"><span>Alasan perubahan <b className="required-marker">*</b></span><input required value={reason} onChange={(event) => onReason(event.target.value)} /></label>
        <button className="button primary" disabled={!canSave}>{saving ? 'Menyimpan...' : 'Simpan sebagai versi Menu baru'}</button>
      </form>}
      <button type="button" className="nutrition-details-toggle" aria-expanded={showAll} aria-controls="additional-menu-calculation-nutrition" onClick={() => setShowAll((shown) => !shown)}>{showAll ? 'Sembunyikan nilai gizi lengkap' : 'Lihat nilai gizi selengkapnya'}</button>
      {showAll && <section id="additional-menu-calculation-nutrition" className="additional-nutrition" aria-labelledby="additional-menu-calculation-nutrition-title"><h3 id="additional-menu-calculation-nutrition-title">Nilai gizi lainnya</h3><div className="table-wrap"><table className="data-table" aria-label="Nilai gizi lainnya per porsi"><thead><tr><th>Komponen</th>{profiles.map((profile) => <th key={profile.profilPorsiId ?? profile.kode}>{profile.nama}</th>)}</tr></thead><tbody>{additionalNutrients.map(([key, label]) => <tr key={key}><th scope="row">{label}</th>{profiles.map((profile) => { const value = profile.kandunganGizi[key]; return <td key={profile.profilPorsiId ?? profile.kode}>{value?.value != null ? <>{decimalValue(value.value)} {value.unit.toLowerCase()}{!value.complete && <small>Data sebagian</small>}</> : '-'}</td>; })}</tr>)}</tbody></table></div></section>}
    </>}
  </div>;
}
function Cost({ calculation, corrections, canCorrect, onCorrect }: { calculation: MenuCalculation; corrections: DomainRecord[]; canCorrect: boolean; onCorrect: () => void }) {
  const rab = calculation.rabAwal;
  return <div><div className="section-heading"><div><h2>{calculation.labelHarga}</h2><p>Harga mengikuti HET efektif. Total paket mencakup bahan utama beserta cadangan dan biaya bumbu lump sum; bumbu tidak menjadi item PO.</p></div>{canCorrect && <button className="button" onClick={onCorrect}>+ Koreksi Pengawas Keuangan</button>}</div><div className="cost-summary"><article><span>Biaya dasar bahan utama</span><strong>{formatExactMoney(rab?.biayaDasarExactRupiah)}</strong></article><article><span>Biaya cadangan</span><strong>{formatExactMoney(rab?.biayaBufferExactRupiah)}</strong></article><article><span>Total bahan utama</span><strong>{formatExactMoney(rab?.biayaBahanUtamaExactRupiah ?? (rab?.biayaBumbuExactRupiah == null ? rab?.biayaTotalExactRupiah : null))}</strong></article><article><span>Biaya bumbu ({rab?.bumbuPersen ?? '—'}%)</span><strong>{formatExactMoney(rab?.biayaBumbuExactRupiah)}</strong></article><article><span>Total paket sebelum pembulatan</span><strong>{formatExactMoney(rab?.biayaTotalExactRupiah)}</strong></article><article><span>Terhadap {UI_TERMS.budgetLimit.toLowerCase()}</span><strong>{enumLabel(calculation.perbandinganPagu?.status ?? 'BELUM_LENGKAP')}</strong><small>{formatExactMoney(calculation.perbandinganPagu?.paguTotalRupiah)}</small></article></div><div className="table-wrap"><table className="data-table"><thead><tr><th>Bahan utama</th><th>HET</th><th>Dasar</th><th>Cadangan</th><th>Total</th><th>Status</th></tr></thead><tbody>{calculation.items.map((item) => <tr key={item.bahanId}><td data-label="Bahan">{item.bahanNama}</td><td data-label="HET">{item.estimasiBiaya?.hargaRupiahPerSatuan ? `${formatExactMoney(item.estimasiBiaya.hargaRupiahPerSatuan)} / ${item.estimasiBiaya.satuanHarga}` : (item.estimasiBiaya?.kekurangan ?? []).join(', ')}</td><td data-label="Dasar">{formatExactMoney(item.estimasiBiaya?.biayaDasarExactRupiah)}</td><td data-label="Cadangan">{formatExactMoney(item.estimasiBiaya?.biayaBufferExactRupiah)}</td><td data-label="Total">{formatExactMoney(item.estimasiBiaya?.biayaTotalExactRupiah)}</td><td data-label="Status"><Status value={item.estimasiBiaya?.status} /></td></tr>)}</tbody></table></div>{corrections.length > 0 && <section className="correction-timeline"><h3>Koreksi Pengawas Keuangan</h3>{corrections.map((entry) => <article key={entry.id}><div><strong>{formatExactMoney(String(entry.koreksiBiayaExactRupiah))}</strong><span>{String(entry.alasan ?? entry.reason ?? '')}</span></div><small>{formatTimestamp(String(entry.dibuatPada ?? ''))}</small></article>)}</section>}</div>;
}
function Shopping({ calculation }: { calculation: MenuCalculation }) { const items = calculation.rencanaBelanja ?? []; return <div><div className="context-note"><strong>Hanya rencana</strong><span>Tidak memilih pemasok, membuat PO, melakukan pembelian, atau mengubah stok.</span></div><div className="table-wrap"><table className="data-table"><thead><tr><th>Bahan</th><th>Dasar</th><th>Cadangan</th><th>Kebutuhan PO</th><th>Estimasi</th><th>Status</th></tr></thead><tbody>{items.map((item) => <tr key={item.bahanId}><td data-label="Bahan">{item.bahanNama}</td><td data-label="Dasar">{item.kebutuhanKotorGram} g</td><td data-label="Cadangan">{item.kebutuhanBufferGram} g</td><td data-label="Kebutuhan PO">{item.kebutuhanPoGram} g</td><td data-label="Estimasi">{formatExactMoney(item.estimasiBiaya?.biayaTotalExactRupiah)}</td><td data-label="Status"><Status value={item.status} /></td></tr>)}</tbody></table></div></div>; }
function Versions({ snapshots, history, currentId, onSelect }: { snapshots: MenuCalculation[]; history: MenuCalculation[]; currentId: string; onSelect: (id: string) => void }) { const list = history.length ? history : snapshots; return <div><div className="section-heading"><div><h2>Riwayat hasil kalkulasi</h2><p>Setiap versi menyimpan jadwal, menu, resep, bahan, porsi, penerima, gizi, harga, cadangan, persentase alokasi bumbu, {UI_TERMS.budgetLimit.toLowerCase()}, ukuran rumah tangga, dan konversi yang digunakan.</p></div></div>{!list.length ? <EmptyState /> : <div className="version-list">{list.map((item) => <button className={item.id === currentId ? 'active' : ''} key={item.id} onClick={() => onSelect(item.id)}><div><strong>Versi {item.version ?? item.snapshotVersion ?? 1}</strong><span>{item.tanggalLayanan?.[0] ?? String(item.operationalDate ?? '—')} · Bumbu {item.rabAwal?.bumbuPersen ?? '—'}%</span></div><div><Status value={item.snapshotStatus ?? item.status} /><small>{formatTimestamp(item.dihitungPada ?? item.dibuatPada)}</small></div></button>)}</div>}</div>; }
