import type { components as GeneratedComponents, paths as GeneratedPaths } from './generated/api';

export type ApiPaths = GeneratedPaths;

// Temporary contract boundary. Replace this module with generated OpenAPI types when available.
export type Role = string;
export type PermissionCode = 'V' | 'I' | 'K' | 'A' | 'U';
export type PermissionSet = PermissionCode[];
export type Action = 'view' | 'input' | 'verify' | 'approve' | 'configure';
export type RbacResource = 'master' | 'resep' | 'menu' | 'pembelian' | 'langsung' | 'penerimaan' | 'gudang' | 'stokOpname' | 'produksi' | 'persiapanQc' | 'sampel' | 'distribusi' | 'sisaPangan' | 'keuangan' | 'rab' | 'dashboard' | 'pembinaan' | 'setting' | 'pengguna' | 'audit' | 'pegawai' | 'kategoriPengeluaran' | 'kategoriPengeluaranKeputusan' | 'aturanPembulatan' | 'aturanPembulatanKeputusan' | 'aturanKalkulasiFinance' | 'identitasTerlindungi' | 'identitasReveal' | 'dokumenIdentitas' | 'identitasRetensi' | 'identitasKunci' | 'periodeFinance' | 'komponenDanaFinance' | 'sumberKasFinance' | 'saldoAwalFinance' | 'transaksiFinance' | 'paymentFinance' | 'topUpFinance' | 'transferFinance' | 'jenisBuktiFinance' | 'lampiranFinance' | 'rekonsiliasiFinance' | 'hariOperasional' | 'administrasiWorkflowFinance' | 'payroll' | 'profilKeuanganPayroll' | 'profilKeuanganReveal' | 'profilKeuanganRetensi' | 'profilKeuanganKunci' | 'mappingHet' | 'foodCost' | 'foodCostReview' | 'absensi';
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
  employeeId?: string;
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
export type DailyAttendance = GeneratedComponents['schemas']['AttendanceResponseDto'];
export type AttendanceSummary = GeneratedComponents['schemas']['AttendanceSummaryResponseDto'];
export type AttendanceRecordInput = GeneratedComponents['schemas']['AttendanceRecordDto'];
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

export interface NavigationItem {
  key: string;
  label: string;
  routeKey?: string;
  iconKey?: string;
  placement: 'MAIN' | 'FOOTER';
  sortOrder: number;
  children: NavigationItem[];
}

export interface EffectiveNavigation {
  revision: number;
  landingRouteKey: string | null;
  items: NavigationItem[];
}

export interface ManagedNavigationItem extends NavigationItem {
  active?: boolean;
  assigned?: boolean;
  eligible?: boolean;
  requiredResources?: RbacResource[];
  children: ManagedNavigationItem[];
}

export interface RoleNavigationConfiguration {
  role: Role;
  revision: number;
  permissions: RolePermissions;
  items: ManagedNavigationItem[];
}

export interface MenuNutritionValue {
  value: string | null;
  unit: string;
  complete: boolean;
  source?: 'PENYESUAIAN_MENU' | string;
  nilaiDasar?: string | null;
}

export interface MenuNutritionAdjustment {
  urutan: number;
  bahanId: string;
  bahanVersi?: number;
  profilPorsiId: string;
  profilPorsiVersi?: number;
  kodeProfilPorsi?: string;
  namaProfilPorsi?: string;
  komponen: string;
  nilai: string;
  unit: string;
  sumber: string;
  alasan: string;
}

export interface MenuNutritionProfile {
  profilPorsiId?: string;
  profilPorsiVersi?: number;
  kode: string;
  nama: string;
  gramasiLengkap: boolean;
  kandunganGizi: Record<string, MenuNutritionValue>;
  penyesuaianGizi?: MenuNutritionAdjustment[];
}

export interface MenuNutritionIngredientPortion {
  profilPorsiId?: string;
  profilPorsiVersi?: number;
  kode: string;
  nama: string;
  gramBersih: string | null;
  gramKotor?: string | null;
  satuanPenukar: string | null;
  kandunganGizi: Record<string, MenuNutritionValue>;
}

export interface MenuNutritionIngredient {
  urutan: number;
  bahanId: string;
  bahanNama: string;
  menuNama?: string;
  kelompokPangan: string;
  bddPersen?: string | null;
  porsi: MenuNutritionIngredientPortion[];
}

