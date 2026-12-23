import { SearchableSelect } from '../shared/ui/SearchableSelect';
import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useSession } from '../lib/session';
import { can, type PermissionModule } from '../lib/permissions';
import { compressPhoto } from './photos';
import { fieldStorageErrorMessage, listMaster, listOperationalPurchaseOrders, removePhoto, saveOutbox, savePhoto } from './db';
import { createOutboxEntry, syncOutbox } from './outbox';
import type { CachedPurchaseOrder } from '../lib/contract';
import { enumLabel } from '../shared/format';

interface FieldDefinition { title: string; eyebrow: string; endpoint: string; kind: string; permission: PermissionModule; hint: string; photo?: boolean; fields: Array<{ key: string; label: string; type?: string; placeholder?: string; required?: boolean; options?: string[] }> }
interface CachedIngredient { id: string; nama: string; kodeInternal?: string }
const definitions: Record<string, FieldDefinition> = {
  penerimaan: { title: 'Penerimaan barang', eyebrow: 'Gudang', endpoint: '/gudang/penerimaan', kind: 'penerimaan', permission: 'receipt', hint: 'Foto tanda terima wajib. Pangan asal hewan memerlukan NKV.', photo: true, fields: [{ key: 'sumberId', label: 'Nomor PO / sumber', placeholder: 'PO-0231', required: true }, { key: 'bahanId', label: 'Bahan', required: true }, { key: 'tanggal', label: 'Tanggal penerimaan', type: 'date', required: true }, { key: 'jumlah', label: 'Jumlah diterima', placeholder: '288.000', required: true }, { key: 'kodeBatch', label: 'Kode batch', required: true }, { key: 'kedaluwarsa', label: 'Tanggal kedaluwarsa', type: 'date', required: true }, { key: 'kondisi', label: 'Kondisi', options: ['BAIK', 'RUSAK', 'DITOLAK', 'SEBAGIAN'], required: true }, { key: 'dokumenNkv', label: 'Nomor NKV (bila hewani)' }] },
  suhu: { title: 'Suhu HACCP', eyebrow: 'Produksi', endpoint: '/produksi/suhu', kind: 'suhu', permission: 'production', hint: 'Nilai di luar batas akan membuka tindakan korektif secara otomatis.', fields: [{ key: 'tanggal', label: 'Tanggal', type: 'date', required: true }, { key: 'titik', label: 'Titik kendali', options: ['PANAS', 'DINGIN', 'PENDINGINAN_2_JAM', 'PEMANASAN_ULANG'], required: true }, { key: 'nilai', label: 'Suhu (°C)', placeholder: 'Contoh: 62.0', required: true }, { key: 'waktu', label: 'Waktu pencatatan', type: 'datetime-local', required: true }, { key: 'catatan', label: 'Catatan', placeholder: 'Opsional' }] },
  langsung: { title: 'Pengadaan langsung', eyebrow: 'Pengadaan', endpoint: '/pengadaan/langsung', kind: 'pengadaan-langsung', permission: 'directPurchase', hint: 'Nama pasar atau toko dan foto nota wajib.', photo: true, fields: [{ key: 'tanggal', label: 'Tanggal', type: 'date', required: true }, { key: 'pasarNama', label: 'Pasar atau toko', required: true }, { key: 'bahanId', label: 'Bahan', required: true }, { key: 'jumlah', label: 'Jumlah', placeholder: '1.000', required: true }, { key: 'hargaSatuanRupiah', label: 'Harga satuan rupiah', type: 'number', required: true }] },
  ompreng: { title: 'Ompreng & distribusi', eyebrow: 'Distribusi', endpoint: '/distribusi/ompreng', kind: 'ompreng', permission: 'distribution', hint: 'Jumlah keluar harus sama dengan jumlah kembali, hilang, dan rusak.', fields: [{ key: 'tanggal', label: 'Tanggal', type: 'date', required: true }, { key: 'keluar', label: 'Ompreng keluar', type: 'number', required: true }, { key: 'kembali', label: 'Ompreng kembali', type: 'number', required: true }, { key: 'hilang', label: 'Hilang', type: 'number', required: true }, { key: 'rusak', label: 'Rusak', type: 'number', required: true }] },
  'sisa-pangan': { title: 'Sisa pangan', eyebrow: 'Distribusi', endpoint: '/distribusi/sisa-pangan', kind: 'sisa-pangan', permission: 'waste', hint: 'Timbang sisa per kelompok pangan, bukan estimasi.', fields: [{ key: 'tanggal', label: 'Tanggal', type: 'date', required: true }, { key: 'kelompok', label: 'Kelompok penerima', required: true }, { key: 'karbohidrat', label: 'Karbohidrat (kg)', required: true }, { key: 'protein', label: 'Protein (kg)', required: true }, { key: 'sayurBuah', label: 'Sayur dan buah (kg)', required: true }] },
  sampel: { title: 'Sampel makanan', eyebrow: 'Produksi', endpoint: '/produksi/sampel', kind: 'sampel', permission: 'sample', hint: 'Ambil satu sampel untuk setiap batch dan simpan minimal 2 x 24 jam.', fields: [{ key: 'batchProduksiId', label: 'Kode batch produksi', placeholder: 'Contoh: MASAK-260714-01', required: true }, { key: 'jenisMakanan', label: 'Jenis makanan', required: true }, { key: 'jumlah', label: 'Jumlah sampel', placeholder: '1.000', required: true }, { key: 'waktuAmbil', label: 'Waktu pengambilan', type: 'datetime-local', required: true }, { key: 'suhuSimpan', label: 'Suhu simpan (C)', required: true }] },
};

