import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { ApiError, apiBlobRequest, apiRequest, errorMessage, makeIdempotencyKey } from '../../lib/api';
import { can } from '../../lib/permissions';
import { useSession } from '../../lib/session';
import { SearchableSelect } from '../../shared/ui/SearchableSelect';
import { formatDate } from '../../shared/format';
import { SavedSignatureConsent, SignatureProfileLink } from './SignatureEditor';
import { queryClient } from '../../lib/query-client';
import { Pagination } from '../../shared/Pagination';
import { ReplacementClaims, type ReplacementClaim } from './ReplacementClaims';

const base='/keuangan/spm';
const money=(n:number)=>`Rp${Number(n).toLocaleString('id-ID')}`;
type Ref={id:string;name:string;role?:string;code?:string};
type Account={id:string;supplierId:string;supplier:string;bank:string;masked:string;holder:string};
type References={keyReady:boolean;config?:{code:string;year:number};accounts:Account[];pairs:Ref[]};
type Invoice={id:string;number:string;date:string;unit?:string;amount:number;qty:number};
type Summary={id:string;number?:string;supplier:string;total:number;cancelled_at?:string};
type Snapshot=Account & {accountId:string;total:number;code:string;accountantName:string;headName:string;qtyTotal:string|null;pairId:string;lines:{invoiceId:string;invoice:string;date:string;description:string;amount:number;qty:string;unit:string;items:string[]}[]};
type Detail={id:string;number?:string;revision:number;status:string;contentHash:string;consent:string;canSign:boolean;checked:boolean;cancelled:boolean;ready:boolean;
  canEditDraft:boolean;canReplaceScan:boolean;pages:number|null;
  klaimAktif?:ReplacementClaim[];
  files:{id:string;kind:string;digest:string}[];signed:{slot:string}[];balances:{invoiceId:string;remaining:number;paid:number}[];
  scans:{id:string;digest:string;createdAt:string;checkedAt:string|null}[];
  draftHistory:{revision:number;recordedAt:string;reason:string;snapshot:Snapshot}[];
  snapshot:Snapshot};
type Write=(path:string,body:unknown,revision?:number)=>Promise<void>;

function Setup({refs,write}:{refs:References;write:Write}) {
  const data=useQuery({queryKey:['spm','setup'],queryFn:({signal})=>apiRequest<{users:Ref[];suppliers:Ref[]}>(base+'/pengaturan',{signal})});
  if (!data.data) return <p>{data.error?errorMessage(data.error):'Memuat petugas dan pemasok…'}</p>;
  const users=data.data.users;
  const submit=(event:FormEvent<HTMLFormElement>,path:string)=>{
    event.preventDefault();const form=event.currentTarget;
    const body=Object.fromEntries(new FormData(form));
    void write(path,path==='konfigurasi'?{...body,lastNumber:Number(body.lastNumber)}:body).then(()=>form.reset()).catch(()=>undefined);
  };
  return <section className="panel"><h2>Pengaturan SPM</h2>
    {!refs.config ? <form className="form-grid" onSubmit={e=>submit(e,'konfigurasi')}>
      <label className="field">Kode SPPG<input required name="code" pattern="[A-Z0-9\-]+"/></label>
      <label className="field">Tempat penerbitan<input required name="location"/></label>
      <label className="field full">Nomor urut terakhir yang sah tahun ini<input required type="number" name="lastNumber" min="0" step="1"/><small>Isi 0 hanya jika belum ada surat. Periksa urutan sebelum menyimpan; pengaturan ini hanya dibuat sekali per tahun.</small></label>
      {(['accountant','head'] as const).map((name,i)=><label className="field" key={name}>{i?'Kepala SPPG':'Akuntan SPPG'}<select required name={name}><option value="">Pilih petugas</option>{users.map(u=><option key={u.id} value={u.id}>{u.name} · {u.role}</option>)}</select></label>)}
      <label className="field full">Dasar penugasan dan penomoran<input required name="reason"/></label><button className="button primary">Tetapkan konfigurasi</button>
    </form>:<p>{refs.config.code} · {refs.config.year}</p>}
    <h3>Verifikasi rekening pemasok</h3>
    <fieldset disabled={!refs.keyReady} style={{border:0,padding:0,minWidth:0}}><form className="form-grid" autoComplete="off" onSubmit={e=>submit(e,'rekening')}>
      <label className="field">Pemasok<select required name="supplierId"><option value="">Pilih pemasok</option>{data.data.suppliers.map(u=><option value={u.id} key={u.id}>{u.name}</option>)}</select></label>
      <label className="field">Nama bank<input required name="bank"/></label><label className="field">Pemilik rekening<input required name="holder"/></label>
      <label className="field">Nomor rekening<input required name="accountNumber" inputMode="numeric" type="password" autoComplete="new-password" pattern="[0-9]{5,34}"/></label>
      <label className="field full">Dasar verifikasi rekening<input required name="reason"/></label><button className="button primary">Konfirmasi rekening terverifikasi</button>
    </form></fieldset>
  </section>;
}