export interface MenuNutrition {
  menuId: string;
  menuVersi: number;
  profilPorsi: MenuNutritionProfile[];
  rincianBahan?: MenuNutritionIngredient[];
  penyesuaianGizi?: MenuNutritionAdjustment[];
  sumber?: string;
}

export interface MenuCalculationAllocation {
  profilPorsiId?: string;
  profilPorsiVersi?: number;
  kode: string;
  nama: string;
  jumlahPorsi: number;
  sumber: string;
  paguStatus?: string;
  paguRupiahPerPorsi?: string | null;
  paguTotalRupiah?: string | null;
  paguCatatan?: string | null;
  targetGiziStatus?: string;
  targetGizi?: Record<string, { min?: string; max?: string; unit: string }> | null;
}

export interface MenuNutritionTargetValue {
  min: string | null;
  max: string | null;
  unit: string;
  complete: boolean;
}

export interface MenuNutritionFulfillmentValue {
  terhadapMinimumPersen: string | null;
  terhadapMaksimumPersen: string | null;
  complete: boolean;
}

export interface MenuCalculationNutritionComparison {
  profilPorsiId?: string;
  kode: string;
  nama: string;
  jumlahPorsi: number;
  kandunganGizi: Record<string, MenuNutritionValue>;
  kebutuhanGizi: Record<string, MenuNutritionTargetValue>;
  pemenuhanGizi: Record<string, MenuNutritionFulfillmentValue>;
  targetGiziStatus?: string;
}

export interface MenuCalculationCost {
  status: string;
  kekurangan?: string[];
  hetId?: string;
  hetVersi?: number;
  hetBerlakuDari?: string;
  hetSumber?: string;
  hargaRupiahPerSatuan?: string;
  satuanHarga?: string;
  gramPerSatuan?: string;
  biayaDasarExactRupiah: string | null;
  biayaBufferExactRupiah: string | null;
  biayaTotalExactRupiah: string | null;
  biayaDibulatkanRupiah: number | null;
  statusPembulatan: string;
}

export interface MenuCalculationItem {
  bahanId: string;
  bahanNama: string;
  bahanVersi: number;
  kebutuhanBersihGram: string;
  kebutuhanKotorGram: string;
  kebutuhanBufferGram: string;
  kebutuhanDenganBufferGram: string;
  kebutuhanPoGram: string;
  bufferPersen: string;
  bufferSumber: string;
  bufferAlasan?: string | null;
  bddEfektifPersen?: string;
  bddSumber?: string;
  estimasiBiaya?: MenuCalculationCost;
}

export interface BddOperationalRecord extends DomainRecord {
  bahanId: string;
  bahanRootId: string;
  bahanNama: string;
  bahanVersi: number;
  bddReferensiPersen: string;
  bddOperasionalPersen: string;
  berlakuDari: string;
  sumber: string;
  alasan: string;
  aktif: boolean;
}

