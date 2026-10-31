import { useMutation, useQuery } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { ApiError, errorMessage, makeIdempotencyKey, payrollApi } from '../../lib/api';
import type { CreatePayrollCorrectionInput, DomainRecord, PayrollBatch, PayrollCorrection } from '../../lib/contract';
import { queryClient, queryKeys } from '../../lib/query-client';
import { useSession } from '../../lib/session';
import { ErrorState, LoadingState } from '../../shared/AsyncState';
import { StatusChip } from '../../shared/StatusChip';

type Employee = DomainRecord & { nama?: string; posisi?: string; tugas?: string };
type CorrectionAction = 'ajukan' | 'verifikasi' | 'tolak' | 'batalkan';
type ItemValue = { employeeId: string; dailyWageRupiah: string; attendanceDays: string; pjAllowanceRupiah: string; pjAssignmentId: string; pph21DeductionRupiah: string; bpjsHealthDeductionRupiah: string; bpjsEmploymentDeductionRupiah: string };

const rupiah = (value: number) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(value);
const signedRupiah = (value: number) => `${value > 0 ? '+' : ''}${rupiah(value)}`;
const timestamp = (value?: string) => value ? new Date(value).toLocaleString('id-ID', { timeZone: 'Asia/Jakarta' }) : '—';
const blankItem = (): ItemValue => ({ employeeId: '', dailyWageRupiah: '', attendanceDays: '', pjAllowanceRupiah: '0', pjAssignmentId: '', pph21DeductionRupiah: '0', bpjsHealthDeductionRupiah: '0', bpjsEmploymentDeductionRupiah: '0' });

function Modal({ title, children, onClose, wide = false }: { title: string; children: ReactNode; onClose: () => void; wide?: boolean }) {
  return <div className="dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><section className={`dialog ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}><div className="dialog-header"><h2>{title}</h2><button type="button" className="icon-button" onClick={onClose} aria-label="Tutup dialog">×</button></div>{children}</section></div>;
}

function Feedback({ error, onConflict }: { error: unknown; onConflict?: () => void }) {
  if (!error) return null;
  const conflict = error instanceof ApiError && error.code === 'KONFLIK_VERSI';
  return <div className="inline-alert" role="alert"><strong>{conflict ? 'Konflik perubahan' : 'Belum dapat diproses'}</strong><span>{errorMessage(error)}</span>{error instanceof ApiError && error.traceId && <small>Referensi dukungan: {error.traceId}</small>}{conflict && onConflict && <button type="button" className="button compact" onClick={onConflict}>Muat data terbaru</button>}</div>;
}

