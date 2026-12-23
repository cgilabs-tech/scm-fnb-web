import { SearchableSelect } from './ui/SearchableSelect';
export function Pagination({ total, limit, offset, onChange, onLimit }: { total: number; limit: number; offset: number; onChange: (offset: number) => void; onLimit: (limit: number) => void }) {
  const page = Math.floor(offset / limit) + 1;
  const pages = Math.max(1, Math.ceil(total / limit));
  const from = total === 0 ? 0 : offset + 1;
  const to = Math.min(offset + limit, total);
  return <nav className="pagination" aria-label="Paginasi daftar">
    <span>Menampilkan <strong>{from}-{to}</strong> dari <strong>{total}</strong> data</span>
    <div className="pagination-actions">
      <label>Baris <SearchableSelect aria-label="Baris per halaman" value={limit} onChange={(event) => onLimit(Number(event.target.value))}>{[10, 25, 50].map((size) => <option key={size}>{size}</option>)}</SearchableSelect></label>
      <button aria-label="Halaman sebelumnya" disabled={page <= 1} onClick={() => onChange(Math.max(0, offset - limit))}>‹</button>
      <span className="page-number">{page} / {pages}</span>
      <button aria-label="Halaman berikutnya" disabled={page >= pages} onClick={() => onChange(offset + limit)}>›</button>
    </div>
  </nav>;
}
