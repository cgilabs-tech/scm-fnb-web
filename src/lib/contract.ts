import type { components as GeneratedComponents, paths as GeneratedPaths } from './generated/api';

export type ApiPaths = GeneratedPaths;

// Temporary contract boundary. Replace this module with generated OpenAPI types when available.
export type Role = string;
export type PermissionCode = 'V' | 'I' | 'K' | 'A' | 'U';
export type PermissionSet = PermissionCode[];
export type Action = 'view' | 'input' | 'verify' | 'approve' | 'configure';
export type RbacResource = 'master' | 'resep' | 'menu' | 'pembelian' | 'langsung' | 'penerimaan' | 'gudang' | 'stokOpname' | 'produksi' | 'persiapanQc' | 'sampel' | 'distribusi' | 'sisaPangan' | 'keuangan' | 'rab' | 'dashboard' | 'pembinaan' | 'setting' | 'pengguna' | 'audit' | 'pegawai' | 'kategoriPengeluaran' | 'kategoriPengeluaranKeputusan' | 'aturanPembulatan' | 'aturanPembulatanKeputusan' | 'aturanKalkulasiFinance' | 'identitasTerlindungi' | 'identitasReveal' | 'dokumenIdentitas' | 'identitasRetensi' | 'identitasKunci' | 'periodeFinance' | 'komponenDanaFinance' | 'sumberKasFinance' | 'saldoAwalFinance' | 'transaksiFinance' | 'paymentFinance' | 'topUpFinance' | 'transferFinance' | 'jenisBuktiFinance' | 'lampiranFinance' | 'rekonsiliasiFinance' | 'hariOperasional' | 'administrasiWorkflowFinance' | 'payroll' | 'profilKeuanganPayroll' | 'profilKeuanganReveal' | 'profilKeuanganRetensi' | 'profilKeuanganKunci';
export type RolePermissions = Partial<Record<RbacResource, PermissionSet>>;
export type RbacMatrix = Record<RbacResource, Record<Role, PermissionSet>>;

export interface RoleDefinition {
  code: Role;
  nama: string;
  aktif: boolean;
}

export interface ManagedUser {
  id: string;
  username: string;
  nama: string;
  name: string;
  role: Role;
  peran: Role;
  status: 'AKTIF' | 'NONAKTIF';
  aktif: boolean;
  wajibGantiPin: boolean;
  dibuatPada: string;
}

export interface SessionUser {
  id: string;
  name: string;
  username: string;
  role: Role;
  permissions?: RolePermissions;
  deviceSession?: boolean;
}

export interface AuthResponse {
  accessToken: string;
  user: SessionUser;
}

export interface UserProfile extends SessionUser {
  aktif: boolean;
  status: 'AKTIF' | 'NONAKTIF';
  dibuatPada: string;
}

export interface Page<T> {
  items: T[];
  total: number;
  limit: number;
  offset: number;
}

export interface StockOpnameItem {
  id: string; batchId: string; bahanId: string; bahanNama?: string; kodeBatch: string; uomId: string;
  jumlahSistem: string; jumlahFisik?: string; selisih?: string; alasan?: string; versiBatch: number;
  dihitungOleh?: string; dihitungOlehNama?: string; dihitungPada?: string; mutasiId?: string;
}

export interface StockOpname {
  id: string; mingguMulai: string; tanggal: string; status: 'DRAFT' | 'DIAJUKAN' | 'DIVERIFIKASI' | 'DITOLAK' | 'SELESAI';
  recordStatus: string; version: number; adaSelisih: boolean; jumlahBatch: number; batchDihitung: number; batchBerselisih: number;
  alasan?: string; dibuatOleh: string; dibuatOlehNama?: string; diajukanOleh?: string; diajukanOlehNama?: string;
  diverifikasiOleh?: string; diverifikasiOlehNama?: string; diputusOleh?: string; diputusOlehNama?: string;
  alasanKeputusan?: string; dibuatPada: string; diperbaruiPada: string; items?: StockOpnameItem[];
}

