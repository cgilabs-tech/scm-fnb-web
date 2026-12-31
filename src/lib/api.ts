import type { ApiErrorBody, AttendanceRecordInput, AttendanceSummary, AuditEntry, AuditExport, AuthResponse, BddOperationalRecord, CreateFinanceCashSourceComponentInput, CreateFinanceCashSourceInput, CreateFinanceEvidenceTypeInput, CreateFinanceExternalEvidenceInput, CreateFinanceFundComponentInput, CreateFinanceOpeningBalanceInput, CreateFinancePaymentInput, CreateFinancePaymentReversalInput, CreateFinanceTopUpInput, CreateFinanceTopUpReversalInput, CreatePayrollBatchInput, CreatePayrollCorrectionInput, CreatePayrollPjAssignmentInput, CreatePayrollSettingInput, CreatePayrollSlipTemplateInput, DailyAttendance, DomainRecord, EffectiveNavigation, ExpenditureCategory, ExpenditureCategoryDecision, FinanceCashSource, FinanceCashSourceComponent, FinanceEvidenceLink, FinanceEvidenceParentKind, FinanceEvidenceSourceKind, FinanceEvidenceSourceOption, FinanceEvidenceType, FinanceExternalEvidence, FinanceFundComponent, FinanceOpeningBalance, FinancePayment, FinancePaymentReversal, FinancePeriod, FinancePeriodReopening, FinanceTopUp, FinanceTopUpReversal, ManagedUser, MenuCalculation, MenuCostCorrection, MenuNutrition, Page, PayrollBatch, PayrollCorrection, PayrollFinancialProfileMasked, PayrollImportPreview, PayrollPjAssignment, PayrollSetting, PayrollSlip, PayrollSlipReadiness, PayrollSlipTemplate, PayrollWorkflowEvent, ProtectedIdentityMasked, ProtectedIdentityType, RbacMatrix, RbacResource, Role, RoleDefinition, RoleNavigationConfiguration, PermissionSet, StockOpname, SupplierInvoice, UpdateFinanceCashSourceInput, UpdateFinanceEvidenceTypeInput, UpdateFinanceFundComponentInput, UpdateFinanceOpeningBalanceInput, UserProfile } from './contract';
import { queryClient } from './query-client';
import type { RoundingRule, RoundingRuleInput, RoundingDecision } from './contract';
import { useSession } from './session';
import type { FoodCostDecision, FoodCostPeriodSummary, FoodCostProposal, FoodCostPublication, HetMapping, HetMappingCandidates, WeeklyFoodCostReview } from './contract';

const configuredApiOrigin = (import.meta.env.VITE_API_ORIGIN ?? '').replace(/\/$/, '');

function isLoopback(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]' || hostname === '::1';
}

function useDevelopmentProxy(): boolean {
  if (!import.meta.env.DEV || !configuredApiOrigin || typeof window === 'undefined' || !isLoopback(window.location.hostname)) return false;
  try {
    return isLoopback(new URL(configuredApiOrigin).hostname);
  } catch {
    return false;
  }
}

const API_BASE = `${useDevelopmentProxy() ? '' : configuredApiOrigin}/api/v1`;

export class ApiError extends Error {
  constructor(public readonly body: ApiErrorBody) {
    super(body.message);
    this.name = 'ApiError';
  }
  get code() { return this.body.code; }
  get traceId() { return this.body.traceId; }
  fieldMessage(field: string) {
    return this.body.details?.find((detail) => detail.field === field)?.message ??
      (this.body.details?.some((detail) => detail.field === field) ? this.message : undefined);
  }
}

export function parseApiError(value: unknown, status = 500): ApiError {
  const body = value && typeof value === 'object' ? value as Partial<ApiErrorBody> : {};
  return new ApiError({
    statusCode: typeof body.statusCode === 'number' ? body.statusCode : status,
    code: typeof body.code === 'string' ? body.code : status === 0 ? 'JARINGAN_GAGAL' : 'GALAT_INTERNAL',
    message: typeof body.message === 'string' ? body.message : status === 0 ? 'Tidak dapat terhubung ke server.' : 'Terjadi galat. Coba lagi.',
    details: Array.isArray(body.details) ? body.details : undefined,
    traceId: typeof body.traceId === 'string' ? body.traceId : undefined,
    latest: body.latest && typeof body.latest === 'object' ? body.latest as DomainRecord : undefined,
  });
}

async function refreshAccessToken(): Promise<string | null> {
  const state = useSession.getState();
  if (state.refreshPromise) return state.refreshPromise;
  const promise = fetch(`${API_BASE}/auth/refresh`, {
    method: 'POST',
    credentials: 'include',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: '{}',
  })
    .then(async (response) => {
      if (!response.ok) return null;
      const data = await response.json() as AuthResponse;
      useSession.getState().setSession(data.accessToken, data.user);
      return data.accessToken;
    })
    .catch(() => null)
    .finally(() => useSession.getState().setRefreshPromise(null));
  state.setRefreshPromise(promise);
  return promise;
}

export const restoreSession = refreshAccessToken;

interface ApiRequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  idempotencyKey?: string;
  version?: number;
  skipRefresh?: boolean;
}

const uploadGateway = 'https://scm-cgilabs-staging.shares.zrok.io';
const uploadPath = /^\/(?:lampiran\/finance(?:\/[A-Z_]+\/[a-f0-9-]{36})?|keuangan\/spm\/[a-f0-9-]{36}\/(?:ganti-)?pindai)$/i;
const uploadError = (message: string, status = 422) => new ApiError({ statusCode: status, code: 'UNGGAH_LANGSUNG', message });

async function directUpload<T>(path: string, form: FormData, file: File, options: ApiRequestOptions): Promise<T> {
  const origin = import.meta.env.VITE_DIRECT_UPLOAD_ORIGIN?.replace(/\/$/, '');
  if (origin !== uploadGateway || !options.idempotencyKey) {
    throw uploadError('Jalur unggah berkas besar belum tersedia. Hubungi administrator.');
  }
  if (!crypto.subtle) throw uploadError('Buka aplikasi melalui HTTPS untuk mengunggah berkas besar.');
  const bytes = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  const sha256 = Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('');
  const { ticket } = await apiRequest<{ ticket: string }>('/unggah-langsung/tiket', {
    method: 'POST', signal: options.signal,
    body: { path, key: options.idempotencyKey, version: options.version, filename: file.name, size: file.size,
      mimeType: file.type, sha256, contentHash: form.get('contentHash') ?? undefined, reason: form.get('reason') ?? undefined },
  });
  if (!/^[A-Za-z0-9_-]{43}$/.test(ticket)) throw uploadError('Tiket unggah tidak tersedia. Coba lagi.');
  let response: Response;
  try {
    response = await fetch(`${origin}/unggah/v1${path}`, {
      method: 'POST', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer', cache: 'no-store', signal: options.signal,
      headers: { Accept: 'application/json', 'X-SCM-Upload-Ticket': ticket, 'Idempotency-Key': options.idempotencyKey,
        skip_zrok_interstitial: '1', ...(options.version === undefined ? {} : { 'If-Match': String(options.version) }) },
      body: form,
    });
  } catch {
    throw uploadError('Koneksi unggah terputus. Periksa status dokumen, lalu coba lagi dengan berkas yang sama.', 0);
  }
  const result = await response.json().catch(() => null);
  if (!response.ok) throw result ? parseApiError(result, response.status) : uploadError('Unggahan ditolak. Periksa ukuran berkas dan coba lagi.', response.status);
  if (!result || typeof result.id !== 'string') throw uploadError('Status unggahan belum pasti. Periksa dokumen sebelum mencoba lagi.');
  return result as T;
}