function Draft({refs,invoice,write,edit,onCancel}:{refs:References;invoice:string;write:Write;edit?:Detail;onCancel?:()=>void}) {
  const [params]=useSearchParams();
  const [account,setAccount]=useState(()=>edit?.snapshot.accountId??refs.accounts.find(a=>a.supplierId===params.get('supplier'))?.id??''), [pair,setPair]=useState(edit?.snapshot.pairId??'');
  const [lines,setLines]=useState<Record<string,{amount:number;unit:string;description:string}>>(()=>Object.fromEntries(edit?.snapshot.lines.map(({invoiceId,amount,unit,description})=>[invoiceId,{amount,unit,description}])??[]));
  const [reason,setReason]=useState('');
  const options=useQuery({queryKey:['spm','invoice',account,edit?.id],queryFn:({signal})=>apiRequest<Invoice[]>(edit?`${base}/${edit.id}/draf/tagihan/${account}`:`${base}/tagihan/${account}`,{signal}),enabled:!!account});
  const rows=options.data??[];
  const selected=refs.accounts.find(a=>a.id===account);
  useEffect(()=>{
    if (!invoice || !options.data) return;
    const row=options.data.find(r=>r.id===invoice);
    if (row) setLines(current=>Object.keys(current).length?current:{[row.id]:{amount:row.amount,unit:'item',description:`Pembayaran tagihan ${row.number}`}});
  },[invoice,options.data]);
  const missing=Object.keys(lines).filter(id=>options.data && !rows.some(r=>r.id===id));
  return <form className="panel" onSubmit={e=>{e.preventDefault();void write(edit?`${edit.id}/koreksi-draf`:'',{accountId:account,pairId:pair,lines:Object.entries(lines).map(([invoiceId,line])=>({invoiceId,...line})),...(edit?{reason}: {})},edit?.revision).catch(()=>undefined);}}>
    <h2>{edit?`Koreksi draf SPM · Revisi ${edit.revision}`:'Buat draf SPM'}</h2>
    {edit && <p>Penugasan mengikuti konfigurasi yang berlaku saat koreksi. Periksa kembali rincian dan petugas sebelum surat diterbitkan.</p>}
    {!refs.config && <p role="alert">Konfigurasi penomoran dan penandatangan belum tersedia.</p>}
    <label className="field">Pemasok dan rekening terverifikasi<SearchableSelect required value={account} onChange={e=>{setAccount(e.target.value);setLines({});}}><option value="">Pilih rekening</option>{refs.accounts.map(a=><option key={a.id} value={a.id}>{a.supplier} · {a.bank} {a.masked}</option>)}</SearchableSelect></label>
    {selected && <p>Pemilik rekening: {selected.holder}</p>}
    <label className="field">Peruntukan dana<SearchableSelect required value={pair} onChange={e=>setPair(e.target.value)}><option value="">Pilih sumber dana</option>{refs.pairs.map(p=><option key={p.id} value={p.id}>{p.code} · {p.name}</option>)}</SearchableSelect></label>
    {options.error && <p role="alert">{errorMessage(options.error)}</p>}
    {missing.map(id=><p key={id}>Tagihan {edit?.snapshot.lines.find(l=>l.invoiceId===id)?.invoice??id} tidak lagi tersedia. <button className="button" type="button" onClick={()=>setLines(current=>Object.fromEntries(Object.entries(current).filter(([key])=>key!==id)))}>Hapus pilihan tagihan</button></p>)}
    {account && options.data && !rows.length && <p>Belum ada tagihan dengan rincian dan sisa yang dapat dialokasikan.</p>}
    {invoice && options.data && !rows.some(r=>r.id===invoice) && <p role="alert">Tagihan asal tidak tersedia untuk rekening ini. Periksa pemasok dan sisa tagihan.</p>}
    {rows.map(r=>{const line=lines[r.id];return <fieldset className="repeater" key={r.id}>
      <label><input type="checkbox" checked={!!line} onChange={e=>{const next={...lines};if(e.target.checked) next[r.id]={amount:r.amount,unit:'item',description:`Pembayaran tagihan ${r.number}`};else delete next[r.id];setLines(next);}}/> {r.number} · {formatDate(r.date)} · {r.qty} jenis · Sisa {money(r.amount)}</label>
      {line && <div className="form-grid"><label className="field full">Uraian kegiatan<input required maxLength={180} value={line.description} onChange={e=>setLines({...lines,[r.id]:{...line,description:e.target.value}})}/></label>
        <label className="field">Satuan<select value={line.unit} onChange={e=>setLines({...lines,[r.id]:{...line,unit:e.target.value}})}><option value="item">item</option>{r.unit && r.unit!=='item' && <option>{r.unit}</option>}</select></label>
        <label className="field">Nominal (Rp)<input type="number" required min="1" max={r.amount} value={line.amount||''} onChange={e=>setLines({...lines,[r.id]:{...line,amount:Number(e.target.value)}})}/></label></div>}
    </fieldset>;})}
     {edit && <label className="field">Alasan koreksi<input required maxLength={500} value={reason} onChange={e=>setReason(e.target.value)}/></label>}
     <button className="button primary" disabled={!refs.config || !options.data || !!options.error || !Object.keys(lines).length || !!missing.length || Boolean(edit&&!reason.trim())}>{edit?'Simpan koreksi draf':'Simpan draf dan periksa'}</button>
     {edit && <button className="button" type="button" onClick={onCancel}>Batal koreksi</button>}
  </form>;
}

