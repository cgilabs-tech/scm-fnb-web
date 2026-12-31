import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import * as api from '../../lib/api';
import { PayrollHandover } from './PayrollHandover';

afterEach(() => vi.restoreAllMocks());
const item = { name: 'Relawan Uji', employeeId: 'relawan', amount: 125000, period: '2026-09-01 - 2026-09-11', position: 'Pemorsian', documentHash: 'a'.repeat(64), handoverId: 'serah', slipId: 'slip', consentText: 'Saya menerima uang dan slip upah sesuai rincian ini.' };
async function open(status: string, record: boolean, confirm: boolean) {
  const request = vi.spyOn(api, 'apiRequest').mockResolvedValue({ items: [{ ...item, status }], permissions: { record, confirm } });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><PayrollHandover batchId="uji" /></QueryClientProvider>);
  await userEvent.click(screen.getByText('Penyerahan uang & slip'));
  await screen.findByText(/Relawan Uji/);
  return request;
}
it('hanya menampilkan konfirmasi untuk petugas yang berizin dan tidak meminta tanda tangan ulang', async () => {
  const request = await open('MENUNGGU_KONFIRMASI', false, true);
  expect(screen.queryByText('Tanda tangan di layar')).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Konfirmasi sudah dibayar' }));
  const dialog = await screen.findByRole('dialog');
  expect(within(dialog).getByText(/125.000/)).toBeVisible();
  request.mockResolvedValueOnce({ status: 'DIBAYAR' }).mockResolvedValueOnce({ items: [{ ...item, status: 'DIBAYAR' }], permissions: { record: false, confirm: true } });
  await userEvent.click(within(dialog).getByRole('button', { name: 'Konfirmasi sudah dibayar' }));
  expect(await screen.findByText('Dibayar')).toBeVisible();
  expect(request).toHaveBeenCalledWith('/keuangan/payroll/uji/penyerahan/konfirmasi', expect.objectContaining({ body: { handoverId: 'serah', documentHash: item.documentHash } }));
});
it('menyembunyikan konfirmasi jika hanya boleh mencatat penyerahan', async () => {
  await open('MENUNGGU_KONFIRMASI', true, false);
  expect(screen.queryByText('Konfirmasi sudah dibayar')).not.toBeInTheDocument();
});
it('akses baca saja tidak dapat mencatat penyerahan atau mengonfirmasi pembayaran', async () => {
  await open('SIAP_DISERAHKAN', false, false);
  expect(screen.getByText('Siap diserahkan')).toBeVisible();
  expect(screen.queryByRole('button')).not.toBeInTheDocument();
});
it('mempertahankan persetujuan dan kunci permintaan saat mencoba lagi setelah gangguan jaringan', async () => {
  const request = await open('SIAP_DISERAHKAN', true, false);
  await userEvent.click(screen.getByText('Sudah ditandatangani di kertas'));
  const dialog = await screen.findByRole('dialog');
  const submit = within(dialog).getByRole('button', { name: 'Simpan tanda terima' });
  const consent = within(dialog).getByRole('checkbox');
  await userEvent.click(consent);
  request.mockRejectedValueOnce(new Error('Jaringan terputus'));
  await userEvent.click(submit);
  await within(dialog).findByRole('alert');
  expect(consent).toBeChecked();
  request.mockResolvedValueOnce({ status: 'MENUNGGU_KONFIRMASI' }).mockResolvedValueOnce({ items: [{ ...item, status: 'MENUNGGU_KONFIRMASI' }], permissions: { record: true, confirm: false } });
  await userEvent.click(submit);
  await screen.findByText('Menunggu konfirmasi pembayaran');
  const posts = request.mock.calls.filter(([, options]) => options?.method === 'POST');
  expect(posts).toHaveLength(2);
  expect(posts[0][1]?.idempotencyKey).toBeTruthy();
  expect(posts[1][1]?.idempotencyKey).toEqual(posts[0][1]?.idempotencyKey);
});
it('memerlukan persetujuan untuk tanda terima kertas dan tidak mengirim pembayaran', async () => {
  const request = await open('SIAP_DISERAHKAN', true, false);
  await userEvent.click(screen.getByText('Sudah ditandatangani di kertas'));
  const dialog = await screen.findByRole('dialog');
  const submit = within(dialog).getByRole('button', { name: 'Simpan tanda terima' });
  expect(submit).toBeDisabled();
  await userEvent.click(within(dialog).getByRole('checkbox'));
  request.mockResolvedValueOnce({ status: 'MENUNGGU_KONFIRMASI' }).mockResolvedValueOnce({ items: [{ ...item, status: 'MENUNGGU_KONFIRMASI' }], permissions: { record: true, confirm: false } });
  await userEvent.click(submit);
  expect(await screen.findByText('Menunggu konfirmasi pembayaran')).toBeVisible();
  expect(request).toHaveBeenCalledWith('/keuangan/payroll/uji/penyerahan', expect.objectContaining({ body: expect.objectContaining({ method:'KERTAS', consent:true }) }));
});
