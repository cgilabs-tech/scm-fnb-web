import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useSession } from '../lib/session';
import { AppShell } from './AppShell';

const { logout } = vi.hoisted(() => ({ logout: vi.fn() }));
vi.mock('../lib/api', async (importOriginal) => {
  const original = await importOriginal<typeof import('../lib/api')>();
  const navigation = { revision: 1, landingRouteKey: 'dashboard', items: [{ key: 'dashboard', label: 'Dashboard', routeKey: 'dashboard', iconKey: 'dashboard', placement: 'MAIN', sortOrder: 10, children: [] }] };
  return { ...original, apiRequest: vi.fn().mockResolvedValue({ belumDibaca: 0 }), authApi: { ...original.authApi, logout, navigation: vi.fn().mockResolvedValue(navigation) } };
});

describe('AppShell mobile navigation', () => {
  beforeEach(() => {
    vi.stubGlobal('matchMedia', vi.fn().mockReturnValue({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    useSession.setState({
      accessToken: 'token',
      user: { id: 'ks', name: 'Kepala SCM', username: 'ks', role: 'KS', permissions: { dashboard: ['V'], pengguna: ['V'] } },
    });
    logout.mockReset();
    logout.mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  afterAll(() => useSession.getState().clear());

  it('membuat menu tertutup inert lalu memulihkan focus setelah Escape', async () => {
    const user = userEvent.setup();
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter><Routes><Route element={<AppShell />}><Route index element={<h1>Konten</h1>} /></Route></Routes></MemoryRouter></QueryClientProvider>);

    const trigger = screen.getByRole('button', { name: 'Buka menu' });
    const sidebar = document.getElementById('app-sidebar') as HTMLElement & { inert: boolean };
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(sidebar).toHaveAttribute('aria-hidden', 'true');
    expect(sidebar.inert).toBe(true);

    await user.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(sidebar).not.toHaveAttribute('aria-hidden');
    expect(sidebar.inert).toBe(false);
    expect(screen.getByRole('link', { name: 'Dashboard' })).toHaveFocus();

    await user.keyboard('{Escape}');
    await waitFor(() => expect(trigger).toHaveFocus());
    expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(sidebar.inert).toBe(true);
  });

  it('mencari hanya menu akun ini lewat keyboard dan tidak memindahkan halaman saat hasil kosong', async () => {
    const user = userEvent.setup();
    render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><Routes><Route element={<AppShell />}><Route index element={<h1>Konten</h1>} /></Route></Routes></MemoryRouter></QueryClientProvider>);
    await screen.findByText('Dashboard', { selector: 'nav span' });
    await user.keyboard('{Control>}k{/Control}');
    const input = await screen.findByRole('searchbox');
    await user.type(input, 'penerimaan{Enter}');
    expect(screen.getByText(/Menu tidak ditemukan/)).toBeInTheDocument();
    await user.clear(input);
    await user.type(input, 'DASH{Enter}');
    await waitFor(() => expect(screen.queryByRole('searchbox')).not.toBeInTheDocument());
    expect(screen.getByRole('heading', { name: 'Konten' })).toBeInTheDocument();
  });

  it('menyembunyikan konten akun segera saat sesi berakhir sebelum perpindahan rute', () => {
    render(<QueryClientProvider client={new QueryClient()}><MemoryRouter><AppShell /></MemoryRouter></QueryClientProvider>);
    expect(screen.getByRole('button', { name: 'Kepala SCM Kepala SPPG' })).toBeInTheDocument();
    act(() => useSession.getState().clear());
    expect(screen.queryByText('Kepala SCM')).not.toBeInTheDocument();
    expect(screen.queryByRole('main')).not.toBeInTheDocument();
  });

  it('logout membersihkan sesi dan membuka halaman login', async () => {
    const user = userEvent.setup();
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter><Routes><Route path="/login" element={<h1>Masuk kembali</h1>} /><Route element={<AppShell />}><Route index element={<h1>Konten</h1>} /></Route></Routes></MemoryRouter></QueryClientProvider>);

    const account = screen.getByRole('button', { name: 'Kepala SCM Kepala SPPG' });
    expect(account).toHaveAttribute('aria-expanded', 'false');
    await user.click(account);
    expect(account).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('link', { name: /Profil saya/ })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Logout/ }));

    await waitFor(() => expect(logout).toHaveBeenCalledTimes(1));
    expect(await screen.findByRole('heading', { name: 'Masuk kembali' })).toBeInTheDocument();
    expect(useSession.getState().user).toBeNull();
    expect(useSession.getState().accessToken).toBeNull();
  });

  it('menu akun dapat ditutup dengan Escape dan mengembalikan focus', async () => {
    const user = userEvent.setup();
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter><Routes><Route element={<AppShell />}><Route index element={<h1>Konten</h1>} /></Route></Routes></MemoryRouter></QueryClientProvider>);
    const account = screen.getByRole('button', { name: 'Kepala SCM Kepala SPPG' });

    await user.click(account);
    expect(screen.getByRole('dialog', { name: 'Menu akun' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Profil saya/ })).toHaveFocus();
    await user.keyboard('{Escape}');

    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Menu akun' })).not.toBeInTheDocument());
    expect(account).toHaveFocus();
  });

  it('tidak menampilkan akses mode lapangan ketika fitur dinonaktifkan', () => {
    render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter><Routes><Route element={<AppShell />}><Route index element={<h1>Konten</h1>} /></Route></Routes></MemoryRouter></QueryClientProvider>);
    expect(screen.queryByRole('link', { name: 'Buka mode lapangan' })).not.toBeInTheDocument();
  });
});
