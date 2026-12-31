import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { ApiError, errorMessage, makeIdempotencyKey, roundingRuleApi } from '../../lib/api';
import type { RoundingRule, RoundingRuleInput } from '../../lib/contract';
import { can } from '../../lib/permissions';
import { useSession } from '../../lib/session';
import { ErrorState, LoadingState } from '../../shared/AsyncState';
import { formatDate, formatTimestamp } from '../../shared/format';
import { StatusChip } from '../../shared/StatusChip';
import { Dialog } from '../../shared/ui/Dialog';
import { SearchableSelect } from '../../shared/ui/SearchableSelect';

const key = ['keuangan', 'aturan-pembulatan'];
const points = { PER_TOTAL: 'Total akhir', PER_COMPONENT: 'Per komponen' };
const actions = { ajukan: 'Ajukan', aktifkan: 'Aktifkan', tolak: 'Tolak' };
const decisions = { AJUKAN: 'Diajukan', AKTIFKAN: 'Diaktifkan', TOLAK: 'Ditolak', DIGANTIKAN: 'Digantikan' };
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
type Change = { kind: 'baru' } | { kind: 'ubah' | keyof typeof actions; rule: RoundingRule };
type Operation = Change | { kind: 'riwayat'; rule: RoundingRule };

function RuleDetails({ rule }: { rule: RoundingRule }) {
  return <>
    <p><strong>{rule.version}</strong> · Ke atas, {points[rule.point].toLowerCase()}</p>
    <p>{formatDate(rule.effectiveFrom)} s.d. {rule.effectiveUntil ? formatDate(rule.effectiveUntil) : 'seterusnya'}</p>
    <p style={{ overflowWrap: 'anywhere' }}>Dasar kebijakan: {rule.reference}</p>
  </>;
}

function History({ rule }: { rule: RoundingRule }) {
  const history = useQuery({ queryKey: [...key, 'keputusan', rule.id], queryFn: ({ signal }) => roundingRuleApi.decisions(rule.id, signal) });
  return <>
    <RuleDetails rule={rule} />
    {history.isPending ? <LoadingState label="Memuat riwayat" /> : history.isError ? <ErrorState error={history.error} onRetry={() => void history.refetch()} /> :
      history.data.length === 0 ? <p>Belum ada keputusan.</p> : <ol>{history.data.map(event => <li key={event.id}>
        <strong>{decisions[event.action]}</strong> · {formatTimestamp(event.occurredAt)}<p>{event.reason}</p>
      </li>)}</ol>}
  </>;
}

function RuleDialog({ operation, close, saved }: { operation: Change; close: () => void; saved: () => void }) {
  const { kind } = operation;
  const rule = 'rule' in operation ? operation.rule : undefined;
  const editing = kind === 'baru' || kind === 'ubah';
  const [version, setVersion] = useState(rule?.version ?? '');
  const [point, setPoint] = useState(rule?.point ?? 'PER_TOTAL');
  const [reference, setReference] = useState(rule?.reference ?? '');
  const [from, setFrom] = useState(rule?.effectiveFrom ?? today());
  const [until, setUntil] = useState(rule?.effectiveUntil ?? '');
  const [reason, setReason] = useState('');
  const [idempotencyKey] = useState(makeIdempotencyKey);
  const label = editing ? 'Simpan draf' : actions[kind];
  const mutation = useMutation({
    mutationFn: () => {
      const body: RoundingRuleInput = { method: 'CEILING_AWAY_FROM_ZERO', point, reference: reference.trim(), effectiveFrom: from, effectiveUntil: until || null };
      if (kind === 'baru') return roundingRuleApi.create({ ...body, version }, idempotencyKey);
      if (kind === 'ubah') return roundingRuleApi.update(operation.rule, body);
      return roundingRuleApi.action(operation.rule.id, kind, reason.trim(), idempotencyKey);
    },
    onSuccess: saved,
  });
  const conflict = mutation.error instanceof ApiError && mutation.error.code === 'KONFLIK_VERSI';
  return <Dialog title={kind === 'baru' ? 'Aturan pembulatan baru' : `${editing ? 'Ubah draf' : label} ${version}`} onClose={close} isDismissDisabled={mutation.isPending}>
    <form onSubmit={event => { event.preventDefault(); if (!mutation.isPending && !conflict) mutation.mutate(); }}>
      {editing ? <div className="form-grid">
        <label className="field"><span>Kode versi *</span><input required disabled={kind === 'ubah'} pattern="[A-Z0-9][A-Z0-9._\-]{2,79}" maxLength={80} placeholder="Contoh: RAB-2026-V1" value={version} onChange={event => setVersion(event.target.value.toUpperCase())} />
          <small>3–80 karakter. Gunakan huruf, angka, titik, garis bawah atau tanda hubung. Awali dengan huruf atau angka.</small>
        </label>
        <label className="field"><span>Waktu pembulatan *</span><SearchableSelect value={point} onChange={event => setPoint(event.target.value as RoundingRule['point'])}>
          <option value="PER_TOTAL">Total akhir</option><option value="PER_COMPONENT">Per komponen</option>
        </SearchableSelect></label>
        <p className="form-help full">Ke atas ke rupiah utuh. Contoh RAB: Rp1.000,05 + Rp50,0025 → {point === 'PER_TOTAL' ? 'Rp1.051 setelah dijumlahkan' : 'Rp1.052 setelah tiap biaya dibulatkan'}.</p>
        <label className="field"><span>Mulai berlaku *</span><input type="date" required value={from} onChange={event => setFrom(event.target.value)} /></label>
        <label className="field"><span>Berlaku sampai (opsional)</span><input type="date" min={from} value={until} onChange={event => setUntil(event.target.value)} /></label>
        <label className="field full"><span>Dasar kebijakan *</span><textarea required maxLength={500} value={reference} onChange={event => setReference(event.target.value)} /></label>
      </div> : <>
        {rule && <RuleDetails rule={rule} />}
        {kind === 'aktifkan' && <p>Versi ini menggantikan aturan sebelumnya mulai tanggal berlaku. RAB yang sudah final tidak berubah.</p>}
        <label className="field"><span>Alasan *</span><textarea required maxLength={500} value={reason} onChange={event => setReason(event.target.value)} /></label>
      </>}
      {point === 'PER_TOTAL' && <p className="form-help">Untuk transaksi manual, total akhir hanya mendukung satu baris biaya.</p>}
      {mutation.error && <p role="alert" className="inline-alert">{errorMessage(mutation.error)}{conflict && ' Salin isian Anda sebelum menutup dan memuat ulang draf.'}</p>}
      <div className="dialog-actions"><button type="button" className="button" disabled={mutation.isPending} onClick={close}>Batal</button>
        <button className="button primary" disabled={mutation.isPending || conflict || !(editing ? reference : reason).trim()}>{mutation.isPending ? 'Memproses…' : label}</button>
      </div>
    </form>
  </Dialog>;
}

