import { useState, type FormEvent } from 'react';
import { errorMessage } from '../../lib/api';
import type { DomainRecord } from '../../lib/contract';
import type { ActionSubmission } from './ActionDialog';
import { isNonNegativeDecimal } from '../../shared/decimal';

export function ReceiptCorrectionDialog({ record, pending, onCancel, onSubmit }: { record: DomainRecord; pending: boolean; onCancel: () => void; onSubmit: (submission: ActionSubmission) => void }) {
  const items = Array.isArray(record.items) ? record.items as Array<Record<string, unknown>> : [];
  const [reason, setReason] = useState('');
  const [values, setValues] = useState<Record<string, string>>(Object.fromEntries(items.map((item) => [String(item.itemId), String(item.quantity ?? '')])));
  const [selected, setSelected] = useState<Record<string, boolean>>(Object.fromEntries(items.map((item) => [String(item.itemId), false])));
  const [error, setError] = useState('');

  function submit(event: FormEvent) {
    event.preventDefault(); setError('');
    const corrections = items.filter((item) => selected[String(item.itemId)]).map((item) => ({ itemId: item.itemId, jumlahBenar: values[String(item.itemId)] }));
    if (!corrections.length) return setError('Pilih minimal satu item yang dikoreksi.');
    if (corrections.some((item) => !isNonNegativeDecimal(item.jumlahBenar))) return setError('Jumlah benar harus nol atau lebih.');
    onSubmit({ reason, data: { alasan: reason, items: corrections } });
  }

  return <div className="dialog-backdrop" role="presentation" onMouseDown={(event) => { if (!pending && event.target === event.currentTarget) onCancel(); }}>
    <section className="dialog wide" role="dialog" aria-modal="true" aria-labelledby="correction-title">
      <div className="dialog-header"><div><span className="eyebrow">Riwayat koreksi penerimaan</span><h2 id="correction-title">Koreksi penerimaan</h2><p>{String(record.nomorPo ?? record.sumber ?? 'Penerimaan terpilih')}</p></div><button className="icon-button" disabled={pending} aria-label="Tutup dialog" onClick={onCancel}>×</button></div>
      <form onSubmit={submit}>
        <div className="correction-items">{items.map((item) => { const bahanLabel = String(item.bahanNama ?? 'Nama bahan belum tersedia'); return <label className="correction-item" key={String(item.itemId)}><input type="checkbox" checked={selected[String(item.itemId)]} onChange={(event) => setSelected({ ...selected, [String(item.itemId)]: event.target.checked })} /><span><strong>{bahanLabel}</strong><small>{String(item.batchCode ?? 'Batch belum tersedia')} · jumlah tercatat {String(item.quantity)}</small></span><input aria-label={`Jumlah benar ${bahanLabel}`} type="number" min="0" step="any" disabled={!selected[String(item.itemId)]} value={values[String(item.itemId)]} onChange={(event) => setValues({ ...values, [String(item.itemId)]: event.target.value })} /></label>; })}</div>
        <label className="field full"><span>Alasan koreksi *</span><textarea required maxLength={500} value={reason} onChange={(event) => setReason(event.target.value)} /></label>
        {error && <div className="inline-alert" role="alert">{error}</div>}
        <aside className="context-note"><strong>Dampak koreksi</strong><span>Saldo batch dan kemajuan PO dihitung ulang. Penerimaan asli tetap tersimpan.</span></aside>
        <div className="dialog-actions"><button type="button" className="button" disabled={pending} onClick={onCancel}>Batal</button><button className="button primary" disabled={pending}>{pending ? 'Menyimpan...' : 'Simpan koreksi'}</button></div>
      </form>
    </section>
  </div>;
}
