import { useQuery } from '@tanstack/react-query';
import { apiRequest } from '../../lib/api';
import type { DashboardResponse, DomainRecord } from '../../lib/contract';
import { queryKeys } from '../../lib/query-client';
import { EmptyState, ErrorState } from '../../shared/AsyncState';
import { DashboardSkeleton } from '../../shared/RouteLoading';
import { StatusChip } from '../../shared/StatusChip';
import { formatMoney, humanize } from '../../shared/format';
import { Link } from 'react-router-dom';

const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());

export function DashboardPage() {
  const query = useQuery({ queryKey: queryKeys.dashboard(today), queryFn: ({ signal }) => apiRequest<DashboardResponse>(`/monitoring/dashboard?tanggal=${today}`, { signal }) });
  return <div className="page-stack dashboard-page">
    <div className="page-heading"><div><span className="eyebrow">Ringkasan dapur</span><h1>Dashboard operasional</h1><p>Enam indikator utama untuk keputusan hari ini. Nilai dan status dihitung oleh server.</p></div><div className="date-card"><span>Tanggal operasional</span><strong>{new Intl.DateTimeFormat('id-ID', { dateStyle: 'long', timeZone: 'Asia/Jakarta' }).format(new Date())}</strong></div></div>
    {query.isLoading ? <DashboardSkeleton /> : query.error ? <ErrorState error={query.error} onRetry={() => void query.refetch()} /> : query.data ? <div className="data-content-enter">
      {query.data.indicators.length ? <section className="kpi-grid" aria-label="Indikator operasional">{query.data.indicators.map((item, index) => <article className={`kpi-card tone-${item.tone ?? 'neutral'}`} key={item.key}><div className="kpi-index" aria-hidden="true">{String(index + 1).padStart(2, '0')}</div><span>{item.label}</span><strong>{item.value ?? 'Belum ada data'}</strong><StatusChip value={item.status} tone={item.tone} />{item.reference && <small>Acuan: {item.reference}</small>}</article>)}</section> : <EmptyState title="Tidak ada indikator untuk peran ini" detail="Indikator dashboard mengikuti hak akses modul yang aktif." />}
      <div className="dashboard-grid"><section className="panel"><div className="panel-title"><div><span className="eyebrow">Perlu keputusan</span><h2>Antrian tindakan Anda</h2></div><StatusChip value={`${query.data.actionQueue?.length ?? 0} item`} tone={query.data.actionQueue?.length ? 'warn' : 'ok'} /></div>{!query.data.actionQueue?.length ? <EmptyState title="Tidak ada antrean" detail="Semua keputusan operasional sudah ditangani." /> : <div className="action-list">{query.data.actionQueue.map((item) => <ActionRow key={item.id} item={item} />)}</div>}</section>
      <section className="panel"><div className="panel-title"><div><span className="eyebrow">Senin-Jumat</span><h2>Anggaran vs realisasi</h2></div></div>{!query.data.budgetDays?.length ? <EmptyState detail="Anggaran mingguan belum tersedia." /> : <div className="budget-list">{query.data.budgetDays.map((item) => <div key={item.id}><span>{humanize(item.hari ?? item.tanggal)}</span><div><small>Realisasi</small><strong>{formatMoney(item.realisasiRupiah)}</strong></div><StatusChip value={item.status} /></div>)}</div>}</section></div>
      {!!query.data.operationalIndicators?.length && <section className="panel"><div className="panel-title"><div><span className="eyebrow">Pengadaan & gudang</span><h2>Risiko operasional</h2></div></div><div className="ops-indicator-grid">{query.data.operationalIndicators.map((item) => <Link key={item.key} to={item.route}><span>{item.label}</span><strong>{item.value}</strong><small>Buka daftar terfilter</small></Link>)}</div></section>}
    </div> : null}
  </div>;
}

function ActionRow({ item }: { item: DomainRecord & { route?: string } }) {
  return <div className="action-row"><span className="action-icon">!</span><div><strong>{humanize(item.jenis)}</strong><span>{humanize(item.ringkas ?? item.nama)}</span><small>{humanize(item.peringatan)}</small></div>{item.route ? <Link className="button compact" to={item.route}>Buka</Link> : null}</div>;
}
