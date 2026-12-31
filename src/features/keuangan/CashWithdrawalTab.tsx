import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { apiRequest, errorMessage, makeIdempotencyKey } from '../../lib/api';
import type { Page } from '../../lib/contract';
import { can } from '../../lib/permissions';
import { queryClient } from '../../lib/query-client';
import { useSession } from '../../lib/session';
import { ErrorState, LoadingState } from '../../shared/AsyncState';
import { formatDate } from '../../shared/format';
import { StatusChip } from '../../shared/StatusChip';
import { Dialog } from '../../shared/ui/Dialog';
import { SearchableSelect } from '../../shared/ui/SearchableSelect';
import { FinanceEvidenceDialog } from './FinanceEvidencePanel';

type Selection = { id: string; label: string };
type Account = Selection & { destinations: Selection[] };
type Withdrawal = {
  id: string; revision: number; createdBy: string; status: string; transactionDate: string;
  bankReference: string; internalNumber: string; transferIncomingNumber?: string;
  cashSource: { name: string }; transferDestinationName: string; totalRealRupiah: number;
  reason: string; decisionReason?: string;
};
const endpoint = '/keuangan/tarik-tunai';
const money = (amount: number) => `Rp${amount.toLocaleString('id-ID')}`;
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
const actions = { ajukan: 'Ajukan', verifikasi: 'Verifikasi', tolak: 'Tolak', batalkan: 'Batalkan' };
type Action = keyof typeof actions;
type Form = { action: 'new' } | { action: Action; item: Withdrawal };

function WithdrawalForm({ form, onClose, onSaved }: { form: Form; onClose: () => void; onSaved: (item: Withdrawal) => void }) {
  const [date, setDate] = useState(today);
  const [source, setSource] = useState('');
  const [target, setTarget] = useState('');
  const [amount, setAmount] = useState('');
  const [reference, setReference] = useState('');
  const [reason, setReason] = useState('');
  const [backdate, setBackdate] = useState('');
  const [idempotencyKey] = useState(makeIdempotencyKey);
  const options = useQuery({
    queryKey: ['keuangan', 'tarik-tunai', 'pilihan', date],
    queryFn: ({ signal }) => apiRequest<Account[]>(`${endpoint}/pilihan?transactionDate=${date}`, { signal }),
    enabled: form.action === 'new' && Boolean(date),
  });
  const accounts = options.data ?? [];
  const targets = accounts.find(x => x.id === source)?.destinations ?? [];
  const mutation = useMutation({
    mutationFn: () => form.action === 'new' ? apiRequest<Withdrawal>(endpoint, {
      method: 'POST', idempotencyKey, body: { transactionDate: date, cashSourceComponentId: source,
        transferDestinationId: target, nominalRupiah: Number(amount), bankReference: reference.trim(), reason: reason.trim(),
        ...(date < today() ? { backdateReason: backdate.trim() } : {}) },
    }) : apiRequest<Withdrawal>(`${endpoint}/${form.item.id}/${form.action}`, {
      method: 'POST', idempotencyKey, version: form.item.revision, body: { reason: reason.trim() },
    }),
    onSuccess: onSaved,
  });
  return <Dialog title={form.action === 'new' ? 'Tarik tunai ke kas kecil' : `${actions[form.action]} tarik tunai`} onClose={onClose} wide>
    <form onSubmit={event => { event.preventDefault(); mutation.mutate(); }}>
      {form.action === 'new' ? <div className="form-grid">
        <label className="field"><span>Tanggal penarikan *</span><input type="date" required max={today()} value={date}
          onChange={e => { setDate(e.target.value); setSource(''); setTarget(''); }} /></label>
        <label className="field"><span>Nominal (Rp) *</span><input type="number" required min={1} step={1} max={Number.MAX_SAFE_INTEGER} value={amount} onChange={e => setAmount(e.target.value)} /></label>
        {options.isError ? <ErrorState error={options.error} onRetry={() => void options.refetch()} /> : options.isLoading ? <LoadingState label="Memuat tempat dana" /> : date && !accounts.length ?
          <p className="form-help">Belum ada pasangan rekening dan kas kecil. Periksa periode terbuka, peruntukan yang sama, dan saldo awal final di kedua tempat.</p> : null}
        <label className="field"><span>Rekening asal *</span><SearchableSelect required value={source} disabled={!accounts.length}
          onChange={e => { setSource(e.target.value); setTarget(''); }}><option value="">Pilih rekening</option>
          {accounts.map(x => <option key={x.id} value={x.id}>{x.label}</option>)}</SearchableSelect></label>
        <label className="field"><span>Kas kecil tujuan *</span><SearchableSelect required value={target} disabled={!targets.length} onChange={e => setTarget(e.target.value)}>
          <option value="">Pilih kas kecil</option>{targets.map(x => <option key={x.id} value={x.id}>{x.label}</option>)}</SearchableSelect></label>
        <label className="field full"><span>Referensi penarikan bank *</span><input required maxLength={200} value={reference} onChange={e => setReference(e.target.value)} /></label>
        {date && date < today() && <label className="field full"><span>Alasan tanggal lampau *</span><textarea required maxLength={500} value={backdate} onChange={e => setBackdate(e.target.value)} /></label>}
      </div> : <aside className="context-note"><strong>{form.item.bankReference} · {money(form.item.totalRealRupiah)}</strong>
        <span>{form.item.cashSource.name} → {form.item.transferDestinationName} · {formatDate(form.item.transactionDate)}</span>
        <span>{form.action === 'verifikasi' ? 'Pastikan uang sudah diterima di kas kecil dan bukti sesuai. Verifikasi mencatat kedua saldo sekaligus.' : form.action === 'ajukan' ? 'Jika Anda juga berizin verifikasi, pengajuan langsung mencatat kedua saldo.' : 'Kedua saldo tidak berubah.'}</span></aside>}
      <label className="field"><span>{form.action === 'new' ? 'Keperluan penarikan' : 'Alasan tindakan'} *</span><textarea required maxLength={500} value={reason} onChange={e => setReason(e.target.value)} /></label>
      {mutation.isError && <p role="alert">{errorMessage(mutation.error)}</p>}
      <div className="dialog-actions"><button type="button" className="button" onClick={onClose} disabled={mutation.isPending}>Tutup</button>
        <button className="button primary" disabled={mutation.isPending || !reason.trim() || (form.action === 'new' && (!source || !target || !reference.trim() || !amount || (date < today() && !backdate.trim())))}>
          {mutation.isPending ? 'Memproses…' : form.action === 'new' ? 'Simpan draf' : actions[form.action]}</button></div>
    </form>
  </Dialog>;
}

