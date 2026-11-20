import { Link } from 'react-router-dom';
import { useSession } from '../lib/session';
import { can } from '../lib/permissions';

const allTasks = [
  { kind: 'persetujuan', label: 'Tinjau persetujuan', detail: 'Resep, PO, dan pengadaan', icon: '✓' },
  { kind: 'temuan', label: 'Tindak lanjut temuan', detail: 'Pantau tenggat hari ini', icon: '!' },
  { kind: 'qc', label: 'QC persiapan', detail: 'Periksa mutu bahan', icon: 'Q' },
  { kind: 'resep', label: 'Susun resep', detail: 'Gramasi dan gizi', icon: 'R' },
  { kind: 'sampel', label: 'Ambil sampel', detail: 'Setiap batch pemasakan', icon: 'S' },
  { kind: 'langsung', label: 'Pengadaan langsung', detail: 'Foto nota dan item', icon: 'N' },
  { kind: 'transaksi', label: 'Catat transaksi', detail: 'Nomor bukti wajib', icon: 'Rp' },
  { kind: 'penerimaan', label: 'Terima barang', detail: 'Batch, kedaluwarsa, foto', icon: 'P' },
  { kind: 'stok', label: 'Ambil stok FEFO', detail: 'Batch terdekat lebih dulu', icon: 'F' },
  { kind: 'suhu', label: 'Catat suhu HACCP', detail: 'Penyimpanan, masak, saji', icon: '°' },
  { kind: 'ompreng', label: 'Ompreng & distribusi', detail: 'Kirim, kembali, hilang, rusak', icon: 'O' },
  { kind: 'sisa-pangan', label: 'Timbang sisa pangan', detail: 'Per kelompok pangan', icon: 'Kg' },
  { kind: 'pengguna', label: 'Pengguna & perangkat', detail: 'Kelola akses dapur', icon: 'U' },
];
const taskPermissions: Record<string, { module: Parameters<typeof can>[0]; action: Parameters<typeof can>[1] }> = {
  penerimaan: { module: 'receipt', action: 'input' }, langsung: { module: 'directPurchase', action: 'input' }, suhu: { module: 'production', action: 'input' },
  sampel: { module: 'sample', action: 'input' }, ompreng: { module: 'distribution', action: 'input' }, 'sisa-pangan': { module: 'waste', action: 'input' },
  persetujuan: { module: 'po', action: 'approve' }, temuan: { module: 'findings', action: 'view' }, resep: { module: 'recipe', action: 'input' },
  transaksi: { module: 'finance', action: 'input' }, stok: { module: 'warehouse', action: 'input' }, pengguna: { module: 'users', action: 'view' },
  qc: { module: 'preparationQc', action: 'input' },
};
const implementedTasks = new Set(['penerimaan', 'langsung', 'suhu', 'sampel', 'ompreng', 'sisa-pangan']);

export function FieldHomePage() {
  const user = useSession((state) => state.user)!;
  const tasks = allTasks.filter((task) => { const requirement = taskPermissions[task.kind]; return implementedTasks.has(task.kind) && requirement ? can(requirement.module, requirement.action, user.permissions) : false; });
  return <div className="field-page"><section className="field-greeting"><span>{new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Jakarta' }).format(new Date())}</span><h1>Halo, {user.name.split(' ')[0]}</h1><p>Selesaikan satu tugas pada satu waktu. Data tetap aman saat sinyal terputus.</p></section>
    <div className="field-summary"><div><strong>{tasks.length}</strong><span>Tugas tersedia</span></div><div><strong>Lokal</strong><span>Simpan dahulu</span></div><div><strong>Otomatis</strong><span>Kirim saat daring</span></div></div>
    <section><div className="field-section-title"><div><span className="eyebrow">Shift aktif</span><h2>Tugas Anda</h2></div></div><div className="field-task-list">{tasks.length ? tasks.map((task, index) => <Link key={task.kind} to={`/field/tugas/${task.kind}`} className="field-task"><span className={index === 0 ? 'task-icon primary' : 'task-icon'}>{task.icon}</span><div><strong>{task.label}</strong><small>{task.detail}</small></div><span className="task-arrow">›</span></Link>) : <p className="context-note">Tidak ada tugas lapangan sesuai hak akses aktif.</p>}</div></section>
    <aside className="field-tip"><span>i</span><div><strong>Mode lapangan aktif</strong><p>Entri disimpan ke perangkat terlebih dahulu dan dikirim dengan kunci idempotensi yang sama.</p></div></aside>
  </div>;
}