export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}, retried = false): Promise<T> {
  const { body, idempotencyKey, version, skipRefresh, headers, ...init } = options;
  if (options.method === 'POST' && body instanceof FormData && uploadPath.test(path.split('?')[0])) {
    const file = body.get('file');
    if (file instanceof File) {
      if (file.size > 10 * 1024 * 1024) throw uploadError('Ukuran berkas maksimal 10 MiB.');
      if (file.size > 4 * 1024 * 1024 && (!import.meta.env.DEV || import.meta.env.VITE_DIRECT_UPLOAD_ORIGIN)) {
        return directUpload<T>(path, body, file, options);
      }
    }
  }
  const token = useSession.getState().accessToken;
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...init,
      credentials: 'include',
      headers: {
        Accept: 'application/json',
        ...(body !== undefined && !(body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
        ...(version !== undefined ? { 'If-Match': String(version) } : {}),
        ...headers,
      },
      body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body),
    });
  } catch {
    throw parseApiError(null, 0);
  }
  if (response.status === 401 && !skipRefresh && !retried && !['/auth/login', '/auth/pin', '/auth/refresh'].includes(path)) {
    const refreshed = await refreshAccessToken();
    if (refreshed) return apiRequest<T>(path, options, true);
    useSession.getState().clear();
    queryClient.clear();
  }
  if (!response.ok) {
    const errorBody = await response.json().catch(() => null);
    throw parseApiError(errorBody, response.status);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export async function apiBlobRequest(path: string, retried = false, payload?: Record<string, unknown>, signal?: AbortSignal): Promise<Blob> {
  const token = useSession.getState().accessToken;
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, { credentials: 'include', cache: 'no-store', signal,
      ...(payload ? { method: 'POST', body: JSON.stringify(payload) } : {}),
      headers: { ...(payload ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) } });
  } catch { throw parseApiError(null, 0); }
  if (response.status === 401 && !retried) {
    const refreshed = await refreshAccessToken();
    if (refreshed) return apiBlobRequest(path, true, payload, signal);
    useSession.getState().clear(); queryClient.clear();
  }
  if (!response.ok) throw parseApiError(await response.json().catch(() => null), response.status);
  return response.blob();
}

export function makeIdempotencyKey(): string { return crypto.randomUUID(); }

export const authApi = {
  login: (username: string, password: string, rememberMe = false) => apiRequest<AuthResponse>('/auth/login', { method: 'POST', body: { username, password, rememberMe }, skipRefresh: true }),
  pin: (username: string, pin: string) => apiRequest<AuthResponse>('/auth/pin', { method: 'POST', body: { username, pin, deviceId: import.meta.env.VITE_DEVICE_ID ?? 'browser' }, skipRefresh: true }),
  logout: () => apiRequest<void>('/auth/logout', { method: 'POST', skipRefresh: true }),
  refresh: () => apiRequest<AuthResponse>('/auth/refresh', { method: 'POST', body: {}, skipRefresh: true }),
  profile: (signal?: AbortSignal) => apiRequest<UserProfile>('/auth/me', { signal }),
  updateProfile: (nama: string) => apiRequest<UserProfile>('/auth/me', { method: 'PATCH', body: { nama } }),
  navigation: (signal?: AbortSignal) => apiRequest<EffectiveNavigation>('/akses/navigasi-saya', { signal }),
  changePassword: (currentPassword: string, newPassword: string) =>
    apiRequest<{ changed: true }>('/auth/password', { method: 'PATCH', body: { currentPassword, newPassword } }),
};

export const systemApi = {
  ready: (signal?: AbortSignal) => apiRequest<{ status: 'ok'; database: 'ok'; redis: 'ok'; timestamp: string }>('/health/ready', { signal, skipRefresh: true }),
};

export const rbacApi = {
  matrix: (signal?: AbortSignal) => apiRequest<RbacMatrix>('/fondasi/rbac', { signal }),
  roles: (signal?: AbortSignal) => apiRequest<RoleDefinition[]>('/fondasi/peran', { signal }),
  createRole: (code: string, nama: string) => apiRequest<RoleDefinition>('/fondasi/peran', { method: 'POST', body: { code, nama } }),
  update: (changes: Array<{ role: Role; resource: RbacResource; permissions: PermissionSet }>, reason: string) =>
    apiRequest<RbacMatrix>('/fondasi/rbac', { method: 'PATCH', body: { changes, reason } }),
  roleNavigation: (role: Role, signal?: AbortSignal) => apiRequest<RoleNavigationConfiguration>(`/fondasi/navigasi/peran/${encodeURIComponent(role)}`, { signal }),
  updateRoleNavigation: (role: Role, navigationKeys: string[], revision: number, reason: string, permissionChanges: Array<{ resource: RbacResource; permissions: PermissionSet }>) =>
    apiRequest<RoleNavigationConfiguration>(`/fondasi/navigasi/peran/${encodeURIComponent(role)}`, { method: 'PATCH', version: revision, body: { navigationKeys, reason, permissionChanges } }),
};

export const userApi = {
  list: (params: URLSearchParams, signal?: AbortSignal) => apiRequest<Page<ManagedUser>>(`/fondasi/pengguna?${params.toString()}`, { signal }),
  create: (body: { nama: string; username: string; role: Role; password: string; pin?: string; employeeId?: string }) =>
    apiRequest<ManagedUser>('/fondasi/pengguna', { method: 'POST', body }),
  deactivate: (id: string, reason: string) => apiRequest<ManagedUser>(`/fondasi/pengguna/${id}/nonaktifkan`, { method: 'POST', body: { reason } }),
};

export const auditApi = {
  list: (params: URLSearchParams, signal?: AbortSignal) => apiRequest<Page<AuditEntry>>(`/fondasi/audit?${params.toString()}`, { signal }),
  exportCsv: (params: URLSearchParams) => apiRequest<AuditExport>(`/fondasi/audit/ekspor?${params.toString()}`),
};

