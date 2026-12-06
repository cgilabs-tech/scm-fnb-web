import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { apiRequest, errorMessage, makeIdempotencyKey } from '../../lib/api';
import type { DataQualityResponse, DailyReportResponse, NotificationPage, OperationalReadiness, StockControlResponse, SupplierScorecardResponse, WeeklyReportResponse } from '../../lib/contract';
import { can } from '../../lib/permissions';
import { queryClient, queryKeys } from '../../lib/query-client';
import { useSession } from '../../lib/session';
import { EmptyState, ErrorState, LoadingState } from '../../shared/AsyncState';
import { StatusChip } from '../../shared/StatusChip';
import { enumLabel, formatDate, formatMoney, formatTimestamp } from '../../shared/format';
import { Link } from 'react-router-dom';

export type MonitoringCenterMode = 'readiness' | 'notifications' | 'quality' | 'stock' | 'closing' | 'reports' | 'suppliers';
type IssueItem = { key: string; label: string; status: string; detail?: string; value?: string | number; route?: string };
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
const weekAgo = () => { const value = new Date(); value.setDate(value.getDate() - 6); return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(value); };

const metadata: Record<MonitoringCenterMode, { eyebrow: string; title: string; description: string }> = {
  readiness: { eyebrow: 'Kendali harian', title: 'Kesiapan operasional', description: 'Periksa seluruh prasyarat layanan dan buka masalah langsung pada daftar terfilter.' },
  notifications: { eyebrow: 'Pusat tugas', title: 'Notifikasi', description: 'Tugas dan kondisi operasional yang relevan dengan hak akses aktif Anda.' },
  quality: { eyebrow: 'Kualitas data', title: 'Pusat kualitas data', description: 'Temukan data tidak lengkap atau tidak konsisten sebelum memengaruhi laporan.' },
  stock: { eyebrow: 'Kendali gudang', title: 'Stok, FEFO & rekonsiliasi', description: 'Pantau stok minimum, kedaluwarsa, urutan FEFO, dan selisih saldo kartu stok.' },
  closing: { eyebrow: 'Rekonsiliasi', title: 'Penutupan hari', description: 'Tutup hari setelah pemeriksaan wajib selesai; pembukaan kembali harus diperiksa oleh pengguna yang berbeda.' },
  reports: { eyebrow: 'Evaluasi pilot', title: 'Laporan operasional', description: 'Ringkasan harian dan tren mingguan dihitung otomatis dari data operasional.' },
  suppliers: { eyebrow: 'Kinerja mitra', title: 'Evaluasi pemasok', description: 'Pantau nilai PO, jumlah klaim, penyelesaian, dan klaim lewat tenggat.' },
};

export function MonitoringCenterPage({ mode }: { mode: MonitoringCenterMode }) {
  const [date, setDate] = useState(today());
  const [from, setFrom] = useState(weekAgo());
  const [to, setTo] = useState(today());
  const info = metadata[mode];
  return <div className="page-stack monitoring-center">
    <div className="page-heading"><div><span className="eyebrow">{info.eyebrow}</span><h1>{info.title}</h1><p>{info.description}</p></div><div className="period-controls">{['reports', 'suppliers'].includes(mode) ? <><label><span>Dari</span><input type="date" value={from} onChange={(event) => setFrom(event.target.value)} /></label><label><span>Sampai</span><input type="date" value={to} onChange={(event) => setTo(event.target.value)} /></label></> : <label><span>Tanggal operasional</span><input type="date" value={date} onChange={(event) => setDate(event.target.value)} /></label>}</div></div>
    {mode === 'readiness' && <Readiness date={date} />}
    {mode === 'notifications' && <Notifications date={date} />}
    {mode === 'quality' && <DataQuality date={date} />}
    {mode === 'stock' && <StockControl date={date} />}
    {mode === 'closing' && <DayClosing date={date} />}
    {mode === 'reports' && <Reports date={date} from={from} to={to} />}
    {mode === 'suppliers' && <SupplierScorecard from={from} to={to} />}
  </div>;
}

