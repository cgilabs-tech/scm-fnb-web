import { useQuery } from '@tanstack/react-query';
import { startTransition, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../../lib/api';
import type { DashboardIndicator, DashboardResponse } from '../../lib/contract';
import { roleLabel } from '../../lib/permissions';
import { queryKeys } from '../../lib/query-client';
import { useSession } from '../../lib/session';
import { EmptyState, ErrorState } from '../../shared/AsyncState';
import { DashboardSkeleton } from '../../shared/RouteLoading';
import { StatusChip } from '../../shared/StatusChip';
import { formatMoney, humanize } from '../../shared/format';

type DashboardAction = DashboardResponse['actionQueue'][number];
type OperationalIndicator = DashboardResponse['operationalIndicators'][number];
type ActionCategory = 'all' | 'procurement' | 'planning' | 'qc' | 'finance';
type ActionDisplayCategory = Exclude<ActionCategory, 'all'> | 'other';
type DashboardActionDisplay = DashboardAction & {
  category: ActionDisplayCategory;
  typeLabel: string;
  summary: string;
  status: string;
  warning?: string;
  actionLabel: string;
};

const actionMetadata: Record<string, { category: ActionDisplayCategory; typeLabel: string; actionLabel: string; actionable: boolean }> = {
  PURCHASE_ORDER: { category: 'procurement', typeLabel: 'Pesanan pembelian', actionLabel: 'Buka PO', actionable: true },
  PENGADAAN_LANGSUNG: { category: 'procurement', typeLabel: 'Pengadaan langsung', actionLabel: 'Buka pengadaan', actionable: true },
  RESEP: { category: 'planning', typeLabel: 'Resep', actionLabel: 'Buka resep', actionable: true },
  MENU: { category: 'planning', typeLabel: 'Menu', actionLabel: 'Buka menu', actionable: true },
  KOREKSI_QC: { category: 'qc', typeLabel: 'Koreksi QC', actionLabel: 'Buka koreksi', actionable: true },
  NOTA_KREDIT: { category: 'finance', typeLabel: 'Nota kredit', actionLabel: 'Buka nota kredit', actionable: true },
  RAB: { category: 'finance', typeLabel: 'RAB', actionLabel: 'Buka RAB', actionable: false },
};

const actionFilters: Array<{ key: ActionCategory; label: string }> = [
  { key: 'all', label: 'Semua' },
  { key: 'procurement', label: 'Pengadaan' },
  { key: 'planning', label: 'Menu & resep' },
  { key: 'qc', label: 'QC' },
  { key: 'finance', label: 'Keuangan' },
];

const operationalFlowMetadata: Record<string, { detail: string; order: number }> = {
  poUnreceived: { detail: 'Menunggu penerimaan pertama', order: 10 },
  poPartial: { detail: 'Penerimaan fisik belum lengkap', order: 20 },
  waitingQc: { detail: 'Penerimaan menunggu keputusan QC', order: 30 },
};

const operationalIssueMetadata: Record<string, { detail: string; severity: 'blocking' | 'warning' | 'info'; order: number }> = {
  overdueClaims: { detail: 'Klaim pemasok telah melewati tenggat', severity: 'blocking', order: 10 },
  overReceipt: { detail: 'Jumlah penerimaan melebihi PO', severity: 'warning', order: 20 },
  qcCorrections: { detail: 'Menunggu keputusan Kepala SPPG', severity: 'warning', order: 30 },
  openClaims: { detail: 'Menunggu tindak lanjut pemasok', severity: 'warning', order: 40 },
  closedUnpaid: { detail: 'Penerimaan selesai, kewajiban belum lunas', severity: 'info', order: 50 },
};

const dashboardDateFormatter = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' });
const dashboardDateLabelFormatter = new Intl.DateTimeFormat('id-ID', { dateStyle: 'long', timeZone: 'Asia/Jakarta' });

function jakartaToday() {
  return dashboardDateFormatter.format(new Date());
}

export function DashboardPage() {
  const today = useOperationalDate();
  const query = useQuery({ queryKey: queryKeys.dashboard(today), queryFn: ({ signal }) => apiRequest<DashboardResponse>(`/monitoring/dashboard?tanggal=${today}`, { signal }) });
  return <div className="page-stack dashboard-page">
    <DashboardHeader date={today} data={query.data} refreshing={query.isFetching && Boolean(query.data)} />
    {query.isLoading ? <DashboardSkeleton /> : !query.data && query.error ? <ErrorState error={query.error} onRetry={() => void query.refetch()} /> : query.data ? <div className="dashboard-content data-content-enter">
      {query.error && <div className="dashboard-refresh-warning" role="alert"><span>Data terbaru belum dapat dimuat. Data sebelumnya tetap ditampilkan.</span><button type="button" onClick={() => void query.refetch()}>Coba lagi</button></div>}
      <div className="dashboard-main-grid">
        <ActionQueue actions={query.data.actionQueue} />
        <BudgetPanel days={query.data.budgetDays ?? []} />
      </div>
      <RiskGrid indicators={query.data.operationalIndicators} />
      <KpiGrid indicators={query.data.indicators} />
    </div> : null}
  </div>;
}

function useOperationalDate() {
  const [date, setDate] = useState(jakartaToday);
  useEffect(() => {
    const syncDate = () => setDate(jakartaToday());
    const timer = window.setInterval(syncDate, 60_000);
    document.addEventListener('visibilitychange', syncDate);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', syncDate);
    };
  }, []);
  return date;
}