export interface MenuCalculation extends DomainRecord {
  jadwalMenuId: string;
  jadwalMenuVersi: number;
  tanggalLayanan: string[];
  jumlahPorsiTotal: number;
  alokasiPorsi: MenuCalculationAllocation[];
  labelHarga: string;
  items: MenuCalculationItem[];
  rencanaBelanja?: Array<MenuCalculationItem & { status: string; pemasokId: null; purchaseOrderId: null; mengubahStok: false }>;
  kandunganGizi: Record<string, { value: string | null; unit: string; complete: boolean }>;
  sumberGizi?: string;
  rincianGiziBahan?: MenuNutritionIngredient[];
  perbandinganGizi?: MenuCalculationNutritionComparison[];
  rabAwal?: {
    status: string;
    label: string;
    biayaDasarExactRupiah: string | null;
    biayaBufferExactRupiah: string | null;
    biayaBahanUtamaExactRupiah?: string | null;
    biayaBumbuExactRupiah?: string | null;
    bumbuPersen?: string;
    biayaTotalExactRupiah: string | null;
    biayaDibulatkanRupiah: number | null;
    selisihPembulatanRupiah: number | null;
    statusPembulatan: string;
  };
  perbandinganPagu?: { status: string; paguTotalRupiah: string | null; estimasiBiayaExactRupiah: string | null; selisihExactRupiah: string | null };
  snapshotReferensi?: {
    jadwal?: { id: string; versi: number; data: Record<string, unknown> };
    menu?: Array<{ id: string; versi: number; data: Record<string, unknown> }>;
    resep?: Array<{ id: string; versi: number; data: Record<string, unknown> }>;
    bahan?: Array<{ id: string; versi: number; data: Record<string, unknown> }>;
    profilPorsi?: Array<{ id: string; versi: number; kode: string; nama: string; berlakuDari: string }>;
    penerima?: DomainRecord[];
    sumberPenerima?: string;
    harga?: Array<{ id: string; versi: number; berlakuDari: string; sumber: string; referensiSumber?: string; catatan?: string; tanggalAcuan?: string; hargaRupiahPerSatuan: string; satuan: string }>;
    konversi?: Array<{ id: string; versi: number; berlakuDari: string; bahanId: string; satuanBeli: string; gramPerSatuan: string; urt?: Record<string, unknown> }>;
    pagu?: Array<{ id: string; versi: number; berlakuDari: string; profilPorsiId: string; paguRupiah: string; catatan?: string }>;
    targetGizi?: Array<{ id: string; versi: number; berlakuDari: string; profilPorsiId: string; nama: string; target: Record<string, unknown>; sumber: string; referensiSumber: string; dicatatPada?: string; backdate?: boolean }>;
    buffer?: Array<{ bahanId: string; persen: string; sumber: string; alasan?: string | null; settingId?: string | null; settingVersi?: number | null; berlakuDari?: string | null }>;
    bddOperasional?: Array<{ bahanId: string; bddPersen: string; sumber: string; referensiPersen?: string; penyesuaianId?: string; penyesuaianVersi?: number; berlakuDari?: string; alasan?: string }>;
  };
  snapshotStatus?: string;
  snapshotVersion?: number;
  dihitungPada?: string;
  dibuatPada?: string;
}