export function FieldTaskPage() {
  const { kind = '' } = useParams();
  const definition = definitions[kind];
  const user = useSession((state) => state.user);
  const navigate = useNavigate();
  const [values, setValues] = useState<Record<string, string>>({});
  const [photo, setPhoto] = useState<File>();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');
  const [purchaseOrders,setPurchaseOrders]=useState<CachedPurchaseOrder[]>([]);
  const [ingredients,setIngredients]=useState<CachedIngredient[]>([]);
  useEffect(()=>{if(kind!=='penerimaan'||!user)return;void listOperationalPurchaseOrders(user.id).then(setPurchaseOrders);},[kind,user]);
  useEffect(()=>{if(kind!=='langsung')return;void listMaster('bahan').then((records)=>setIngredients(records.map((record)=>record.value).filter((value): value is CachedIngredient=>Boolean(value&&typeof value==='object'&&'id' in value&&'nama' in value))));},[kind]);
  if (!user) return <div className="field-page"><h1>Sesi telah berakhir</h1><p>Masuk kembali untuk melanjutkan tugas lapangan.</p><button className="button primary large" onClick={() => navigate('/login')}>Masuk kembali</button></div>;
  if (!definition) return <div className="field-page"><h1>Tugas tersedia di desktop</h1><p>Buka modul terkait melalui navigasi utama untuk melanjutkan.</p><button className="button primary large" onClick={() => navigate('/')}>Buka desktop</button></div>;
  if (!can(definition.permission, 'input', user.permissions)) return <div className="field-page"><h1>Akses tidak tersedia</h1><p>Hak akses aktif tidak mengizinkan pengisian tugas lapangan ini.</p><button className="button primary large" onClick={() => navigate('/field')}>Kembali ke beranda</button></div>;
  const activeUser = user;

  async function submit(event: FormEvent) {
    event.preventDefault(); setPending(true); setMessage('');
    const photoIds: string[] = [];
    try {
      if (photo) photoIds.push(await savePhoto(await compressPhoto(photo), activeUser.id));
      let payload:Record<string,unknown>=values;
      let parentVersion:number|undefined;
      let parentId:string|undefined;
      if(definition.kind==='penerimaan'){
        const po=purchaseOrders.find((item)=>item.id===values.sumberId);
        if(!po)throw new Error('Pilih pesanan pembelian (PO) dari daftar yang tersedia. Perbarui data acuan bila daftar kosong.');
        parentId=po.id;parentVersion=po.version;
        const poItem=po.receiptProgress.find((item)=>String(item.bahanId)===values.bahanId);
        payload={sumberId:po.id,poId:po.id,supplierName:po.pemasokNama,tanggal:values.tanggal,
          items:[{bahanId:values.bahanId,bahanNama:poItem?.bahanNama,unit:poItem?.satuan,batchCode:values.kodeBatch,
            quantity:values.jumlah,orderedQuantity:poItem?.orderedQuantity,expiryDate:values.kedaluwarsa,condition:values.kondisi,
            animalOrigin:Boolean(values.dokumenNkv),...(values.dokumenNkv?{nkvDocumentKey:values.dokumenNkv}:{})}]};
      }else if(definition.kind==='pengadaan-langsung'){
        payload={tanggal:values.tanggal,pasarNama:values.pasarNama,items:[{bahanId:values.bahanId,
          bahanNama:ingredients.find((item)=>item.id===values.bahanId)?.nama,quantity:values.jumlah,
          unitPriceRupiah:Number(values.hargaSatuanRupiah)}]};
      }
      const entry = createOutboxEntry({ kind: definition.kind, endpoint: definition.endpoint, method: 'POST', payload, ownerId: activeUser.id, photoIds,parentId,parentVersion,parentKind:parentId?'po':undefined });
      await saveOutbox(entry);
      const registration = await navigator.serviceWorker?.ready;
      const syncManager = (registration as ServiceWorkerRegistration & { sync?: { register(tag: string): Promise<void> } } | undefined)?.sync;
      await syncManager?.register('scm-outbox').catch(() => undefined);
      if (navigator.onLine) await syncOutbox(activeUser.id);
      setMessage(navigator.onLine ? 'Data disimpan dan proses kirim dimulai.' : 'Data tersimpan di perangkat. Akan dikirim saat sinyal kembali.');
      setValues({}); setPhoto(undefined);
    } catch (error) { await Promise.all(photoIds.map((id) => removePhoto(id, activeUser.id))); setMessage(fieldStorageErrorMessage(error)); }
    finally { setPending(false); }
  }

   return <div className="field-page"><button className="field-back" onClick={() => navigate(-1)}>‹ Kembali</button><div className="field-form-heading"><span className="eyebrow">{definition.eyebrow}</span><h1>{definition.title}</h1><p>{definition.hint}</p></div><form className="field-form" onSubmit={submit}>{definition.fields.map((field) => <label className="field" key={field.key}><span>{field.label}{field.required && ' *'}</span>{field.key==='sumberId'&&definition.kind==='penerimaan'?<SearchableSelect required value={values.sumberId??''} onChange={(event)=>{const po=purchaseOrders.find((item)=>item.id===event.target.value);setValues({...values,sumberId:event.target.value,bahanId:String(po?.receiptProgress[0]?.bahanId??'')});}}><option value="">Pilih PO...</option>{purchaseOrders.map((po)=><option key={po.id} value={po.id}>{po.nomor} · {po.pemasokNama??'Pemasok'}</option>)}</SearchableSelect>:field.key==='bahanId'&&definition.kind==='penerimaan'?<SearchableSelect required value={values.bahanId??''} onChange={(event)=>setValues({...values,bahanId:event.target.value})}><option value="">Pilih bahan...</option>{(purchaseOrders.find((item)=>item.id===values.sumberId)?.receiptProgress??[]).map((item)=><option key={String(item.bahanId)} value={String(item.bahanId)}>{String(item.bahanNama??'Nama bahan belum tersedia')}</option>)}</SearchableSelect>:field.key==='bahanId'&&definition.kind==='pengadaan-langsung'?<SearchableSelect required value={values.bahanId??''} onChange={(event)=>setValues({...values,bahanId:event.target.value})}><option value="">Pilih bahan...</option>{ingredients.map((item)=><option key={item.id} value={item.id}>{item.nama}</option>)}</SearchableSelect>:field.options ? <div className="field-segments">{field.options.map((option) => <button type="button" className={values[field.key] === option ? 'active' : ''} onClick={() => setValues({ ...values, [field.key]: option })} key={option}>{enumLabel(option)}</button>)}</div> : <input type={field.type ?? 'text'} required={field.required} placeholder={field.placeholder} value={values[field.key] ?? ''} onChange={(event) => setValues({ ...values, [field.key]: event.target.value })} />}</label>)}{definition.photo && <label className="camera-input"><input type="file" accept="image/*" capture="environment" required onChange={(event) => setPhoto(event.target.files?.[0])} /><span className="camera-icon">□</span><strong>{photo ? photo.name : 'Ambil foto'}</strong><small>Maksimal 900 KB setelah dikompresi</small></label>}{message && <div className="field-message" role="status">{message}</div>}<button className="button primary large sticky-submit" disabled={pending}>{pending ? 'Menyimpan...' : 'Simpan ke antrean'}</button></form></div>;
}
