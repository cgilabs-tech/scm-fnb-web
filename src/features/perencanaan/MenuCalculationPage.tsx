import { useMutation, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { ApiError, errorMessage, foodCostApi, menuCalculationApi, resourceApi } from '../../lib/api';
import type { DomainRecord, MenuCalculation, MenuCalculationItem, MenuCalculationNutritionComparison, MenuNutrition } from '../../lib/contract';
import { can } from '../../lib/permissions';
import { queryClient } from '../../lib/query-client';
import { useSession } from '../../lib/session';
import { EmptyState, ErrorState, LoadingState } from '../../shared/AsyncState';
import { StatusChip, type StatusTone } from '../../shared/StatusChip';
import { FoodCostProposalPanel } from './FoodCostProposalPanel';
import { enumLabel, formatDate } from '../../shared/format';
import { decimalValue, MenuNutritionSheet } from '../../shared/MenuNutritionSheet';

type Tab = 'ringkasan' | 'porsi' | 'resep' | 'gizi' | 'biaya' | 'belanja' | 'versi';
type BufferOption = { bahanId: string; bufferPercent: string; bufferReason?: string };
const tabs: Array<{ key: Tab; label: string }> = [
  { key: 'ringkasan', label: 'Ringkasan' }, { key: 'porsi', label: 'Porsi' }, { key: 'resep', label: 'Resep & bahan' }, { key: 'gizi', label: 'Gizi' },
  { key: 'biaya', label: 'Biaya menu' }, { key: 'belanja', label: 'Rencana belanja' }, { key: 'versi', label: 'Riwayat versi' },
];
const additionalNutrients = [
  ['airG', 'Air'], ['abuG', 'Abu'], ['kalsiumMg', 'Kalsium'], ['fosforMg', 'Fosfor'], ['besiMg', 'Besi'],
  ['natriumMg', 'Natrium'], ['kaliumMg', 'Kalium'], ['tembagaMg', 'Tembaga'], ['sengMg', 'Seng'], ['retinolMcg', 'Retinol'],
  ['betaKarotenMcg', 'Beta karoten'], ['karotenTotalMcg', 'Karoten total'], ['thiaminMg', 'Tiamin'], ['riboflavinMg', 'Riboflavin'],
  ['niasinMg', 'Niasin'], ['vitaminCMg', 'Vitamin C'],
] as const;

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
function Status({ value }: { value?: string }) { const status = value ?? 'BELUM_LENGKAP'; return <StatusChip value={status} tone={calculationTone(value)} displayLabel={enumLabel(status)} />; }

export function MenuCalculationPage() {
  const permissions = useSession((state) => state.user?.permissions);
  const [scheduleId, setScheduleId] = useState('');
  const [serviceDate, setServiceDate] = useState('');
  const [tab, setTab] = useState<Tab>('ringkasan');
  const [result, setResult] = useState<MenuCalculation | null>(null);
  const [feedback, setFeedback] = useState('');
  const [bufferOptions, setBufferOptions] = useState<Record<string, BufferOption>>({});
  const [bufferDrafts, setBufferDrafts] = useState<Record<string, { percent: string; reason: string }>>({});
  const [selectedSnapshotId, setSelectedSnapshotId] = useState('');
  const [calculateLive, setCalculateLive] = useState(false);
  const [bufferUpdatePending, setBufferUpdatePending] = useState(false);
  const [bufferUpdateStarted, setBufferUpdateStarted] = useState(false);
  const [showCorrection, setShowCorrection] = useState(false);
  const [correctionAmount, setCorrectionAmount] = useState('');
  const [correctionReason, setCorrectionReason] = useState('');
  const [evidence, setEvidence] = useState<File | null>(null);
  const scheduleQuery = useQuery({ queryKey: ['menu-calculation', 'schedules'], queryFn: ({ signal }) => resourceApi.list('/perencanaan/jadwal-menu', new URLSearchParams({ limit: '50', offset: '0' }), signal) });
  const snapshotQuery = useQuery({ queryKey: ['menu-calculation', 'snapshots'], queryFn: ({ signal }) => menuCalculationApi.list(signal) });
  const selectedSchedule = scheduleQuery.data?.items.find((item) => item.id === scheduleId);
  const scheduleDates = objects(selectedSchedule?.items).map((item) => String(item.tanggalLayanan ?? '')).filter(Boolean);
  const latestSnapshot = snapshotQuery.data?.items
    .filter((snapshot) => snapshot.jadwalMenuId === scheduleId && (snapshot.tanggalLayanan?.includes(serviceDate) || snapshot.operationalDate === serviceDate))
    .sort((left, right) => Number(right.version ?? right.snapshotVersion ?? 0) - Number(left.version ?? left.snapshotVersion ?? 0))[0];
  const currentDate = jakartaDate();
  const historical = Boolean(serviceDate && serviceDate < currentDate);
  const canInputMenu = can('menu', 'input', permissions);
  const canSave = canInputMenu && !historical;
  const canEditBuffer = canInputMenu && !historical && !selectedSnapshotId;
  const canCorrect = can('rab', 'verify', permissions);
  const calculationItems = Object.values(bufferOptions);
  const bufferSignature = calculationItems.map((item) => `${item.bahanId}:${item.bufferPercent}:${item.bufferReason ?? ''}`).sort().join('|');

  useEffect(() => {
    if (!scheduleId && scheduleQuery.data?.items.length) setScheduleId(scheduleQuery.data.items.find((item) => String(item.recordStatus ?? item.status) === 'DISETUJUI')?.id ?? scheduleQuery.data.items[0].id);
  }, [scheduleId, scheduleQuery.data]);
  useEffect(() => { if (scheduleId && !scheduleDates.includes(serviceDate)) setServiceDate(scheduleDates[0] ?? ''); }, [scheduleId, scheduleDates.join('|'), serviceDate]);
  useEffect(() => {
    if (!scheduleId || !serviceDate || calculateLive || selectedSnapshotId) return;
    setSelectedSnapshotId(latestSnapshot?.id ?? '');
  }, [scheduleId, serviceDate, calculateLive, selectedSnapshotId, latestSnapshot?.id]);

  const calculationQuery = useQuery({
    queryKey: ['menu-calculation', 'calculate', scheduleId, serviceDate, bufferSignature],
    queryFn: ({ signal }) => menuCalculationApi.calculate({ jadwalMenuId: scheduleId, tanggalLayanan: serviceDate, items: calculationItems }, signal),
    enabled: Boolean(scheduleId && serviceDate && !selectedSnapshotId && snapshotQuery.isSuccess && (calculateLive || !latestSnapshot)),
  });
  const save = useMutation({
    mutationFn: () => menuCalculationApi.save({ jadwalMenuId: scheduleId, tanggalLayanan: serviceDate, items: calculationItems }),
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
    setCalculateLive(true); setSelectedSnapshotId(''); setResult(null); setFeedback('');
    const refreshed = await calculationQuery.refetch();
    setFeedback(refreshed.error ? errorMessage(refreshed.error) : 'Kalkulasi berhasil diperbarui. Hasil ini belum disimpan sebagai versi.');
  }

  function applyBuffers(items: MenuCalculationItem[]) {
    const next = { ...bufferOptions };
    for (const item of items) {
      const draft = bufferDrafts[item.bahanId];
      if (!draft) continue;
      const percent = draft.percent.trim();
      const reason = draft.reason.trim();
      if (!percent) { delete next[item.bahanId]; continue; }
      if (!/^\d+(?:\.\d+)?$/.test(percent) || Number(percent) > 100) {
        setFeedback(`Cadangan ${item.bahanNama} harus berupa angka 0 sampai 100 persen.`); return;
      }
      next[item.bahanId] = { bahanId: item.bahanId, bufferPercent: percent, ...(reason ? { bufferReason: reason } : {}) };
    }
    setResult(null); setFeedback(''); setBufferUpdateStarted(false); setBufferUpdatePending(true); setBufferOptions(next); setBufferDrafts({});
  }

  function clearCalculationSelection() {
    setCalculateLive(false); setSelectedSnapshotId(''); setResult(null); setBufferOptions({}); setBufferDrafts({}); setBufferUpdatePending(false); setBufferUpdateStarted(false); setFeedback('');
  }

  useEffect(() => {
    if (bufferUpdatePending && calculationQuery.isFetching) setBufferUpdateStarted(true);
  }, [bufferUpdatePending, calculationQuery.isFetching]);
  useEffect(() => {
    if (!bufferUpdatePending || !bufferUpdateStarted || calculationQuery.isFetching || calculationQuery.isPending) return;
    setBufferUpdatePending(false);
    setBufferUpdateStarted(false);
    setFeedback(calculationQuery.error ? errorMessage(calculationQuery.error) : 'Cadangan diterapkan dan hasil kalkulasi telah diperbarui.');
  }, [bufferUpdatePending, bufferUpdateStarted, calculationQuery.isFetching, calculationQuery.isPending, calculationQuery.dataUpdatedAt, calculationQuery.error]);

  useEffect(() => { if (detailQuery.data) { setScheduleId(detailQuery.data.jadwalMenuId); setServiceDate(detailQuery.data.tanggalLayanan[0] ?? ''); } }, [detailQuery.data]);
  const selectedSnapshot = snapshotQuery.data?.items.find((item) => item.id === selectedSnapshotId);
  const shown = detailQuery.data ?? selectedSnapshot ?? result ?? calculationQuery.data;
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
    enabled: Boolean(shownSnapshotId),
  });
  const approvedFoodCost = foodCostQuery.data?.items[0]?.reviewTerbaru?.proyeksiFinal;
  const shownRab = approvedFoodCost?.status === 'DISETUJUI_FINANCE' ? approvedFoodCost.rabFinal : shown?.rabAwal;
  const shownPagu = approvedFoodCost?.status === 'DISETUJUI_FINANCE' ? approvedFoodCost.perbandinganPaguFinal : shown?.perbandinganPagu;
  const displayedFeedback = feedback || (calculationQuery.error ? errorMessage(calculationQuery.error) : '');

  return <div className="page-stack menu-calculation-page">
    <div className="page-heading"><div><span className="eyebrow">Perencanaan / Ahli Gizi</span><h1>Kalkulasi Menu</h1><p>Hitung porsi, gizi, perkiraan biaya HET, pagu, kebutuhan bahan, dan rencana belanja untuk satu tanggal layanan.</p></div><div className="heading-actions">{shown?.snapshotStatus && <Status value={shown.snapshotStatus} />}{shown && <button className="button" disabled={!canSave || save.isPending} onClick={() => save.mutate()}>{save.isPending ? 'Menyimpan...' : 'Simpan hasil kalkulasi'}</button>}<button className="button primary" disabled={!scheduleId || !serviceDate || calculationQuery.isFetching} onClick={() => void recalculate()}>{calculationQuery.isFetching ? 'Menghitung...' : 'Hitung ulang'}</button></div></div>
    <section className="panel calculation-controls"><div className="calculation-control-grid"><label className="field"><span>Jadwal Menu <b className="required-marker">*</b></span><select value={scheduleId} onChange={(event) => { setScheduleId(event.target.value); setServiceDate(''); clearCalculationSelection(); }}><option value="">Pilih jadwal</option>{scheduleQuery.data?.items.map((schedule) => <option key={schedule.id} value={schedule.id}>{String(schedule.nama ?? 'Nama jadwal belum tersedia')} · v{String(schedule.version ?? 1)} · {enumLabel(schedule.recordStatus ?? schedule.status ?? '')}</option>)}</select></label><label className="field"><span>Tanggal layanan <b className="required-marker">*</b></span><select value={serviceDate} onChange={(event) => { setServiceDate(event.target.value); clearCalculationSelection(); }} disabled={!scheduleId}><option value="">Pilih tanggal</option>{scheduleDates.map((date) => <option key={date} value={date}>{formatDate(date)}</option>)}</select></label><div className="calculation-source"><span>Hasil kalkulasi</span><strong>{selectedSnapshotId ? `Tersimpan · Versi ${shown?.version ?? shown?.snapshotVersion ?? latestSnapshot?.version ?? 1}` : 'Pratinjau belum disimpan'}</strong><small>{selectedSnapshotId ? 'Versi sebelumnya tersedia di tab Riwayat versi.' : 'Simpan hasil untuk melanjutkan ke usulan biaya menu.'}</small></div><div className="calculation-source"><span>Sumber porsi</span><strong>Data penerima yang berlaku</strong><small>Jumlah dihitung otomatis sesuai profil porsi pada tanggal layanan.</small></div></div><p className="required-fields-note">- Kolom bertanda <b className="required-marker">*</b> wajib diisi.</p>{historical && <div className="inline-alert">Periode lampau hanya dapat dilihat. Anda tetap dapat membuka versi lama, tetapi tidak dapat menyimpan kalkulasi baru.</div>}</section>
    {displayedFeedback && <div className={`inline-alert ${calculationQuery.error instanceof ApiError || save.error instanceof ApiError || correction.error ? '' : 'success'}`} role="status">{displayedFeedback}</div>}
    {(scheduleQuery.isLoading || snapshotQuery.isLoading) ? <section className="panel"><LoadingState label="Memuat kalkulasi menu" /></section> : (scheduleQuery.error || snapshotQuery.error) ? <section className="panel"><ErrorState error={scheduleQuery.error ?? snapshotQuery.error} onRetry={() => { void scheduleQuery.refetch(); void snapshotQuery.refetch(); }} /></section> : <>
      <section className="calculation-kpis">
        <article><span>Total porsi</span><strong>{shown?.jumlahPorsiTotal ?? '—'}</strong><small>{shown?.alokasiPorsi?.length ?? 0} profil porsi</small></article>
        <article><span>{approvedFoodCost?.status === 'DISETUJUI_FINANCE' ? 'Biaya menu final' : 'Perkiraan biaya berdasarkan HET'}</span><strong>{formatExactMoney(shownRab?.biayaTotalExactRupiah)}</strong><Status value={approvedFoodCost?.status === 'DISETUJUI_FINANCE' ? 'DISETUJUI_FINANCE' : shownRab?.status} /></article>
        <article><span>Pagu</span><strong>{formatExactMoney(shownPagu?.paguTotalRupiah)}</strong><Status value={shownPagu?.status} /></article>
        <article><span>Pembulatan RAB</span><strong>{shownRab?.biayaDibulatkanRupiah == null ? 'Belum ditetapkan' : formatExactMoney(String(shownRab.biayaDibulatkanRupiah))}</strong><Status value={shownRab?.statusPembulatan} /></article>
      </section>
      <section className="panel calculation-workspace"><div className="calculation-tabs" role="tablist">{tabs.map((item) => <button role="tab" aria-selected={tab === item.key} className={tab === item.key ? 'active' : ''} key={item.key} onClick={() => setTab(item.key)}>{item.label}</button>)}</div>
        {!shown && calculationQuery.isPending && scheduleId && serviceDate ? <LoadingState label="Menghitung menu" /> : !shown ? <EmptyState title="Pilih jadwal dan tanggal layanan" detail="Kalkulasi akan muncul otomatis memakai penerima, profil porsi, Resep, Bahan, HET, cadangan, pagu, dan target yang efektif pada tanggal layanan." /> : <div className="calculation-tab-content">
          {tab === 'ringkasan' && <Summary calculation={shown} />}
          {tab === 'porsi' && <PortionSheet calculation={shown} />}
          {tab === 'resep' && <RecipeSnapshot calculation={shown} drafts={bufferDrafts} editable={canEditBuffer} applying={bufferUpdatePending} onDraft={(bahanId, field, value) => setBufferDrafts((current) => ({ ...current, [bahanId]: { percent: current[bahanId]?.percent ?? '', reason: current[bahanId]?.reason ?? '', [field]: value } }))} onApply={() => applyBuffers(shown.items)} />}
          {tab === 'gizi' && <Nutrition calculation={shown} nutrition={portionNutritionQuery.data} loading={portionNutritionQuery.isLoading} error={portionNutritionQuery.error} />}
          {tab === 'biaya' && <div className="food-cost-stack"><FoodCostProposalPanel calculation={shown} /><details className="legacy-cost-estimate"><summary>Perkiraan HET sebelumnya dan koreksi total</summary><Cost calculation={shown} corrections={correctionQuery.data?.items ?? []} canCorrect={canCorrect && Boolean(selectedSnapshotId)} onCorrect={() => { setCorrectionAmount(shown.rabAwal?.biayaTotalExactRupiah ?? ''); setShowCorrection(true); }} /></details></div>}
          {tab === 'belanja' && <Shopping calculation={shown} />}
          {tab === 'versi' && <Versions snapshots={snapshotQuery.data?.items ?? []} history={historyQuery.data ?? []} currentId={shown.id} onSelect={(id) => { setCalculateLive(false); setSelectedSnapshotId(id); setTab('ringkasan'); }} />}
        </div>}
      </section>
    </>}
    {showCorrection && <div className="dialog-backdrop"><form className="dialog" onSubmit={(event) => { event.preventDefault(); correction.mutate(); }}><div className="dialog-header"><div><span className="eyebrow">Koreksi Pengawas Keuangan</span><h2>Koreksi perkiraan biaya menu</h2></div><button type="button" className="icon-button" aria-label="Tutup" onClick={() => setShowCorrection(false)}>×</button></div><p className="context-note">Koreksi disimpan sebagai catatan baru. Resep, gramasi, dan catatan sebelumnya tidak berubah.</p><label className="field"><span>Nilai koreksi (rupiah) <b className="required-marker">*</b></span><input required inputMode="decimal" pattern="\d+(\.\d{1,6})?" value={correctionAmount} onChange={(event) => setCorrectionAmount(event.target.value)} /></label><label className="field"><span>Alasan <b className="required-marker">*</b></span><textarea required maxLength={500} value={correctionReason} onChange={(event) => setCorrectionReason(event.target.value)} /></label><label className="field"><span>Bukti PDF/JPEG/PNG <b className="required-marker">*</b></span><input required type="file" accept="application/pdf,image/jpeg,image/png" onChange={(event) => setEvidence(event.target.files?.[0] ?? null)} /></label><p className="required-fields-note">- Kolom bertanda <b className="required-marker">*</b> wajib diisi.</p><div className="dialog-actions"><button type="button" className="button" onClick={() => setShowCorrection(false)}>Batal</button><button className="button primary" disabled={correction.isPending}>{correction.isPending ? 'Menyimpan...' : 'Simpan koreksi'}</button></div></form></div>}
  </div>;
}

