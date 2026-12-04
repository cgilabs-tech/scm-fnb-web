import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { DashboardSkeleton, RouteContentFallback, TableSkeleton } from './RouteLoading';

describe('route loading visuals', () => {
  it('memberi fallback lokal desktop dan field dengan status accessible', () => {
    const view = render(<RouteContentFallback />);
    expect(screen.getByRole('status')).toHaveTextContent('Memuat halaman');
    expect(screen.getByRole('status')).toHaveAttribute('aria-busy', 'true');

    view.rerender(<RouteContentFallback field />);
    expect(screen.getByRole('status')).toHaveTextContent('Memuat tugas lapangan');
    expect(screen.getByRole('status')).toHaveClass('field-route-fallback');
  });

  it('menyediakan skeleton dashboard dan tabel tanpa data palsu', () => {
    const view = render(<DashboardSkeleton />);
    expect(screen.getByRole('status')).toHaveTextContent('Memuat indikator');
    expect(view.container.querySelectorAll('.skeleton-kpi-grid > i')).toHaveLength(6);

    view.rerender(<TableSkeleton rows={4} columns={3} />);
    expect(screen.getByRole('status')).toHaveTextContent('Memuat data');
    expect(view.container.querySelectorAll('.table-skeleton-row')).toHaveLength(5);
  });
});