export interface ExpenditureCategory {
  id: string;
  categoryId: string;
  code: string;
  name: string;
  description?: string;
  parentCategoryId?: string;
  parentCode?: string;
  parentName?: string;
  fundingProgram: 'BANPER' | 'YAYASAN' | 'LAINNYA';
  fundComponentVersionId?: string;
  reportSection: string;
  needsItem: boolean;
  needsQuantity: boolean;
  needsUom: boolean;
  needsUnitPrice: boolean;
  needsCounterparty: boolean;
  needsTax: boolean;
  needsServicePeriod: boolean;
  needsSourceReference: boolean;
  needsEvidence: boolean;
  effectiveFrom: string;
  effectiveUntil?: string;
  status: 'DRAFT' | 'DIAJUKAN' | 'AKTIF' | 'DITOLAK' | 'NONAKTIF';
  version: number;
  revision: number;
  createdBy: string;
  decisionReason?: string;
  evidenceId?: string;
  createdAt: string;
  updatedAt: string;
}

export type FinanceFundComponent = GeneratedComponents['schemas']['FinanceFundComponentResponseDto'];
export type FinanceCashSource = GeneratedComponents['schemas']['FinanceCashSourceResponseDto'];
export type FinanceCashSourceComponent = GeneratedComponents['schemas']['FinanceCashSourceComponentResponseDto'];
export type FinancePeriod = GeneratedComponents['schemas']['FinancePeriodResponseDto'];
export type FinancePeriodReopening = GeneratedComponents['schemas']['FinancePeriodReopeningResponseDto'];
export type FinanceOpeningBalance = GeneratedComponents['schemas']['FinanceOpeningBalanceResponseDto'];
export type FinanceTopUp = GeneratedComponents['schemas']['FinanceTopUpResponseDto'];
export type FinanceTopUpReversal = GeneratedComponents['schemas']['FinanceTopUpReversalResponseDto'];
export type CreateFinanceTopUpInput = GeneratedComponents['schemas']['CreateFinanceTopUpDto'];
export type CreateFinanceTopUpReversalInput = GeneratedComponents['schemas']['CreateFinanceTopUpReversalDto'];
export type FinancePayment = GeneratedComponents['schemas']['FinancePaymentResponseDto'];
export type FinancePaymentReversal = GeneratedComponents['schemas']['FinancePaymentReversalResponseDto'];
export type CreateFinancePaymentInput = GeneratedComponents['schemas']['CreateFinancePaymentDto'];
export type CreateFinancePaymentReversalInput = GeneratedComponents['schemas']['CreateFinancePaymentReversalDto'];
export type SupplierInvoice = GeneratedComponents['schemas']['SupplierInvoiceResponseDto'];
export type PayrollBatch = GeneratedComponents['schemas']['PayrollBatchResponseDto'];
export type PayrollItem = GeneratedComponents['schemas']['PayrollItemResponseDto'];
export type PayrollPjAssignment = GeneratedComponents['schemas']['PayrollPjAssignmentResponseDto'];
export type PayrollWorkflowEvent = GeneratedComponents['schemas']['PayrollBatchEventResponseDto'];
export type CreatePayrollBatchInput = GeneratedComponents['schemas']['CreatePayrollBatchDto'];
export type CreatePayrollPjAssignmentInput = GeneratedComponents['schemas']['CreatePayrollPjAssignmentDto'];
export type PayrollImportPreview = GeneratedComponents['schemas']['PayrollImportPreviewResponseDto'];
export type PayrollSetting = GeneratedComponents['schemas']['PayrollSettingResponseDto'];
export type CreatePayrollSettingInput = GeneratedComponents['schemas']['CreatePayrollSettingDto'];
export type PayrollCorrection = GeneratedComponents['schemas']['PayrollCorrectionResponseDto'];
export type CreatePayrollCorrectionInput = GeneratedComponents['schemas']['CreatePayrollCorrectionDto'];
export type PayrollSlipTemplate = GeneratedComponents['schemas']['PayrollSlipTemplateResponseDto'];
export type CreatePayrollSlipTemplateInput = GeneratedComponents['schemas']['CreatePayrollSlipTemplateDto'];
export type PayrollSlipReadiness = GeneratedComponents['schemas']['PayrollSlipReadinessResponseDto'];
export type PayrollSlip = GeneratedComponents['schemas']['PayrollSlipResponseDto'];
export type FinanceEvidenceType = GeneratedComponents['schemas']['FinanceEvidenceTypeResponseDto'];
export type FinanceEvidenceLink = GeneratedComponents['schemas']['FinanceEvidenceLinkResponseDto'];
export type FinanceExternalEvidence = GeneratedComponents['schemas']['FinanceExternalEvidenceResponseDto'];
export type FinanceEvidenceSourceOption = GeneratedComponents['schemas']['FinanceEvidenceSourceOptionResponseDto'];
export type CreateFinanceEvidenceTypeInput = GeneratedComponents['schemas']['CreateFinanceEvidenceTypeDto'];
export type UpdateFinanceEvidenceTypeInput = GeneratedComponents['schemas']['UpdateFinanceEvidenceTypeDto'];
export type CreateFinanceExternalEvidenceInput = GeneratedComponents['schemas']['CreateFinanceExternalEvidenceDto'];
export type FinanceEvidenceParentKind = 'OPENING_BALANCE' | 'PERIOD_REOPENING' | 'EXPENDITURE_CATEGORY_VERSION' | 'FINANCE_TRANSACTION' | 'FINANCE_RECONCILIATION_FINDING' | 'FINANCE_TOP_UP' | 'FINANCE_TOP_UP_REVERSAL' | 'FINANCE_PAYMENT' | 'FINANCE_PAYMENT_REVERSAL';
export type FinanceEvidenceSourceKind = 'SUPPLIER' | 'SUPPLIER_INVOICE' | 'CASH_SOURCE' | 'PAYMENT_COUNTERPARTY';
export type CreateFinanceFundComponentInput = GeneratedComponents['schemas']['CreateFinanceFundComponentDto'];
export type UpdateFinanceFundComponentInput = GeneratedComponents['schemas']['UpdateFinanceFundComponentDto'];
export type CreateFinanceCashSourceInput = GeneratedComponents['schemas']['CreateFinanceCashSourceDto'];
export type UpdateFinanceCashSourceInput = GeneratedComponents['schemas']['UpdateFinanceCashSourceDto'];
export type CreateFinanceCashSourceComponentInput = GeneratedComponents['schemas']['CreateFinanceCashSourceComponentDto'];
export type CreateFinanceOpeningBalanceInput = GeneratedComponents['schemas']['CreateFinanceOpeningBalanceDto'];
export type UpdateFinanceOpeningBalanceInput = GeneratedComponents['schemas']['UpdateFinanceOpeningBalanceDto'];

