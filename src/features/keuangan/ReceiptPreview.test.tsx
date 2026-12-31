import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import * as api from '../../lib/api';
import { useSession } from '../../lib/session';
import { LocationIncentive } from './LocationIncentive';
import { loadVolunteers, PayrollReceipt } from './ReceiptPreview';

afterEach(() => { vi.restoreAllMocks(); useSession.getState().clear(); });
const client = () => new QueryClient({ defaultOptions: { queries: { retry: false } } });

it('mengambil seluruh relawan dengan filter server sebelum paginasi', async () => {
  const request = vi.spyOn(api, 'apiRequest').mockResolvedValueOnce({ items: Array.from({ length: 50 }, (_, i) => ({ id: `${i}` })), total: 51 })
    .mockResolvedValueOnce({ items: [{ id: '50' }], total: 51 });
  const result = await loadVolunteers(new AbortController().signal);
  expect(result.items).toHaveLength(51);
  expect(request.mock.calls.map(([path]) => path)).toEqual(['/master/pegawai?jenisTenaga=RELAWAN&limit=50&offset=0', '/master/pegawai?jenisTenaga=RELAWAN&limit=50&offset=50']);
});

it('tidak menampilkan opsi cetak sebelum nominatif terbaru tersedia', async () => {
  const request = vi.spyOn(api, 'apiRequest').mockRejectedValue(new Error('Koreksi masih aktif'));
  render(<QueryClientProvider client={client()}><PayrollReceipt batchId="uji" /></QueryClientProvider>);
  expect(request).not.toHaveBeenCalled();
  await userEvent.click(screen.getByText('Tanda terima relawan'));
  expect(await screen.findByRole('alert')).toBeVisible();
  expect(screen.queryByText('Unduh PDF untuk dicetak')).not.toBeInTheDocument();
});

it('hanya menampilkan PIC untuk akses baca master tanpa izin keuangan', async () => {
  useSession.getState().setSession('uji', { id: 'uji', name: 'Uji', username: 'uji', role: 'PG', permissions: { master: ['V'] } });
  const request = vi.spyOn(api, 'apiRequest').mockResolvedValue({ current: { id: 'pic', name: 'PIC Uji', date: '2026-01-01', hasAccount: false }, history: [] });
  render(<QueryClientProvider client={client()}><LocationIncentive locationId="lokasi" /></QueryClientProvider>);
  await userEvent.click(screen.getByText('Penanggung jawab & kuitansi insentif PIC'));
  expect(await screen.findByText(/PIC Uji/)).toBeVisible();
  expect(request).toHaveBeenCalledTimes(1);
  expect(screen.queryByText('Tambah PIC')).not.toBeInTheDocument();
  expect(screen.queryByText('Simpan draf')).not.toBeInTheDocument();
});
