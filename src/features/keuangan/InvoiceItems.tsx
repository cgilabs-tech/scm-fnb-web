import { useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { apiRequest, errorMessage, makeIdempotencyKey } from '../../lib/api';
import { can } from '../../lib/permissions';
import { useSession } from '../../lib/session';
import type { DomainRecord } from '../../lib/contract';
import { ReplacementClaims, type ReplacementClaim } from './ReplacementClaims';

type Item = { poItemId:string; bahanNama:string; jumlah:string; satuan:string; hargaSatuanRupiah:number; subtotalRupiah:number; sudahDitagih:string; sisa:string };
type Selection = Record<string,string>;
const money = (n:number) => `Rp${n.toLocaleString('id-ID')}`;

export function InvoiceItems({poId, values, onChange, legacyId}:{poId:string;values:Selection;onChange:(rows:Selection)=>void;legacyId?:string}) {
  const path=legacyId?`/keuangan/invoice/${legacyId}/rincian-lama`:`/keuangan/invoice/po/${poId}/items`;
  const items=useQuery({queryKey:['invoice-items',poId,legacyId],queryFn:({signal})=>apiRequest<Item[]>(path,{signal}),enabled:!!poId,staleTime:0});
  if (!poId) return <p className="full">Pilih PO untuk melihat barang yang dapat ditagih.</p>;
  if (items.isError) return <div className="full" role="alert">{errorMessage(items.error)} <button type="button" onClick={()=>void items.refetch()}>Coba lagi</button></div>;
  if (!items.data) return <p className="full">Memuat rincian PO…</p>;
  const available=items.data.filter(r=>Number(r.sisa)>0);
  return <fieldset className="repeater full"><legend>Rincian tagihan</legend>
    <p>Isi jumlah hanya untuk barang yang ditagih. Harga mengikuti PO. Pastikan nominal cocok dengan dokumen pemasok.</p>
    {!legacyId && <button type="button" className="button compact" disabled={!available.length} onClick={()=>onChange(Object.fromEntries(available.map(r=>[r.poItemId,r.sisa])))}>Ambil semua sisa PO</button>}
    {!available.length && <p>Semua barang sudah ditagih.</p>}
    {items.data.map(r=><label key={r.poItemId} className="field"><span>{r.bahanNama} · {money(r.hargaSatuanRupiah)}/{r.satuan}</span>
      <small>PO {r.jumlah} · Ditagih {r.sudahDitagih} · Sisa {r.sisa} {r.satuan}</small>
      <input type="number" min="0.001" step="0.001" max={r.sisa} disabled={Number(r.sisa)<=0} aria-label={`Jumlah ditagih ${r.bahanNama}`} value={values[r.poItemId]??''} onChange={e=>onChange({...values,[r.poItemId]:e.target.value})}/>
    </label>)}
  </fieldset>;
}

function CompleteInvoice({invoice}:{invoice:DomainRecord}) {
  const queryClient=useQueryClient();
  const [values,setValues]=useState<Selection>({}),[reference,setReference]=useState(''),[pending,setPending]=useState(false),[error,setError]=useState('');
  const retry=useRef<{body:string;key:string}>();
  const items=Object.entries(values).filter(([,jumlah])=>jumlah!=='').map(([poItemId,jumlah])=>({poItemId,jumlah}));
  return <form onSubmit={async e=>{
    e.preventDefault();if(pending||!items.length||!reference.trim())return;
    const body={referensiDokumen:reference.trim(),items}, serialized=JSON.stringify(body);
    if(retry.current?.body!==serialized)retry.current={body:serialized,key:makeIdempotencyKey()};
    setPending(true);setError('');
    try {
      await apiRequest(`/keuangan/invoice/${invoice.id}/rincian-lama`,{method:'POST',body,idempotencyKey:retry.current.key});
      await Promise.all([queryClient.invalidateQueries({queryKey:['detail','invoice',invoice.id]}),queryClient.invalidateQueries({queryKey:['invoice-items',invoice.poId]}),queryClient.invalidateQueries({queryKey:['spm','invoice']})]);
    } catch(e){setError(errorMessage(e));} finally {setPending(false);}
  }}><fieldset className="repeater" disabled={pending}><legend>Lengkapi rincian invoice lama</legend>
    <p>Salin jumlah dari dokumen pemasok, bukan dari PO. Total harus sesuai dengan nominal invoice tercatat: <strong>{money(Number(invoice.nominalRupiah))}</strong>. Rincian yang disimpan tidak dapat diubah.</p>
    <label className="field">Referensi dokumen pemasok<input required maxLength={200} value={reference} onChange={e=>setReference(e.target.value)}/></label>
    <InvoiceItems poId={String(invoice.poId)} legacyId={invoice.id} values={values} onChange={setValues}/>
    {error && <p role="alert">{error}</p>}
    <button className="button primary" disabled={!items.length||!reference.trim()}>Simpan rincian dari dokumen</button>
  </fieldset></form>;
}

export function InvoiceDetailItems({invoice}:{invoice:DomainRecord}) {
  const permissions=useSession(s=>s.user?.permissions);
  const items=invoice.items as Item[]|undefined;
  const input=can('finance','input',permissions) && invoice.status!=='DIBATALKAN';
  return <section className="po-progress"><ReplacementClaims claims={invoice.klaimAktif as ReplacementClaim[]|undefined}/>
    {!items?.length?<><p>Rincian belum tersedia. Periksa dokumen pemasok sebelum membuat SPM.</p>{input && <CompleteInvoice key={invoice.id} invoice={invoice}/>}</>:<><h3>Barang ditagih</h3>
    {items.map(r=><p key={r.poItemId}><strong>{r.bahanNama}</strong> · {r.jumlah} {r.satuan} × {money(r.hargaSatuanRupiah)} = {money(r.subtotalRupiah)}</p>)}
    {input && <Link className="button" to={`/keuangan/spm?invoice=${invoice.id}&supplier=${String((invoice.po as {pemasokId?:string})?.pemasokId??'')}`}>Buat SPM</Link>}</>}
  </section>;
}
