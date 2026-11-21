export function RouteContentFallback({ field = false }: { field?: boolean }) {
  return (
    <div
      className={field ? "field-route-fallback" : "route-content-fallback"}
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <span className="sr-only">
        {field ? "Memuat tugas lapangan..." : "Memuat halaman..."}
      </span>
      <div className="route-skeleton-heading">
        <i />
        <i />
      </div>
      <div className="route-skeleton-panel">
        <i />
        <i />
        <i />
        <i />
      </div>
    </div>
  );
}

export function DashboardSkeleton() {
  return (
    <div
      className="dashboard-skeleton"
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <span className="sr-only">Memuat indikator...</span>
      <div className="skeleton-kpi-grid">
        {Array.from({ length: 3 }, (_, index) => (
          <i key={index} />
        ))}
      </div>
      <div className="skeleton-dashboard-grid">
        <i />
        <i />
      </div>
    </div>
  );
}

export function TableSkeleton({
  rows = 5,
  columns = 4,
}: {
  rows?: number;
  columns?: number;
}) {
  return (
    <div
      className="table-skeleton"
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <span className="sr-only">Memuat data...</span>
      <div
        className="table-skeleton-row header"
        style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
      >
        {Array.from({ length: columns }, (_, index) => (
          <i key={index} />
        ))}
      </div>
      {Array.from({ length: rows }, (_, row) => (
        <div
          className="table-skeleton-row"
          style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
          key={row}
        >
          {Array.from({ length: columns }, (_, column) => (
            <i key={column} />
          ))}
        </div>
      ))}
    </div>
  );
}
