import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { apiRequest, errorMessage, makeIdempotencyKey } from '../../lib/api';
import { can } from '../../lib/permissions';
import { useSession } from '../../lib/session';
import { formatDate } from '../../shared/format';
import { PreviewButton } from './ReceiptPreview';

type Pic = { id: string; date: string; name: string; hasAccount: boolean };
type Draft = { id: string; date: string; start: string; end: string; method: string; editable: boolean; recipient: { name: string; amount: number }; purpose: string };
const base = '/keuangan/insentif-pic';
const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jakarta' }).format(new Date());

export function LocationIncentive({ locationId }: { locationId: string }) {
  const permissions = useSession(state => state.user?.permissions);
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(today);
  const [transfer, setTransfer] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [editing, setEditing] = useState<Draft>();
  const client = useQueryClient();
  const path = `${base}/${locationId}`;
  const finance = can('finance', 'view', permissions);
  const pic = useQuery({ queryKey: ['location-pic', locationId, date], enabled: open && Boolean(date),
    queryFn: ({ signal }) => apiRequest<{ current: Pic | null; history: Pic[] }>(`${path}/pic?date=${date}`, { signal, cache: 'no-store' }) });
  const drafts = useQuery({ queryKey: ['location-drafts', locationId], enabled: open && finance,
    queryFn: ({ signal }) => apiRequest<Draft[]>(`${path}/draf`, { signal, cache: 'no-store' }) });
  const save = useMutation({ mutationFn: async ({ form, type }: { form: HTMLFormElement; type: 'pic' | 'draf' }) => {
    const data = Object.fromEntries(new FormData(form));
    const body = type === 'pic' ? { ...data, previousId: pic.data?.history[0]?.id }
      : { ...data, start: date, picId: pic.data?.current?.id, amount: Number(data.amount), supersedes: editing?.id };
    await apiRequest(`${path}/${type}`, { method: 'POST', body, idempotencyKey: makeIdempotencyKey() });
    form.reset();
    if (type === 'draf') { setEditing(undefined); setSelected([]); }
    setTransfer(false);
    await client.invalidateQueries({ queryKey: [type === 'pic' ? 'location-pic' : 'location-drafts', locationId] });
  } });
  const current = pic.data?.current;
  return <details className="correction-panel" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>Penanggung jawab &amp; kuitansi insentif PIC</summary>
    <label className="field"><span>Tanggal acuan / awal periode</span><input type="date" value={date} onChange={event => setDate(event.target.value)} /></label>
    {pic.isLoading && <p>Memuat penanggung jawab…</p>}
    {pic.error && <p role="alert">{errorMessage(pic.error)}</p>}
    {pic.data && <><p>{current ? `${current.name} · berlaku sejak ${formatDate(current.date)} · ${current.hasAccount ? 'Rekening tersedia' : 'Tanpa rekening'}` : 'Belum ada PIC pada tanggal ini.'}</p>
      <details><summary>Riwayat penugasan</summary>{pic.data.history.map(row => <p key={row.id}>{formatDate(row.date)} · {row.name}</p>)}</details>
      {can('master', 'configure', permissions) && <details key={date}><summary>{pic.data.history.length ? 'Ganti PIC atau rekening' : 'Tambah PIC'}</summary>
        <form onSubmit={event => { event.preventDefault(); save.mutate({ form: event.currentTarget, type: 'pic' }); }}>
          <fieldset disabled={save.isPending} className="form-grid">
            <label className="field"><span>Mulai berlaku</span><input type="date" name="date" required defaultValue={date} /></label>
            <label className="field"><span>Nama penanggung jawab</span><input name="name" required maxLength={150} defaultValue={current?.name} /></label>
            <label><input type="checkbox" checked={transfer} onChange={event => setTransfer(event.target.checked)} /> Tambahkan rekening untuk transfer</label>
            {transfer && <><label className="field"><span>Nama pemilik rekening</span><input name="holder" required maxLength={150} /></label>
              <label className="field"><span>Nama bank</span><input name="bank" required maxLength={80} /></label>
              <label className="field"><span>Nomor rekening</span><input type="password" inputMode="numeric" autoComplete="off" name="accountNumber" required pattern="[0-9]{5,34}" /></label></>}
            <button className="button primary">Simpan penugasan</button>
          </fieldset>
        </form>
      </details>}
      {finance && can('finance', 'input', permissions) && current && <form key={editing?.id ?? 'baru'} onSubmit={event => { event.preventDefault(); save.mutate({ form: event.currentTarget, type: 'draf' }); }}>
        <fieldset className="form-grid" disabled={save.isPending}><legend>{editing ? 'Koreksi draf insentif' : 'Draf insentif'}</legend>
          <label className="field"><span>Akhir periode</span><input name="end" type="date" min={date} defaultValue={editing?.end} required /></label>
          <label className="field"><span>Metode</span><select name="method" defaultValue={editing?.method}><option value="TUNAI">Tunai</option><option value="TRANSFER" disabled={!current.hasAccount}>Transfer</option></select></label>
          <label className="field"><span>Nominal (Rp)</span><input type="number" name="amount" min={1} max={Number.MAX_SAFE_INTEGER} step={1} defaultValue={editing?.recipient.amount} required /></label>
          <label className="field"><span>Untuk pembayaran</span><textarea name="purpose" maxLength={200} defaultValue={editing?.purpose} required /></label>
          {editing && <label className="field"><span>Alasan koreksi</span><textarea name="reason" maxLength={500} required /></label>}
          <button className="button primary">{editing ? 'Simpan koreksi' : 'Simpan draf'}</button>
          {editing && <button type="button" className="button" onClick={() => setEditing(undefined)}>Batal koreksi</button>}
        </fieldset>
      </form>}
      {save.error && <p role="alert">{errorMessage(save.error)}</p>}
      {save.isSuccess && <p role="status">Tersimpan.</p>}
      {drafts.error && <p role="alert">{errorMessage(drafts.error)}</p>}
      {drafts.data?.length ? <section><h3>Pratinjau kuitansi</h3><p>Draf belum berlaku sebagai bukti pembayaran. Maksimal dua kuitansi per lembar A4.</p>
        {drafts.data.map(row => <div key={row.id}><label className="field"><span><input type="checkbox" checked={selected.includes(row.id)} disabled={selected.length >= 50 && !selected.includes(row.id)}
          onChange={event => setSelected(event.target.checked ? [...selected, row.id] : selected.filter(id => id !== row.id))} /> {row.date} · {row.recipient.name} · Rp{row.recipient.amount.toLocaleString('id-ID')}</span></label>
          {row.editable && can('finance','input',permissions) && <button type="button" className="button compact" disabled={save.isPending} onClick={() => { setDate(row.start); setEditing(row); save.reset(); }}>Koreksi</button>}
        </div>)}
        {selected.length > 0 && <PreviewButton path={`${base}/pratinjau`} payload={{ ids: selected }} label={`Unduh ${selected.length} kuitansi`} />}
      </section> : null}
    </>}
  </details>;
}