function SpmLines({snapshot:s}:{snapshot:Snapshot}) {
  return <div className="table-wrap">
    <table className="data-table spm-lines" aria-label="Rincian tagihan SPM">
      <thead><tr>{['No.','Tanggal / Tagihan','Uraian kegiatan','QTY / Satuan','Jumlah uang'].map(label=><th scope="col" key={label}>{label}</th>)}</tr></thead>
      <tbody>{s.lines.map((line,index)=><tr key={line.invoiceId}>
        <td data-label="No.">{index+1}</td>
        <td data-label="Tanggal / Tagihan"><span>{formatDate(line.date)}<br/><strong>{line.invoice}</strong></span></td>
        <td data-label="Uraian kegiatan"><span>{line.description}<br/><small>{line.items.join(', ')}</small></span></td>
        <td data-label="QTY / Satuan">{line.qty} {line.unit}</td>
        <td data-label="Jumlah uang">{money(line.amount)}</td>
      </tr>)}</tbody>
      <tfoot><tr><td colSpan={3}>Total</td><td data-label="QTY / Satuan">{s.qtyTotal?`${s.qtyTotal} ${s.lines[0].unit}`:'—'}</td><td data-label="Jumlah uang">{money(s.total)}</td></tr></tfoot>
    </table>
  </div>;
}