function CorrectionForm({ batch, record, employees, onClose }: { batch: PayrollBatch; record?: PayrollCorrection; employees: Employee[]; onClose: () => void }) {
  const source = record?.after.items ?? batch.items;
  const [reason, setReason] = useState(record?.reason ?? '');
  const [items, setItems] = useState<ItemValue[]>(() => source.map((item) => ({ employeeId: item.employeeId, dailyWageRupiah: String(item.dailyWageRupiah), attendanceDays: String(item.attendanceDays), pjAllowanceRupiah: String(item.pjAllowanceRupiah), pjAssignmentId: item.pjAssignmentId ?? '', pph21DeductionRupiah: String(item.pph21DeductionRupiah), bpjsHealthDeductionRupiah: String(item.bpjsHealthDeductionRupiah), bpjsEmploymentDeductionRupiah: String(item.bpjsEmploymentDeductionRupiah) })));
  const [key] = useState(makeIdempotencyKey);
  const assignments = useQuery({ queryKey: queryKeys.payrollAssignments({ periodStart: batch.periodStart, periodEnd: batch.periodEnd, correction: record?.id ?? 'new' }), queryFn: ({ signal }) => payrollApi.assignments(new URLSearchParams({ periodStart: batch.periodStart, periodEnd: batch.periodEnd, limit: '50', offset: '0' }), signal) });
  const updateItem = (index: number, change: Partial<ItemValue>) => setItems((current) => current.map((item, position) => position === index ? { ...item, ...change } : item));
  const mutation = useMutation({
    mutationFn: () => {
      const body: CreatePayrollCorrectionInput = { reason, items: items.map((item) => ({ employeeId: item.employeeId, dailyWageRupiah: Number(item.dailyWageRupiah), attendanceDays: Number(item.attendanceDays), pjAllowanceRupiah: Number(item.pjAllowanceRupiah || 0), ...(Number(item.pjAllowanceRupiah) > 0 ? { pjAssignmentId: item.pjAssignmentId } : {}), pph21DeductionRupiah: Number(item.pph21DeductionRupiah || 0), bpjsHealthDeductionRupiah: Number(item.bpjsHealthDeductionRupiah || 0), bpjsEmploymentDeductionRupiah: Number(item.bpjsEmploymentDeductionRupiah || 0) })) };
      return record ? payrollApi.updateCorrection(record, body) : payrollApi.createCorrection(batch.id, body, key);
    },
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: queryKeys.payrollCorrections(batch.id) }); onClose(); },
  });
  return <Modal title={record ? `Ubah koreksi #${record.sequence}` : 'Koreksi nominatif final'} onClose={onClose} wide><form onSubmit={(event) => { event.preventDefault(); mutation.mutate(); }}>
    <aside className="context-note"><strong>Append-only</strong><span>Nominatif final asal tetap immutable. Backend menyimpan snapshot sebelum–sesudah dan menghitung delta; slip, payment, serta ledger tetap tertutup.</span></aside>
    <label className="field full"><span>Alasan koreksi *</span><textarea required maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} /></label>
    {assignments.isError ? <ErrorState error={assignments.error} onRetry={() => void assignments.refetch()} /> : <fieldset className="repeater payroll-items"><legend>Snapshot sesudah koreksi</legend><div className="repeater-list">{items.map((item, index) => {
      const eligibleAssignments = (assignments.data?.items ?? []).filter((entry) => entry.employeeId === item.employeeId);
      return <div className="repeater-row" key={`${item.employeeId}-${index}`}><div className="repeater-heading"><strong>{source.find((entry) => entry.employeeId === item.employeeId)?.employeeName ?? `Orang ${index + 1}`}</strong>{items.length > 1 && <button type="button" className="text-button danger-text" onClick={() => setItems((current) => current.filter((_, position) => position !== index))}>Hapus dari hasil koreksi</button>}</div><div className="payroll-input-grid">
        <label className="field full"><span>Pegawai *</span><select required value={item.employeeId} onChange={(event) => updateItem(index, { employeeId: event.target.value, pjAssignmentId: '' })}><option value="">Pilih pegawai...</option>{employees.filter((employee) => employee.id === item.employeeId || !items.some((entry) => entry.employeeId === employee.id)).map((employee) => <option key={employee.id} value={employee.id}>{employee.nama} · {employee.posisi ?? employee.tugas}</option>)}</select></label>
        <label className="field"><span>Gaji harian (Rp) *</span><input type="number" min="0" step="1" required value={item.dailyWageRupiah} onChange={(event) => updateItem(index, { dailyWageRupiah: event.target.value })} /></label>
        <label className="field"><span>Jumlah hadir *</span><input type="number" min="0" max="366" step="1" required value={item.attendanceDays} onChange={(event) => updateItem(index, { attendanceDays: event.target.value })} /></label>
        <label className="field"><span>Tunjangan PJ (Rp) *</span><input type="number" min="0" step="1" required value={item.pjAllowanceRupiah} onChange={(event) => updateItem(index, { pjAllowanceRupiah: event.target.value, ...(Number(event.target.value) === 0 ? { pjAssignmentId: '' } : {}) })} /></label>
        {Number(item.pjAllowanceRupiah) > 0 && <label className="field full"><span>Penugasan PJ efektif *</span><select required value={item.pjAssignmentId} onChange={(event) => updateItem(index, { pjAssignmentId: event.target.value })}><option value="">Pilih penugasan...</option>{eligibleAssignments.map((entry) => <option key={entry.id} value={entry.id}>{entry.effectiveFrom} — {entry.effectiveUntil ?? 'seterusnya'}</option>)}</select></label>}
        <label className="field"><span>Potongan PPh 21 (Rp)</span><input type="number" min="0" step="1" value={item.pph21DeductionRupiah} onChange={(event) => updateItem(index, { pph21DeductionRupiah: event.target.value })} /></label>
        <label className="field"><span>BPJS Kesehatan pekerja (Rp)</span><input type="number" min="0" step="1" value={item.bpjsHealthDeductionRupiah} onChange={(event) => updateItem(index, { bpjsHealthDeductionRupiah: event.target.value })} /></label>
        <label className="field"><span>BPJS Ketenagakerjaan pekerja (Rp)</span><input type="number" min="0" step="1" value={item.bpjsEmploymentDeductionRupiah} onChange={(event) => updateItem(index, { bpjsEmploymentDeductionRupiah: event.target.value })} /></label>
      </div></div>;
    })}</div><button type="button" className="button compact" onClick={() => setItems((current) => [...current, blankItem()])}>Tambah orang</button></fieldset>}
    <aside className="context-note"><strong>Delta dari backend</strong><span>Form tidak menghitung bruto, potongan, neto, atau delta. Perbandingan authoritative muncul setelah draft disimpan.</span></aside>
    <Feedback error={mutation.error} onConflict={() => { void queryClient.invalidateQueries({ queryKey: queryKeys.payrollCorrections(batch.id) }); onClose(); }} />
    <div className="dialog-actions"><button type="button" className="button" onClick={onClose}>Batal</button><button className="button primary" disabled={mutation.isPending || assignments.isLoading || assignments.isError || items.length === 0}>{mutation.isPending ? 'Menyimpan...' : 'Simpan draft koreksi'}</button></div>
  </form></Modal>;
}

