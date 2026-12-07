import { StatusChip } from '../../shared/StatusChip';
import { formatDate, formatMoney, formatTimestamp, humanize } from '../../shared/format';
import type { ColumnSpec } from './registry';
import { settingLabel, settingValueLabel } from '../fondasi/setting-catalog';

export function formatCell(value: unknown, format?: ColumnSpec['format'], field?: string) {
  if (format === 'money') return formatMoney(value);
  if (format === 'date') return formatDate(value);
  if (format === 'timestamp') return formatTimestamp(value);
  if (format === 'status') return <StatusChip value={value} />;
  if (format === 'decimal') return value === null || value === undefined || value === '' ? 'Belum ada data' : String(value);
  if (format === 'ingredientCategory') return value === 'MENTAH' ? 'Bahan Mentah' : value === 'SIAP_SAJI' ? 'Siap Saji' : humanize(value);
  if (format === 'ingredientGroup') return value === 'BAHAN' ? 'Bahan Pokok' : value === 'BUMBU' ? 'Bumbu' : humanize(value);
  if (format === 'settingName') return settingLabel(value);
  if (format === 'settingValue') return settingValueLabel(value);
  if (format === 'portionAllocations') {
    if (!Array.isArray(value) || value.length === 0) return 'Belum ada data';
    return value.map((item) => {
      if (!item || typeof item !== 'object') return String(item);
      const allocation = item as Record<string, unknown>;
      const recipientProfile = allocation.profilPenerimaNama ?? allocation.profilPenerimaKode;
      const portionProfile = allocation.profilPorsiNama ?? allocation.ukuranPorsi;
      return `${recipientProfile ? `${String(recipientProfile)} · ` : ''}${humanize(portionProfile)}: ${String(allocation.jumlahTerdaftar ?? 0)}`;
    }).join(' · ');
  }
  if (field === 'alamatPengiriman') return value === null || value === undefined || value === '' ? 'Belum dilengkapi' : String(value);
  if (field && /(?:Nama|nama|_name)$/.test(field)) return value === null || value === undefined || value === '' ? 'Belum ada data' : String(value);
  return humanize(value);
}

// Keeps page structure stable when a background request toggles rapidly.
export function AsyncStatePlaceholder() { return <span className="sr-only" aria-live="polite" />; }
