export const serviceDayOptions = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'] as const;

export interface SettingCatalogItem { key: string; label: string; description: string; unit?: string }

export const settingCatalog = [
  { key: 'defaultBufferPercent', label: 'Buffer kebutuhan default', description: 'Menentukan persentase tambahan kebutuhan bahan saat pengadaan agar tersedia cadangan operasional.', unit: '%' },
  { key: 'seasoningPercent', label: 'Estimasi biaya bumbu', description: 'Menentukan persentase estimasi biaya bumbu yang digunakan dalam perhitungan biaya makanan.', unit: '%' },
  { key: 'serviceDays', label: 'Hari layanan', description: 'Menentukan hari yang dihitung sebagai hari layanan dapur dalam anggaran dan kegiatan operasional.' },
  { key: 'crossSubsidyLimitRupiah', label: 'Batas cross-subsidi', description: 'Menentukan batas nominal perpindahan sisa anggaran antarhari layanan.' },
  { key: 'sampleStorageMaxCelsius', label: 'Batas suhu penyimpanan sampel', description: 'Menentukan suhu maksimum penyimpanan sampel makanan sesuai SOP dapur.', unit: '°C' },
  { key: 'sampleRetentionHours', label: 'Masa simpan sampel', description: 'Menentukan berapa lama sampel makanan wajib disimpan sebelum boleh dimusnahkan.', unit: 'jam' },
  { key: 'expiryAlertDays', label: 'Peringatan kedaluwarsa', description: 'Menentukan berapa hari sebelum kedaluwarsa sistem mulai menampilkan peringatan stok.', unit: 'hari' },
  { key: 'financeEvidenceRetention', label: 'Retensi bukti Finance', description: 'Menentukan masa penyimpanan bukti Finance setelah akhir tahun kalender dokumen induk.', unit: 'tahun' },
  { key: 'stockMinimum', label: 'Stok minimum per bahan', description: 'Menentukan ambang stok minimum untuk bahan terkait agar kekurangan stok dapat diperingatkan.' },
] as const satisfies readonly SettingCatalogItem[];

export type SettingKind = typeof settingCatalog[number]['key'];

const labels = Object.fromEntries(settingCatalog.map((setting) => [setting.key, setting.label]));

export function settingLabel(key: unknown): string {
  if (typeof key !== 'string') return 'Pengaturan tidak dikenal';
  const normalized = key.startsWith('stockMinimum:') ? 'stockMinimum' : key;
  return labels[normalized] ?? 'Pengaturan tidak dikenal';
}

export function settingValueLabel(value: unknown, key?: unknown): string {
  const normalized = typeof key === 'string' && key.startsWith('stockMinimum:') ? 'stockMinimum' : key;
  if (normalized === 'serviceDays') return Array.isArray(value) ? value.join(', ') : 'Belum ditetapkan';
  if (normalized === 'crossSubsidyLimitRupiah') {
    if (value === null || value === undefined || value === '') return 'Belum ditetapkan';
    return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(Number(value));
  }
  if (normalized === 'financeEvidenceRetention' && value && typeof value === 'object' && 'minimumYearsAfterCalendarYear' in value) {
    return `${String((value as Record<string, unknown>).minimumYearsAfterCalendarYear)} tahun setelah akhir tahun kalender`;
  }
  const catalog: SettingCatalogItem | undefined = settingCatalog.find((item) => item.key === normalized);
  if (value === null || value === undefined || value === '') return 'Belum ditetapkan';
  return `${String(value)}${catalog?.unit ? ` ${catalog.unit}` : ''}`;
}