function Readiness({ date }: { date: string }) {
  const query = useQuery({ queryKey: queryKeys.readiness(date), queryFn: ({ signal }) => apiRequest<OperationalReadiness>(`/monitoring/kesiapan-harian?tanggal=${date}`, { signal }) });
  if (query.isLoading) return <LoadingState label="Memeriksa kesiapan" />;
  if (query.error) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  const data = query.data!;
  return <><section className={`readiness-banner status-${data.status.toLowerCase()}`}><div><span>Status hari</span><strong>{enumLabel(data.status)}</strong><p>{data.jumlahMasalah ? `${data.jumlahMasalah} kondisi masih memerlukan perhatian.` : 'Seluruh pemeriksaan yang dapat Anda lihat telah siap.'}</p></div><StatusChip value={data.hari.status} /></section><IssueList items={data.checks} empty="Tidak ada hambatan untuk peran aktif Anda." /></>;
}

function Notifications({ date }: { date: string }) {
  const [status, setStatus] = useState('BELUM_DIBACA');
  const [feedback, setFeedback] = useState('');
  const query = useQuery({ queryKey: queryKeys.notifications(date, status), queryFn: ({ signal }) => apiRequest<NotificationPage>(`/monitoring/notifikasi?tanggal=${date}&status=${status}&limit=50&offset=0`, { signal }) });
  const mutation = useMutation({ mutationFn: (keys: string[]) => apiRequest<{ ditandai: number }>('/monitoring/notifikasi/dibaca', { method: 'POST', body: { keys }, idempotencyKey: makeIdempotencyKey() }), onSuccess: (result) => { setFeedback(`${result.ditandai} notifikasi ditandai sudah dibaca.`); void queryClient.invalidateQueries({ queryKey: ['monitoring', 'notifications'] }); }, onError: (error) => setFeedback(errorMessage(error)) });
  return <section className="panel"><div className="list-toolbar"><div className="segmented compact-segment"><button className={status === 'BELUM_DIBACA' ? 'active' : ''} onClick={() => setStatus('BELUM_DIBACA')}>Belum dibaca</button><button className={status === 'SEMUA' ? 'active' : ''} onClick={() => setStatus('SEMUA')}>Semua</button></div>{Boolean(query.data?.items.length) && <button className="button" disabled={mutation.isPending} onClick={() => mutation.mutate(query.data!.items.filter((item) => !item.dibaca).map((item) => item.key))}>Tandai semua dibaca</button>}</div>{query.isLoading ? <LoadingState /> : query.error ? <ErrorState error={query.error} onRetry={() => void query.refetch()} /> : !query.data?.items.length ? <EmptyState title="Tidak ada notifikasi" detail="Tidak ada tugas atau kondisi baru untuk filter ini." /> : <div className="notification-list">{query.data.items.map((item) => <article className={item.dibaca ? 'read' : ''} key={item.key}><span className="notification-mark">{item.kategori.slice(0, 1)}</span><div><strong>{item.judul}</strong><p>{item.ringkas}</p><small>{enumLabel(item.kategori)} · {formatTimestamp(item.dibuatPada)}</small></div><StatusChip value={item.severity} /><Link className="button compact" to={item.route}>Buka</Link>{!item.dibaca && <button className="text-button" onClick={() => mutation.mutate([item.key])}>Sudah dibaca</button>}</article>)}</div>}{feedback && <div className="inline-feedback" role="status">{feedback}</div>}</section>;
}

function DataQuality({ date }: { date: string }) {
  const query = useQuery({ queryKey: queryKeys.dataQuality(date), queryFn: ({ signal }) => apiRequest<DataQualityResponse>(`/monitoring/kualitas-data?tanggal=${date}`, { signal }) });
  if (query.isLoading) return <LoadingState label="Memeriksa kualitas data" />;
  if (query.error) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  return <section className="panel"><div className="panel-title"><div><span className="eyebrow">Hasil pemeriksaan</span><h2>{query.data!.total} jenis masalah</h2></div><small>Diperiksa {formatTimestamp(query.data!.diperiksaPada)}</small></div><IssueList items={query.data!.items.map((item) => ({ ...item, status: item.severity, value: item.jumlah, detail: `${item.jumlah} data perlu diperiksa.` }))} empty="Tidak ditemukan masalah kualitas data." /></section>;
}

