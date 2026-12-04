import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useSystemStatus } from './useSystemStatus';

const { ready } = vi.hoisted(() => ({ ready: vi.fn() }));
vi.mock('../lib/api', async (importOriginal) => {
  const original = await importOriginal<typeof import('../lib/api')>();
  return { ...original, systemApi: { ready } };
});

function StatusProbe() {
  const { status } = useSystemStatus();
  return <span>{status}</span>;
}

function renderStatus() {
  return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } })}><StatusProbe /></QueryClientProvider>);
}

describe('useSystemStatus', () => {
  beforeEach(() => {
    ready.mockReset();
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
  });

  afterEach(() => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
  });

  it('menampilkan sistem tersedia setelah readiness API berhasil', async () => {
    ready.mockResolvedValue({ status: 'ok', database: 'ok', redis: 'ok', timestamp: '2026-11-19T03:00:00.000Z' });
    renderStatus();
    expect(screen.getByText('MEMERIKSA')).toBeInTheDocument();
    expect(await screen.findByText('TERSEDIA')).toBeInTheDocument();
  });

  it('membedakan perangkat offline dari gangguan server', async () => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: false });
    const view = renderStatus();
    expect(screen.getByText('OFFLINE')).toBeInTheDocument();
    expect(ready).not.toHaveBeenCalled();

    view.unmount();
    Object.defineProperty(navigator, 'onLine', { configurable: true, value: true });
    ready.mockRejectedValue(new Error('server unavailable'));
    renderStatus();
    await waitFor(() => expect(screen.getByText('GANGGUAN')).toBeInTheDocument());
  });
});
