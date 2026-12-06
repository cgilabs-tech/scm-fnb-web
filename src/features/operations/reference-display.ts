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
  profilPorsiId: ['namaProfilPorsi', 'profilPorsiNama'],
  itemId: ['bahanNama', 'namaItem', 'itemNama'],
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
  'createdBy', 'updatedBy', 'deletedBy', 'actorId', 'penggunaId', 'sesiId', 'requestId', 'entitasId',
]);

const opaqueReferenceFields = new Set(['referensi', 'reference', 'referensiId']);
const missingReferenceLabel = 'Referensi belum tersedia';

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

export function isTechnicalIdField(field: string): boolean {
  return field === 'id' || field === 'ids' || /(?:Id|Ids|ID|IDs|_id|_ids)$/.test(field);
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
  if (field in displayKeys) return available(record[field]) ? missingReferenceLabel : undefined;
  if (systemFields.has(field) || opaqueReferenceFields.has(field)) return undefined;
  if (isTechnicalIdField(field)) return available(record[field]) ? missingReferenceLabel : undefined;
  if (available(record[field])) return record[field];
  const source = sourceKey(field);
  return source && available(record[source]) ? missingReferenceLabel : record[field];
}

export function visibleEntries(record: Record<string, unknown>): Array<[string, unknown]> {
  return Object.entries(record).flatMap(([field, value]): Array<[string, unknown]> => {
    if (systemFields.has(field) && !(field in displayKeys)) return [];
    if (field in displayKeys) {
      const replacement = displayKeys[field];
      if (available(record[replacement])) return [];
      return available(value) ? [[replacement, missingReferenceLabel]] : [];
    }
    if (opaqueReferenceFields.has(field)) return [];
    if (isTechnicalIdField(field)) {
      if (!available(value) || displayCandidates(field).some((candidate) => available(record[candidate]))) return [];
      const replacement = displayKey(field);
      return replacement ? [[replacement, missingReferenceLabel]] : [];
    }
    const source = sourceKey(field);
    if (source && !available(value) && available(record[source])) return [];
    if (field === 'resepIds' && Array.isArray(record.hidangan)) return [];
    if (field === 'bahan' && Array.isArray(record.ingredients)) return [];
    return [[field, value]];
  });
}

export function actorNameField(field: string): boolean {
  return Object.values(displayKeys).includes(field);
}

export function isDomainRecord(value: unknown): value is DomainRecord {
  return Boolean(value && typeof value === 'object' && 'id' in value);
}
