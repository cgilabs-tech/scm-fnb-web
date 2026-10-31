import { humanize } from './format';

function tone(value: string) {
  const normalized = value.toUpperCase();
  if (/DITERIMA|DISETUJUI|AKTIF|SELESAI|NORMAL|SESUAI|LUNAS|TERVERIFIKASI|DIVERIFIKASI/.test(normalized)) return 'ok';
  if (/DITOLAK|GAGAL|KEDALUWARSA|DI LUAR|NONAKTIF|BLOKIR/.test(normalized)) return 'bad';
  if (/MENUNGGU|TERTUNDA|BELUM|SEBAGIAN|PERLU|SELISIH/.test(normalized)) return 'warn';
  if (/DIKIRIM|DIAJUKAN|DRAFT|DRAF|KONFLIK|USULAN/.test(normalized)) return 'info';
  return 'neutral';
}

export function StatusChip({ value, tone: explicitTone }: { value: unknown; tone?: string }) {
  const label = humanize(value);
  return <span className={`chip ${explicitTone ?? tone(label)}`}><span className="chip-dot" aria-hidden="true" />{label}</span>;
}