export const resourceApi = {
  list: (endpoint: string, params: URLSearchParams, signal?: AbortSignal) =>
    apiRequest<Page<DomainRecord>>(`${endpoint}?${params.toString()}`, { signal }),
  detail: (endpoint: string, id: string, signal?: AbortSignal) => apiRequest<DomainRecord>(`${endpoint}/${id}`, { signal }),
  menuNutrition: (id: string, signal?: AbortSignal) => apiRequest<MenuNutrition>(`/perencanaan/menu/${id}/gizi`, { signal }),
  history: (endpoint: string, id: string, signal?: AbortSignal) => apiRequest<DomainRecord[]>(`${endpoint}/${id}/riwayat`, { signal }),
  poReceiptProgress: (id: string, signal?: AbortSignal) => apiRequest<{ items: DomainRecord[] }>(`/pengadaan/po/${id}/progres-penerimaan`, { signal }),
  poApprovalPreview: (id: string, signal?: AbortSignal) => apiRequest<DomainRecord>(`/pengadaan/po/${id}/pratinjau-persetujuan`, { signal }),
  timeline: (endpoint:string,id:string,signal?:AbortSignal)=>apiRequest<Record<string,unknown[]>>(`${endpoint}/${id}/timeline`,{signal}),
  receiptQc: (id: string) => apiRequest<DomainRecord>(`/gudang/penerimaan/${id}/qc`),
  create: (endpoint: string, body: Record<string, unknown>, idempotencyKey = makeIdempotencyKey(), direct = false) =>
    apiRequest<DomainRecord>(endpoint, { method: 'POST', body: direct ? body : recordEnvelope(body), idempotencyKey, version: typeof body.poVersion === 'number' ? body.poVersion : typeof body.poVersion === 'string' ? Number(body.poVersion) : undefined }),
  updateSingleton: (endpoint: string, body: Record<string, unknown>) =>
    apiRequest<DomainRecord>(endpoint, { method: 'PATCH', body: { data: body }, idempotencyKey: makeIdempotencyKey() }),
  action: (endpoint: string, id: string, action: string, body: Record<string, unknown> = {}) =>
    apiRequest<DomainRecord>(`${endpoint}/${id}/${action}`, { method: 'POST', body: Object.fromEntries(Object.entries(body).filter(([key]) => key !== 'parentVersion')), idempotencyKey: makeIdempotencyKey(), version: typeof body.parentVersion === 'number' ? body.parentVersion : undefined }),
  customAction: (path: string, body: Record<string, unknown>) => apiRequest<DomainRecord>(path, { method: 'POST', body: Object.fromEntries(Object.entries(body).filter(([name]) => name !== 'parentVersion')), idempotencyKey: makeIdempotencyKey(), version: typeof body.parentVersion === 'number' ? body.parentVersion : undefined }),
  version: (endpoint: string, id: string, body: Record<string, unknown>, direct = false) => apiRequest<DomainRecord>(`${endpoint}/${id}/versi`, { method: 'POST', body: direct ? body : recordEnvelope(body), idempotencyKey: makeIdempotencyKey() }),
  patch: (endpoint: string, id: string, version: number, body: Record<string, unknown>, direct = false) =>
    apiRequest<DomainRecord>(`${endpoint}/${id}`, { method: 'PATCH', body: direct ? body : { data: body }, version, idempotencyKey: makeIdempotencyKey() }),
};

export interface HetSyncResult {
  runId: string;
  status: 'BERHASIL';
  sudahDiproses: boolean;
  periodeSumber: string;
  berlakuDari: string;
  jumlahDitemukan: number;
  jumlahDipublikasikan: number;
  jumlahTidakBerubah: number;
}

export const hetApi = {
  sync: (idempotencyKey = makeIdempotencyKey()) => apiRequest<HetSyncResult>('/master/het/sinkronkan', { method: 'POST', idempotencyKey }),
};

export interface BddOperationalInput {
  bahanId: string;
  bddOperasionalPersen: string;
  berlakuDari: string;
  sumber: string;
  alasan: string;
}

export const bddOperationalApi = {
  activeForIngredient: (bahanId: string, signal?: AbortSignal) =>
    apiRequest<BddOperationalRecord | null>(`/master/bdd-operasional/bahan/${bahanId}/aktif`, { signal }),
  save: (body: BddOperationalInput, sourceId?: string, idempotencyKey = makeIdempotencyKey()) =>
    apiRequest<BddOperationalRecord>(sourceId ? `/master/bdd-operasional/${sourceId}/versi` : '/master/bdd-operasional', {
      method: 'POST', body, idempotencyKey,
    }),
};

export type ExpenditureCategoryInput = Omit<ExpenditureCategory, 'id' | 'categoryId' | 'status' | 'version' | 'revision' | 'createdBy' | 'decisionReason' | 'evidenceId' | 'createdAt' | 'updatedAt' | 'parentCode' | 'parentName'>;
export type ExpenditureCategoryUpdate = Omit<ExpenditureCategoryInput, 'code'>;

export const expenditureCategoryApi = {
  list: (params: URLSearchParams, signal?: AbortSignal) => apiRequest<Page<ExpenditureCategory>>(`/keuangan/kategori-pengeluaran?${params.toString()}`, { signal }),
  detail: (id: string, signal?: AbortSignal) => apiRequest<ExpenditureCategory>(`/keuangan/kategori-pengeluaran/${id}`, { signal }),
  history: (id: string, signal?: AbortSignal) => apiRequest<ExpenditureCategory[]>(`/keuangan/kategori-pengeluaran/${id}/riwayat`, { signal }),
  decisions: (id: string, signal?: AbortSignal) => apiRequest<ExpenditureCategoryDecision[]>(`/keuangan/kategori-pengeluaran/${id}/keputusan`, { signal }),
  create: (body: ExpenditureCategoryInput) => apiRequest<ExpenditureCategory>('/keuangan/kategori-pengeluaran', { method: 'POST', body, idempotencyKey: makeIdempotencyKey() }),
  update: (record: ExpenditureCategory, body: ExpenditureCategoryInput) => {
    const { code: _immutableCode, ...update } = body;
    return apiRequest<ExpenditureCategory>(`/keuangan/kategori-pengeluaran/${record.id}`, { method: 'PATCH', body: update satisfies ExpenditureCategoryUpdate, version: record.revision });
  },
  submit: (id: string, alasan: string, buktiId?: string) => apiRequest<ExpenditureCategory>(`/keuangan/kategori-pengeluaran/${id}/ajukan`, { method: 'POST', body: { alasan, ...(buktiId ? { buktiId } : {}) }, idempotencyKey: makeIdempotencyKey() }),
  decide: (id: string, action: 'aktifkan' | 'tolak', alasan: string) => apiRequest<ExpenditureCategory>(`/keuangan/kategori-pengeluaran/${id}/${action}`, { method: 'POST', body: { alasan }, idempotencyKey: makeIdempotencyKey() }),
  deactivate: (id: string, alasan: string, kategoriPenggantiId: string) => apiRequest<ExpenditureCategory>(`/keuangan/kategori-pengeluaran/${id}/nonaktifkan`, { method: 'POST', body: { alasan, kategoriPenggantiId }, idempotencyKey: makeIdempotencyKey() }),
  uploadEvidence: async (file: File) => { const form = new FormData(); form.append('file', file); return apiRequest<{ id: string }>('/lampiran/finance', { method: 'POST', body: form, idempotencyKey: makeIdempotencyKey() }); },
};

const roundingPath = '/keuangan/aturan-pembulatan';
export const roundingRuleApi = {
  list: (offset: number, signal: AbortSignal) => apiRequest<Page<RoundingRule>>(`${roundingPath}?limit=10&offset=${offset}&status=SEMUA`, { signal }),
  effective: (date: string, signal: AbortSignal) => apiRequest<RoundingRule>(`${roundingPath}/efektif?tanggal=${date}`, { signal }),
  decisions: (id: string, signal: AbortSignal) => apiRequest<RoundingDecision[]>(`${roundingPath}/${id}/keputusan`, { signal }),
  create: (body: RoundingRuleInput & { version: string }, idempotencyKey: string) => apiRequest<RoundingRule>(roundingPath, { method: 'POST', body, idempotencyKey }),
  update: (rule: RoundingRule, body: RoundingRuleInput) => apiRequest<RoundingRule>(`${roundingPath}/${rule.id}`, { method: 'PATCH', version: rule.revision, body }),
  action: (id: string, action: 'ajukan' | 'aktifkan' | 'tolak', alasan: string, idempotencyKey: string) => apiRequest<RoundingRule>(`${roundingPath}/${id}/${action}`, { method: 'POST', body: { alasan }, idempotencyKey }),
};