export type FoodCostDecision = 'DISETUJUI_SESUAI_USULAN' | 'DISETUJUI_BERDASARKAN_HET' | 'DISETUJUI_DENGAN_KOREKSI' | 'DISETUJUI_NON_HET' | 'DITOLAK_PERLU_REVISI' | 'PERLU_MAPPING_HET' | 'PERLU_KONVERSI';
export interface FoodCostProposalItem {
  id?: string; bahanId: string; bahanVersi: number; bahanNama: string; kebutuhanKotorGram: string; kebutuhanBufferGram: string;
  kebutuhanDenganBufferGram: string; hargaUsulanRupiah: string; satuanHarga: string; gramPerSatuan: string; sumberHarga: string;
  referensiSumber?: string; catatan?: string; biayaUsulanExactRupiah: string;
}
export interface FoodCostReviewItem {
  id: string; bahanId: string; bahanNama: string; keputusan: FoodCostDecision; hargaUsulanRupiah: string; satuanUsulan: string;
  biayaUsulanExactRupiah: string; dasarBiaya?: string; hargaDisetujuiRupiah?: string; satuanDisetujui?: string;
  sumberHargaDisetujui?: string; biayaDisetujuiExactRupiah?: string; selisihHargaRupiah?: string; selisihHargaPersen?: string;
  selisihBiayaExactRupiah?: string; alasan?: string; mapping?: DomainRecord; het?: DomainRecord;
}
export interface FoodCostReview extends DomainRecord {
  proposalId: string; status: 'SELESAI_DIPERIKSA' | 'DISETUJUI_FINANCE' | 'PERLU_REVISI_AG'; totalUsulanExactRupiah: string;
  jumlahPorsiTotal?: number | null; foodCostDisetujuiPerPorsiExactRupiah?: string | null;
  totalDisetujuiExactRupiah?: string; selisihTotalExactRupiah?: string; paguTotalRupiah?: string; statusPagu?: string;
  totalBahanUtamaDisetujuiExactRupiah?: string; biayaBumbuDisetujuiExactRupiah?: string;
  catatan?: string; direviewOleh: string; direviewOlehNama?: string; direviewPada: string; items: FoodCostReviewItem[];
  proyeksiFinal?: {
    status: 'DISETUJUI_FINANCE' | 'BELUM_LENGKAP'; sumber: 'REVIEW_FOOD_COST_FINANCE'; reviewId: string; proposalId: string;
    rabFinal: { status: string; label: string; biayaDasarExactRupiah: string | null; biayaBufferExactRupiah: string | null;
      biayaTotalExactRupiah: string | null; biayaDibulatkanRupiah: string | null; selisihPembulatanRupiah: string | null; statusPembulatan: string };
    perbandinganPaguFinal: { status: string; paguTotalRupiah: string | null; biayaFinalExactRupiah: string | null; selisihExactRupiah: string | null };
  };
}
export interface FoodCostProposal extends DomainRecord {
  snapshotKalkulasiId: string; snapshotKalkulasiVersi: number; jadwalMenuId: string; jadwalMenuVersi: number; tanggalLayanan: string;
  totalBahanUtamaUsulanExactRupiah?: string; bumbuPersen?: string; biayaBumbuUsulanExactRupiah?: string;
  totalUsulanExactRupiah: string; jumlahPorsiTotal?: number | null; foodCostUsulanPerPorsiExactRupiah?: string | null;
  statusProposal: 'DRAFT_AG' | 'DIAJUKAN_KE_FINANCE'; statusReview: string;
  parentId?: string; aktif: boolean; dibuatOleh: string; dibuatOlehNama?: string; dibuatPada: string; diajukanPada?: string;
  items: FoodCostProposalItem[];
  perbandinganPaguUsulan?: { status: string; paguTotalRupiah: string | null; totalUsulanExactRupiah: string; selisihExactRupiah: string | null; kekurangan?: string[] };
  reviewTerbaru?: FoodCostReview | null;
  riwayatProposal?: Array<Pick<FoodCostProposal, 'id' | 'version' | 'parentId' | 'aktif' | 'totalUsulanExactRupiah' | 'dibuatPada' | 'diajukanPada'> & { statusProposal: string }>;
}
export interface WeeklyFoodCostReviewDay {
  jumlahBahan?: number; totalDisetujuiExactRupiah?: string | null;
  perubahan?: Array<{ bahanId: string; bahanNama: string; hargaUsulanRupiah: string; satuanUsulan: string; gramPerSatuanUsulan: string; hargaDisetujuiRupiah: string; satuanDisetujui: string; gramPerSatuanDisetujui: string; selisihBiayaExactRupiah?: string; alasan?: string }>;
  tanggalLayanan: string; proposalId: string | null; statusProposal: string; statusReview: string;
  totalUsulanExactRupiah: string | null; paguTotalRupiah: string | null; selisihExactRupiah: string | null;
  statusPagu: string; dibuatOlehNama?: string;
}
export interface WeeklyFoodCostReview {
  id: string; jadwalMenuId: string; jadwalMenuVersi: number; namaJadwal: string; tanggalMulai: string; tanggalSelesai: string;
  jumlahHariLayanan: number; jumlahUsulan: number; jumlahMenungguReview: number; jumlahSelesaiDiperiksa: number; jumlahPerluRevisi: number; jumlahDisetujui: number;
  statusKelengkapan: 'LENGKAP' | 'BELUM_LENGKAP'; statusReview: string; dapatDisetujui: boolean; totalRabUsulanExactRupiah: string;
  totalPaguRupiah: string | null; selisihPaguExactRupiah: string | null; statusPagu: string; days: WeeklyFoodCostReviewDay[];
  persetujuan: { id: string; status: 'DISETUJUI_FINANCE'; disetujuiOleh: string; disetujuiPada: string } | null;
}
export interface FoodCostPeriodDay {
  tanggalLayanan: string; proposalId: string | null; snapshotKalkulasiId: string | null;
  status: 'BELUM_DIBUAT' | 'DRAFT_SIAP' | 'MENUNGGU_REVIEW' | 'PERLU_REVISI' | 'DISETUJUI';
  statusProposal: string; statusReview: string; tindakanBerikutnya: string;
  pemilikTahapBerikutnya: 'AHLI_GIZI' | 'PENGAWAS_KEUANGAN';
}
export interface FoodCostPeriodSummary {
  id: string; jadwalMenuId: string; jadwalMenuVersi: number; namaJadwal: string;
  tanggalMulai: string | null; tanggalSelesai: string | null; jumlahHariLayanan: number;
  statusKelengkapan: 'LENGKAP' | 'BELUM_LENGKAP';
  statusPengajuan: 'BELUM_LENGKAP' | 'SIAP_DIAJUKAN' | 'DIAJUKAN_KE_FINANCE' | 'PERLU_REVISI' | 'DISETUJUI_FINANCE';
  dapatDiajukan: boolean; jumlahDraf: number; jumlahDiajukan: number; jumlahMenungguReview: number;
  jumlahPerluRevisi: number; jumlahDisetujui: number;
  kekurangan: Array<{ tanggalLayanan: string; kode: string; pesan: string; bahanId?: string; bahanNama?: string }>;
  days: FoodCostPeriodDay[];
}
export interface RoundingRuleInput {
  method: 'CEILING_AWAY_FROM_ZERO';
  point: 'PER_TOTAL' | 'PER_COMPONENT';
  reference: string;
  effectiveFrom: string;
  effectiveUntil?: string | null;
}