function Summary({ calculation }: { calculation: MenuCalculation }) { return <div className="summary-layout"><section><h2>Alokasi porsi</h2><div className="allocation-list">{calculation.alokasiPorsi.map((item) => <article key={item.profilPorsiId ?? item.kode}><div><strong>{item.nama}</strong><small>{item.kode} · {enumLabel(item.sumber)}</small></div><b>{item.jumlahPorsi} porsi</b><Status value={item.paguStatus} /></article>)}</div></section><section><h2>Kelengkapan referensi</h2><dl className="reference-summary"><div><dt>Jadwal</dt><dd>v{calculation.jadwalMenuVersi}</dd></div><div><dt>Menu</dt><dd>{calculation.snapshotReferensi?.menu?.length ?? 0} versi</dd></div><div><dt>Resep</dt><dd>{calculation.snapshotReferensi?.resep?.length ?? 0} versi</dd></div><div><dt>Bahan</dt><dd>{calculation.items.length} item</dd></div><div><dt>Sumber penerima</dt><dd>{calculation.snapshotReferensi?.sumberPenerima ? enumLabel(calculation.snapshotReferensi.sumberPenerima) : '—'}</dd></div><div><dt>Harga</dt><dd>{calculation.labelHarga}</dd></div></dl></section></div>; }