export const financeFundComponentApi = {
  listActive: (signal?: AbortSignal) => apiRequest<Page<FinanceFundComponent>>('/keuangan/komponen-dana?limit=50&offset=0&status=AKTIF', { signal }),
  list: (status = 'SEMUA', signal?: AbortSignal) => apiRequest<Page<FinanceFundComponent>>(`/keuangan/komponen-dana?limit=50&offset=0&status=${status}`, { signal }),
  create: (body: CreateFinanceFundComponentInput, idempotencyKey = makeIdempotencyKey()) => apiRequest<FinanceFundComponent>('/keuangan/komponen-dana', { method: 'POST', body, idempotencyKey }),
  update: (record: FinanceFundComponent, body: UpdateFinanceFundComponentInput) => apiRequest<FinanceFundComponent>(`/keuangan/komponen-dana/${record.id}`, { method: 'PATCH', body, version: record.revision }),
  action: (id: string, action: 'ajukan' | 'aktifkan' | 'tolak' | 'nonaktifkan', reason: string, idempotencyKey = makeIdempotencyKey()) => apiRequest<FinanceFundComponent>(`/keuangan/komponen-dana/${id}/${action}`, { method: 'POST', body: { reason }, idempotencyKey }),
};

export const financeCashSourceApi = {
  list: (status = 'SEMUA', signal?: AbortSignal) => apiRequest<Page<FinanceCashSource>>(`/keuangan/sumber-kas?limit=50&offset=0&status=${status}`, { signal }),
  listPairs: (status = 'SEMUA', signal?: AbortSignal) => apiRequest<Page<FinanceCashSourceComponent>>(`/keuangan/sumber-kas/pasangan?limit=50&offset=0&status=${status}`, { signal }),
  create: (body: CreateFinanceCashSourceInput, idempotencyKey = makeIdempotencyKey()) => apiRequest<FinanceCashSource>('/keuangan/sumber-kas', { method: 'POST', body, idempotencyKey }),
  update: (record: FinanceCashSource, body: UpdateFinanceCashSourceInput) => apiRequest<FinanceCashSource>(`/keuangan/sumber-kas/${record.id}`, { method: 'PATCH', body, version: record.revision }),
  createPair: (body: CreateFinanceCashSourceComponentInput, idempotencyKey = makeIdempotencyKey()) => apiRequest<FinanceCashSourceComponent>('/keuangan/sumber-kas/pasangan', { method: 'POST', body, idempotencyKey }),
  deactivate: (id: string, reason: string, idempotencyKey = makeIdempotencyKey()) => apiRequest<FinanceCashSource>(`/keuangan/sumber-kas/${id}/nonaktifkan`, { method: 'POST', body: { reason }, idempotencyKey }),
  deactivatePair: (id: string, reason: string, idempotencyKey = makeIdempotencyKey()) => apiRequest<FinanceCashSourceComponent>(`/keuangan/sumber-kas/pasangan/${id}/nonaktifkan`, { method: 'POST', body: { reason }, idempotencyKey }),
};

export const financePeriodApi = {
  list: (status = 'SEMUA', signal?: AbortSignal) => apiRequest<Page<FinancePeriod>>(`/keuangan/periode?limit=50&offset=0&status=${status}`, { signal }),
  open: (weekStart: string, idempotencyKey = makeIdempotencyKey()) => apiRequest<FinancePeriod>('/keuangan/periode', { method: 'POST', body: { weekStart }, idempotencyKey }),
  close: (id: string, reason: string, idempotencyKey = makeIdempotencyKey()) => apiRequest<FinancePeriod>(`/keuangan/periode/${id}/tutup`, { method: 'POST', body: { reason }, idempotencyKey }),
  reopenings: (id: string, signal?: AbortSignal) => apiRequest<FinancePeriodReopening[]>(`/keuangan/periode/${id}/reopening`, { signal }),
  requestReopening: (id: string, reason: string, correctionScope: string, idempotencyKey = makeIdempotencyKey()) => apiRequest<FinancePeriodReopening>(`/keuangan/periode/${id}/reopening`, { method: 'POST', body: { reason, correctionScope }, idempotencyKey }),
  decideReopening: (id: string, decision: 'SETUJUI' | 'TOLAK', reason: string, idempotencyKey = makeIdempotencyKey()) => apiRequest<FinancePeriodReopening>(`/keuangan/periode/reopening/${id}/putuskan`, { method: 'POST', body: { decision, reason }, idempotencyKey }),
};

export const financeOpeningBalanceApi = {
  list: (status = 'SEMUA', signal?: AbortSignal) => apiRequest<Page<FinanceOpeningBalance>>(`/keuangan/saldo-awal?limit=50&offset=0&status=${status}`, { signal }),
  create: (body: CreateFinanceOpeningBalanceInput, idempotencyKey = makeIdempotencyKey()) => apiRequest<FinanceOpeningBalance>('/keuangan/saldo-awal', { method: 'POST', body, idempotencyKey }),
  update: (record: FinanceOpeningBalance, body: UpdateFinanceOpeningBalanceInput) => apiRequest<FinanceOpeningBalance>(`/keuangan/saldo-awal/${record.id}`, { method: 'PATCH', body, version: record.revision }),
  action: (id: string, action: 'terima-carry-forward' | 'ajukan' | 'setujui' | 'tolak', reason: string, evidenceId?: string, idempotencyKey = makeIdempotencyKey()) => apiRequest<FinanceOpeningBalance>(`/keuangan/saldo-awal/${id}/${action}`, { method: 'POST', body: { reason, ...(evidenceId ? { evidenceId } : {}) }, idempotencyKey }),
  uploadEvidence: async (file: File, idempotencyKey = makeIdempotencyKey()) => { const form = new FormData(); form.append('file', file); return apiRequest<{ id: string }>('/lampiran/finance', { method: 'POST', body: form, idempotencyKey }); },
};

export const financeEvidenceTypeApi = {
  list: (status = 'SEMUA', signal?: AbortSignal) => apiRequest<Page<FinanceEvidenceType>>(`/keuangan/jenis-bukti?limit=50&offset=0&status=${status}`, { signal }),
  create: (body: CreateFinanceEvidenceTypeInput, idempotencyKey = makeIdempotencyKey()) => apiRequest<FinanceEvidenceType>('/keuangan/jenis-bukti', { method: 'POST', body, idempotencyKey }),
  update: (record: FinanceEvidenceType, body: UpdateFinanceEvidenceTypeInput) => apiRequest<FinanceEvidenceType>(`/keuangan/jenis-bukti/${record.id}`, { method: 'PATCH', body, version: record.revision }),
  submit: (id: string, reason: string, idempotencyKey = makeIdempotencyKey()) => apiRequest<FinanceEvidenceType>(`/keuangan/jenis-bukti/${id}/ajukan`, { method: 'POST', body: { reason }, idempotencyKey }),
  activate: (id: string, reason: string, idempotencyKey = makeIdempotencyKey()) => apiRequest<FinanceEvidenceType>(`/keuangan/jenis-bukti/${id}/aktifkan`, { method: 'POST', body: { reason }, idempotencyKey }),
  reject: (id: string, reason: string, idempotencyKey = makeIdempotencyKey()) => apiRequest<FinanceEvidenceType>(`/keuangan/jenis-bukti/${id}/tolak`, { method: 'POST', body: { reason }, idempotencyKey }),
  nonactivate: (id: string, reason: string, idempotencyKey = makeIdempotencyKey()) => apiRequest<FinanceEvidenceType>(`/keuangan/jenis-bukti/${id}/nonaktifkan`, { method: 'POST', body: { reason }, idempotencyKey }),
};

