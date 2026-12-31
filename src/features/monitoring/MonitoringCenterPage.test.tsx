import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { formatMoney } from '../../shared/format';
import { MonitoringCenterPage } from './MonitoringCenterPage';

const finance = {
  total: 3, penerimaanRupiah: 10000, pengeluaranRupiah: 35000, pembalikanMasukRupiah: 0,
  pembalikanKeluarRupiah: 10000, perubahanSaldoRupiah: -25000, nilaiRupiah: 25000, jumlahRiwayatLama: 1,
};

function report(keuangan: Record<string, number>, weekly: Record<string, unknown> = {}) {
  const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
    const path = String(url);
    const data = path.includes('laporan-harian') ? {
      tanggal: path.split('tanggal=')[1], pengadaan: {}, penerimaan: {}, suhu: {}, distribusi: {}, sisaPangan: {}, keuangan,
    } : { harian: [], dari: '2026-12-23', sampai: '2026-12-30', ...weekly };
    return new Response(JSON.stringify(data), { status: 200 });
  });
  render(<QueryClientProvider client={new QueryClient()}><MonitoringCenterPage mode="reports" /></QueryClientProvider>);
  return fetchMock;
}

describe('laporan harian keuangan', () => {
  afterEach(() => vi.restoreAllMocks());

  it('menampilkan arus kas, pembalikan dan belanja neto untuk tanggal akhir pilihan', async () => {
    const fetchMock = report(finance);
    await screen.findByText('Belanja neto');
    fireEvent.change(screen.getByLabelText('Sampai'), { target: { value: '2026-12-30' } });
    await screen.findByText('Belanja neto');
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('laporan-harian?tanggal=2026-12-30'))).toBe(true);
    expect(within(screen.getByText('Belanja neto').parentElement!).getByText(formatMoney(25000).replace(/\s/g, ' '))).toBeVisible();
    expect(within(screen.getByText('Perubahan saldo').parentElement!).getByText(formatMoney(-25000).replace(/\s/g, ' '))).toBeVisible();
    expect(screen.getByText(/3 mutasi buku besar.*1 transaksi lama/)).toBeVisible();
    expect(screen.getByText(/Termasuk pembalikan top-up/)).toBeVisible();
  });

  it('tidak menampilkan nominal semu untuk pengguna tanpa akses Keuangan', async () => {
    report({});
    await screen.findByText('Pengiriman per hari');
    expect(screen.queryByText('Belanja neto')).not.toBeInTheDocument();
    expect(screen.queryByText('Perubahan saldo')).not.toBeInTheDocument();
    expect(screen.queryByText('Keuangan mingguan')).not.toBeInTheDocument();
  });

  it('menampilkan dua minggu dan tidak mengarang sisa anggaran yang belum final', async () => {
    report(finance, { aksesAnggaran: true, keuangan: [{ awalMinggu: '2026-12-21', ...finance }], anggaran: [
      { awalMinggu: '2026-12-21', status: 'DIBLOKIR_PEMBULATAN', jumlahPublikasi: 2, jumlahRabFinal: 1, realisasiRupiah: 3000, anggaranRupiah: null, sisaRupiah: null },
      { awalMinggu: '2026-12-28', status: 'FINAL', jumlahPublikasi: 1, jumlahRabFinal: 1, realisasiRupiah: 3000, anggaranRupiah: 5000, sisaRupiah: 2000 },
    ] });
    const weekly = within(await screen.findByRole('region', { name: 'Keuangan mingguan' }));
    expect(weekly.getAllByRole('heading', { level: 3 })).toHaveLength(2);
    expect(weekly.getByText(/RAB final belum lengkap/)).toBeVisible();
    expect(weekly.getAllByText('Sisa anggaran')).toHaveLength(1);
    expect(weekly.getByText('Belanja neto minggu ini')).toBeVisible();
  });

  it('menolak tanggal terbalik dan memuat ulang rentang yang sudah valid', async () => {
    const fetchMock = report(finance);
    await screen.findByText('Belanja neto');
    fireEvent.change(screen.getByLabelText('Dari'), { target: { value: '2027-01-07' } });
    expect(screen.getByRole('alert')).toHaveTextContent('Tanggal Dari');
    expect(screen.queryByText('Belanja neto')).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Sampai'), { target: { value: '2027-01-11' } });
    await screen.findByText('Belanja neto');
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('laporan-mingguan?dari=2027-01-07&sampai=2027-01-11'))).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Minggu lalu' }));
    const start = Date.parse((screen.getByLabelText('Dari') as HTMLInputElement).value);
    const end = Date.parse((screen.getByLabelText('Sampai') as HTMLInputElement).value);
    expect(new Date(start).getUTCDay()).toBe(1);
    expect(end - start).toBe(6 * 86400000);
  });
});
