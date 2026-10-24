import type { DomainRecord } from '../../lib/contract';

const displayKeys: Record<string, string> = {
  dibuatOleh: 'dibuatOlehNama',
  disetujuiOleh: 'disetujuiOlehNama',
  diajukanOleh: 'diajukanOlehNama',
  approvedBy: 'approvedByNama',
  rejectedBy: 'rejectedByNama',
  closedBy: 'closedByNama',
  verifiedBy: 'verifiedByNama',
  diubahOleh: 'diubahOlehNama',
};

const relationDisplayKeys: Record<string, string[]> = {
  poId: ['nomorPo', 'poNomor', 'poReferensi'],
  sumberId: ['sumber', 'nomorPo', 'sumberReferensi'],
  batchId: ['batchCode', 'kodeBatch', 'batch', 'batchReferensi'],
  logSuhuId: ['logSuhuReferensi', 'titik'],
  receiptId: ['nomorPenerimaan', 'receiptReferensi'],
  penerimaanId: ['nomorPenerimaan', 'receiptReferensi'],
  invoiceId: ['nomorInvoice', 'invoiceNomor', 'invoiceReferensi'],
  claimId: ['nomorKlaim', 'claimReferensi'],
  qcId: ['qcReferensi'],
  kebutuhanId: ['kebutuhanReferensi'],
  batchProduksiId: ['batch', 'cookingBatch'],
};

const systemFields = new Set([
  'id', 'recordStatus', 'aktif', 'operationalDate', 'parentId', 'dibuatPada', 'diperbaruiPada',
]);

const sourceKeys = new Map(Object.entries(displayKeys).map(([source, replacement]) => [replacement, source]));

function available(value: unknown): boolean {
  return value !== null && value !== undefined && value !== '';
}

export function displayKey(field: string): string | undefined {
  return relationDisplayKeys[field]?.[0]
    ?? displayKeys[field]
    ?? (field.endsWith('Id') ? `${field.slice(0, -2)}Nama` : undefined)
    ?? (field.endsWith('_id') ? `${field.slice(0, -3)}_name` : undefined);
}

function displayCandidates(field: string): string[] {
  const generic = displayKey(field);
  return [...(relationDisplayKeys[field] ?? []), ...(generic ? [generic] : [])];
}

function sourceKey(field: string): string | undefined {
  return sourceKeys.get(field)
    ?? (field.endsWith('Nama') ? `${field.slice(0, -4)}Id` : undefined)
    ?? (field.endsWith('_name') ? `${field.slice(0, -5)}_id` : undefined);
}

export function displayValue(record: Record<string, unknown>, field: string): unknown {
  for (const replacement of displayCandidates(field)) {
    if (available(record[replacement])) return record[replacement];
  }
  if (available(record[field])) return record[field];
  const source = sourceKey(field);
  return source ? record[source] : record[field];
}

export function visibleEntries(record: Record<string, unknown>): Array<[string, unknown]> {
  const entries = Object.entries(record).filter(([field, value]) => {
    if (systemFields.has(field)) return false;
    if (field in displayKeys) return !available(record[displayKeys[field]]);
    if (/(?:Id|Ids|_id|_ids)$/i.test(field)) {
      return !displayCandidates(field).some((replacement) => available(record[replacement]));
    }
    const source = sourceKey(field);
    if (source && !available(value) && available(record[source])) return false;
    if (field === 'resepIds' && Array.isArray(record.hidangan)) return false;
    if (field === 'bahan' && Array.isArray(record.ingredients)) return false;
    return true;
  });
  const hasReadableIdentifier = entries.some(([field, value]) => available(value)
    && /(?:nama|nomor|kode|batch|judul|kelompok|titik|tanggal|referensi)$/i.test(field));
  if (available(record.id) && !hasReadableIdentifier) return [['id', record.id], ...entries];
  return entries;
}

export function actorNameField(field: string): boolean {
  return Object.values(displayKeys).includes(field);
}

export function isDomainRecord(value: unknown): value is DomainRecord {
  return Boolean(value && typeof value === 'object' && 'id' in value);
}