export const financeEvidenceApi = {
  links: (kind: FinanceEvidenceParentKind, id: string, signal?: AbortSignal) => apiRequest<FinanceEvidenceLink[]>(`/lampiran/finance/${kind}/${id}`, { signal }),
  sources: (kind: FinanceEvidenceParentKind, id: string, sourceKind: FinanceEvidenceSourceKind, params: { q?: string; limit?: number; offset?: number } = {}, signal?: AbortSignal) => {
    const query = new URLSearchParams({ sourceKind, limit: String(params.limit ?? 10), offset: String(params.offset ?? 0) });
    if (params.q?.trim()) query.set('q', params.q.trim());
    return apiRequest<Page<FinanceEvidenceSourceOption>>(`/lampiran/finance/${kind}/${id}/sumber?${query.toString()}`, { signal });
  },
  upload: (kind: FinanceEvidenceParentKind, id: string, file: File, metadata: { evidenceTypeVersionId: string; evidenceRole: string; externalEvidenceId?: string; supersedesLinkId?: string; reason?: string }, idempotencyKey = makeIdempotencyKey()) => {
    const params = new URLSearchParams({ evidenceTypeVersionId: metadata.evidenceTypeVersionId, evidenceRole: metadata.evidenceRole });
    if (metadata.externalEvidenceId) params.set('externalEvidenceId', metadata.externalEvidenceId);
    if (metadata.supersedesLinkId) params.set('supersedesLinkId', metadata.supersedesLinkId);
    if (metadata.reason) params.set('reason', metadata.reason);
    const body = new FormData(); body.append('file', file);
    return apiRequest<FinanceEvidenceLink>(`/lampiran/finance/${kind}/${id}?${params.toString()}`, { method: 'POST', body, idempotencyKey });
  },
  createExternal: (body: CreateFinanceExternalEvidenceInput, idempotencyKey = makeIdempotencyKey()) => apiRequest<FinanceExternalEvidence>('/lampiran/finance/eksternal', { method: 'POST', body, idempotencyKey }),
  content: (kind: FinanceEvidenceParentKind, parentId: string, linkId: string) => apiBlobRequest(`/lampiran/finance/${kind}/${parentId}/${linkId}/konten`),
};

export const financeTopUpApi = {
  list: (params: URLSearchParams, signal?: AbortSignal) => apiRequest<Page<FinanceTopUp>>(`/keuangan/top-up?${params.toString()}`, { signal }),
  detail: (id: string, signal?: AbortSignal) => apiRequest<FinanceTopUp>(`/keuangan/top-up/${id}`, { signal }),
  events: (id: string, signal?: AbortSignal) => apiRequest<Array<{ id: string; sequence: number; action: string; actorId: string; reason: string; occurredAt: string }>>(`/keuangan/top-up/${id}/event`, { signal }),
  reversalEvents: (id: string, signal?: AbortSignal) => apiRequest<Array<{ id: string; sequence: number; action: string; actorId: string; reason: string; occurredAt: string }>>(`/keuangan/top-up/reversal/${id}/event`, { signal }),
  create: (body: CreateFinanceTopUpInput, idempotencyKey = makeIdempotencyKey()) => apiRequest<FinanceTopUp>('/keuangan/top-up', { method: 'POST', body, idempotencyKey }),
  update: (record: FinanceTopUp, body: CreateFinanceTopUpInput) => apiRequest<FinanceTopUp>(`/keuangan/top-up/${record.id}`, { method: 'PATCH', body, version: record.revision }),
  action: (record: FinanceTopUp, action: 'ajukan' | 'verifikasi' | 'tolak' | 'batalkan', reason: string, idempotencyKey = makeIdempotencyKey()) => apiRequest<FinanceTopUp>(`/keuangan/top-up/${record.id}/${action}`, { method: 'POST', body: { reason }, idempotencyKey, version: record.revision }),
  requestReversal: (record: FinanceTopUp, body: CreateFinanceTopUpReversalInput, idempotencyKey = makeIdempotencyKey()) => apiRequest<FinanceTopUpReversal>(`/keuangan/top-up/${record.id}/reversal`, { method: 'POST', body, idempotencyKey }),
  decideReversal: (reversal: FinanceTopUpReversal, action: 'verifikasi' | 'tolak', reason: string, idempotencyKey = makeIdempotencyKey()) => apiRequest<FinanceTopUpReversal>(`/keuangan/top-up/reversal/${reversal.id}/${action}`, { method: 'POST', body: { reason }, idempotencyKey, version: reversal.revision }),
};

export type FinancePaymentObligation = import('./generated/api').components['schemas']['FinancePaymentObligationResponseDto'];
export type FinanceWorkflowEvent = import('./generated/api').components['schemas']['FinancePaymentEventResponseDto'];

export const financePaymentApi = {
  list: (params: URLSearchParams, signal?: AbortSignal) => apiRequest<Page<FinancePayment>>(`/keuangan/payment?${params.toString()}`, { signal }),
  detail: (id: string, signal?: AbortSignal) => apiRequest<FinancePayment>(`/keuangan/payment/${id}`, { signal }),
  events: (id: string, signal?: AbortSignal) => apiRequest<FinanceWorkflowEvent[]>(`/keuangan/payment/${id}/event`, { signal }),
  reversalEvents: (id: string, signal?: AbortSignal) => apiRequest<FinanceWorkflowEvent[]>(`/keuangan/payment/reversal/${id}/event`, { signal }),
  obligation: (kind: 'SUPPLIER_INVOICE' | 'DIRECT_PURCHASE', id: string, signal?: AbortSignal) => apiRequest<FinancePaymentObligation>(`/keuangan/payment/kewajiban/${kind}/${id}`, { signal }),
  invoices: (signal?: AbortSignal) => apiRequest<Page<SupplierInvoice>>('/keuangan/invoice?limit=50&offset=0', { signal }),
  directPurchases: (signal?: AbortSignal) => apiRequest<Page<DomainRecord>>('/pengadaan/langsung?limit=50&offset=0&sort=operationalDate:desc', { signal }),
  create: (body: CreateFinancePaymentInput, idempotencyKey = makeIdempotencyKey()) => apiRequest<FinancePayment>('/keuangan/payment', { method: 'POST', body, idempotencyKey }),
  update: (record: FinancePayment, body: CreateFinancePaymentInput) => apiRequest<FinancePayment>(`/keuangan/payment/${record.id}`, { method: 'PATCH', body, version: record.revision }),
  action: (record: FinancePayment, action: 'hitung-ulang' | 'ajukan' | 'verifikasi' | 'tolak' | 'batalkan', reason: string, idempotencyKey = makeIdempotencyKey()) => apiRequest<FinancePayment>(`/keuangan/payment/${record.id}/${action}`, { method: 'POST', body: { reason }, idempotencyKey, version: record.revision }),
  requestReversal: (record: FinancePayment, body: CreateFinancePaymentReversalInput, idempotencyKey = makeIdempotencyKey()) => apiRequest<FinancePaymentReversal>(`/keuangan/payment/${record.id}/reversal`, { method: 'POST', body, idempotencyKey }),
  decideReversal: (reversal: FinancePaymentReversal, action: 'verifikasi' | 'tolak', reason: string, idempotencyKey = makeIdempotencyKey()) => apiRequest<FinancePaymentReversal>(`/keuangan/payment/reversal/${reversal.id}/${action}`, { method: 'POST', body: { reason }, idempotencyKey, version: reversal.revision }),
};