export interface ExpenditureCategoryDecision {
  id: string;
  categoryId: string;
  versionId: string;
  sequence: number;
  action: 'AJUKAN' | 'AKTIFKAN' | 'TOLAK' | 'NONAKTIFKAN' | 'DIGANTIKAN';
  actorId: string;
  reason: string;
  evidenceId?: string;
  occurredAt: string;
}

export type ProtectedIdentityType = 'NIK' | 'NIP';
export interface ProtectedIdentityMasked {
  id: string;
  subjectId: string;
  identityType: ProtectedIdentityType;
  masked?: string;
  hasValue: boolean;
  effectiveFrom: string;
  effectiveUntil?: string;
  status: 'DIAJUKAN' | 'AKTIF' | 'DITOLAK' | 'NONAKTIF' | 'DIMUSNAHKAN';
  createdAt: string;
}

export interface PayrollFinancialProfileMasked {
  id: string;
  employeeId: string;
  bankCode: string;
  bankName: string;
  maskedAccount?: string;
  hasValue: boolean;
  effectiveFrom: string;
  effectiveUntil?: string;
  status: 'DIAJUKAN' | 'AKTIF' | 'DITOLAK' | 'NONAKTIF' | 'DIMUSNAHKAN';
  retentionPolicyVersion?: number;
  retentionYears?: number;
  retentionUntil?: string;
  createdBy: string;
  decidedBy?: string;
  decisionReason?: string;
  createdAt: string;
}

export interface ApiErrorBody {
  statusCode: number;
  code: string;
  message: string;
  details?: Array<{ field?: string; rule?: string; message?: string }>;
  traceId?: string;
  latest?: DomainRecord;
}

export interface DomainRecord {
  id: string;
  version?: number;
  status?: string;
  [key: string]: unknown;
}

export interface DashboardIndicator {
  key: string;
  label: string;
  value: string | null;
  reference?: string;
  status: string;
  tone?: 'ok' | 'warn' | 'bad' | 'info' | 'neutral';
}

export interface DashboardResponse {
  indicators: DashboardIndicator[];
  operationalIndicators?: Array<{ key: string; label: string; value: number; route: string }>;
  actionQueue?: Array<DomainRecord & { route?: string }>;
  notificationCount?: number;
  budgetDays?: DomainRecord[];
}