function Letter({item,write,keyReady,refs}:{item:Detail;write:Write;keyReady:boolean;refs?:References}) {
  const permissions=useSession(s=>s.user?.permissions);
  const approve=can('finance','approve',permissions), input=can('finance','input',permissions), verify=can('finance','verify',permissions);
  const [preview,setPreview]=useState(''), [reason,setReason]=useState(''), [error,setError]=useState('');
  const [viewed,setViewed]=useState(''), [legacy,setLegacy]=useState(false), [confirmed,setConfirmed]=useState(false);
  const [editing,setEditing]=useState(false),[scanFile,setScanFile]=useState<File>(),[replaceReason,setReplaceReason]=useState('');
  const scan=item.files.find(f=>f.kind==='SCAN');const s=item.snapshot;
  useEffect(()=>()=>{if (preview) URL.revokeObjectURL(preview);},[preview]);
  const run=(action:string,body:unknown)=>write(`${item.id}/${action}`,body,item.revision);
  function uploadScan(file:File,reason?:string) {
    if (!file.size || file.size>10*1024*1024) {setError('Pilih satu PDF maksimal 10 MiB.');return;}
    setError('');
    const form=new FormData();form.append('contentHash',item.contentHash);
    if(reason) form.append('reason',reason);
    form.append('file',file);
    void run(reason?'ganti-pindai':'pindai',form);
  }
  async function show(kind:string) {
    setPreview('');setViewed('');setConfirmed(false);
    try {const blob=await apiBlobRequest(`${base}/${item.id}/${kind}`);setLegacy(blob.type==='image/png');setPreview(URL.createObjectURL(blob));setViewed(kind);setError('');}
    catch(e){setError(errorMessage(e));}
  }
  if (editing && refs && item.canEditDraft && input) return <Draft refs={refs} invoice="" write={write} edit={item} onCancel={()=>setEditing(false)}/>;
  return <section className="panel"><h2>{item.number??'Draf SPM'} · Revisi {item.revision}</h2>
    <p>{item.status.replaceAll('_',' ').toLowerCase()}</p>
    <p>{s.code} → {s.supplier} · {s.bank} {s.masked} · {s.holder}</p>
    <SpmLines snapshot={s}/>
    <ReplacementClaims claims={item.klaimAktif}/>
    <p>Akuntan: {s.accountantName} · Kepala SPPG: {s.headName}</p>
    <p>{item.signed.map(v=>v.slot).join(' dan ')} {item.signed.length>0 && 'sudah menandatangani'}</p>
    {keyReady && item.files.filter(f=>f.kind!=='SCAN'||verify).map(f=><div key={f.kind}><button type="button" className="button" onClick={()=>void show(f.kind==='ORIGINAL'?'asli':f.kind==='FINAL'?'final':`pindai/${f.id}`)}>{f.kind==='ORIGINAL'?'Buka PDF untuk cetak':f.kind==='FINAL'?'Buka PDF bertanda tangan':'Periksa hasil pindai'}</button><small style={{overflowWrap:'anywhere'}}> SHA-256: {f.digest}</small></div>)}
    {!!item.draftHistory?.length && <details><summary>Riwayat revisi draf</summary>{item.draftHistory.map(v=><article key={v.revision}><p>Revisi {v.revision} · {v.reason}</p><p>{v.snapshot.supplier} · {v.snapshot.bank} {v.snapshot.masked} · {v.snapshot.accountantName} / {v.snapshot.headName}</p><SpmLines snapshot={v.snapshot}/></article>)}</details>}
    {keyReady && verify && item.scans?.some(f=>f.id!==scan?.id) && <details><summary>Riwayat pindai</summary>{item.scans.filter(f=>f.id!==scan?.id).map(f=><p key={f.id}><button type="button" className="button" onClick={()=>void show(`pindai/${f.id}`)}>Buka pindai terdahulu · {new Date(f.createdAt).toLocaleString('id-ID',{timeZone:'Asia/Jakarta'})}</button> {f.checkedAt?'Pernah diperiksa':'Belum diperiksa'}</p>)}</details>}
    {error && <p role="alert">{error}</p>}
    {preview && <><button className="button" onClick={()=>{setPreview('');setViewed('');setConfirmed(false);}}>Tutup pratinjau</button>{legacy?<img style={{maxWidth:'100%'}} alt="Arsip pindai SPM" src={preview}/>:<><a href={preview} target="_blank" rel="noopener noreferrer">Buka PDF di tab baru</a><iframe title={viewed.startsWith('pindai/')?(viewed===`pindai/${scan?.id}`?'Pindai SPM aktif':'Pindai SPM terdahulu'):'Pratinjau surat'} src={preview} style={{width:'100%',height:520}}/></>}</>}
    {item.canEditDraft && input && keyReady && refs && <button className="button" onClick={()=>setEditing(true)}>Koreksi draf</button>}
    {!item.cancelled && !item.number && approve && keyReady && <button className="button primary" onClick={()=>void run('terbitkan',{})}>Setujui dan terbitkan</button>}
    {keyReady && item.canSign && !item.ready && (input||approve) && <>
      <SignatureProfileLink/>
      {viewed==='asli'?<SavedSignatureConsent onSign={value=>run('tanda-tangan',{...value,contentHash:item.contentHash,consent:item.consent})}/>:<p>Buka PDF asli untuk memeriksa dan menandatangani surat.</p>}
    </>}
    {item.pages && <p>PDF asli: {item.pages} halaman. Untuk tanda tangan basah, unggah semua halaman berurutan dalam satu PDF (maks. 10 MiB).</p>}
    {keyReady && item.number && !item.cancelled && input && !scan && !item.signed.length && <><label className="field">Pindai surat dengan kedua tanda tangan basah<input type="file" accept="application/pdf,.pdf" onChange={e=>setScanFile(e.target.files?.[0])}/></label><button type="button" className="button" disabled={!scanFile} onClick={()=>scanFile&&uploadScan(scanFile)}>Unggah pindai PDF</button></>}
    {keyReady && input && item.canReplaceScan && <details><summary>Ganti pindai tanda tangan basah</summary><p>Pindai lama tetap diarsipkan. Pembayaran menunggu pemeriksaan pindai baru.</p>
      <label className="field">Pindai pengganti (PDF lengkap)<input type="file" accept="application/pdf,.pdf" onChange={e=>setScanFile(e.target.files?.[0])}/></label>
      <label className="field">Alasan penggantian pindai<input maxLength={500} value={replaceReason} onChange={e=>setReplaceReason(e.target.value)}/></label>
      <button type="button" className="button" disabled={!scanFile||!replaceReason.trim()} onClick={()=>scanFile&&uploadScan(scanFile,replaceReason)}>Unggah pindai pengganti</button>
    </details>}
    {item.number && <>{item.balances.map(b=><p key={b.invoiceId}>{s.lines.find(l=>l.invoiceId===b.invoiceId)?.invoice} · Dibayar {money(b.paid)} · Sisa alokasi {money(b.remaining)}</p>)}{item.ready && can('financePayment','input',permissions) && <Link className="button primary" to={`/keuangan/payment?spm=${item.id}`}>Catat pembayaran</Link>}</>}
    {!item.cancelled && (approve || (verify && scan && !item.checked)) && <label className="field">Alasan tindakan<input value={reason} onChange={e=>setReason(e.target.value)}/></label>}
    {!item.cancelled && keyReady && verify && scan && !item.checked && <>
      {viewed===`pindai/${scan.id}` && <label><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> Saya sudah mencocokkan isi dan urutan seluruh {item.pages} halaman dengan PDF asli, termasuk kedua tanda tangan.</label>}
      <button className="button" disabled={!reason.trim() || !confirmed || viewed!==`pindai/${scan.id}`} onClick={()=>void run('periksa-pindai',{reason,digest:scan.digest,pages:item.pages})}>Konfirmasi isi surat dan kedua tanda tangan sesuai</button></>}
    {!item.cancelled && approve && <button className="button" disabled={!reason.trim()} onClick={()=>void run('batalkan',{reason})}>Batalkan SPM</button>}
  </section>;
}