export const payrollApi = {
  list: (params: URLSearchParams, signal?: AbortSignal) => apiRequest<Page<PayrollBatch>>(`/keuangan/payroll?${params.toString()}`, { signal, cache: 'no-store' }),
  detail: (id: string, signal?: AbortSignal) => apiRequest<PayrollBatch>(`/keuangan/payroll/${id}`, { signal, cache: 'no-store' }),
  events: (id: string, signal?: AbortSignal) => apiRequest<PayrollWorkflowEvent[]>(`/keuangan/payroll/${id}/event`, { signal, cache: 'no-store' }),
  assignments: (params: URLSearchParams, signal?: AbortSignal) => apiRequest<Page<PayrollPjAssignment>>(`/keuangan/payroll/penugasan-pj?${params.toString()}`, { signal, cache: 'no-store' }),
  createAssignment: (body: CreatePayrollPjAssignmentInput, idempotencyKey = makeIdempotencyKey()) => apiRequest<PayrollPjAssignment>('/keuangan/payroll/penugasan-pj', { method: 'POST', body, idempotencyKey, cache: 'no-store' }),
  previewImport: (file: File) => { const body = new FormData(); body.append('file', file); return apiRequest<PayrollImportPreview>('/keuangan/payroll/impor-xlsx/pratinjau', { method: 'POST', body, cache: 'no-store' }); },
  settings: (signal?: AbortSignal) => apiRequest<Page<PayrollSetting>>('/keuangan/payroll/setting?limit=50&offset=0', { signal, cache: 'no-store' }),
  createSetting: (body: CreatePayrollSettingInput, idempotencyKey = makeIdempotencyKey()) => apiRequest<PayrollSetting>('/keuangan/payroll/setting/versi', { method: 'POST', body, idempotencyKey, cache: 'no-store' }),
  create: (body: CreatePayrollBatchInput, idempotencyKey = makeIdempotencyKey()) => apiRequest<PayrollBatch>('/keuangan/payroll', { method: 'POST', body, idempotencyKey, cache: 'no-store' }),
  update: (record: PayrollBatch, body: CreatePayrollBatchInput) => apiRequest<PayrollBatch>(`/keuangan/payroll/${record.id}`, { method: 'PATCH', body, version: record.revision, cache: 'no-store' }),
  action: (record: PayrollBatch, action: 'ajukan' | 'verifikasi' | 'tolak' | 'batalkan', reason: string, idempotencyKey = makeIdempotencyKey()) => apiRequest<PayrollBatch>(`/keuangan/payroll/${record.id}/${action}`, { method: 'POST', body: { reason }, idempotencyKey, version: record.revision, cache: 'no-store' }),
  corrections: (batchId: string, signal?: AbortSignal) => apiRequest<Page<PayrollCorrection>>(`/keuangan/payroll/${batchId}/koreksi?limit=50&offset=0`, { signal, cache: 'no-store' }),
  correctionEvents: (batchId: string, correctionId: string, signal?: AbortSignal) => apiRequest<PayrollWorkflowEvent[]>(`/keuangan/payroll/${batchId}/koreksi/${correctionId}/event`, { signal, cache: 'no-store' }),
  createCorrection: (batchId: string, body: CreatePayrollCorrectionInput, idempotencyKey = makeIdempotencyKey()) => apiRequest<PayrollCorrection>(`/keuangan/payroll/${batchId}/koreksi`, { method: 'POST', body, idempotencyKey, cache: 'no-store' }),
  updateCorrection: (record: PayrollCorrection, body: CreatePayrollCorrectionInput) => apiRequest<PayrollCorrection>(`/keuangan/payroll/${record.batchId}/koreksi/${record.id}`, { method: 'PATCH', body, version: record.revision, cache: 'no-store' }),
  correctionAction: (record: PayrollCorrection, action: 'ajukan' | 'verifikasi' | 'tolak' | 'batalkan', reason: string, idempotencyKey = makeIdempotencyKey()) => apiRequest<PayrollCorrection>(`/keuangan/payroll/${record.batchId}/koreksi/${record.id}/${action}`, { method: 'POST', body: { reason }, idempotencyKey, version: record.revision, cache: 'no-store' }),
  slipTemplates: (signal?: AbortSignal) => apiRequest<Page<PayrollSlipTemplate>>('/keuangan/payroll/template-slip?limit=50&offset=0&status=SEMUA', { signal, cache: 'no-store' }),
  createSlipTemplate: (body: CreatePayrollSlipTemplateInput, idempotencyKey = makeIdempotencyKey()) => apiRequest<PayrollSlipTemplate>('/keuangan/payroll/template-slip', { method: 'POST', body, idempotencyKey, cache: 'no-store' }),
  slipTemplateAction: (record: PayrollSlipTemplate, action: 'ajukan' | 'aktifkan' | 'tolak', reason: string, idempotencyKey = makeIdempotencyKey()) => apiRequest<PayrollSlipTemplate>(`/keuangan/payroll/template-slip/${record.id}/${action}`, { method: 'POST', body: { reason }, idempotencyKey, cache: 'no-store' }),
  slipReadiness: (batchId: string, signal?: AbortSignal) => apiRequest<PayrollSlipReadiness>(`/keuangan/payroll/${batchId}/slip/readiness`, { signal, cache: 'no-store' }),
  slips: (batchId: string, signal?: AbortSignal) => apiRequest<Page<PayrollSlip>>(`/keuangan/payroll/${batchId}/slip?limit=50&offset=0`, { signal, cache: 'no-store' }),
  issueSlip: (batchId: string, employeeId: string, reason: string, idempotencyKey = makeIdempotencyKey()) => apiRequest<PayrollSlip>(`/keuangan/payroll/${batchId}/slip/terbitkan`, { method: 'POST', body: { employeeId, reason }, idempotencyKey, cache: 'no-store' }),
  reissueSlip: (record: PayrollSlip, reason: string, idempotencyKey = makeIdempotencyKey()) => apiRequest<PayrollSlip>(`/keuangan/payroll/${record.batchId}/slip/${record.id}/terbit-ulang`, { method: 'POST', body: { reason }, idempotencyKey, cache: 'no-store' }),
  downloadSlip: (record: PayrollSlip) => apiBlobRequest(`/keuangan/payroll/${record.batchId}/slip/${record.id}/konten`),
};

