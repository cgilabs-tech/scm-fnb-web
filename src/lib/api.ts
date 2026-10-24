import type { ApiErrorBody, AuthResponse, DomainRecord, Page, RbacMatrix, RbacResource, Role, PermissionCode } from './contract';
import { queryClient } from './query-client';
import { useSession } from './session';

const API_BASE = `${import.meta.env.VITE_API_ORIGIN ?? ''}/api/v1`;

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
  const promise = fetch(`${API_BASE}/auth/refresh`, { method: 'POST', credentials: 'include' })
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

export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}, retried = false): Promise<T> {
  const { body, idempotencyKey, version, skipRefresh, headers, ...init } = options;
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
  if (response.status === 401 && !skipRefresh && !retried && !path.startsWith('/auth/')) {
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

export function makeIdempotencyKey(): string { return crypto.randomUUID(); }

export const authApi = {
  login: (username: string, password: string) => apiRequest<AuthResponse>('/auth/login', { method: 'POST', body: { username, password }, skipRefresh: true }),
  pin: (username: string, pin: string) => apiRequest<AuthResponse>('/auth/pin', { method: 'POST', body: { username, pin, deviceId: import.meta.env.VITE_DEVICE_ID ?? 'browser' }, skipRefresh: true }),
  logout: () => apiRequest<void>('/auth/logout', { method: 'POST', skipRefresh: true }),
  refresh: () => apiRequest<AuthResponse>('/auth/refresh', { method: 'POST', skipRefresh: true }),
};

export const rbacApi = {
  matrix: (signal?: AbortSignal) => apiRequest<RbacMatrix>('/fondasi/rbac', { signal }),
  roles: (signal?: AbortSignal) => apiRequest<Array<{ code: Role; nama: string; aktif: boolean }>>('/fondasi/peran', { signal }),
  update: (changes: Array<{ role: Role; resource: RbacResource; permission: PermissionCode }>, reason: string) =>
    apiRequest<RbacMatrix>('/fondasi/rbac', { method: 'PATCH', body: { changes, reason } }),
};

export const resourceApi = {
  list: (endpoint: string, params: URLSearchParams, signal?: AbortSignal) =>
    apiRequest<Page<DomainRecord>>(`${endpoint}?${params.toString()}`, { signal }),
  detail: (endpoint: string, id: string, signal?: AbortSignal) => apiRequest<DomainRecord>(`${endpoint}/${id}`, { signal }),
  history: (endpoint: string, id: string, signal?: AbortSignal) => apiRequest<DomainRecord[]>(`${endpoint}/${id}/riwayat`, { signal }),
  poReceiptProgress: (id: string, signal?: AbortSignal) => apiRequest<{ items: DomainRecord[] }>(`/pengadaan/po/${id}/progres-penerimaan`, { signal }),
  timeline: (endpoint:string,id:string,signal?:AbortSignal)=>apiRequest<Record<string,unknown[]>>(`${endpoint}/${id}/timeline`,{signal}),
  receiptQc: (id: string) => apiRequest<DomainRecord>(`/gudang/penerimaan/${id}/qc`),
  create: (endpoint: string, body: Record<string, unknown>, idempotencyKey = makeIdempotencyKey(), direct = false) =>
    apiRequest<DomainRecord>(endpoint, { method: 'POST', body: direct ? body : recordEnvelope(body), idempotencyKey, version: typeof body.poVersion === 'number' ? body.poVersion : typeof body.poVersion === 'string' ? Number(body.poVersion) : undefined }),
  updateSingleton: (endpoint: string, body: Record<string, unknown>) =>
    apiRequest<DomainRecord>(endpoint, { method: 'PATCH', body: { data: body }, idempotencyKey: makeIdempotencyKey() }),
  action: (endpoint: string, id: string, action: string, body: Record<string, unknown> = {}) =>
    apiRequest<DomainRecord>(`${endpoint}/${id}/${action}`, { method: 'POST', body: Object.fromEntries(Object.entries(body).filter(([key]) => key !== 'parentVersion')), idempotencyKey: makeIdempotencyKey(), version: typeof body.parentVersion === 'number' ? body.parentVersion : undefined }),
  customAction: (path: string, body: Record<string, unknown>) => apiRequest<DomainRecord>(path, { method: 'POST', body: Object.fromEntries(Object.entries(body).filter(([name]) => name !== 'parentVersion')), idempotencyKey: makeIdempotencyKey(), version: typeof body.parentVersion === 'number' ? body.parentVersion : undefined }),
  version: (endpoint: string, id: string, body: Record<string, unknown>) => apiRequest<DomainRecord>(`${endpoint}/${id}/versi`, { method: 'POST', body: recordEnvelope(body), idempotencyKey: makeIdempotencyKey() }),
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
