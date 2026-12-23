import { SearchableSelect } from '../../shared/ui/SearchableSelect';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { errorMessage, protectedIdentityApi } from '../../lib/api';
import type { DomainRecord, ProtectedIdentityMasked, ProtectedIdentityType } from '../../lib/contract';
import { can } from '../../lib/permissions';
import { queryClient, queryKeys } from '../../lib/query-client';
import { useSession } from '../../lib/session';
import { EmptyState, ErrorState, LoadingState } from '../../shared/AsyncState';
import { enumLabel, formatDate, formatTimestamp } from '../../shared/format';
import { StatusChip } from '../../shared/StatusChip';

interface Props { subject: DomainRecord; onClose: () => void }
interface RevealValue { identityType: ProtectedIdentityType; value: string; expiresAt: number }

export function ProtectedIdentityDialog({ subject, onClose }: Props) {
  const user = useSession((state) => state.user);
  const permissions = user?.permissions;
  const canRead = can('protectedIdentity', 'view', permissions);
  const canWrite = can('protectedIdentity', 'input', permissions) || can('protectedIdentity', 'configure', permissions);
  const canVerify = can('protectedIdentity', 'verify', permissions);
  const canReveal = can('identityReveal', 'view', permissions);
  const [identityType, setIdentityType] = useState<ProtectedIdentityType>('NIK');
  const [value, setValue] = useState('');
  const [effectiveFrom, setEffectiveFrom] = useState('');
  const [reason, setReason] = useState('');
  const [decision, setDecision] = useState<{ record: ProtectedIdentityMasked; action: 'setujui' | 'tolak' } | null>(null);
  const [decisionReason, setDecisionReason] = useState('');
  const [revealType, setRevealType] = useState<ProtectedIdentityType>('NIK');
  const [revealReason, setRevealReason] = useState('');
  const [credential, setCredential] = useState('');
  const [revealed, setRevealed] = useState<RevealValue | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const sessionEpoch = useRef(0);

  const query = useQuery({
    queryKey: queryKeys.protectedIdentities(subject.id),
    queryFn: ({ signal }) => protectedIdentityApi.list(subject.id, signal),
    enabled: canRead,
    staleTime: 0,
    gcTime: 0,
  });

  useEffect(() => {
    sessionEpoch.current += 1;
    const clearSensitive = () => { setValue(''); setCredential(''); setRevealed(null); };
    const visibility = () => { if (document.hidden) clearSensitive(); };
    window.addEventListener('blur', clearSensitive);
    document.addEventListener('visibilitychange', visibility);
    return () => { sessionEpoch.current += 1; window.removeEventListener('blur', clearSensitive); document.removeEventListener('visibilitychange', visibility); clearSensitive(); queryClient.removeQueries({ queryKey: queryKeys.protectedIdentities(subject.id) }); };
  }, [subject.id, user?.id]);

  useEffect(() => {
    if (!revealed) return;
    const timeout = window.setTimeout(() => setRevealed(null), Math.max(0, revealed.expiresAt - Date.now()));
    return () => window.clearTimeout(timeout);
  }, [revealed]);

  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setFeedback('');
    const submittedValue = value; setValue('');
    try {
      await protectedIdentityApi.submit(subject.id, { identityType, value: submittedValue, effectiveFrom, reason });
      setReason(''); setEffectiveFrom(''); setFeedback('Pengajuan identitas berhasil disimpan. Nilai penuh tidak ditampilkan kembali.');
      await query.refetch();
    } catch (error) { setFeedback(errorMessage(error)); }
    finally { setBusy(false); }
  }

  async function decide(event: FormEvent) {
    event.preventDefault(); if (!decision) return; setBusy(true); setFeedback('');
    try {
      await protectedIdentityApi.decide(decision.record.id, decision.action, decisionReason);
      setFeedback(decision.action === 'setujui' ? 'Identitas berhasil disetujui.' : 'Pengajuan identitas ditolak.');
      setDecision(null); setDecisionReason(''); await query.refetch();
    } catch (error) { setFeedback(errorMessage(error)); }
    finally { setBusy(false); }
  }

  async function reveal(event: FormEvent) {
    event.preventDefault(); setBusy(true); setFeedback(''); setRevealed(null);
    const epoch = sessionEpoch.current;
    const userId = user?.id;
    const activeCredential = credential; setCredential('');
    try {
      const result = await protectedIdentityApi.reveal(subject.id, revealType, revealReason, user?.deviceSession ? { pin: activeCredential } : { password: activeCredential });
      if (epoch !== sessionEpoch.current || useSession.getState().user?.id !== userId) return;
      setRevealReason(''); setRevealed({ identityType: result.identityType, value: result.value, expiresAt: Date.now() + Math.min(result.expiresIn, 60) * 1000 });
    } catch (error) { if (epoch === sessionEpoch.current && useSession.getState().user?.id === userId) setFeedback(errorMessage(error)); }
    finally { if (epoch === sessionEpoch.current && useSession.getState().user?.id === userId) setBusy(false); }
  }

  const name = String(subject.nama ?? subject.name ?? 'pegawai terpilih');
  return <div className="dialog-backdrop"><section className="dialog identity-dialog" role="dialog" aria-modal="true" aria-labelledby="identity-title">
    <div className="dialog-header"><div><span className="eyebrow">Data pribadi terlindungi</span><h2 id="identity-title">Identitas {name}</h2></div><button type="button" className="icon-button" aria-label="Tutup identitas" onClick={onClose}>×</button></div>
    <p className="sensitive-notice">Nilai penuh tidak disimpan di browser. Pindah tab akan langsung menyembunyikan nilai dan mengosongkan input sensitif.</p>
    {feedback && <div className="inline-feedback" role="status">{feedback}</div>}

    {canRead && <section className="identity-section"><h3>Nilai tersimpan (disamarkan)</h3>
      {query.isLoading ? <LoadingState /> : query.error ? <ErrorState error={query.error} onRetry={() => void query.refetch()} /> : !query.data?.length ? <EmptyState detail="Belum ada NIK/NIP terlindungi untuk pegawai ini." /> : <div className="table-wrap"><table className="data-table"><thead><tr><th>Jenis</th><th>Nilai</th><th>Berlaku</th><th>Status</th>{canVerify && <th>Keputusan pemeriksa</th>}</tr></thead><tbody>{query.data.map((record) => <tr key={record.id}><td data-label="Jenis">{enumLabel(record.identityType)}</td><td data-label="Nilai"><code>{record.hasValue ? record.masked : 'Telah dimusnahkan'}</code></td><td data-label="Berlaku">{formatDate(record.effectiveFrom)}{record.effectiveUntil ? ` – ${formatDate(record.effectiveUntil)}` : ''}<small>Dibuat {formatTimestamp(record.createdAt)}</small></td><td data-label="Status"><StatusChip value={record.status} /></td>{canVerify && <td data-label="Keputusan pemeriksa">{record.status === 'DIAJUKAN' ? <div className="compact-actions"><button type="button" className="button compact" onClick={() => setDecision({ record, action: 'setujui' })}>Setujui</button><button type="button" className="button compact danger" onClick={() => setDecision({ record, action: 'tolak' })}>Tolak</button></div> : '—'}</td>}</tr>)}</tbody></table></div>}
    </section>}

    {canWrite && <section className="identity-section"><h3>Ganti atau tambahkan identitas</h3><p>Nilai hanya digunakan untuk pengajuan ini. Nilai lama tidak pernah dimasukkan otomatis.</p><form onSubmit={(event) => void submit(event)}>
      <div className="form-grid"><label className="field"><span>Jenis identitas</span><SearchableSelect value={identityType} onChange={(event) => setIdentityType(event.target.value as ProtectedIdentityType)}><option value="NIK">NIK</option><option value="NIP">NIP</option></SearchableSelect></label><label className="field"><span>Berlaku mulai</span><input type="date" required value={effectiveFrom} onChange={(event) => setEffectiveFrom(event.target.value)} /></label><label className="field full"><span>{identityType} baru</span><input type="password" autoComplete="off" required maxLength={32} value={value} onChange={(event) => setValue(event.target.value)} /></label><label className="field full"><span>Alasan penggantian</span><textarea required maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} /></label></div>
      <div className="dialog-actions"><button type="submit" className="button primary" disabled={busy}>Ajukan identitas</button></div>
    </form></section>}

    {canReveal && <section className="identity-section reveal-section"><h3>Lihat nilai penuh sementara</h3><p>Memerlukan autentikasi ulang dan alasan. Pembacaan dicatat, lalu nilai ditutup otomatis paling lama dalam 60 detik.</p>{revealed ? <div className="revealed-value" role="status"><span>{revealed.identityType}</span><strong>{revealed.value}</strong><button type="button" className="button compact" onClick={() => setRevealed(null)}>Tutup sekarang</button></div> : <form onSubmit={(event) => void reveal(event)}><div className="form-grid"><label className="field"><span>Jenis identitas</span><SearchableSelect value={revealType} onChange={(event) => setRevealType(event.target.value as ProtectedIdentityType)}><option value="NIK">NIK</option><option value="NIP">NIP</option></SearchableSelect></label><label className="field"><span>{user?.deviceSession ? 'PIN perangkat' : 'Kata sandi aktif'}</span><input type="password" inputMode={user?.deviceSession ? 'numeric' : undefined} autoComplete="off" required value={credential} onChange={(event) => setCredential(event.target.value)} /></label><label className="field full"><span>Alasan melihat nilai penuh</span><textarea required maxLength={500} value={revealReason} onChange={(event) => setRevealReason(event.target.value)} /></label></div><div className="dialog-actions"><button type="submit" className="button primary" disabled={busy}>Autentikasi dan lihat nilai</button></div></form>}</section>}

    {!canRead && !canWrite && !canReveal && <p>Anda tidak memiliki hak untuk mengakses identitas terlindungi. Hubungi pengelola akses jika pekerjaan Anda memerlukannya.</p>}
    {decision && <div className="nested-confirm"><form onSubmit={(event) => void decide(event)}><h3>{decision.action === 'setujui' ? 'Setujui' : 'Tolak'} {decision.record.identityType}</h3><p>{decision.record.masked} · berlaku {formatDate(decision.record.effectiveFrom)}</p><label className="field"><span>Alasan keputusan</span><textarea required maxLength={500} value={decisionReason} onChange={(event) => setDecisionReason(event.target.value)} /></label><div className="dialog-actions"><button type="button" className="button" onClick={() => { setDecision(null); setDecisionReason(''); }}>Batal</button><button type="submit" className="button primary" disabled={busy}>Konfirmasi</button></div></form></div>}
  </section></div>;
}
