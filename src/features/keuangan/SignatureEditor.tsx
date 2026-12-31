import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useLocation } from 'react-router-dom';
import { apiRequest, errorMessage, makeIdempotencyKey } from '../../lib/api';
import { queryClient } from '../../lib/query-client';

const path='/keuangan/spm/tanda-tangan-saya';
export async function imageBytes(file:File) {
  if (!['image/png','image/jpeg'].includes(file.type) || file.size>2*1024*1024) throw new Error('Pilih PNG atau JPEG maksimal 2 MiB.');
  const bytes=new Uint8Array(await file.arrayBuffer());
  let data='';
  for (let i=0;i<bytes.length;i+=8192) data+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return btoa(data);
}

function useMySignature() {
  return useQuery({queryKey:['my-signature'],queryFn:({signal})=>apiRequest<{keyReady:boolean;signature:{id:string;created_at:string}|null}>(path,{signal})});
}

export function SignatureProfileLink() {
  const saved=useMySignature();
  const {search}=useLocation();
  const id=new URLSearchParams(search).get('id');
  if (!saved.data?.keyReady || saved.error) return null;
  return <p>{saved.data.signature?'Ingin mengubah tanda tangan tersimpan?':'Belum punya tanda tangan tersimpan?'}{' '}
    <Link to="/profil?bagian=tanda-tangan" state={{spmId:id}}>Profil saya → Tanda tangan saya</Link>
  </p>;
}

export function SavedSignatureConsent({onSign}:{onSign:(input:{signatureId:string})=>Promise<void>}) {
  const saved=useMySignature();
  const signature=saved.data?.signature;
  if (saved.error) return <p role="alert">{errorMessage(saved.error)} <button type="button" onClick={()=>void saved.refetch()}>Coba lagi</button></p>;
  if (!saved.data) return <p role="status">Memeriksa tanda tangan…</p>;
  if (!saved.data.keyReady) return <p role="alert">Kunci enkripsi belum tersedia.</p>;
  if (!signature) return <p>Untuk menandatangani secara visual, simpan tanda tangan di profil terlebih dahulu.</p>;
  return <SignatureConsent key={signature.id} signature={signature} onSign={onSign}/>;
}

function SignatureConsent({signature,onSign}:{signature:{id:string;created_at:string};onSign:(input:{signatureId:string})=>Promise<void>}) {
  const [confirmed,setConfirmed]=useState(false), [pending,setPending]=useState(false), [error,setError]=useState('');
  useEffect(()=>{
    const clear=()=>setConfirmed(false);
    window.addEventListener('blur',clear);document.addEventListener('visibilitychange',clear);
    return ()=>{window.removeEventListener('blur',clear);document.removeEventListener('visibilitychange',clear);};
  },[]);
  async function submit() {
    setPending(true);setError('');
    try {await onSign({signatureId:signature.id});}
    catch(e){setError(errorMessage(e));await queryClient.invalidateQueries({queryKey:['my-signature']});}
    finally {setConfirmed(false);setPending(false);}
  }
  return <fieldset className="repeater" disabled={pending}><legend>Tanda tangan visual internal</legend>
    <p>Tanda tangan aktif sejak {new Date(signature.created_at).toLocaleString('id-ID')}.</p>
    <label><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> Saya telah memeriksa surat ini dan menyetujui penggunaan tanda tangan tersimpan saya pada versi ini.</label>
    <button type="button" className="button primary" disabled={!confirmed} onClick={()=>void submit()}>Tandatangani surat ini</button>
    {error && <p role="alert">{error}</p>}
  </fieldset>;
}

