import { humanize } from './format';

export type StatusTone = 'neutral' | 'info' | 'ok' | 'warn' | 'bad' | 'success' | 'warning' | 'danger' | 'blocked';
type ChipTone = 'neutral' | 'info' | 'ok' | 'warn' | 'bad';

const exactStatusTones: Record<string, ChipTone> = {
  NONAKTIF: 'neutral', DIBATALKAN: 'neutral', DIMUSNAHKAN: 'neutral', DIREVERSAL: 'neutral', DITUTUP: 'neutral',
  KONFLIK: 'bad', DITOLAK: 'bad', GAGAL: 'bad', TERBLOKIR: 'bad',
  TERTUNDA: 'warn', MENUNGGU: 'warn', MENUNGGU_PENGGANTIAN: 'warn', BELUM_LENGKAP: 'warn',
  DIKIRIM: 'info', DIAJUKAN: 'info', DRAFT: 'info', DRAF: 'info', USULAN: 'info',
  DITERIMA: 'ok', DISETUJUI: 'ok', DISETUJUI_FINANCE: 'ok', AKTIF: 'ok', SELESAI: 'ok', SESUAI: 'ok', LUNAS: 'ok', TERVERIFIKASI: 'ok', DIVERIFIKASI: 'ok', FINAL: 'ok',
};

export function statusTone(value: string): ChipTone {
  const normalized = value.toUpperCase();
  if (exactStatusTones[normalized]) return exactStatusTones[normalized];
  if (/DITOLAK|GAGAL|KEDALUWARSA|DI LUAR|BLOKIR|KONFLIK/.test(normalized)) return 'bad';
  if (/MENUNGGU|TERTUNDA|BELUM|SEBAGIAN|PERLU|SELISIH/.test(normalized)) return 'warn';
  if (/DIKIRIM|DIAJUKAN|DRAFT|DRAF|USULAN/.test(normalized)) return 'info';
  if (/DITERIMA|DISETUJUI|AKTIF|SELESAI|NORMAL|SESUAI|LUNAS|TERVERIFIKASI|DIVERIFIKASI/.test(normalized)) return 'ok';
  return 'neutral';
}

function normalizeTone(tone?: StatusTone): ChipTone | undefined {
  if (tone === 'success') return 'ok';
  if (tone === 'warning') return 'warn';
  if (tone === 'danger' || tone === 'blocked') return 'bad';
  return tone;
}

export function StatusChip({ value, tone: explicitTone }: { value: unknown; tone?: StatusTone }) {
  const label = humanize(value);
  return <span className={`chip ${normalizeTone(explicitTone) ?? statusTone(label)}`}><span className="chip-dot" aria-hidden="true" />{label}</span>;
}