function DashboardHeader({ date, data, refreshing }: { date: string; data?: DashboardResponse; refreshing: boolean }) {
  const user = useSession((state) => state.user);
  const summary = dashboardSummary(data);
  const firstName = user?.name.trim().split(/\s+/)[0];
  return <header className={`dashboard-command-hero status-${summary.tone}`}>
    <div className="dashboard-hero-pattern" aria-hidden="true" />
    <div className="dashboard-hero-main">
      <div className="dashboard-hero-status"><span aria-hidden="true" /><strong>Pusat kendali dapur</strong><small>{user ? `Ruang kerja ${roleLabel(user.role)}` : 'Data operasional hari ini'}</small></div>
      <h1>{firstName ? `Selamat datang, ${firstName}` : 'Prioritas operasional hari ini'}</h1>
      <p>Lihat pekerjaan yang perlu ditangani terlebih dahulu, lalu pantau hambatan dan indikator pendukung.</p>
      <nav className="dashboard-hero-nav" aria-label="Bagian dashboard">
        <a href="#dashboard-actions-title">Mulai pekerjaan</a>
        <a href="#dashboard-risk-title">Cek hambatan</a>
        <a href="#dashboard-indicators-title">Lihat indikator</a>
      </nav>
    </div>
    <div className="dashboard-hero-brief" aria-label="Briefing operasional">
      <div className="dashboard-hero-date">
        <span className="dashboard-date-icon" aria-hidden="true"><CalendarIcon /></span>
        <span className="dashboard-date-copy"><small>Tanggal operasional</small><strong>{formatOperationalDate(date)}</strong></span>
        {refreshing && <span className="dashboard-refreshing" role="status"><span className="spinner small" /> Memperbarui</span>}
      </div>
      <div className="dashboard-hero-readiness">
        <div><small>Status hari ini</small><strong>{summary.label}</strong><span>{summary.detail}</span></div>
        <span className="dashboard-readiness-mark" aria-hidden="true"><ReadinessIcon tone={summary.tone} /></span>
      </div>
      <dl className="dashboard-hero-metrics">
        <div><dt>Perlu keputusan</dt><dd>{summary.actions}</dd></div>
        <div><dt>Masalah yang perlu ditangani</dt><dd>{summary.exceptions}</dd></div>
        <div><dt>Notifikasi</dt><dd>{summary.notifications}</dd></div>
      </dl>
    </div>
  </header>;
}

function KpiGrid({ indicators }: { indicators: DashboardIndicator[] }) {
  if (!indicators.length) return <EmptyState title="Tidak ada indikator untuk peran ini" detail="Indikator dashboard mengikuti hak akses modul yang aktif." />;
  return <section className="dashboard-kpi-section" aria-labelledby="dashboard-indicators-title"><header className="dashboard-section-heading"><div><span className="eyebrow">Ringkasan pendukung</span><h2 id="dashboard-indicators-title">Indikator operasional</h2></div><p>Gunakan indikator setelah pekerjaan prioritas dan hambatan ditinjau.</p></header><div className="dashboard-kpi-grid">{indicators.map((item, index) => <article className={`dashboard-kpi-card tone-${item.tone ?? 'neutral'}`} key={item.key}><div className="dashboard-card-top"><span className="dashboard-icon" aria-hidden="true"><DashboardIcon name={item.key} /></span><span className="dashboard-kpi-index" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>{item.value !== null && <StatusChip value={item.status} tone={item.tone} />}</div><span className="dashboard-kpi-label">{item.label}</span><strong>{formatIndicatorValue(item.value)}</strong><small>{indicatorNote(item)}</small><span className="dashboard-kpi-accent" aria-hidden="true" /></article>)}</div></section>;
}

