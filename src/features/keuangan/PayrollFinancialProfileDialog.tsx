import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { errorMessage, payrollFinancialProfileApi } from '../../lib/api';
import type { DomainRecord, PayrollFinancialProfileMasked } from '../../lib/contract';
import { can } from '../../lib/permissions';
import { queryClient, queryKeys } from '../../lib/query-client';
import { useSession } from '../../lib/session';
import { EmptyState, ErrorState, LoadingState } from '../../shared/AsyncState';
import { formatDate, formatTimestamp } from '../../shared/format';
import { StatusChip } from '../../shared/StatusChip';

interface Props { employee: DomainRecord; onClose: () => void }
interface RevealedAccount { bankCode: string; bankName: string; accountNumber: string; expiresAt: number }

export function PayrollFinancialProfileDialog({ employee, onClose }: Props) {
  const user = useSession((state) => state.user);
  const permissions = user?.permissions;
  const canRead = can('financialProfile', 'view', permissions);
  const canWrite = can('financialProfile', 'input', permissions) || can('financialProfile', 'configure', permissions);
  const canVerify = can('financialProfile', 'verify', permissions);
  const canReveal = can('financialProfileReveal', 'view', permissions);
  const [bankCode, setBankCode] = useState('');
  const [bankName, setBankName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [effectiveFrom, setEffectiveFrom] = useState('');
  const [reason, setReason] = useState('');
  const [decision, setDecision] = useState<{ record: PayrollFinancialProfileMasked; action: 'setujui' | 'tolak' } | null>(null);
  const [decisionReason, setDecisionReason] = useState('');
  const [revealReason, setRevealReason] = useState('');
  const [credential, setCredential] = useState('');
  const [revealed, setRevealed] = useState<RevealedAccount | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const sessionEpoch = useRef(0);
  const query = useQuery({ queryKey: queryKeys.payrollFinancialProfiles(employee.id), queryFn: ({ signal }) => payrollFinancialProfileApi.list(employee.id, signal), enabled: canRead, staleTime: 0, gcTime: 0 });

  useEffect(() => {
    sessionEpoch.current += 1;
    const clearSensitive = () => { setAccountNumber(''); setCredential(''); setRevealed(null); };
    const visibility = () => { if (document.hidden) clearSensitive(); };
    window.addEventListener('blur', clearSensitive); document.addEventListener('visibilitychange', visibility);
    return () => { sessionEpoch.current += 1; window.removeEventListener('blur', clearSensitive); document.removeEventListener('visibilitychange', visibility); clearSensitive(); queryClient.removeQueries({ queryKey: queryKeys.payrollFinancialProfiles(employee.id) }); };
  }, [employee.id, user?.id]);

  useEffect(() => { if (!revealed) return; const timeout = window.setTimeout(() => setRevealed(null), Math.max(0, revealed.expiresAt - Date.now())); return () => window.clearTimeout(timeout); }, [revealed]);

  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setFeedback(''); const submittedAccount = accountNumber; setAccountNumber('');
    try { await payrollFinancialProfileApi.submit(employee.id, { bankCode, bankName, accountNumber: submittedAccount, effectiveFrom, reason }); setBankCode(''); setBankName(''); setEffectiveFrom(''); setReason(''); setFeedback('Pengajuan rekening berhasil disimpan. Nomor penuh tidak ditampilkan kembali.'); await query.refetch(); }
    catch (error) { setFeedback(errorMessage(error)); } finally { setBusy(false); }
  }

  async function decide(event: FormEvent) {
    event.preventDefault(); if (!decision) return; setBusy(true); setFeedback('');
    try { await payrollFinancialProfileApi.decide(decision.record.id, decision.action, decisionReason); setFeedback(decision.action === 'setujui' ? 'Profil rekening berhasil disetujui.' : 'Pengajuan rekening ditolak.'); setDecision(null); setDecisionReason(''); await query.refetch(); }
    catch (error) { setFeedback(errorMessage(error)); } finally { setBusy(false); }
  }

  async function reveal(event: FormEvent) {
    event.preventDefault(); setBusy(true); setFeedback(''); setRevealed(null); const epoch = sessionEpoch.current; const userId = user?.id; const activeCredential = credential; setCredential('');
    try { const result = await payrollFinancialProfileApi.reveal(employee.id, revealReason, user?.deviceSession ? { pin: activeCredential } : { password: activeCredential }); if (epoch !== sessionEpoch.current || useSession.getState().user?.id !== userId) return; setRevealReason(''); setRevealed({ ...result, expiresAt: Date.now() + Math.min(result.expiresIn, 60) * 1000 }); }
    catch (error) { if (epoch === sessionEpoch.current && useSession.getState().user?.id === userId) setFeedback(errorMessage(error)); }
    finally { if (epoch === sessionEpoch.current && useSession.getState().user?.id === userId) setBusy(false); }
  }

  const name = String(employee.nama ?? employee.name ?? 'pegawai terpilih');
  return <div className="dialog-backdrop"><section className="dialog identity-dialog" role="dialog" aria-modal="true" aria-labelledby="financial-profile-title">
    <div className="dialog-header"><div><span className="eyebrow">Data keuangan terlindungi</span><h2 id="financial-profile-title">Rekening penggajian {name}</h2></div><button type="button" className="icon-button" aria-label="Tutup profil rekening" onClick={onClose}>×</button></div>
    <p className="sensitive-notice">Nomor rekening penuh tidak disimpan di browser. Pindah tab langsung menyembunyikan nilai penuh dan mengosongkan input sensitif.</p>
    {feedback && <div className="inline-feedback" role="status">{feedback}</div>}
    {canRead && <section className="identity-section"><h3>Riwayat rekening (disamarkan)</h3>{query.isLoading ? <LoadingState /> : query.error ? <ErrorState error={query.error} onRetry={() => void query.refetch()} /> : !query.data?.length ? <EmptyState detail="Belum ada profil rekening penggajian untuk pegawai ini." /> : <div className="table-wrap"><table className="data-table"><thead><tr><th>Bank</th><th>Rekening</th><th>Berlaku</th><th>Penyimpanan data</th><th>Status</th>{canVerify && <th>Keputusan pemeriksa</th>}</tr></thead><tbody>{query.data.map((record) => <tr key={record.id}><td data-label="Bank">{record.bankName}<small>{record.bankCode}</small></td><td data-label="Rekening"><code>{record.hasValue ? record.maskedAccount : 'Telah dimusnahkan'}</code></td><td data-label="Berlaku">{formatDate(record.effectiveFrom)}{record.effectiveUntil ? ` – ${formatDate(record.effectiveUntil)}` : ''}<small>Dibuat {formatTimestamp(record.createdAt)}</small></td><td data-label="Penyimpanan data">{record.retentionPolicyVersion ? `Kebijakan v${record.retentionPolicyVersion} · ${record.retentionYears} tahun` : 'Menunggu keputusan'}{record.retentionUntil && <small>Sampai {formatDate(record.retentionUntil)}</small>}</td><td data-label="Status"><StatusChip value={record.status} /></td>{canVerify && <td data-label="Keputusan pemeriksa">{record.status === 'DIAJUKAN' ? <div className="compact-actions"><button type="button" className="button compact" onClick={() => setDecision({ record, action: 'setujui' })}>Setujui</button><button type="button" className="button compact danger" onClick={() => setDecision({ record, action: 'tolak' })}>Tolak</button></div> : '—'}</td>}</tr>)}</tbody></table></div>}</section>}
    {canWrite && <section className="identity-section"><h3>Ganti atau tambahkan rekening</h3><p>Nomor hanya digunakan untuk pengajuan ini dan nomor lama tidak pernah dimasukkan otomatis. Rekening baru belum dapat diaktifkan sebelum kebijakan penyimpanan data disetujui.</p><form onSubmit={(event) => void submit(event)}><div className="form-grid"><label className="field"><span>Kode bank</span><input required maxLength={20} autoComplete="off" value={bankCode} onChange={(event) => setBankCode(event.target.value)} /></label><label className="field"><span>Nama bank</span><input required maxLength={120} autoComplete="off" value={bankName} onChange={(event) => setBankName(event.target.value)} /></label><label className="field"><span>Berlaku mulai</span><input type="date" required value={effectiveFrom} onChange={(event) => setEffectiveFrom(event.target.value)} /></label><label className="field"><span>Nomor rekening baru</span><input type="password" inputMode="numeric" autoComplete="off" required minLength={6} maxLength={34} value={accountNumber} onChange={(event) => setAccountNumber(event.target.value)} /></label><label className="field full"><span>Alasan penggantian</span><textarea required maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} /></label></div><div className="dialog-actions"><button type="submit" className="button primary" disabled={busy}>Ajukan rekening</button></div></form></section>}
    {canReveal && <section className="identity-section reveal-section"><h3>Lihat nomor penuh sementara</h3><p>Memerlukan autentikasi ulang dan alasan. Pembacaan dicatat, lalu nomor ditutup otomatis paling lama dalam 60 detik.</p>{revealed ? <div className="revealed-value" role="status"><span>{revealed.bankName} · {revealed.bankCode}</span><strong>{revealed.accountNumber}</strong><button type="button" className="button compact" onClick={() => setRevealed(null)}>Tutup sekarang</button></div> : <form onSubmit={(event) => void reveal(event)}><div className="form-grid"><label className="field"><span>{user?.deviceSession ? 'PIN perangkat' : 'Kata sandi aktif'}</span><input type="password" inputMode={user?.deviceSession ? 'numeric' : undefined} autoComplete="off" required value={credential} onChange={(event) => setCredential(event.target.value)} /></label><label className="field full"><span>Alasan melihat nomor penuh</span><textarea required maxLength={500} value={revealReason} onChange={(event) => setRevealReason(event.target.value)} /></label></div><div className="dialog-actions"><button type="submit" className="button primary" disabled={busy}>Autentikasi dan lihat nomor</button></div></form>}</section>}
    {!canRead && !canWrite && !canReveal && <p>Anda tidak memiliki hak untuk mengakses rekening penggajian.</p>}
    {decision && <div className="nested-confirm"><form onSubmit={(event) => void decide(event)}><h3>{decision.action === 'setujui' ? 'Setujui' : 'Tolak'} rekening</h3><p>{decision.record.bankName} · {decision.record.maskedAccount} · berlaku {formatDate(decision.record.effectiveFrom)}</p><label className="field"><span>Alasan keputusan</span><textarea required maxLength={500} value={decisionReason} onChange={(event) => setDecisionReason(event.target.value)} /></label><div className="dialog-actions"><button type="button" className="button" onClick={() => { setDecision(null); setDecisionReason(''); }}>Batal</button><button type="submit" className="button primary" disabled={busy}>Konfirmasi</button></div></form></div>}
  </section></div>;
}