export default function SpmPage() {
  const permissions=useSession(s=>s.user?.permissions);
  const [params,setParams]=useSearchParams(); const id=params.get('id'), invoice=params.get('invoice')??'';
  const [error,setError]=useState(''), [pending,setPending]=useState(false), [offset,setOffset]=useState(0), [limit,setLimit]=useState(10);
  const retry=useRef<{path:string;key:string;payload?:string;file?:FormDataEntryValue|null}>();
  const [conflict,setConflict]=useState(false);
  const refs=useQuery({queryKey:['spm','refs'],queryFn:({signal})=>apiRequest<References>(base+'/referensi',{signal})});
  const list=useQuery({queryKey:['spm','list',limit,offset],queryFn:({signal})=>apiRequest<{items:Summary[];total:number}>(`${base}?limit=${limit}&offset=${offset}`,{signal})});
  const detail=useQuery({queryKey:['spm','detail',id],queryFn:({signal})=>apiRequest<Detail>(`${base}/${id}`,{signal}),enabled:!!id});
  const write:Write=async(path,body,version)=>{
    setPending(true);setError('');setConflict(false);
    const retryable=path.endsWith('/koreksi-draf')||body instanceof FormData;
    const file=body instanceof FormData?body.get('file'):undefined;
    const payload=retryable?JSON.stringify({body:body instanceof FormData?[body.get('contentHash'),body.get('reason')]:body,version}):undefined;
    if (retry.current?.path!==path||retry.current.payload!==payload||retry.current.file!==file) retry.current={path,key:makeIdempotencyKey(),payload,file};
    try {
      const result=await apiRequest<{id:string}>(path?`${base}/${path}`:base,{method:'POST',body,version,idempotencyKey:retry.current.key});
      retry.current=undefined;await queryClient.invalidateQueries({queryKey:['spm']});
      if (!path) setParams({id:result.id});
    } catch(e){setError(errorMessage(e));setConflict(e instanceof ApiError && e.code==='KONFLIK_VERSI');if(!retryable)retry.current=undefined;if(path.endsWith('/tanda-tangan') || path==='rekening' || path==='konfigurasi') throw e;} finally {setPending(false);}
  };
  return <div className="page-stack"><div className="page-heading"><h1>SPM pemasok</h1><Link to="/keuangan/invoice">Tagihan pemasok</Link></div>
    {(error||refs.error||list.error||detail.error) && <p role="alert">{error||errorMessage(refs.error??list.error??detail.error)}</p>}
    {conflict && id && <button type="button" className="button" onClick={async()=>{const result=await detail.refetch();if(!result.error){setConflict(false);setError('');retry.current=undefined;}}}>Muat revisi terbaru dan buang isian yang belum disimpan</button>}
    {refs.data && !refs.data.keyReady && <p role="alert">Kunci enkripsi belum tersedia. Pengelola SCM perlu menyiapkannya sebelum verifikasi rekening, penerbitan, dan penandatanganan SPM.</p>}
    <fieldset disabled={pending} style={{border:0,padding:0,minWidth:0}}>
      {id?<><button className="button" onClick={()=>{setParams({});setConflict(false);setError('');retry.current=undefined;}}>Kembali ke daftar</button>{detail.data && <Letter key={`${detail.data.id}:${detail.data.revision}`} item={detail.data} write={write} keyReady={!!refs.data?.keyReady} refs={refs.data}/>}</>:<>
        {refs.data && can('finance','approve',permissions) && <details><summary>Pengaturan nomor, petugas dan rekening</summary><Setup refs={refs.data} write={write}/></details>}
        {refs.data?.keyReady && can('finance','input',permissions) && <Draft refs={refs.data} invoice={invoice} write={write}/>}
        <section className="panel"><h2>Daftar surat</h2>{list.data?.items.map(row=><p key={row.id}><Link to={`?id=${row.id}`}>{row.number??'Draf'} · {row.supplier} · {money(row.total)} {row.cancelled_at?'· Batal':''}</Link></p>)}
          {list.data && <Pagination total={list.data.total} limit={limit} offset={offset} onChange={setOffset} onLimit={n=>{setLimit(n);setOffset(0);}}/>}
        </section>
      </>}
    </fieldset>
  </div>;
}