export const protectedIdentityApi = {
  list: (subjectId: string, signal?: AbortSignal) => apiRequest<ProtectedIdentityMasked[]>(`/identitas-terlindungi/pegawai/${subjectId}`, { signal, cache: 'no-store' }),
  submit: (subjectId: string, body: { identityType: ProtectedIdentityType; value: string; effectiveFrom: string; reason: string }) =>
    apiRequest<ProtectedIdentityMasked>(`/identitas-terlindungi/pegawai/${subjectId}`, { method: 'POST', body, idempotencyKey: makeIdempotencyKey(), cache: 'no-store' }),
  decide: (id: string, action: 'setujui' | 'tolak', reason: string) =>
    apiRequest<ProtectedIdentityMasked>(`/identitas-terlindungi/${id}/${action}`, { method: 'POST', body: { reason }, idempotencyKey: makeIdempotencyKey(), cache: 'no-store' }),
  reveal: async (subjectId: string, identityType: ProtectedIdentityType, reason: string, credential: { password?: string; pin?: string }) => {
    const stepUp = await apiRequest<{ proof: string; expiresIn: number }>('/identitas-terlindungi/step-up', { method: 'POST', body: credential, cache: 'no-store', skipRefresh: true });
    return apiRequest<{ identityType: ProtectedIdentityType; value: string; expiresIn: number }>(`/identitas-terlindungi/pegawai/${subjectId}/reveal`, {
      method: 'POST', body: { identityType, reason }, headers: { 'X-Step-Up-Proof': stepUp.proof }, cache: 'no-store', skipRefresh: true,
    });
  },
};

export const payrollFinancialProfileApi = {
  list: (employeeId: string, signal?: AbortSignal) => apiRequest<PayrollFinancialProfileMasked[]>(`/keuangan/payroll/profil-keuangan/pegawai/${employeeId}`, { signal, cache: 'no-store' }),
  submit: (employeeId: string, body: { bankCode: string; bankName: string; accountNumber: string; effectiveFrom: string; reason: string }) =>
    apiRequest<PayrollFinancialProfileMasked>(`/keuangan/payroll/profil-keuangan/pegawai/${employeeId}`, { method: 'POST', body, idempotencyKey: makeIdempotencyKey(), cache: 'no-store' }),
  decide: (id: string, action: 'setujui' | 'tolak', reason: string) =>
    apiRequest<PayrollFinancialProfileMasked>(`/keuangan/payroll/profil-keuangan/${id}/${action}`, { method: 'POST', body: { reason }, idempotencyKey: makeIdempotencyKey(), cache: 'no-store' }),
  reveal: async (employeeId: string, reason: string, credential: { password?: string; pin?: string }) => {
    const stepUp = await apiRequest<{ proof: string; expiresIn: number }>('/keuangan/payroll/profil-keuangan/step-up', { method: 'POST', body: credential, cache: 'no-store', skipRefresh: true });
    return apiRequest<{ bankCode: string; bankName: string; accountNumber: string; expiresIn: number }>(`/keuangan/payroll/profil-keuangan/pegawai/${employeeId}/reveal`, {
      method: 'POST', body: { reason }, headers: { 'X-Step-Up-Proof': stepUp.proof }, cache: 'no-store', skipRefresh: true,
    });
  },
};

export const stockOpnameApi = {
  list: (params: URLSearchParams, signal?: AbortSignal) => apiRequest<Page<StockOpname>>(`/gudang/stok-opname?${params.toString()}`, { signal }),
  detail: (id: string, signal?: AbortSignal) => apiRequest<StockOpname>(`/gudang/stok-opname/${id}`, { signal }),
  create: (tanggal: string, alasan?: string, idempotencyKey = makeIdempotencyKey()) => apiRequest<StockOpname>('/gudang/stok-opname', { method: 'POST', body: { tanggal, ...(alasan ? { alasan } : {}) }, idempotencyKey }),
  count: (record: StockOpname, items: Array<{ batchId: string; jumlahFisik: string; alasanSelisih?: string }>, idempotencyKey = makeIdempotencyKey()) => apiRequest<StockOpname>(`/gudang/stok-opname/${record.id}/hitung`, { method: 'POST', body: { items }, idempotencyKey, version: record.version }),
  action: (record: StockOpname, action: 'ajukan' | 'verifikasi' | 'setujui' | 'tolak', alasan: string, idempotencyKey = makeIdempotencyKey()) => apiRequest<StockOpname>(`/gudang/stok-opname/${record.id}/${action}`, { method: 'POST', body: { alasan }, idempotencyKey, version: record.version }),
};

export const attendanceApi = {
  list: (params: URLSearchParams, signal?: AbortSignal) => apiRequest<Page<DailyAttendance>>(`/keuangan/absensi?${params.toString()}`, { signal, cache: 'no-store' }),
  summary: (periodStart: string, periodEnd: string, signal?: AbortSignal) => apiRequest<AttendanceSummary>(`/keuangan/absensi/rekap?periodStart=${periodStart}&periodEnd=${periodEnd}`, { signal, cache: 'no-store' }),
  create: (body: AttendanceRecordInput, idempotencyKey = makeIdempotencyKey()) => apiRequest<DailyAttendance>('/keuangan/absensi', { method: 'POST', body, idempotencyKey, cache: 'no-store' }),
  update: (record: DailyAttendance, body: AttendanceRecordInput) => apiRequest<DailyAttendance>(`/keuangan/absensi/${record.id}`, { method: 'PATCH', body, version: record.revision, cache: 'no-store' }),
  action: (record: DailyAttendance, action: 'ajukan' | 'verifikasi' | 'tolak' | 'batalkan', reason: string, idempotencyKey = makeIdempotencyKey()) => apiRequest<DailyAttendance>(`/keuangan/absensi/${record.id}/${action}`, { method: 'POST', body: { reason }, idempotencyKey, version: record.revision, cache: 'no-store' }),
  export: (periodStart: string, periodEnd: string) => apiBlobRequest(`/keuangan/absensi/ekspor-xlsx?periodStart=${periodStart}&periodEnd=${periodEnd}`),
};

export interface MenuCalculationInput {
  jadwalMenuId: string;
  tanggalLayanan: string;
  alokasiPorsi?: Array<{ profilPorsiId: string; jumlahPorsi: number }>;
  items?: Array<{ bahanId: string; bufferPercent?: string; bufferReason?: string; stock?: string; packageSize?: string }>;
  seasoningPercent: string;
}

