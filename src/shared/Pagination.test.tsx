import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { EmptyState, ErrorState, LoadingState } from './AsyncState';
import { Pagination } from './Pagination';

describe('pagination and UI states', () => {
  it('shows the server-visible range and requests the next offset', async () => {
    const onChange = vi.fn();
    render(<Pagination total={47} limit={10} offset={10} onChange={onChange} onLimit={vi.fn()} />);
    expect(screen.getByText(/11-20/)).toBeInTheDocument();
    expect(screen.getByText(/47/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Halaman berikutnya' }));
    expect(onChange).toHaveBeenCalledWith(20);
  });

  it('disables impossible page transitions', () => {
    render(<Pagination total={3} limit={10} offset={0} onChange={vi.fn()} onLimit={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Halaman sebelumnya' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Halaman berikutnya' })).toBeDisabled();
  });

  it('renders loading, empty, and safe error states deliberately', () => {
    const { rerender } = render(<LoadingState />);
    expect(screen.getByRole('status')).toHaveTextContent('Memuat data');
    rerender(<EmptyState />);
    expect(screen.getByText('Belum ada data')).toBeInTheDocument();
    rerender(<ErrorState error={new Error('raw payload')} />);
    expect(screen.getByRole('alert')).not.toHaveTextContent('raw payload');
  });
});