export function SignatureEditor() {
  const saved=useMySignature();
  const canvas=useRef<HTMLCanvasElement>(null), fileInput=useRef<HTMLInputElement>(null);
  const [image,setImage]=useState(''), [confirmed,setConfirmed]=useState(false), [pending,setPending]=useState(false), [error,setError]=useState('');
  const [reason,setReason]=useState('');
  const generation=useRef(0), retry=useRef<string>();
  const reset=()=>{
    generation.current++; setImage(''); setConfirmed(false); retry.current=undefined;
    const c=canvas.current; c?.getContext('2d')?.clearRect(0,0,c.width,c.height);
    if (fileInput.current) fileInput.current.value='';
  };
  useEffect(()=>{
    const clear=()=>reset();
    window.addEventListener('blur',clear); document.addEventListener('visibilitychange',clear);
    return ()=>{ generation.current++;window.removeEventListener('blur',clear);document.removeEventListener('visibilitychange',clear); };
  },[]);
  function draw(e:PointerEvent<HTMLCanvasElement>) {
    const c=e.currentTarget, rect=c.getBoundingClientRect(), ctx=c.getContext('2d');
    if (!ctx) return;
    const x=(e.clientX-rect.left)*c.width/rect.width, y=(e.clientY-rect.top)*c.height/rect.height;
    if (e.type==='pointerdown') {
      c.setPointerCapture(e.pointerId); setConfirmed(false); setImage(''); retry.current=undefined; generation.current++;
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineWidth=4;ctx.lineCap='round';ctx.lineJoin='round';ctx.strokeStyle='#123e32';
    } else if (!c.hasPointerCapture(e.pointerId)) return;
    ctx.lineTo(x,y);ctx.stroke();
    if (e.type==='pointerup') setImage(c.toDataURL('image/png').split(',')[1]);
  }
  async function save(revoke=false) {
    setPending(true);setError('');
    try {
      retry.current??=makeIdempotencyKey();
      await apiRequest(revoke?`${path}/${saved.data!.signature!.id}/cabut`:path,{method:'POST',body:revoke?{reason}:{image},idempotencyKey:retry.current});
      await queryClient.invalidateQueries({queryKey:['my-signature']});
      reset();setReason('');
    } catch(e) {setError(errorMessage(e));} finally {setPending(false);}
  }
  return <fieldset className="repeater" disabled={pending}><legend>Tanda tangan saya</legend>
    {saved.data && !saved.data.keyReady && <p role="alert">Kunci enkripsi belum tersedia. Hubungi pengelola SCM sebelum menyimpan atau menggunakan tanda tangan.</p>}
    {saved.error && <p role="alert">{errorMessage(saved.error)} <button type="button" onClick={()=>void saved.refetch()}>Coba lagi</button></p>}
    {saved.data?.signature && <p>Tanda tangan aktif sejak {new Date(saved.data?.signature.created_at).toLocaleString('id-ID')}.</p>}
    {saved.data?.keyReady && <>
      <p>Simpan satu tanda tangan aktif. Menyimpan yang baru menggantikan versi sebelumnya.</p>
      <canvas ref={canvas} width={700} height={240} aria-label="Area menggambar tanda tangan. Gunakan unggahan jika memakai keyboard." style={{width:'100%',maxWidth:700,background:'white',border:'1px solid #577568',touchAction:'none'}} onPointerDown={draw} onPointerMove={draw} onPointerUp={draw} onPointerCancel={reset}/>
      <label className="field">Atau unggah PNG/JPEG, maksimal 2 MiB<input ref={fileInput} type="file" accept="image/png,image/jpeg" onChange={async e=>{
        const file=e.target.files?.[0];reset();if (!file) return;
        const ticket=generation.current;
        try { const data=await imageBytes(file); if (ticket!==generation.current) return;
          const bitmap=await createImageBitmap(file);const c=canvas.current;
          if (c && ticket===generation.current) {const scale=Math.min(c.width/bitmap.width,c.height/bitmap.height); c.getContext('2d')?.drawImage(bitmap,0,0,bitmap.width*scale,bitmap.height*scale); setImage(data);}
          bitmap.close();setError('');
        } catch(err){setError(errorMessage(err));}
      }}/></label>
      <button type="button" className="button compact" onClick={reset}>Hapus dan gambar ulang</button>
    <label><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> Saya menyimpan tanda tangan milik saya untuk digunakan dengan persetujuan setiap kali menandatangani.</label>
    <button type="button" className="button primary" disabled={!confirmed || !image} onClick={()=>void save()}>Simpan tanda tangan</button>
    </>}
    {saved.data?.signature && <><label className="field">Alasan pencabutan<input value={reason} onChange={e=>{retry.current=undefined;setReason(e.target.value);}}/></label><button type="button" className="button" disabled={!reason.trim()} onClick={()=>void save(true)}>Cabut tanda tangan aktif</button></>}
    {error && <p role="alert">{error}</p>}
  </fieldset>;
}