function ActionQueue({ actions }: { actions: DashboardAction[] }) {
  const [activeFilter, setActiveFilter] = useState<ActionCategory>('all');
  const displayActions = actions.map(normalizeAction).filter((item): item is DashboardActionDisplay => item !== null);
  const counts = Object.fromEntries(actionFilters.map((filter) => [filter.key, displayActions.filter((item) => filter.key === 'all' || item.category === filter.key).length])) as Record<ActionCategory, number>;
  const availableFilters = actionFilters.filter((filter) => filter.key === 'all' || counts[filter.key] > 0);
  const effectiveFilter = activeFilter === 'all' || counts[activeFilter] > 0 ? activeFilter : 'all';
  const visibleActions = displayActions.filter((item) => effectiveFilter === 'all' || item.category === effectiveFilter);
  useEffect(() => {
    if (effectiveFilter !== activeFilter) setActiveFilter(effectiveFilter);
  }, [activeFilter, effectiveFilter]);
  const [primaryAction, ...followingActions] = visibleActions;
  return <section className={`panel dashboard-action-panel${displayActions.length ? '' : ' is-empty'}`} aria-labelledby="dashboard-actions-title"><div className="panel-title dashboard-panel-title"><div><span className="eyebrow">Pekerjaan saya</span><h2 id="dashboard-actions-title">Yang perlu ditangani</h2><p>Selesaikan item teratas, kemudian lanjutkan antrean sesuai kewenangan Anda.</p></div><StatusChip value={`${displayActions.length} item`} tone={displayActions.length ? 'warn' : 'ok'} /></div>{displayActions.length ? <><div className="dashboard-action-filters" aria-label="Filter antrean tindakan">{availableFilters.map((filter) => <button key={filter.key} type="button" aria-label={`${filter.label}, ${counts[filter.key]} item`} aria-pressed={effectiveFilter === filter.key} onClick={() => startTransition(() => setActiveFilter(filter.key))}>{filter.label}<span aria-hidden="true">{counts[filter.key]}</span></button>)}</div><p className="sr-only" aria-live="polite">{visibleActions.length} tindakan ditampilkan</p>{primaryAction ? <><PrimaryAction item={primaryAction} />{followingActions.length > 0 && <div className="dashboard-following-heading"><strong>Berikutnya</strong><span>{followingActions.length} pekerjaan setelah item utama</span></div>}<div className="dashboard-action-list">{followingActions.map((item) => <ActionRow key={item.id} item={item} />)}</div></> : <EmptyState title="Tidak ada tindakan pada kategori ini" detail="Pilih kategori lain untuk melihat antrean." />}</> : <EmptyState title="Tidak ada antrean" detail="Semua keputusan operasional sudah ditangani." />}</section>;
}

function PrimaryAction({ item }: { item: DashboardActionDisplay }) {
  return <article className="dashboard-primary-action"><div className="dashboard-primary-mark"><span aria-hidden="true"><DashboardIcon name={item.jenis} /></span><small>Mulai dari sini</small></div><div className="dashboard-primary-copy"><span>{item.typeLabel}</span><strong>{item.summary}</strong><p>Item teratas sesuai urutan antrean operasional.</p><div className="dashboard-action-badges"><StatusChip value={item.status} />{item.warning && <StatusChip value={item.warning} tone="warn" />}</div></div><Link className="button primary dashboard-primary-link" to={item.route} aria-label={`${item.actionLabel}: ${item.summary}`}>{item.actionLabel}<ChevronRightIcon /></Link></article>;
}

function ActionRow({ item }: { item: DashboardActionDisplay }) {
  return <article className="dashboard-action-row"><span className="dashboard-icon" aria-hidden="true"><DashboardIcon name={item.jenis} /></span><div className="dashboard-action-copy"><strong>{item.typeLabel}</strong><span>{item.summary}</span><div className="dashboard-action-badges"><StatusChip value={item.status} />{item.warning && <StatusChip value={item.warning} tone="warn" />}</div></div><Link className="dashboard-open-link" to={item.route} aria-label={`${item.actionLabel}: ${item.summary}`}><span>{item.actionLabel}</span><span className="dashboard-navigation-icon" aria-hidden="true"><ChevronRightIcon /></span></Link></article>;
}

