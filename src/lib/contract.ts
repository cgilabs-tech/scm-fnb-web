import type { paths as GeneratedPaths } from './generated/api';

export type ApiPaths = GeneratedPaths;

// Temporary contract boundary. Replace this module with generated OpenAPI types when available.
export type Role = 'KS' | 'PG' | 'PK' | 'GD' | 'TM' | 'AL' | 'PY';
export type PermissionCode = 'V' | 'I' | 'K' | 'A' | 'U' | 'IK' | 'X';
export type Action = 'view' | 'input' | 'verify' | 'approve' | 'configure';
export type RbacResource = 'master' | 'resep' | 'menu' | 'pembelian' | 'langsung' | 'penerimaan' | 'gudang' | 'produksi' | 'persiapanQc' | 'sampel' | 'distribusi' | 'sisaPangan' | 'keuangan' | 'rab' | 'dashboard' | 'pembinaan' | 'setting' | 'pengguna' | 'audit' | 'pegawai';
export type RolePermissions = Record<RbacResource, PermissionCode>;
export type RbacMatrix = Record<RbacResource, Record<Role, PermissionCode>>;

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

export interface Page<T> {
  items: T[];
  total: number;
  limit: number;
  offset: number;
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
  actionQueue?: DomainRecord[];
  budgetDays?: DomainRecord[];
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