export interface OperationalIssue { key: string; label: string; value: number; status: string; detail: string; route: string; }
export interface OperationalReadiness { tanggal: string; status: string; checks: OperationalIssue[]; jumlahMasalah: number; hari: { tanggal: string; status: string; sequence: number; events: DomainRecord[] }; }
export interface NotificationItem { key: string; kategori: string; judul: string; ringkas: string; route: string; dibuatPada: string; severity: string; dibaca: boolean; }
export interface NotificationPage extends Page<NotificationItem> { belumDibaca: number; }
export interface DataQualityResponse { tanggal: string; items: Array<{ key: string; severity: string; label: string; jumlah: number; route: string; terakhirDiperiksa: string }>; total: number; diperiksaPada: string; }
export interface StockControlResponse {
  tanggal: string;
  ambangKedaluwarsaHari: number | null;
  konfigurasiKedaluwarsa: string;
  ringkasan: { stokDiBawahMinimum: number; batchKedaluwarsa: number; batchSegeraKedaluwarsa: number; selisihKartuStok: number };
  stokMinimum: Array<{ bahanId: string; bahanNama: string; minimum: string; saldo: string; status: string }>;
  batchFefo: Array<{ id: string; bahanId: string; bahanNama: string; kodeBatch: string; saldo: string; kedaluwarsa: string; lokasi?: string; urutanFefo: number; status: string }>;
  rekonsiliasi: Array<{ batchId: string; bahanId: string; bahanNama: string; kodeBatch: string; jumlahAwal: string; mutasiBersih: string; saldo: string; saldoHitung: string; status: string }>;
}
export interface DailyReportResponse { tanggal: string; kesiapan: OperationalReadiness; pengadaan: { total?: number; nilaiRupiah?: number }; penerimaan: { total?: number; jumlahItem?: number }; suhu: { total?: number; normal?: number }; distribusi: { total?: number; jumlahPorsi?: number }; sisaPangan: { total?: number; beratKg?: string }; keuangan: { total?: number; nilaiRupiah?: number }; }
export interface WeeklyReportResponse { dari: string; sampai: string; harian: Array<{ tanggal: string; jumlahPengiriman: number; jumlahPorsi: number }>; anggaran: Array<{ awalMinggu: string; anggaranRupiah: number; realisasiRupiah: number; sisaRupiah: number }>; stok: { terpakai?: string; diterima?: string }; klaim: { total?: number; selesai?: number; lewatTenggat?: number }; }
export interface SupplierScorecardResponse { dari: string; sampai: string; items: Array<{ pemasokId?: string; pemasokNama: string; jumlahPo: number; nilaiPoRupiah: number; jumlahKlaim: number; klaimSelesai: number; klaimLewatSla: number; nilaiKlaimRupiah: number; rataRataPenyelesaianHari: number | null }>; }
export interface AuditVerification { status: 'VALID' | 'TIDAK_VALID'; checkedRows: number; firstInvalidId: string | null; checkedAt: string; lastHash?: string | null; }

export interface AuditEntry {
  id: string;
  waktu: string;
  penggunaId?: string;
  penggunaNama?: string;
  peran?: Role;
  sesiId?: string;
  aksi: string;
  modul: string;
  entitas: string;
  entitasId?: string;
  sebelum?: Record<string, unknown>;
  sesudah?: Record<string, unknown>;
  alasan?: string;
  requestId?: string;
  prevHash?: string;
  hash: string;
}

export interface AuditExport {
  fileName: string;
  content: string;
  truncated: boolean;
}

export interface MasterChanges {
  cursor: string;
  records: Array<{ kind: string; id: string; version: number; value: unknown }>;
}

export interface CachedPurchaseOrder extends DomainRecord {
  nomor: string;
  version: number;
  pemasokNama?: string;
  receiptProgress: Array<Record<string, unknown>>;
}

export type OutboxStatus = 'TERTUNDA' | 'DIKIRIM' | 'DITERIMA' | 'DITOLAK' | 'KONFLIK';
export interface OutboxEntry {
  clientId: string;
  idempotencyKey: string;
  kind: string;
  endpoint: string;
  method: 'POST' | 'PATCH';
  payload: Record<string, unknown>;
  photoIds: string[];
  photoUploads?: Record<string, { idempotencyKey: string; serverId?: string }>;
  dependencyIds: string[];
  ownerId: string;
  status: OutboxStatus;
  attempts: number;
  createdAt: string;
  nextAttemptAt?: string;
  error?: string;
  parentId?: string;
  parentVersion?: number;
  parentKind?: string;
  latestServerState?: DomainRecord;
}
