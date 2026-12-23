import { SearchableSelect } from '../../shared/ui/SearchableSelect';
import { useEffect, useState, type FormEvent } from 'react';
import { resourceApi } from '../../lib/api';
import type { DomainRecord } from '../../lib/contract';
import type { ActionSubmission } from './ActionDialog';

export function SupplierClaimDialog({ record, pending, onCancel, onSubmit }: { record: DomainRecord; pending: boolean; onCancel: () => void; onSubmit: (submission: ActionSubmission) => void }) {
  const [qc, setQc] = useState<DomainRecord>();
  const [itemId, setItemId] = useState('');
  const [reason, setReason] = useState('');
  const [due, setDue] = useState('');
  useEffect(() => { void resourceApi.receiptQc(record.id).then((value) => { setQc(value); const first=(value.items as Array<Record<string,unknown>>).find(item=>Number(item.rejectedQuantity)>0);setItemId(String(first?.itemId??'')); }); }, [record.id]);
  const rejected = Array.isArray(qc?.items) ? (qc.items as Array<Record<string, unknown>>).filter((item) => Number(item.rejectedQuantity ?? 0) > 0) : [];
  function submit(event: FormEvent) { event.preventDefault(); if(!itemId)return;onSubmit({ data: { itemId, alasan: reason, ...(due ? { tenggat: due } : {}), dampakKomersial: false } }); }
  return <div className="dialog-backdrop"><section className="dialog" role="dialog"><div className="dialog-header"><div><span className="eyebrow">Klaim pemasok</span><h2>Item QC ditolak</h2></div><button className="icon-button" onClick={onCancel}>×</button></div>{!qc?<p>Memuat hasil QC...</p>:rejected.length===0?<><p className="inline-alert">Tidak ada item QC ditolak yang dapat diklaim.</p><div className="dialog-actions"><button className="button" onClick={onCancel}>Tutup</button></div></>:<form onSubmit={submit}><label className="field"><span>Item ditolak</span><SearchableSelect required value={itemId} onChange={(event) => setItemId(event.target.value)}>{rejected.map((item) => <option value={String(item.itemId)} key={String(item.itemId)}>{String(item.bahanNama ?? 'Nama bahan belum tersedia')} · ditolak {String(item.rejectedQuantity)}</option>)}</SearchableSelect></label><label className="field"><span>Alasan *</span><textarea required value={reason} onChange={(event) => setReason(event.target.value)} /></label><label className="field"><span>Tenggat penggantian</span><input type="date" value={due} onChange={(event) => setDue(event.target.value)} /></label><aside className="context-note"><strong>Nilai komersial</strong><span>Barang pengganti tidak menambah nilai PO.</span></aside><div className="dialog-actions"><button type="button" className="button" onClick={onCancel}>Batal</button><button className="button primary" disabled={pending}>Buat klaim</button></div></form>}</section></div>;
}
