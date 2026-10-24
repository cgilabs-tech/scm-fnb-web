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

export function humanize(value: unknown) {
  if (value === null || value === undefined || value === '') return 'Belum ada data';
  if (typeof value === 'boolean') return value ? 'Ya' : 'Tidak';
  if (typeof value === 'object') return 'Lihat detail';
  return String(value).replaceAll('_', ' ').toLowerCase().replace(/^./, (letter) => letter.toUpperCase());
}