function BudgetPanel({ days }: { days: DashboardResponse['budgetDays'] }) {
  return <section className="panel dashboard-budget-panel" aria-labelledby="dashboard-budget-title"><div className="panel-title dashboard-panel-title"><div><span className="eyebrow">Senin - Jumat</span><h2 id="dashboard-budget-title">Anggaran vs realisasi</h2></div></div>{!days.length ? <EmptyState detail="Anggaran mingguan belum tersedia." /> : <div className="dashboard-budget-list">{days.map((item) => <article key={item.id}><div className="dashboard-budget-day"><span>{shortDay(item.hari)}</span><small>{formatOperationalDate(item.tanggal, 'short')}</small></div><div className="dashboard-budget-values"><small>Realisasi</small><strong>{formatMoney(item.realisasiRupiah)}</strong><span>Anggaran {formatMoney(item.anggaranRupiah)}</span></div><StatusChip value={item.status} /></article>)}</div>}<footer className="dashboard-budget-foot">Nilai dan status anggaran berasal dari data operasional.</footer></section>;
}

function RiskGrid({ indicators }: { indicators: DashboardResponse['operationalIndicators'] }) {
  if (!indicators.length) return null;
  const flow = indicators.filter((item) => operationalFlowMetadata[item.key]).sort((left, right) => operationalFlowMetadata[left.key].order - operationalFlowMetadata[right.key].order);
  const issues = indicators.filter((item) => !operationalFlowMetadata[item.key]).sort((left, right) => issueMetadata(left).order - issueMetadata(right).order);
  const activeIssues = issues.filter((item) => item.value > 0);
  const controlledIssues = issues.filter((item) => item.value === 0);
  const blocking = activeIssues.some((item) => issueMetadata(item).severity === 'blocking');
  const panelStatus = issues.length === 0 ? { value: 'Posisi aktif', tone: 'info' as const }
    : blocking ? { value: 'Ada yang lewat tenggat', tone: 'bad' as const }
      : activeIssues.length ? { value: 'Perlu perhatian', tone: 'warn' as const }
        : { value: 'Terkendali', tone: 'ok' as const };
  return <section className="panel dashboard-risk-panel" aria-labelledby="dashboard-risk-title">
    <div className="panel-title dashboard-panel-title dashboard-operations-title"><div><span className="eyebrow">Pengadaan & gudang</span><h2 id="dashboard-risk-title">Posisi operasional aktif</h2><p>Backlog lintas tanggal. Pilih item untuk membuka daftar terfilter.</p></div><StatusChip value={panelStatus.value} tone={panelStatus.tone} /></div>
    <div className={`dashboard-operations-layout${flow.length === 0 || issues.length === 0 ? ' single' : ''}`}>
      {flow.length > 0 && <section className="dashboard-flow-section" aria-labelledby="dashboard-flow-title"><header><span className="dashboard-section-icon" aria-hidden="true"><FlowIcon /></span><div><h3 id="dashboard-flow-title">Alur penerimaan</h3><p>Posisi pekerjaan dari PO sampai keputusan QC.</p></div></header><div className="dashboard-flow-list">{flow.map((item, index) => <OperationalFlowItem item={item} index={index} key={item.key} />)}</div></section>}
      {issues.length > 0 && <section className="dashboard-attention-section" aria-labelledby="dashboard-attention-title"><header><span className="dashboard-section-icon attention" aria-hidden="true"><AttentionIcon /></span><div><h3 id="dashboard-attention-title">Perlu perhatian</h3><p>Masalah yang paling mendesak ditampilkan lebih dulu.</p></div></header>{activeIssues.length > 0 ? <div className="dashboard-issue-list">{activeIssues.map((item) => <OperationalIssueItem item={item} indicators={indicators} key={item.key} />)}</div> : <div className="dashboard-operations-ok" role="status"><span aria-hidden="true">✓</span><div><strong>Tidak ada masalah yang perlu ditangani</strong><small>Berdasarkan data yang dapat Anda lihat.</small></div></div>}{controlledIssues.length > 0 && <div className="dashboard-controlled"><strong>Kondisi terkendali</strong><div>{controlledIssues.map((item) => <Link key={item.key} to={item.route} aria-label={`${item.value} ${item.label}, buka daftar terfilter`}><span aria-hidden="true">✓</span>{item.label}<b>{item.value}</b></Link>)}</div></div>}</section>}
    </div>
  </section>;
}

