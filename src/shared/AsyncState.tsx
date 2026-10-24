import { errorMessage } from '../lib/api';

export function LoadingState({ label = 'Memuat data' }: { label?: string }) {
  return <div className="state-card loading-state" role="status" aria-live="polite"><span className="spinner" /> <span>{label}...</span></div>;
}

export function EmptyState({ title = 'Belum ada data', detail = 'Data akan tampil setelah dicatat.' }: { title?: string; detail?: string }) {
  return <div className="state-card empty-state"><span className="empty-mark" aria-hidden="true">0</span><strong>{title}</strong><span>{detail}</span></div>;
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const traceId = error && typeof error === 'object' && 'traceId' in error ? String(error.traceId ?? '') : '';
  return <div className="state-card error-state" role="alert"><strong>Data belum dapat ditampilkan</strong><span>{errorMessage(error)}</span>{traceId && <small>Referensi dukungan: {traceId}</small>}{onRetry && <button className="button" onClick={onRetry}>Coba lagi</button>}</div>;
}
