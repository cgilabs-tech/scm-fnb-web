import { humanize } from './format';

export type StatusTone = 'neutral' | 'info' | 'ok' | 'warn' | 'bad' | 'success' | 'warning' | 'danger' | 'blocked';
type ChipTone = 'neutral' | 'info' | 'ok' | 'warn' | 'bad';

const exactStatusTones: Record<string, ChipTone> = {
  NONAKTIF: 'neutral', DIBATALKAN: 'neutral', DIMUSNAHKAN: 'neutral', DIREVERSAL: 'neutral', DITUTUP: 'neutral', DIGANTIKAN: 'neutral', BELUM_ADA: 'neutral',
  KONFLIK: 'bad', DITOLAK: 'bad', GAGAL: 'bad', TERBLOKIR: 'bad', KEDALUWARSA: 'bad', MELEBIHI: 'bad', MELEBIHI_PAGU: 'bad', TIDAK_VALID: 'bad', TIDAK_SESUAI: 'bad', DIBLOKIR_PEMBULATAN: 'bad',
  TERTUNDA: 'warn', MENUNGGU: 'warn', MENUNGGU_PENGGANTIAN: 'warn', BELUM_LENGKAP: 'warn', BELUM_DITETAPKAN: 'warn', BELUM_DIATUR: 'warn', PERLU_DITINJAU: 'warn', PERLU_REVISI_AG: 'warn', SEBAGIAN: 'warn', SELISIH: 'warn', DI_BAWAH_MINIMUM: 'warn', SEGERA_KEDALUWARSA: 'warn', WAJIB_REVIEW: 'warn',
  DIKIRIM: 'info', DIAJUKAN: 'info', DIAJUKAN_KE_FINANCE: 'info', DRAFT: 'info', DRAF: 'info', USULAN: 'info', TERBUKA: 'info',
  DITERIMA: 'ok', DISETUJUI: 'ok', DISETUJUI_FINANCE: 'ok', AKTIF: 'ok', SELESAI: 'ok', SESUAI: 'ok', LUNAS: 'ok', TERVERIFIKASI: 'ok', DIVERIFIKASI: 'ok', FINAL: 'ok', AMAN: 'ok', SIAP: 'ok', LENGKAP: 'ok', VALID: 'ok', DALAM_PAGU: 'ok', TERSIMPAN: 'ok', NORMAL: 'ok', BERHASIL: 'ok', DIPUBLIKASIKAN: 'ok', TERCATAT: 'ok',
};

export function statusTone(value: string): ChipTone {
  const normalized = value.trim().toUpperCase().replace(/[\s-]+/g, '_');
  if (exactStatusTones[normalized]) return exactStatusTones[normalized];
  if (/TIDAK_|DITOLAK|GAGAL|KEDALUWARSA|MELEBIHI|DI_LUAR|BLOKIR|KONFLIK/.test(normalized)) return 'bad';
  if (/MENUNGGU|TERTUNDA|BELUM|SEBAGIAN|PERLU|SELISIH|DI_BAWAH/.test(normalized)) return 'warn';
  if (/DIKIRIM|DIAJUKAN|DRAFT|DRAF|USULAN/.test(normalized)) return 'info';
  if (/DITERIMA|DISETUJUI|AKTIF|SELESAI|NORMAL|SESUAI|LUNAS|TERVERIFIKASI|DIVERIFIKASI|AMAN|SIAP|LENGKAP|VALID|BERHASIL/.test(normalized)) return 'ok';
  return 'neutral';
}

function normalizeTone(tone?: StatusTone): ChipTone | undefined {
  if (tone === 'success') return 'ok';
  if (tone === 'warning') return 'warn';
  if (tone === 'danger' || tone === 'blocked') return 'bad';
  return tone;
}

export function StatusChip({ value, tone: explicitTone, displayLabel }: { value: unknown; tone?: StatusTone; displayLabel?: string }) {
  const label = displayLabel ?? humanize(value);
  const rawValue = typeof value === 'string' || typeof value === 'number' ? String(value) : label;
  return <span className={`chip ${normalizeTone(explicitTone) ?? statusTone(rawValue)}`}><span className="chip-dot" aria-hidden="true" />{label}</span>;
}