export interface RoundingRule extends RoundingRuleInput {
  id: string;
  version: string;
  revision: number;
  status: 'DRAFT' | 'DIAJUKAN' | 'AKTIF' | 'DITOLAK' | 'NONAKTIF';
}

export interface RoundingDecision {
  id: string;
  action: 'AJUKAN' | 'AKTIFKAN' | 'TOLAK' | 'DIGANTIKAN';
  reason: string;
  occurredAt: string;
}

export interface FoodCostPublication {
  id: string; reviewId: string; proposalId: string; tanggalLayanan: string; awalMinggu: string; sourceFingerprint: string;
  publishedBy: string; publishedAt: string; procurement: { status: 'DIPUBLIKASIKAN'; jumlahBahan: number };
  rabFinal: { id?: string; status: 'FINAL' | 'DIBLOKIR_PEMBULATAN'; exactTotalRupiah: string; realRupiah: string | null;
    roundingPoint?: 'PER_TOTAL' | 'PER_COMPONENT';
    roundedRupiah: string | null; roundingDifferenceRupiah: string | null; roundingRuleId: string | null; roundingRuleVersion: string | null;
    fingerprint?: string; createdAt?: string };
}
export interface HetMapping extends DomainRecord {
  bahanId: string; bahanVersi: number; bahanNama: string; hetRootId: string; komoditasHet: string; satuanHet: string;
  wilayahHet: string; sumberHet: string; gramPerSatuan: string; berlakuDari: string; alasan: string; aktif: boolean; dibuatOlehNama?: string;
}
export interface HetMappingCandidates {
  tanggalLayanan: string;
  bahan: Array<{ id: string; nama: string; versi: number; sudahDipetakan: boolean; mappingId?: string | null }>;
  het: Array<{ id: string; rootId: string; versi: number; komoditas: string; satuan: string; wilayah: string; sumber: string; hargaRupiah: string; berlakuDari: string }>;
}

export interface MenuCostCorrection extends DomainRecord {
  snapshotKalkulasiId: string;
  snapshotKalkulasiVersi: number;
  estimasiAwalExactRupiah: string;
  koreksiBiayaExactRupiah: string;
  selisihExactRupiah: string;
  alasan: string;
  dikoreksiOleh: string;
  dikoreksiPada: string;
  bukti: Array<{ id: string; namaFile: string; mimeType: string; ukuranByte: number; sha256: string }>;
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
  date: string;
  indicators: DashboardIndicator[];
  operationalIndicators: Array<{ key: string; label: string; value: number; route: string }>;
  actionQueue: Array<{ id: string; jenis: string; ringkas: string; peringatan: string; route: string; dibuatPada?: string }>;
  notificationCount: number;
  budgetDays: GeneratedComponents['schemas']['DashboardBudgetDayResponseDto'][];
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
export interface DailyReportResponse { tanggal: string; kesiapan: OperationalReadiness; pengadaan: { total?: number; nilaiRupiah?: number }; penerimaan: { total?: number; jumlahItem?: number }; suhu: { total?: number; normal?: number }; distribusi: { total?: number; jumlahPorsi?: number }; sisaPangan: { total?: number; beratKg?: string }; keuangan: {
  total?: number; nilaiRupiah?: number; penerimaanRupiah?: number; pengeluaranRupiah?: number; tarikTunaiRupiah?: number;
  pembalikanMasukRupiah?: number; pembalikanKeluarRupiah?: number; perubahanSaldoRupiah?: number; jumlahRiwayatLama?: number;
}; }
export type WeeklyReportResponse = GeneratedComponents['schemas']['WeeklyReportResponseDto'];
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