export const menuCalculationApi = {
  calculate: (data: MenuCalculationInput, signal?: AbortSignal) => apiRequest<MenuCalculation>('/pengadaan/kebutuhan/hitung', { method: 'POST', body: { data }, signal }),
  save: (data: MenuCalculationInput, idempotencyKey = makeIdempotencyKey()) => apiRequest<MenuCalculation>('/pengadaan/kalkulasi-menu/snapshot', { method: 'POST', body: { data }, idempotencyKey }),
  list: (tanggal?: string, signal?: AbortSignal) => apiRequest<Page<MenuCalculation>>(`/pengadaan/kalkulasi-menu?limit=50&offset=0&sort=createdAt:desc${tanggal ? `&tanggal=${encodeURIComponent(tanggal)}` : ''}`, { signal }),
  detail: (id: string, signal?: AbortSignal) => apiRequest<MenuCalculation>(`/pengadaan/kalkulasi-menu/${id}`, { signal }),
  history: (id: string, signal?: AbortSignal) => apiRequest<MenuCalculation[]>(`/pengadaan/kalkulasi-menu/${id}/riwayat`, { signal }),
  corrections: (id: string, signal?: AbortSignal) => apiRequest<Page<MenuCostCorrection>>(`/keuangan/kalkulasi-menu/${id}/koreksi?limit=50&offset=0`, { signal }),
  uploadEvidence: async (file: File, idempotencyKey = makeIdempotencyKey()) => { const form = new FormData(); form.append('file', file); return apiRequest<{ id: string }>('/lampiran/finance', { method: 'POST', body: form, idempotencyKey }); },
  correct: (id: string, body: { koreksiBiayaExactRupiah: string; alasan: string; buktiIds: string[] }, idempotencyKey = makeIdempotencyKey()) =>
    apiRequest<MenuCostCorrection>(`/keuangan/kalkulasi-menu/${id}/koreksi`, { method: 'POST', body, idempotencyKey }),
};

export const foodCostApi = {
  list: (signal?: AbortSignal) => apiRequest<Page<FoodCostProposal>>('/perencanaan/food-cost?limit=50&offset=0', { signal }),
  bySnapshot: (snapshotKalkulasiId: string, signal?: AbortSignal) => apiRequest<Page<FoodCostProposal>>(`/perencanaan/food-cost?limit=1&offset=0&snapshotKalkulasiId=${encodeURIComponent(snapshotKalkulasiId)}`, { signal }),
  detail: (id: string, signal?: AbortSignal) => apiRequest<FoodCostProposal>(`/perencanaan/food-cost/${id}`, { signal }),
  create: (body: { snapshotKalkulasiId: string; items: Array<{ bahanId: string; hargaUsulanRupiah: string; satuanHarga: string; gramPerSatuan: string; sumberHarga: string; referensiSumber?: string; catatan?: string }> }, idempotencyKey = makeIdempotencyKey()) =>
    apiRequest<FoodCostProposal>('/perencanaan/food-cost', { method: 'POST', body, idempotencyKey }),
  period: (jadwalMenuId: string, jadwalMenuVersi: number, signal?: AbortSignal) => apiRequest<FoodCostPeriodSummary>(`/perencanaan/food-cost/periode/${jadwalMenuId}?jadwalMenuVersi=${jadwalMenuVersi}`, { signal, cache: 'no-store' }),
  submitPeriod: (jadwalMenuId: string, jadwalMenuVersi: number, idempotencyKey = makeIdempotencyKey()) => apiRequest<FoodCostPeriodSummary>(`/perencanaan/food-cost/periode/${jadwalMenuId}/ajukan`, { method: 'POST', body: { jadwalMenuVersi }, idempotencyKey, cache: 'no-store' }),
};

export const hetMappingApi = {
  list: (signal?: AbortSignal) => apiRequest<Page<HetMapping>>('/keuangan/mapping-het?limit=50&offset=0', { signal }),
  candidates: (tanggalLayanan: string, signal?: AbortSignal) => apiRequest<HetMappingCandidates>(`/keuangan/mapping-het/kandidat?tanggalLayanan=${encodeURIComponent(tanggalLayanan)}`, { signal }),
  create: (body: { bahanId: string; komoditasHet: string; satuanHet: string; wilayahHet: string; sumberHet: string; gramPerSatuan: string; berlakuDari: string; alasan: string }, idempotencyKey = makeIdempotencyKey()) =>
    apiRequest<HetMapping>('/keuangan/mapping-het', { method: 'POST', body, idempotencyKey }),
  version: (id: string, body: { bahanId: string; komoditasHet: string; satuanHet: string; wilayahHet: string; sumberHet: string; gramPerSatuan: string; berlakuDari: string; alasan: string }, idempotencyKey = makeIdempotencyKey()) =>
    apiRequest<HetMapping>(`/keuangan/mapping-het/${id}/versi`, { method: 'POST', body, idempotencyKey }),
};

export const foodCostReviewApi = {
  list: (signal?: AbortSignal) => apiRequest<Page<FoodCostProposal>>('/keuangan/review-food-cost?limit=50&offset=0', { signal }),
  weekly: (signal?: AbortSignal) => apiRequest<Page<WeeklyFoodCostReview>>('/keuangan/review-food-cost-mingguan?limit=50&offset=0', { signal }),
  detail: (id: string, signal?: AbortSignal) => apiRequest<FoodCostProposal>(`/keuangan/review-food-cost/${id}`, { signal }),
  decide: (id: string, body: { items: Array<{ bahanId: string; keputusan: FoodCostDecision; mappingId?: string; hargaDisetujuiRupiah?: string; satuanHarga?: string; gramPerSatuan?: string; sumberHarga?: string; referensiSumber?: string; alasan?: string }>; catatan?: string }, idempotencyKey = makeIdempotencyKey()) =>
    apiRequest<{ proposal: FoodCostProposal; review: NonNullable<FoodCostProposal['reviewTerbaru']> }>(`/keuangan/review-food-cost/${id}/putuskan`, { method: 'POST', body, idempotencyKey }),
  approvePeriod: (jadwalMenuId: string, jadwalMenuVersi: number, idempotencyKey = makeIdempotencyKey()) =>
    apiRequest<WeeklyFoodCostReview>(`/keuangan/review-food-cost/periode/${jadwalMenuId}/setujui`, { method: 'POST', body: { jadwalMenuVersi }, idempotencyKey, cache: 'no-store' }),
};

export const foodCostPublicationApi = {
  list: (signal?: AbortSignal) => apiRequest<Page<FoodCostPublication>>('/keuangan/food-cost-publikasi?limit=50&offset=0', { signal, cache: 'no-store' }),
  detail: (id: string, signal?: AbortSignal) => apiRequest<FoodCostPublication>(`/keuangan/food-cost-publikasi/${id}`, { signal, cache: 'no-store' }),
  buildRab: (publicationId: string, idempotencyKey = makeIdempotencyKey()) => apiRequest<FoodCostPublication>(`/keuangan/food-cost-publikasi/${publicationId}/bangun-rab-final`, { method: 'POST', idempotencyKey, cache: 'no-store' }),
  exportXlsx: (publicationId: string) => apiBlobRequest(`/keuangan/food-cost-publikasi/${publicationId}/ekspor-xlsx`),
  exportPdf: (publicationId: string) => apiBlobRequest(`/keuangan/food-cost-publikasi/${publicationId}/ekspor-pdf`),
};

function recordEnvelope(body: Record<string, unknown>) {
  const operationalDate = typeof body.tanggal === 'string' ? body.tanggal : typeof body.berlakuDari === 'string' ? body.berlakuDari : undefined;
  return { ...(operationalDate ? { operationalDate } : {}), data: body };
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.code === 'TIDAK_DIIZINKAN') return 'Anda tidak memiliki izin untuk tindakan ini.';
    if (error.code === 'KONFLIK_VERSI') return 'Data telah berubah. Muat ulang atau simpan sebagai versi baru.';
    if (error.code === 'SESI_DICABUT') return 'Sesi telah berakhir. Silakan masuk kembali.';
    return error.message;
  }
  return 'Terjadi galat. Coba lagi.';
}