function CorrectionActionDialog({ record, action, onClose }: { record: PayrollCorrection; action: CorrectionAction; onClose: () => void }) {
  const [reason, setReason] = useState(''); const [key] = useState(makeIdempotencyKey);
  const labels: Record<CorrectionAction, string> = { ajukan: 'Ajukan koreksi', verifikasi: 'Verifikasi koreksi', tolak: 'Tolak koreksi', batalkan: 'Batalkan koreksi' };
  const mutation = useMutation({ mutationFn: () => payrollApi.correctionAction(record, action, reason, key), onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: queryKeys.payrollCorrections(record.batchId) }); onClose(); } });
  return <Modal title={labels[action]} onClose={onClose}><form onSubmit={(event) => { event.preventDefault(); mutation.mutate(); }}><p><strong>Koreksi #{record.sequence}</strong> · delta neto backend {signedRupiah(record.delta.netRupiah)}</p>{action === 'verifikasi' && <aside className="context-note"><strong>Final baru, bukan overwrite</strong><span>Verifikasi membuat fingerprint koreksi baru. Nominatif asal tidak berubah dan belum ada slip, payment, atau posting ledger.</span></aside>}<label className="field"><span>Alasan tindakan *</span><textarea required maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} /></label><Feedback error={mutation.error} onConflict={() => { void queryClient.invalidateQueries({ queryKey: queryKeys.payrollCorrections(record.batchId) }); onClose(); }} /><div className="dialog-actions"><button type="button" className="button" onClick={onClose}>Batal</button><button className={`button ${['tolak', 'batalkan'].includes(action) ? 'danger' : 'primary'}`} disabled={mutation.isPending}>{mutation.isPending ? 'Memproses...' : labels[action]}</button></div></form></Modal>;
}

function CorrectionDetail({ record, onClose }: { record: PayrollCorrection; onClose: () => void }) {
  const events = useQuery({ queryKey: queryKeys.payrollCorrectionEvents(record.batchId, record.id), queryFn: ({ signal }) => payrollApi.correctionEvents(record.batchId, record.id, signal) });
  return <div className="detail-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><aside className="detail-drawer payment-detail payroll-detail" role="dialog" aria-modal="true" aria-label={`Detail koreksi ${record.sequence}`}><header><div><span className="eyebrow">Payroll F5.2</span><h2>Koreksi #{record.sequence}</h2><div className="detail-meta"><StatusChip value={record.status} /><span>rev {record.revision} · item rev {record.itemRevision}</span></div></div><button className="icon-button" onClick={onClose} aria-label="Tutup detail koreksi">×</button></header>
    <div className="detail-grid"><section><small>Neto sebelum</small><strong>{rupiah(record.before.totals.netRupiah)}</strong></section><section><small>Neto sesudah</small><strong>{rupiah(record.after.totals.netRupiah)}</strong></section><section><small>Delta bruto</small><strong>{signedRupiah(record.delta.grossRupiah)}</strong></section><section><small>Delta potongan</small><strong>{signedRupiah(record.delta.totalDeductionRupiah)}</strong></section><section><small>Delta neto</small><strong>{signedRupiah(record.delta.netRupiah)}</strong></section><section><small>Delta orang</small><strong>{record.delta.employeeCount > 0 ? '+' : ''}{record.delta.employeeCount}</strong></section></div>
    <aside className="context-note"><strong>Hubungan ke nominatif asal</strong><span>Sumber fingerprint {record.sourceFingerprint.slice(0, 16)}…{record.sourceCorrectionId ? ' dari koreksi final sebelumnya' : ' dari batch final asal'}. Alasan: {record.reason}</span></aside>
    {record.finalFingerprint && <aside className="context-note"><strong>Koreksi final immutable</strong><span>Fingerprint {record.finalFingerprint.slice(0, 16)}… dibuat {timestamp(record.finalizedAt)}.</span></aside>}
    <aside className="context-note"><strong>Gate tetap tertutup</strong><span>Ledger {record.gates.ledgerPosted ? 'sudah' : 'belum'} diposting · payment {record.gates.paid ? 'sudah' : 'belum'} final · slip {record.gates.slipIssued ? 'sudah' : 'belum'} diterbitkan.</span></aside>
    <section className="history-section correction-comparison"><h3>Perubahan per orang</h3>{record.itemDeltas.length === 0 ? <span className="empty-value">Tidak ada perubahan nominal per orang.</span> : <div className="table-wrap"><table className="data-table"><thead><tr><th>Pegawai</th><th>Jenis</th><th>Δ bruto</th><th>Δ potongan</th><th>Δ neto</th></tr></thead><tbody>{record.itemDeltas.map((item) => <tr key={item.employeeId}><td data-label="Pegawai"><strong>{item.employeeName}</strong></td><td data-label="Jenis"><StatusChip value={item.change} /></td><td data-label="Delta bruto">{signedRupiah(item.grossRupiah)}</td><td data-label="Delta potongan">{signedRupiah(item.totalDeductionRupiah)}</td><td data-label="Delta neto">{signedRupiah(item.netRupiah)}</td></tr>)}</tbody></table></div>}</section>
    <section className="history-section"><h3>Timeline koreksi</h3>{events.isLoading ? <LoadingState label="Memuat timeline koreksi" /> : events.isError ? <ErrorState error={events.error} onRetry={() => void events.refetch()} /> : <ol>{(events.data ?? []).map((event) => <li key={event.id}><strong>{event.action}</strong><span>{event.reason}</span><time>{timestamp(event.occurredAt)}</time></li>)}</ol>}</section>
  </aside></div>;
}

