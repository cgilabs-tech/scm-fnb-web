import { humanize } from './format';

export function statusTone(value: string) {
  const normalized = value.toUpperCase();
  if (/DITOLAK|GAGAL|KEDALUWARSA|DI LUAR|NONAKTIF|BLOKIR|KONFLIK/.test(normalized)) return 'bad';
  if (/MENUNGGU|TERTUNDA|BELUM|SEBAGIAN|PERLU|SELISIH/.test(normalized)) return 'warn';
  if (/DIKIRIM|DIAJUKAN|DRAFT|DRAF|USULAN/.test(normalized)) return 'info';
  if (/DITERIMA|DISETUJUI|AKTIF|SELESAI|NORMAL|SESUAI|LUNAS|TERVERIFIKASI|DIVERIFIKASI/.test(normalized)) return 'ok';
  return 'neutral';
}

export function StatusChip({ value, tone: explicitTone }: { value: unknown; tone?: string }) {
  const label = humanize(value);
  return <span className={`chip ${explicitTone ?? statusTone(label)}`}><span className="chip-dot" aria-hidden="true" />{label}</span>;
}