function OperationalFlowItem({ item, index }: { item: OperationalIndicator; index: number }) {
  const metadata = operationalFlowMetadata[item.key];
  return <Link className="dashboard-flow-item" to={item.route} aria-label={`${item.value} ${item.label}, buka daftar terfilter`}><span className="dashboard-flow-step" aria-hidden="true">{index + 1}</span><span><strong>{item.label}</strong><small aria-hidden="true">{metadata.detail}</small></span><b>{item.value}</b><ChevronRightIcon /></Link>;
}

function OperationalIssueItem({ item, indicators }: { item: OperationalIndicator; indicators: OperationalIndicator[] }) {
  const metadata = issueMetadata(item);
  const openClaims = indicators.find((candidate) => candidate.key === 'openClaims');
  const overdueClaims = indicators.find((candidate) => candidate.key === 'overdueClaims');
  const detail = item.key === 'overdueClaims' && openClaims ? `${item.value} dari ${openClaims.value} klaim terbuka telah lewat tenggat`
    : item.key === 'openClaims' && overdueClaims ? `${overdueClaims.value} dari ${item.value} klaim telah lewat tenggat`
      : metadata.detail;
  return <Link className={`dashboard-issue-item severity-${metadata.severity}`} to={item.route} aria-label={`${item.value} ${item.label}, buka daftar terfilter`}><span className="dashboard-issue-marker" aria-hidden="true"/><span><strong>{item.label}</strong><small aria-hidden="true">{detail}</small></span><b>{item.value}</b><ChevronRightIcon /></Link>;
}

function issueMetadata(item: OperationalIndicator) {
  return operationalIssueMetadata[item.key] ?? { detail: 'Perlu ditinjau pada daftar terkait', severity: 'info' as const, order: 100 };
}

function DashboardIcon({ name }: { name: string }) {
  const normalized = name.toLowerCase();
  if (/temperature|suhu|qc/.test(normalized)) return <svg viewBox="0 0 24 24"><path d="M9 14.5V5a3 3 0 0 1 6 0v9.5a5 5 0 1 1-6 0Z"/><path d="M12 17V8"/></svg>;
  if (/budget|rab|anggaran|kredit/.test(normalized)) return <svg viewBox="0 0 24 24"><path d="M4 7h16v11H4z"/><path d="M16 11h4v4h-4a2 2 0 0 1 0-4ZM7 7V5h10v2"/></svg>;
  if (/resep|recipe/.test(normalized)) return <svg viewBox="0 0 24 24"><path d="M4 5.5A9 9 0 0 1 12 7v12a9 9 0 0 0-8-1.5Z"/><path d="M20 5.5A9 9 0 0 0 12 7v12a9 9 0 0 1 8-1.5Z"/></svg>;
  if (/foodwaste|food-waste|waste|sisa/.test(normalized)) return <svg viewBox="0 0 24 24"><path d="M4 12h14M7 12l3-4M7 12l3 4M11 12l3-4M11 12l3 4M18 12l4-3v6l-4-3Z"/><circle cx="4" cy="12" r="2"/></svg>;
  if (/portion|food|menu|porsi/.test(normalized)) return <svg viewBox="0 0 24 24"><path d="M4 11h16a8 8 0 0 1-16 0Z"/><path d="M12 7V4M8 8 6 6M16 8l2-2"/></svg>;
  if (/container|ompreng/.test(normalized)) return <svg viewBox="0 0 24 24"><path d="M5 8h14l-1 11H6L5 8Z"/><path d="M8 8V5h8v3"/></svg>;
  if (/claim|klaim|finding|temuan/.test(normalized)) return <svg viewBox="0 0 24 24"><path d="M12 3 3 20h18L12 3Z"/><path d="M12 9v5M12 17h.01"/></svg>;
  return <svg viewBox="0 0 24 24"><path d="M4 6h16v12H4z"/><path d="M8 10h8M8 14h5"/></svg>;
}

function ChevronRightIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>;
}

function FlowIcon() {
  return <svg viewBox="0 0 24 24"><circle cx="5" cy="6" r="2"/><circle cx="19" cy="18" r="2"/><path d="M7 6h5a3 3 0 0 1 3 3v6M12 12l3 3 3-3"/></svg>;
}

function AttentionIcon() {
  return <svg viewBox="0 0 24 24"><path d="M12 3 3 20h18L12 3Z"/><path d="M12 9v5M12 17h.01"/></svg>;
}