export function CashWithdrawalTab() {
  const user = useSession(state => state.user);
  const input = can('financeTransfer', 'input', user?.permissions);
  const verify = can('financeTransfer', 'verify', user?.permissions);
  const cancel = can('financeTransfer', 'configure', user?.permissions);
  const evidenceAccess = can('financeEvidence', 'view', user?.permissions);
  const [offset, setOffset] = useState(0);
  const [form, setForm] = useState<Form>();
  const [evidence, setEvidence] = useState<Withdrawal>();
  const query = useQuery({ queryKey: ['keuangan', 'tarik-tunai', offset],
    queryFn: ({ signal }) => apiRequest<Page<Withdrawal>>(`${endpoint}?limit=10&offset=${offset}`, { signal }) });
  const saved = (item: Withdrawal) => {
    setForm(undefined);
    if (item.status === 'DRAFT') {
      setOffset(0);
      if (evidenceAccess) setEvidence(item);
    }
    void queryClient.invalidateQueries({ queryKey: ['keuangan'] });
    void queryClient.invalidateQueries({ queryKey: ['monitoring'] });
  };
  return <div className="page-stack">
    <div className="foundation-toolbar"><div><h2>Tarik tunai ke kas kecil</h2><span>Catat sekali. Setelah verifikasi, rekening berkurang dan kas kecil bertambah. Bukan belanja atau penerimaan baru.</span></div>
      {input && <button className="button primary" onClick={() => setForm({ action: 'new' })}>Buat draf tarik tunai</button>}</div>
    <p className="form-help">Simpan draf, lampirkan mutasi bank atau bukti transfer, lalu ajukan. Jika salah sebelum verifikasi, batalkan dan buat draf baru.</p>
    {query.isLoading ? <LoadingState label="Memuat penarikan" /> : query.isError ? <ErrorState error={query.error} onRetry={() => void query.refetch()} /> : !query.data?.items.length ? <p>Belum ada penarikan.</p> :
      <div className="table-wrap"><table className="data-table"><thead><tr><th>Penarikan</th><th>Perpindahan</th><th>Status</th><th>Aksi</th></tr></thead><tbody>
        {query.data.items.map(item => {
          const owner = item.createdBy === user?.id;
          const draft = item.status === 'DRAFT';
          const pending = item.status === 'DIAJUKAN';
          const action = (name: Action) => <button className="button compact" onClick={() => setForm({ action: name, item })}>{actions[name]}</button>;
          return <tr key={item.id}><td data-label="Penarikan"><strong>{item.bankReference}</strong><small>{formatDate(item.transactionDate)} · {item.reason}</small></td>
            <td data-label="Perpindahan"><strong>{money(item.totalRealRupiah)}</strong><small>{item.cashSource.name} → {item.transferDestinationName}</small>
              {item.transferIncomingNumber && <small>{item.internalNumber} / {item.transferIncomingNumber}</small>}</td>
            <td data-label="Status"><StatusChip value={item.status} />{item.decisionReason && <small>{item.decisionReason}</small>}</td>
            <td data-label="Aksi"><div className="dialog-actions">
              {evidenceAccess && <button className="button compact" onClick={() => setEvidence(item)}>{draft && owner && cancel ? 'Lampirkan bukti' : 'Lihat bukti'}</button>}
              {owner && draft && input && action('ajukan')}{pending && verify && action('verifikasi')}{pending && verify && action('tolak')}
              {owner && cancel && (draft || pending) && action('batalkan')}
            </div></td></tr>;
        })}</tbody></table></div>}
    {query.data && query.data.total > 10 && <div className="dialog-actions"><button className="button" disabled={!offset} onClick={() => setOffset(offset - 10)}>Sebelumnya</button>
      <button className="button" disabled={offset + 10 >= query.data.total} onClick={() => setOffset(offset + 10)}>Berikutnya</button></div>}
    {form && <WithdrawalForm form={form} onClose={() => setForm(undefined)} onSaved={saved} />}
    {evidence && <FinanceEvidenceDialog parentKind="FINANCE_TRANSACTION" parentId={evidence.id} parentLabel={evidence.bankReference} withdrawal
      readOnly={evidence.status !== 'DRAFT' || evidence.createdBy !== user?.id || !cancel} onClose={() => setEvidence(undefined)} />}
  </div>;
}