function PortionSheet({ calculation }: { calculation: MenuCalculation }) {
  const profiles = [...new Map(calculation.alokasiPorsi.map((allocation) => [allocation.kode, allocation])).values()]
    .sort((left, right) => (left.kode === 'KECIL' ? 0 : left.kode === 'BESAR' ? 1 : 2) - (right.kode === 'KECIL' ? 0 : right.kode === 'BESAR' ? 1 : 2));
  const ingredients = calculation.rincianGiziBahan ?? [];
  if (!profiles.length || !ingredients.length) return <EmptyState title="Rincian porsi belum tersedia" detail="Hitung ulang agar backend menyediakan URT, berat bersih, BDD, dan berat kotor per profil porsi." />;
  return <div><div className="section-heading"><div><h2>Kebutuhan bahan makanan per porsi</h2><p>Susunan mengikuti sheet Porsi Excel. Berat kotor dan seluruh hasil bisnis berasal dari backend.</p></div></div>
    <div className="portion-sheet-wrap matrix-table-wrap" role="region" aria-label="Tabel kebutuhan bahan per profil porsi" tabIndex={0}><table aria-label="Kebutuhan bahan per profil porsi" className="data-table portion-sheet matrix-table"><thead><tr>{profiles.map((profile) => <th colSpan={7} key={profile.kode}>Kebutuhan bahan makanan untuk {profile.nama}</th>)}</tr><tr>{profiles.flatMap((profile) => ['Kelompok pangan', 'Menu', 'Bahan makanan', 'URT', 'Berat bersih', 'BDD', 'Berat kotor'].map((label) => <th key={`${profile.kode}-${label}`}>{label}</th>))}</tr></thead>
      <tbody>{ingredients.map((ingredient) => <tr key={`${ingredient.urutan}-${ingredient.bahanId}`}>{profiles.flatMap((profile) => { const portion = ingredient.porsi.find((item) => item.kode === profile.kode); return [
        <td key={`${profile.kode}-group`}>{enumLabel(ingredient.kelompokPangan)}</td>, <td key={`${profile.kode}-menu`}>{ingredient.menuNama ?? '-'}</td>,
        <td key={`${profile.kode}-ingredient`}>{ingredient.bahanNama}</td>, <td key={`${profile.kode}-urt`}>{portion?.satuanPenukar ?? '-'}</td>,
        <td key={`${profile.kode}-clean`}>{portion?.gramBersih != null ? `${decimalValue(portion.gramBersih)} g` : '-'}</td>,
        <td key={`${profile.kode}-bdd`}>{ingredient.bddPersen != null ? `${decimalValue(ingredient.bddPersen)}%` : '-'}</td>,
        <td key={`${profile.kode}-gross`}>{portion?.gramKotor != null ? `${decimalValue(portion.gramKotor)} g` : '-'}</td>,
      ]; })}</tr>)}</tbody></table></div><p className="menu-nutrition-note">Tanda “-” berarti data belum tersedia. Browser tidak menghitung berat kotor dari BDD.</p></div>;
}
function RecipeSnapshot({ calculation, drafts, editable, applying, onDraft, onApply }: { calculation: MenuCalculation; drafts: Record<string, { percent: string; reason: string }>; editable: boolean; applying: boolean; onDraft: (bahanId: string, field: 'percent' | 'reason', value: string) => void; onApply: () => void }) { const recipes = calculation.snapshotReferensi?.resep ?? []; return <div><div className="section-heading"><div><h2>Resep dan kebutuhan bahan</h2><p>Gramasi bersih mengikuti versi resep yang dipakai. Kebutuhan kotor memperhitungkan BDD, sedangkan cadangan dapat disesuaikan per bahan dan dihitung ulang otomatis.</p></div>{editable && <button className="button" disabled={applying || !Object.keys(drafts).length} onClick={onApply}>{applying ? 'Menghitung ulang...' : 'Terapkan cadangan'}</button>}</div><div className="snapshot-recipes">{recipes.map((recipe) => <article key={recipe.id}><strong>{String(recipe.data.nama ?? 'Nama resep belum tersedia')}</strong><span>Versi {recipe.versi}</span><small>{objects(recipe.data.ingredients ?? recipe.data.bahan).length} bahan</small></article>)}</div><ItemTable items={calculation.items} drafts={drafts} editable={editable} onDraft={onDraft} /></div>; }
function ItemTable({ items, drafts, editable, onDraft }: { items: MenuCalculationItem[]; drafts: Record<string, { percent: string; reason: string }>; editable: boolean; onDraft: (bahanId: string, field: 'percent' | 'reason', value: string) => void }) { return <div className="table-wrap"><table className="data-table calculation-table buffer-table"><thead><tr><th>Bahan</th><th>Bersih</th><th>Kotor</th><th>Cadangan</th>{editable && <><th>Cadangan baru (%)</th><th>Keterangan</th></>}<th>Kebutuhan PO</th></tr></thead><tbody>{items.map((item) => { const draft = drafts[item.bahanId]; return <tr key={item.bahanId}><td data-label="Bahan"><strong>{item.bahanNama}</strong><small>v{item.bahanVersi}</small></td><td data-label="Bersih">{item.kebutuhanBersihGram} g</td><td data-label="Kotor">{item.kebutuhanKotorGram} g</td><td data-label="Cadangan">{item.kebutuhanBufferGram} g <small>{item.bufferPersen}% · {enumLabel(item.bufferSumber)}</small>{item.bufferAlasan && <small>{item.bufferAlasan}</small>}</td>{editable && <><td data-label="Cadangan baru (%)"><label className="compact-field"><span className="sr-only">Cadangan baru {item.bahanNama}</span><input aria-label={`Cadangan baru ${item.bahanNama}`} inputMode="decimal" placeholder={item.bufferPersen} value={draft?.percent ?? ''} onChange={(event) => onDraft(item.bahanId, 'percent', event.target.value)} /><button type="button" className="text-button" onClick={() => onDraft(item.bahanId, 'percent', '')}>Pakai default</button></label></td><td data-label="Keterangan"><label className="compact-field"><span>Keterangan (opsional)</span><input aria-label={`Keterangan cadangan ${item.bahanNama}`} maxLength={500} placeholder="Tambahkan keterangan" value={draft?.reason ?? ''} onChange={(event) => onDraft(item.bahanId, 'reason', event.target.value)} /></label></td></>}<td data-label="Kebutuhan PO">{item.kebutuhanPoGram} g</td></tr>; })}</tbody></table></div>; }
function legacyComparisons(calculation: MenuCalculation, nutrition?: MenuNutrition): MenuCalculationNutritionComparison[] {
  const allocationByCode = new Map(calculation.alokasiPorsi.map((allocation) => [allocation.kode, allocation]));
  return nutrition?.profilPorsi.flatMap((profile): MenuCalculationNutritionComparison[] => {
    const allocation = allocationByCode.get(profile.kode);
    if (!allocation) return [];
    return [{ profilPorsiId: profile.profilPorsiId, kode: profile.kode, nama: profile.nama, jumlahPorsi: allocation.jumlahPorsi,
      kandunganGizi: profile.kandunganGizi, kebutuhanGizi: {}, pemenuhanGizi: {}, targetGiziStatus: allocation.targetGiziStatus }];
  }) ?? [];
}
function Nutrition({ calculation, nutrition, loading, error }: { calculation: MenuCalculation; nutrition?: MenuNutrition; loading: boolean; error: unknown }) {
  const [showAll, setShowAll] = useState(false);
  const comparisons = calculation.perbandinganGizi?.length ? calculation.perbandinganGizi : legacyComparisons(calculation, nutrition);
  const needsFallback = !calculation.perbandinganGizi?.length || !calculation.rincianGiziBahan?.length;
  const waitingForLegacy = needsFallback && loading;
  const legacyError = needsFallback ? error : null;
  const profiles = comparisons.map((comparison) => ({ ...comparison, gramasiLengkap: Object.values(comparison.kandunganGizi).every((value) => value.complete) }));
  const ingredients = calculation.rincianGiziBahan ?? nutrition?.rincianBahan ?? [];
  const menuName = String(calculation.snapshotReferensi?.menu?.[0]?.data?.nama ?? 'Menu');
  return <div><div className="section-heading"><div><h2>Nilai gizi dan persen pemenuhan zat gizi (AKG)</h2><p>Rincian bahan, gramasi, dan dua blok nilai gizi disusun mengikuti lembar Nilai Gizi Excel.</p></div></div>{waitingForLegacy ? <LoadingState label="Memuat nilai gizi per porsi" /> : legacyError ? <ErrorState error={legacyError} /> : !profiles.length || !ingredients.length ? <EmptyState title="Rincian nilai gizi belum tersedia" detail="Hitung ulang setelah backend menyediakan rincian bahan dan target gizi efektif." /> : <><MenuNutritionSheet title={`${formatDate(calculation.tanggalLayanan[0])} · ${menuName}`} profiles={profiles} ingredients={ingredients} comparisons={comparisons} /><button type="button" className="nutrition-details-toggle" aria-expanded={showAll} aria-controls="additional-menu-calculation-nutrition" onClick={() => setShowAll((shown) => !shown)}>{showAll ? 'Sembunyikan nilai gizi lengkap' : 'Lihat nilai gizi selengkapnya'}</button>{showAll && <section id="additional-menu-calculation-nutrition" className="additional-nutrition" aria-labelledby="additional-menu-calculation-nutrition-title"><h3 id="additional-menu-calculation-nutrition-title">Nilai gizi lainnya</h3><div className="table-wrap"><table className="data-table compact-detail-table" aria-label="Nilai gizi lainnya per porsi"><thead><tr><th>Komponen</th>{profiles.map((profile) => <th key={profile.profilPorsiId ?? profile.kode}>{profile.nama}</th>)}</tr></thead><tbody>{additionalNutrients.map(([key, label]) => <tr key={key}><th scope="row">{label}</th>{profiles.map((profile) => { const value = profile.kandunganGizi[key]; return <td data-label={profile.nama} key={profile.profilPorsiId ?? profile.kode}>{value?.complete && value.value != null ? `${decimalValue(value.value)} ${value.unit.toLowerCase()}` : '-'}</td>; })}</tr>)}</tbody></table></div></section>}<p className="menu-nutrition-note">Tanda “-” berarti kandungan, satuan penukar, atau target belum diisi. Semua nilai gizi dan persentase berasal dari backend.</p></>}</div>;
}
function Cost({ calculation, corrections, canCorrect, onCorrect }: { calculation: MenuCalculation; corrections: DomainRecord[]; canCorrect: boolean; onCorrect: () => void }) { return <div><div className="section-heading"><div><h2>{calculation.labelHarga}</h2><p>Harga mengikuti HET yang berlaku pada tanggal layanan. Biaya dasar dan cadangan disajikan terpisah.</p></div>{canCorrect && <button className="button" onClick={onCorrect}>+ Koreksi Pengawas Keuangan</button>}</div><div className="cost-summary"><article><span>Biaya dasar</span><strong>{formatExactMoney(calculation.rabAwal?.biayaDasarExactRupiah)}</strong></article><article><span>Biaya cadangan</span><strong>{formatExactMoney(calculation.rabAwal?.biayaBufferExactRupiah)}</strong></article><article><span>Total sebelum pembulatan</span><strong>{formatExactMoney(calculation.rabAwal?.biayaTotalExactRupiah)}</strong></article></div><div className="table-wrap"><table className="data-table"><thead><tr><th>Bahan</th><th>HET</th><th>Dasar</th><th>Cadangan</th><th>Total</th><th>Status</th></tr></thead><tbody>{calculation.items.map((item) => <tr key={item.bahanId}><td data-label="Bahan">{item.bahanNama}</td><td data-label="HET">{item.estimasiBiaya?.hargaRupiahPerSatuan ? `${formatExactMoney(item.estimasiBiaya.hargaRupiahPerSatuan)} / ${item.estimasiBiaya.satuanHarga}` : (item.estimasiBiaya?.kekurangan ?? []).join(', ')}</td><td data-label="Dasar">{formatExactMoney(item.estimasiBiaya?.biayaDasarExactRupiah)}</td><td data-label="Cadangan">{formatExactMoney(item.estimasiBiaya?.biayaBufferExactRupiah)}</td><td data-label="Total">{formatExactMoney(item.estimasiBiaya?.biayaTotalExactRupiah)}</td><td data-label="Status"><Status value={item.estimasiBiaya?.status} /></td></tr>)}</tbody></table></div>{corrections.length > 0 && <section className="correction-timeline"><h3>Koreksi Pengawas Keuangan</h3>{corrections.map((entry) => <article key={entry.id}><div><strong>{formatExactMoney(String(entry.koreksiBiayaExactRupiah))}</strong><small>Selisih {formatExactMoney(String(entry.selisihExactRupiah))}</small></div><p>{String(entry.alasan)}</p><time>{formatTimestamp(String(entry.dikoreksiPada))}</time></article>)}</section>}</div>; }
function Shopping({ calculation }: { calculation: MenuCalculation }) { const items = calculation.rencanaBelanja ?? []; return <div><div className="context-note"><strong>Hanya rencana</strong><span>Tidak memilih pemasok, membuat PO, melakukan pembelian, atau mengubah stok.</span></div><div className="table-wrap"><table className="data-table"><thead><tr><th>Bahan</th><th>Dasar</th><th>Cadangan</th><th>Kebutuhan PO</th><th>Estimasi</th><th>Status</th></tr></thead><tbody>{items.map((item) => <tr key={item.bahanId}><td data-label="Bahan">{item.bahanNama}</td><td data-label="Dasar">{item.kebutuhanKotorGram} g</td><td data-label="Cadangan">{item.kebutuhanBufferGram} g</td><td data-label="Kebutuhan PO">{item.kebutuhanPoGram} g</td><td data-label="Estimasi">{formatExactMoney(item.estimasiBiaya?.biayaTotalExactRupiah)}</td><td data-label="Status"><Status value={item.status} /></td></tr>)}</tbody></table></div></div>; }
function Versions({ snapshots, history, currentId, onSelect }: { snapshots: MenuCalculation[]; history: MenuCalculation[]; currentId: string; onSelect: (id: string) => void }) { const list = history.length ? history : snapshots; return <div><div className="section-heading"><div><h2>Riwayat hasil kalkulasi</h2><p>Setiap versi menyimpan jadwal, menu, resep, bahan, porsi, penerima, gizi, harga, cadangan, pagu, ukuran rumah tangga, dan konversi yang digunakan.</p></div></div>{!list.length ? <EmptyState /> : <div className="version-list">{list.map((item) => <button className={item.id === currentId ? 'active' : ''} key={item.id} onClick={() => onSelect(item.id)}><div><strong>Versi {item.version ?? item.snapshotVersion ?? 1}</strong><span>{item.tanggalLayanan?.[0] ?? String(item.operationalDate ?? '—')}</span></div><div><Status value={item.snapshotStatus ?? item.status} /><small>{formatTimestamp(item.dihitungPada ?? item.dibuatPada)}</small></div></button>)}</div>}</div>; }