export function PayrollCorrectionPanel({ batch, employees, canCreate, canUpdate, canVerify }: { batch: PayrollBatch; employees: Employee[]; canCreate: boolean; canUpdate: boolean; canVerify: boolean }) {
  const user = useSession((state) => state.user);
  const corrections = useQuery({ queryKey: queryKeys.payrollCorrections(batch.id), queryFn: ({ signal }) => payrollApi.corrections(batch.id, signal) });
  const [form, setForm] = useState<PayrollCorrection | 'new'>(); const [action, setAction] = useState<{ record: PayrollCorrection; action: CorrectionAction }>(); const [detail, setDetail] = useState<PayrollCorrection>();
  const active = corrections.data?.items.some((item) => ['DRAFT', 'DIAJUKAN'].includes(item.status));
  return <section className="history-section payroll-corrections"><div className="correction-heading"><div><h3>Koreksi pascafinal</h3><span>Riwayat append-only dan delta authoritative backend.</span></div>{canCreate && !active && <button type="button" className="button compact" onClick={() => setForm('new')}>Buat koreksi</button>}</div>
    {corrections.isLoading ? <LoadingState label="Memuat koreksi payroll" /> : corrections.isError ? <ErrorState error={corrections.error} onRetry={() => void corrections.refetch()} /> : (corrections.data?.items.length ?? 0) === 0 ? <span className="empty-value">Belum ada koreksi untuk nominatif ini.</span> : <div className="correction-list">{corrections.data?.items.map((record) => {
      const owner = record.createdBy === user?.id;
      return <article key={record.id} className="correction-card"><div><strong>Koreksi #{record.sequence}</strong><StatusChip value={record.status} /><small>{record.reason}</small></div><dl><div><dt>Δ bruto</dt><dd>{signedRupiah(record.delta.grossRupiah)}</dd></div><div><dt>Δ potongan</dt><dd>{signedRupiah(record.delta.totalDeductionRupiah)}</dd></div><div><dt>Δ neto</dt><dd>{signedRupiah(record.delta.netRupiah)}</dd></div></dl><div className="correction-actions"><button type="button" className="text-button" onClick={() => setDetail(record)}>Bandingkan</button>{record.status === 'DRAFT' && owner && canUpdate && <button type="button" className="text-button" onClick={() => setForm(record)}>Ubah</button>}{record.status === 'DRAFT' && owner && canCreate && <button type="button" className="text-button" onClick={() => setAction({ record, action: 'ajukan' })}>Ajukan</button>}{record.status === 'DIAJUKAN' && canVerify && !owner && <><button type="button" className="text-button" onClick={() => setAction({ record, action: 'verifikasi' })}>Verifikasi</button><button type="button" className="text-button danger-text" onClick={() => setAction({ record, action: 'tolak' })}>Tolak</button></>}{['DRAFT', 'DIAJUKAN'].includes(record.status) && owner && canUpdate && <button type="button" className="text-button danger-text" onClick={() => setAction({ record, action: 'batalkan' })}>Batalkan</button>}</div></article>;
    })}</div>}
    {form && <CorrectionForm batch={batch} record={form === 'new' ? undefined : form} employees={employees} onClose={() => setForm(undefined)} />}
    {action && <CorrectionActionDialog {...action} onClose={() => setAction(undefined)} />}
    {detail && <CorrectionDetail record={detail} onClose={() => setDetail(undefined)} />}
  </section>;
}