export function RoundingRulesTab() {
  const permissions = useSession(state => state.user?.permissions);
  const input = can('roundingRule', 'input', permissions);
  const update = can('roundingRule', 'configure', permissions);
  const approve = can('roundingRuleDecision', 'approve', permissions);
  const client = useQueryClient();
  const [date, setDate] = useState(today);
  const [offset, setOffset] = useState(0);
  const [operation, setOperation] = useState<Operation>();
  const list = useQuery({ queryKey: [...key, 'daftar', offset], queryFn: ({ signal }) => roundingRuleApi.list(offset, signal) });
  const effective = useQuery({ queryKey: [...key, 'efektif', date], enabled: !!date, retry: false, queryFn: ({ signal }) => roundingRuleApi.effective(date, signal) });
  const unavailable = effective.error instanceof ApiError && effective.error.body.details?.some(detail => detail.rule === 'effective_rounding_rule_required');
  const close = () => { setOperation(undefined); void client.invalidateQueries({ queryKey: key }); };
  return <>
    <div className="foundation-toolbar"><div><strong>Aturan pembulatan keuangan</strong>
      <span>Ke atas ke rupiah utuh. RAB mengikuti tanggal layanan, transaksi mengikuti tanggal transaksi. Nominal asli tetap tersimpan.</span>
    </div>{input && <button className="button primary" onClick={() => setOperation({ kind: 'baru' })}>Buat aturan</button>}</div>
    <label className="field"><span>Periksa aturan pada tanggal</span><input type="date" value={date} onChange={event => setDate(event.target.value)} /></label>
    <div role="status">{!date ? 'Pilih tanggal.' : effective.isPending ? 'Memeriksa aturan…' : unavailable ? 'Belum ada aturan yang berlaku pada tanggal ini. RAB final belum dapat dibuat.' :
      effective.isError ? <ErrorState error={effective.error} onRetry={() => void effective.refetch()} /> : <><strong>Aturan yang berlaku</strong><RuleDetails rule={effective.data} /></>}</div>
    <h3>Riwayat versi</h3>
    {list.isPending ? <LoadingState label="Memuat aturan pembulatan" /> : list.isError ? <ErrorState error={list.error} onRetry={() => void list.refetch()} /> : <>
      <div className="foundation-cards">{list.data.items.map(rule => <article className="foundation-card" key={rule.id}>
        <StatusChip value={rule.status} /><RuleDetails rule={rule} />
        <div className="category-actions">
          <button className="text-button" onClick={() => setOperation({ kind: 'riwayat', rule })}>Riwayat</button>
          {update && rule.status === 'DRAFT' && <>
            <button className="text-button" onClick={() => setOperation({ kind: 'ubah', rule })}>Ubah</button>
            <button className="text-button" onClick={() => setOperation({ kind: 'ajukan', rule })}>Ajukan</button>
          </>}
          {approve && rule.status === 'DIAJUKAN' && <>
            <button className="text-button" onClick={() => setOperation({ kind: 'aktifkan', rule })}>Aktifkan</button>
            <button className="text-button danger-text" onClick={() => setOperation({ kind: 'tolak', rule })}>Tolak</button>
          </>}
        </div>
      </article>)}</div>
      {!list.data.total && <p>Belum ada versi aturan pembulatan.</p>}
      {(offset > 0 || list.data.total > list.data.limit) && <div className="button-row">
        <button className="button" disabled={!offset} onClick={() => setOffset(offset - list.data.limit)}>Sebelumnya</button>
        <button className="button" disabled={offset + list.data.limit >= list.data.total} onClick={() => setOffset(offset + list.data.limit)}>Berikutnya</button>
      </div>}
    </>}
    {operation?.kind === 'riwayat' ? <Dialog title="Riwayat keputusan" onClose={close}><History rule={operation.rule} /></Dialog> : operation &&
      <RuleDialog operation={operation} close={close} saved={() => { setOffset(0); close(); }} />}
  </>;
}