function StockControl({ date }: { date: string }) {
  const query = useQuery({ queryKey: queryKeys.stockControl(date), queryFn: ({ signal }) => apiRequest<StockControlResponse>(`/monitoring/stok?tanggal=${date}`, { signal }) });
  if (query.isLoading) return <LoadingState label="Memeriksa stok dan FEFO" />;
  if (query.error) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  const data = query.data!;
  const summary: Array<[string, number, string]> = [
    ['Di bawah minimum', data.ringkasan.stokDiBawahMinimum, 'DI_BAWAH_MINIMUM'],
    ['Batch kedaluwarsa', data.ringkasan.batchKedaluwarsa, 'KEDALUWARSA'],
    ['Segera kedaluwarsa', data.ringkasan.batchSegeraKedaluwarsa, 'SEGERA_KEDALUWARSA'],
    ['Selisih kartu stok', data.ringkasan.selisihKartuStok, 'SELISIH'],
  ];
  return <><section className="report-card-grid">{summary.map(([label, value, status]) => <article className="panel report-card" key={label}><span>{label}</span><strong>{value}</strong><StatusChip value={value ? status : 'AMAN'} /></article>)}</section>
    {data.konfigurasiKedaluwarsa === 'BELUM_DIATUR' && <aside className="context-note"><strong>Peringatan kedaluwarsa belum diatur</strong><span>Tetapkan nilai Peringatan kedaluwarsa pada menu Pengaturan dapur agar peringatan dini dapat dihitung otomatis.</span></aside>}
    <section className="panel"><div className="panel-title"><div><span className="eyebrow">Ambang bahan</span><h2>Stok minimum</h2></div></div>{!data.stokMinimum.length ? <EmptyState detail="Belum ada pengaturan stok minimum bahan." /> : <div className="table-wrap"><table className="data-table"><thead><tr><th>Bahan</th><th>Saldo</th><th>Minimum</th><th>Status</th></tr></thead><tbody>{data.stokMinimum.map((item) => <tr key={item.bahanId}><td data-label="Bahan">{item.bahanNama}</td><td data-label="Saldo">{item.saldo}</td><td data-label="Minimum">{item.minimum}</td><td data-label="Status"><StatusChip value={item.status} /></td></tr>)}</tbody></table></div>}</section>
    <section className="panel"><div className="panel-title"><div><span className="eyebrow">Urutan pengeluaran</span><h2>Batch FEFO</h2></div><small>Ambang: {data.ambangKedaluwarsaHari ?? 'belum diatur'} hari</small></div>{!data.batchFefo.length ? <EmptyState detail="Tidak ada batch aktif bersaldo." /> : <div className="table-wrap"><table className="data-table"><thead><tr><th>Urutan</th><th>Bahan / batch</th><th>Kedaluwarsa</th><th>Saldo</th><th>Status</th></tr></thead><tbody>{data.batchFefo.map((item) => <tr key={item.id}><td data-label="Urutan">#{item.urutanFefo}</td><td data-label="Bahan / batch"><strong>{item.bahanNama}</strong><small>{item.kodeBatch}</small></td><td data-label="Kedaluwarsa">{item.kedaluwarsa}</td><td data-label="Saldo">{item.saldo}</td><td data-label="Status"><StatusChip value={item.status} /></td></tr>)}</tbody></table></div>}</section>
    <section className="panel"><div className="panel-title"><div><span className="eyebrow">Integritas saldo</span><h2>Rekonsiliasi kartu stok</h2></div></div>{!data.rekonsiliasi.length ? <EmptyState title="Saldo kartu stok sesuai" detail="Saldo batch sama dengan saldo akhir mutasi terakhir." /> : <div className="table-wrap"><table className="data-table"><thead><tr><th>Batch</th><th>Saldo tabel</th><th>Saldo kartu</th><th>Status</th></tr></thead><tbody>{data.rekonsiliasi.map((item) => <tr key={item.batchId}><td data-label="Batch"><strong>{item.bahanNama}</strong><small>{item.kodeBatch}</small></td><td data-label="Saldo tabel">{item.saldo}</td><td data-label="Saldo kartu">{item.saldoHitung}</td><td data-label="Status"><StatusChip value={item.status} /></td></tr>)}</tbody></table></div>}</section></>;
}

function DayClosing({ date }: { date: string }) {
  const permissions = useSession((state) => state.user?.permissions);
  const canClose = can('kitchenSettings', 'configure', permissions);
  const [reason, setReason] = useState('');
  const [feedback, setFeedback] = useState('');
  const readiness = useQuery({ queryKey: queryKeys.readiness(date), queryFn: () => apiRequest<OperationalReadiness>(`/monitoring/kesiapan-harian?tanggal=${date}`) });
  const mutation = useMutation({ mutationFn: (action: 'tutup-hari' | 'tutup-hari/buka-kembali') => apiRequest(`/monitoring/${action}`, { method: 'POST', body: { tanggal: date, alasan: reason }, idempotencyKey: makeIdempotencyKey() }), onSuccess: () => { setFeedback('Status hari operasional berhasil diperbarui.'); setReason(''); void queryClient.invalidateQueries({ queryKey: ['monitoring'] }); }, onError: (error) => setFeedback(errorMessage(error)) });
  if (readiness.isLoading) return <LoadingState />;
  if (readiness.error) return <ErrorState error={readiness.error} onRetry={() => void readiness.refetch()} />;
  const data = readiness.data!;
  return <div className="closing-grid"><section className="panel closing-card"><div className="panel-title"><div><span className="eyebrow">Status</span><h2>{enumLabel(data.hari.status)}</h2></div><StatusChip value={data.status} /></div><p>{data.jumlahMasalah ? 'Selesaikan kondisi pemblokir sebelum menutup hari.' : 'Daftar pemeriksaan yang terlihat sudah lengkap.'}</p>{canClose ? <><label className="field"><span>Alasan / catatan penutupan</span><textarea value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Jelaskan dasar keputusan" /></label><div className="dialog-actions">{data.hari.status === 'DITUTUP' ? <button className="button danger" disabled={!reason.trim() || mutation.isPending} onClick={() => mutation.mutate('tutup-hari/buka-kembali')}>Buka kembali</button> : <button className="button primary" disabled={!reason.trim() || mutation.isPending || data.status === 'TERBLOKIR'} onClick={() => mutation.mutate('tutup-hari')}>Tutup hari</button>}</div></> : <aside className="context-note"><strong>Hanya baca</strong><span>Hak konfigurasi diperlukan untuk mengubah status hari.</span></aside>}{feedback && <div className="inline-feedback" role="status">{feedback}</div>}</section><section className="panel"><div className="panel-title"><div><span className="eyebrow">Daftar pemeriksaan</span><h2>Kondisi sebelum penutupan</h2></div></div><IssueList items={data.checks} empty="Semua pemeriksaan lengkap." /></section></div>;
}

function Reports({ date, from, to }: { date: string; from: string; to: string }) {
  const daily = useQuery({ queryKey: queryKeys.dailyReport(date), queryFn: ({ signal }) => apiRequest<DailyReportResponse>(`/monitoring/laporan-harian?tanggal=${date}`, { signal }) });
  const weekly = useQuery({ queryKey: queryKeys.weeklyReport(from, to), queryFn: ({ signal }) => apiRequest<WeeklyReportResponse>(`/monitoring/laporan-mingguan?dari=${from}&sampai=${to}`, { signal }) });
  if (daily.isLoading || weekly.isLoading) return <LoadingState label="Menyusun laporan" />;
  if (daily.error || weekly.error) return <ErrorState error={daily.error ?? weekly.error} onRetry={() => { void daily.refetch(); void weekly.refetch(); }} />;
  const cards: Array<[string, string, string]> = [
    ['PO', String(daily.data!.pengadaan.total ?? 0), formatMoney(daily.data!.pengadaan.nilaiRupiah)],
    ['Penerimaan', String(daily.data!.penerimaan.total ?? 0), `${String(daily.data!.penerimaan.jumlahItem ?? 0)} item`],
    ['Suhu normal', String(daily.data!.suhu.normal ?? 0), `dari ${String(daily.data!.suhu.total ?? 0)}`],
    ['Porsi terkirim', String(daily.data!.distribusi.jumlahPorsi ?? 0), `${String(daily.data!.distribusi.total ?? 0)} pengiriman`],
    ['Sisa pangan', String(daily.data!.sisaPangan.beratKg ?? 0), 'kg'],
    ['Realisasi', formatMoney(daily.data!.keuangan.nilaiRupiah), 'Transaksi tercatat'],
  ];
  return <><section className="report-card-grid">{cards.map(([label, value, detail]) => <article className="panel report-card" key={label}><span>{label}</span><strong>{value}</strong><small>{detail}</small></article>)}</section><section className="panel"><div className="panel-title"><div><span className="eyebrow">Tren periode</span><h2>Pengiriman per hari</h2></div></div>{!weekly.data!.harian.length ? <EmptyState detail="Belum ada distribusi pada periode ini." /> : <div className="report-bars">{weekly.data!.harian.map((item) => <div key={item.tanggal}><span>{formatDate(item.tanggal)}</span><i style={{ width: `${Math.min(100, item.jumlahPorsi / Math.max(1, ...weekly.data!.harian.map((entry) => entry.jumlahPorsi)) * 100)}%` }} /><strong>{item.jumlahPorsi} porsi</strong></div>)}</div>}</section></>;
}

function SupplierScorecard({ from, to }: { from: string; to: string }) {
  const query = useQuery({ queryKey: queryKeys.supplierScorecard(from, to), queryFn: ({ signal }) => apiRequest<SupplierScorecardResponse>(`/monitoring/pemasok-scorecard?dari=${from}&sampai=${to}`, { signal }) });
  if (query.isLoading) return <LoadingState />;
  if (query.error) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  if (!query.data?.items.length) return <EmptyState title="Belum ada evaluasi pemasok" detail="Scorecard tersedia setelah ada PO atau klaim dalam periode terpilih." />;
  return <section className="panel"><div className="table-wrap"><table className="data-table"><thead><tr><th>Pemasok</th><th>PO</th><th>Nilai PO</th><th>Klaim</th><th>Lewat SLA</th><th>Rata-rata selesai</th><th>Nilai terdampak</th></tr></thead><tbody>{query.data.items.map((item) => <tr key={item.pemasokId ?? item.pemasokNama}><td data-label="Pemasok"><strong>{item.pemasokNama}</strong></td><td data-label="PO">{item.jumlahPo}</td><td data-label="Nilai PO">{formatMoney(item.nilaiPoRupiah)}</td><td data-label="Klaim"><StatusChip value={`${item.klaimSelesai}/${item.jumlahKlaim}`} tone={item.jumlahKlaim ? 'warn' : 'ok'} /></td><td data-label="Lewat SLA"><StatusChip value={String(item.klaimLewatSla)} tone={item.klaimLewatSla ? 'bad' : 'ok'} /></td><td data-label="Rata-rata selesai">{item.rataRataPenyelesaianHari == null ? '—' : `${item.rataRataPenyelesaianHari} hari`}</td><td data-label="Nilai terdampak">{formatMoney(item.nilaiKlaimRupiah)}</td></tr>)}</tbody></table></div></section>;
}

function IssueList({ items, empty }: { items: IssueItem[]; empty: string }) {
  if (!items.length) return <EmptyState title="Semua pemeriksaan selesai" detail={empty} />;
  return <div className="issue-list">{items.map((item) => <article key={String(item.key)}><StatusChip value={String(item.status)} /><div><strong>{String(item.label)}</strong><p>{String(item.detail ?? '')}</p></div>{item.value !== undefined && <b>{String(item.value)}</b>}{item.route && <Link className="button compact" to={String(item.route)}>Periksa</Link>}</article>)}</div>;
}
