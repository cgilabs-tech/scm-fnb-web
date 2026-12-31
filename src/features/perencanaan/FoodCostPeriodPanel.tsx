import { useMutation, useQuery } from '@tanstack/react-query';
import { errorMessage, foodCostApi } from '../../lib/api';
import type { FoodCostPeriodSummary } from '../../lib/contract';
import { can } from '../../lib/permissions';
import { queryClient } from '../../lib/query-client';
import { useSession } from '../../lib/session';
import { ErrorState, LoadingState } from '../../shared/AsyncState';
import { enumLabel, formatDate } from '../../shared/format';
import { StatusChip } from '../../shared/StatusChip';

export function FoodCostPeriodPanel({ jadwalMenuId, jadwalMenuVersi, selectedDate, onSelectDate }: {
  jadwalMenuId: string; jadwalMenuVersi: number; selectedDate: string; onSelectDate: (date: string, bahanId?: string, snapshotId?: string, proposalId?: string) => void;
}) {
  const permissions = useSession((state) => state.user?.permissions);
  const canSubmit = can('foodCost', 'input', permissions);
  const period = useQuery({
    queryKey: ['food-cost', 'period', jadwalMenuId, jadwalMenuVersi],
    queryFn: ({ signal }) => foodCostApi.period(jadwalMenuId, jadwalMenuVersi, signal),
    enabled: Boolean(jadwalMenuId && jadwalMenuVersi),
  });
  const submit = useMutation({
    mutationFn: () => foodCostApi.submitPeriod(jadwalMenuId, jadwalMenuVersi),
    onSuccess: (data) => {
      queryClient.setQueryData(['food-cost', 'period', jadwalMenuId, jadwalMenuVersi], data);
      void queryClient.invalidateQueries({ queryKey: ['food-cost'] });
    },
  });

  if (period.isLoading) return <section className="panel food-cost-period-panel"><LoadingState label="Memuat kesiapan periode" /></section>;
  if (period.error) return <section className="panel food-cost-period-panel"><ErrorState error={period.error} onRetry={() => void period.refetch()} /></section>;
  if (!period.data) return null;
  return <PeriodContent period={period.data} selectedDate={selectedDate} canSubmit={canSubmit} submitting={submit.isPending}
    submitted={submit.isSuccess} submitError={submit.error} onSubmit={() => submit.mutate()} onSelectDate={onSelectDate} />;
}

function PeriodContent({ period, selectedDate, canSubmit, submitting, submitted, submitError, onSubmit, onSelectDate }: {
  period: FoodCostPeriodSummary; selectedDate: string; canSubmit: boolean; submitting: boolean; submitted: boolean;
  submitError: Error | null;
  onSubmit: () => void; onSelectDate: (date: string, bahanId?: string, snapshotId?: string, proposalId?: string) => void;
}) {
  const waitingOnly = period.statusPengajuan === 'DIAJUKAN_KE_FINANCE';
  const title = period.statusPengajuan === 'SIAP_DIAJUKAN' ? 'Satu periode siap diajukan'
    : period.statusPengajuan === 'PERLU_REVISI' ? 'Periode memerlukan revisi'
      : period.statusPengajuan === 'DISETUJUI_FINANCE' ? 'Satu periode telah disetujui'
        : waitingOnly ? 'Satu periode sedang diperiksa Keuangan' : 'Lengkapi periode sebelum diajukan';
  return <section className="panel food-cost-period-panel" aria-labelledby="food-cost-period-title">
    <div className="food-cost-period-heading"><div><span className="eyebrow">Pengajuan satu periode</span><h2 id="food-cost-period-title">{title}</h2><p>{period.namaJadwal} · {formatDate(period.tanggalMulai)}–{formatDate(period.tanggalSelesai)} · {period.jumlahHariLayanan} tanggal layanan</p></div><StatusChip value={period.statusPengajuan} displayLabel={enumLabel(period.statusPengajuan)} /></div>
    <div className="food-cost-period-progress" aria-label="Kesiapan periode">
      <div><strong>{period.jumlahDraf}</strong><span>Draf siap</span></div><div><strong>{period.jumlahMenungguReview}</strong><span>Menunggu Keuangan</span></div><div><strong>{period.jumlahPerluRevisi}</strong><span>Perlu revisi</span></div><div><strong>{period.jumlahDisetujui}</strong><span>Disetujui</span></div>
    </div>
    {period.kekurangan.length > 0 && <aside className="food-cost-period-blockers"><strong>Yang masih perlu diselesaikan</strong><ul>{period.kekurangan.map((item) => {
      const day = period.days.find((entry) => entry.tanggalLayanan === item.tanggalLayanan);
      return <li key={`${item.tanggalLayanan}-${item.kode}-${item.bahanId ?? 'tanggal'}`}><button type="button" onClick={() => onSelectDate(item.tanggalLayanan, item.bahanId, day?.snapshotKalkulasiId ?? undefined, day?.proposalId ?? undefined)}>
        <span>{formatDate(item.tanggalLayanan)}</span>{item.bahanNama && `${item.bahanNama}: `}{item.pesan} · {item.bahanId && day?.snapshotKalkulasiId ? 'Buka bahan' : 'Buka tanggal'}
      </button></li>;
    })}</ul></aside>}
    <div className="food-cost-period-days" aria-label="Status setiap tanggal layanan">{period.days.map((day) => <button type="button" className={day.tanggalLayanan === selectedDate ? 'active' : ''} key={day.tanggalLayanan} onClick={() => onSelectDate(day.tanggalLayanan)} aria-current={day.tanggalLayanan === selectedDate ? 'date' : undefined}><span>{formatDate(day.tanggalLayanan)}</span><strong>{enumLabel(day.status)}</strong><small>{day.pemilikTahapBerikutnya === 'AHLI_GIZI' ? 'Tindakan Ahli Gizi' : 'Menunggu Pengawas Keuangan'}</small></button>)}</div>
    <div className="food-cost-period-action"><div><strong>{period.dapatDiajukan ? 'Semua detail periode lengkap' : waitingOnly ? 'Tidak ada tindakan Ahli Gizi saat ini' : 'Pengajuan belum tersedia'}</strong><span>{period.dapatDiajukan ? 'Satu tindakan akan mengajukan seluruh draf dalam periode ini secara atomik.' : waitingOnly ? 'Pengawas Keuangan sedang memeriksa detail periode.' : 'Buka tanggal yang ditandai untuk melengkapi draf atau revisi.'}</span></div>{canSubmit && period.dapatDiajukan && <button type="button" className="button primary" disabled={submitting} onClick={onSubmit}>{submitting ? 'Mengajukan periode...' : 'Ajukan 1 periode ke Keuangan'}</button>}</div>
    {submitError && <div className="inline-alert" role="alert">{errorMessage(submitError)}</div>}
    {submitted && <div className="inline-alert success" role="status">Satu periode berhasil diajukan ke Pengawas Keuangan. Seluruh detail asli tetap tersimpan.</div>}
  </section>;
}
