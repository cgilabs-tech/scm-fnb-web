import { UI_TERMS } from './terms';

export function formatMoney(value: unknown) {
  if (value === null || value === undefined || value === '') return 'Belum ada data';
  const amount = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(amount) ? new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(amount) : String(value);
}

export function formatDate(value: unknown) {
  if (typeof value !== 'string' || !value) return 'Belum ada data';
  const parts = value.split('-');
  if (parts.length !== 3) return value;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function formatTimestamp(value: unknown) {
  if (typeof value !== 'string' || !value) return 'Belum ada data';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Jakarta',
  }).format(date);
}

const presentationLabels: Record<string, string> = {
  // Status dan tahapan alur.
  SEMUA: 'Semua', DRAFT: 'Draf', DRAF: 'Draf', DRAFT_AG: 'Draf Ahli Gizi',
  DIAJUKAN: 'Diajukan', DIAJUKAN_KE_FINANCE: 'Diajukan ke Keuangan', MENUNGGU: 'Menunggu', MENUNGGU_REVIEW: 'Menunggu pemeriksaan',
  MENUNGGU_PERSETUJUAN: 'Menunggu persetujuan', MENUNGGU_PENGGANTIAN: 'Menunggu barang pengganti',
  DISETUJUI: 'Disetujui', DISETUJUI_FINANCE: 'Disetujui Pengawas Keuangan',
  DIVERIFIKASI: 'Diverifikasi', TERVERIFIKASI: 'Terverifikasi', DITOLAK: 'Ditolak',
  DIBATALKAN: 'Dibatalkan', DIREVERSAL: 'Telah dibalik', DITUTUP: 'Ditutup',
  DIBUKA_KEMBALI: 'Dibuka kembali', AKTIF: 'Aktif', NONAKTIF: 'Nonaktif',
  SELESAI: 'Selesai', SELESAI_DIPERIKSA: 'Selesai diperiksa', FINAL: 'Final', DIPUBLIKASIKAN: 'Diterbitkan',
  TERSIMPAN: 'Tersimpan', TERCATAT: 'Tercatat', DIGANTIKAN: 'Digantikan',
  DIMUSNAHKAN: 'Dimusnahkan', TERBUKA: 'Terbuka', RIWAYAT: 'Riwayat',

  // Kelengkapan, risiko, dan hasil pemeriksaan.
  BELUM_ADA: 'Belum ada', BELUM_DIBUAT: 'Belum dibuat', BELUM_LENGKAP: 'Belum lengkap', BELUM_DITETAPKAN: 'Belum ditetapkan',
  BELUM_DIATUR: 'Belum diatur', BELUM_DIBACA: 'Belum dibaca', BELUM_DINILAI: 'Belum dinilai',
  LENGKAP: 'Lengkap', SEBAGIAN: 'Sebagian', SESUAI: 'Sesuai', TIDAK_SESUAI: 'Tidak sesuai',
  VALID: 'Valid', TIDAK_VALID: 'Tidak valid', AMAN: 'Aman', SIAP: 'Siap', NORMAL: 'Normal',
  GAGAL: 'Gagal', TERBLOKIR: 'Terblokir', KONFLIK: 'Perlu disesuaikan',
  SELISIH: 'Ada selisih', MELEBIHI: 'Melebihi jumlah', MELEBIHI_PAGU: `Melebihi ${UI_TERMS.budgetLimit.toLowerCase()}`,
  DALAM_PAGU: `Dalam ${UI_TERMS.budgetLimit.toLowerCase()}`, DI_BAWAH_MINIMUM: 'Di bawah batas minimum',
  SEGERA_KEDALUWARSA: 'Segera kedaluwarsa', KEDALUWARSA: 'Kedaluwarsa',
  PERLU_DITINJAU: 'Perlu diperiksa', PERLU_REVISI: 'Perlu revisi', PERLU_REVISI_AG: 'Perlu revisi Ahli Gizi',
  SIAP_DIAJUKAN: 'Siap diajukan', SIAP_DISETUJUI: 'Siap disetujui', DRAFT_SIAP: 'Draf siap',
  WAJIB_REVIEW: 'Wajib diperiksa', DIBLOKIR_PEMBULATAN: 'Terblokir karena aturan pembulatan',

  // Sinkronisasi perangkat.
  TERTUNDA: 'Menunggu dikirim', DIKIRIM: 'Sedang dikirim', DITERIMA: 'Diterima sistem',

  // Keputusan harga dan biaya.
  DISETUJUI_SESUAI_USULAN: 'Disetujui sesuai usulan',
  DISETUJUI_BERDASARKAN_HET: 'Disetujui berdasarkan HET',
  DISETUJUI_DENGAN_KOREKSI: 'Disetujui dengan koreksi',
  DISETUJUI_NON_HET: 'Disetujui tanpa acuan HET',
  DITOLAK_PERLU_REVISI: 'Ditolak, perlu revisi',
  PERLU_MAPPING_HET: 'Perlu dipetakan ke HET', PERLU_KONVERSI: 'Perlu konversi satuan',

  // Nilai pilihan yang sering terlihat.
  MENTAH: 'Mentah / perlu diolah', SIAP_SAJI: 'Siap saji', BAHAN: 'Bahan pokok', BUMBU: 'Bumbu',
  KECIL: 'Kecil', BESAR: 'Besar', PAGI: 'Pagi', SIANG: 'Siang',
  BAIK: 'Baik', RUSAK: 'Rusak', RETUR: 'Dikembalikan', BUANG: 'Dibuang',
  HADIR: 'Hadir', IZIN: 'Izin', SAKIT: 'Sakit', ALPA: 'Tanpa keterangan',
  TRANSFER_BANK: 'Transfer bank', TUNAI: 'Tunai', KAS_KECIL: 'Kas kecil',
  SUPPLIER: 'Pemasok', SUPPLIER_INVOICE: 'Tagihan pemasok', DIRECT_PURCHASE: 'Pengadaan langsung',
  PURCHASE_ORDER: 'Pesanan pembelian', PENGADAAN_LANGSUNG: 'Pengadaan langsung',
  SETELAH_VERIFIKASI: 'Setelah verifikasi', SETELAH_PAYMENT_FINAL: 'Setelah pembayaran final',
  ABSENSI_HARIAN: 'Absensi harian terverifikasi', MANUAL: 'Diisi manual',
  PEMANASAN_ULANG: 'Pemanasan ulang', PENDINGINAN_2_JAM: 'Pendinginan dua jam',
  PANAS: 'Panas', DINGIN: 'Dingin', MASUKKAN: 'Masukkan', KELUARKAN: 'Keluarkan',

  // Aksi dan modul audit.
  CREATE: 'Membuat', UPDATE: 'Memperbarui', DELETE: 'Menghapus', APPROVE: 'Menyetujui',
  VERIFY: 'Memverifikasi', REJECT: 'Menolak', SUBMIT: 'Mengajukan', LOGIN: 'Masuk', LOGOUT: 'Keluar',
  FINANCE: 'Keuangan', PROCUREMENT: 'Pengadaan', PLANNING: 'Perencanaan', WAREHOUSE: 'Gudang',
  PRODUCTION: 'Produksi', DISTRIBUTION: 'Distribusi', MONITORING: 'Pemantauan',
};

/** Label presentasi untuk enum/kode sistem. Nilai data bebas sebaiknya tidak melewati fungsi ini. */
export function enumLabel(value: unknown) {
  if (value === null || value === undefined || value === '') return 'Belum ada data';
  if (typeof value === 'boolean') return value ? 'Ya' : 'Tidak';
  const text = String(value);
  const normalized = text.trim().toUpperCase().replace(/[\s-]+/g, '_');
  if (presentationLabels[normalized]) return presentationLabels[normalized];
  return text.replaceAll('_', ' ').replaceAll('-', ' ').toLowerCase().replace(/^./, (letter) => letter.toUpperCase());
}

export function humanize(value: unknown) {
  if (value === null || value === undefined || value === '') return 'Belum ada data';
  if (typeof value === 'boolean') return value ? 'Ya' : 'Tidak';
  if (typeof value === 'object') return 'Lihat detail';
  return enumLabel(value);
}