function CalendarIcon() {
  return <svg viewBox="0 0 24 24"><path d="M6 3v3M18 3v3M4 9h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z"/><path d="M8 13h3v3H8z"/></svg>;
}

function ReadinessIcon({ tone }: { tone: 'ok' | 'warn' | 'bad' | 'info' }) {
  if (tone === 'ok') return <svg viewBox="0 0 24 24"><path d="m5 12 4 4L19 6"/></svg>;
  if (tone === 'info') return <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7h.01"/></svg>;
  return <svg viewBox="0 0 24 24"><path d="M12 3 3 20h18L12 3Z"/><path d="M12 9v5M12 17h.01"/></svg>;
}

function dashboardSummary(data?: DashboardResponse) {
  if (!data) return { label: 'Menyiapkan ringkasan', detail: 'Mengambil data operasional terbaru', tone: 'info' as const, actions: '—', exceptions: '—', notifications: '—' };
  const actions = data.actionQueue.map(normalizeAction).filter((item) => item !== null).length;
  const activeIssues = data.operationalIndicators.filter((item) => !operationalFlowMetadata[item.key] && item.value > 0);
  const exceptions = activeIssues.length;
  const blocking = activeIssues.some((item) => issueMetadata(item).severity === 'blocking');
  if (blocking) return { label: 'Ada yang lewat tenggat', detail: 'Tangani dulu masalah yang menghambat pekerjaan', tone: 'bad' as const, actions, exceptions, notifications: data.notificationCount };
  if (actions || exceptions) return { label: 'Perlu perhatian', detail: 'Tindakan prioritas siap untuk ditinjau', tone: 'warn' as const, actions, exceptions, notifications: data.notificationCount };
  return { label: 'Operasi terkendali', detail: 'Tidak ada masalah atau keputusan yang tertunda', tone: 'ok' as const, actions, exceptions, notifications: data.notificationCount };
}

function normalizeAction(item: DashboardAction): DashboardActionDisplay | null {
  const kind = item.jenis.trim().toUpperCase();
  const metadata = actionMetadata[kind] ?? {
    category: 'other' as const,
    typeLabel: humanize(item.jenis),
    actionLabel: 'Buka tindakan',
    actionable: true,
  };
  if (!metadata.actionable) return null;
  const warning = kind === 'KOREKSI_QC' ? item.peringatan : undefined;
  return {
    ...item,
    category: metadata.category,
    typeLabel: metadata.typeLabel,
    summary: safeActionSummary(item.ringkas, metadata.typeLabel),
    status: kind === 'KOREKSI_QC' ? 'MENUNGGU_PERSETUJUAN' : item.peringatan,
    warning,
    actionLabel: metadata.actionLabel,
    route: detailActionRoute(item.route, item.id, kind),
  };
}

function detailActionRoute(route: string, id: string, kind: string) {
  if (!['PURCHASE_ORDER', 'MENU', 'RESEP', 'NOTA_KREDIT'].includes(kind)) return route;
  const separator = route.includes('?') ? '&' : '?';
  return `${route}${separator}detail=${encodeURIComponent(id)}`;
}

function safeActionSummary(value: string, typeLabel: string) {
  const summary = value.trim();
  if (summary && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(summary)) return summary;
  return `${typeLabel} menunggu keputusan`;
}

function indicatorNote(item: DashboardIndicator) {
  if (item.reference) return item.reference;
  if (item.value === null) return 'Belum ada data hari ini';
  if (item.status === 'TERSEDIA') return 'Data operasional tersedia';
  return humanize(item.status);
}

function formatIndicatorValue(value: string | null) {
  if (value === null) return '0';
  const ratio = value.match(/^(\d+)\/(\d+)$/);
  if (ratio) return `${Number(ratio[1]).toLocaleString('id-ID')} / ${Number(ratio[2]).toLocaleString('id-ID')}`;
  return value.replace('/', ' / ');
}

function shortDay(value: string) {
  return humanize(value).slice(0, 3);
}

function formatOperationalDate(value: string, dateStyle: 'long' | 'short' = 'long') {
  const [year, month, day] = value.split('-').map(Number);
  if (!year || !month || !day) return value;
  if (dateStyle === 'long') return dashboardDateLabelFormatter.format(new Date(Date.UTC(year, month - 1, day, 12)));
  return new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: 'short', timeZone: 'Asia/Jakarta' }).format(new Date(Date.UTC(year, month - 1, day, 12)));
}
