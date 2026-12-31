import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import type { DashboardResponse } from '../../lib/contract';
import { useSession } from '../../lib/session';
import { DashboardPage } from './DashboardPage';

const dashboard: DashboardResponse = {
  date: '2026-11-23',
  indicators: [
    { key: 'portions', label: 'Porsi', value: '1241/1250', status: 'TERSEDIA', tone: 'warn' },
    { key: 'temperatureCompliance', label: 'Ketepatan suhu', value: '2/3', status: 'TERSEDIA', tone: 'bad' },
  ],
  actionQueue: [
    { id: 'po-1', jenis: 'PURCHASE_ORDER', ringkas: 'PO-001', peringatan: 'MENUNGGU_PERSETUJUAN', route: '/pengadaan/po' },
    { id: 'menu-1', jenis: 'MENU', ringkas: 'Menu Senin', peringatan: 'MENUNGGU_PERSETUJUAN', route: '/perencanaan/menu' },
    { id: 'recipe-1', jenis: 'RESEP', ringkas: 'Resep Nasi Putih', peringatan: 'MENUNGGU_PERSETUJUAN', route: '/perencanaan/resep' },
    { id: 'qc-1', jenis: 'KOREKSI_QC', ringkas: 'Selisih stok', peringatan: 'DAMPAK_STOK', route: '/gudang/koreksi-qc' },
  ],
  notificationCount: 4,
  operationalIndicators: [
    { key: 'poUnreceived', label: 'PO belum diterima', value: 2, route: '/pengadaan/po?statusPenerimaan=BELUM' },
    { key: 'poPartial', label: 'PO diterima sebagian', value: 1, route: '/pengadaan/po?statusPenerimaan=SEBAGIAN' },
    { key: 'waitingQc', label: 'Menunggu QC', value: 1, route: '/gudang/penerimaan?statusQc=MENUNGGU_QC' },
    { key: 'openClaims', label: 'Klaim terbuka', value: 2, route: '/gudang/klaim?status=MENUNGGU_PENGGANTIAN' },
    { key: 'overdueClaims', label: 'Klaim lewat tenggat', value: 1, route: '/gudang/klaim?overdue=true' },
    { key: 'qcCorrections', label: 'Koreksi QC menunggu KS', value: 0, route: '/gudang/koreksi-qc?status=MENUNGGU_PERSETUJUAN' },
    { key: 'overReceipt', label: 'Penerimaan berlebih', value: 1, route: '/pengadaan/po?statusPenerimaan=MELEBIHI' },
    { key: 'closedUnpaid', label: 'PO ditutup belum lunas', value: 0, route: '/pengadaan/po?statusPembayaran=BELUM' },
  ],
  budgetDays: [
    { id: 'budget-1', tanggal: '2026-11-23', hari: 'SENIN', anggaranRupiah: 3_500_000, realisasiRupiah: 2_360_000, status: 'SESUAI' },
  ],
};

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(<QueryClientProvider client={client}><MemoryRouter><DashboardPage /></MemoryRouter></QueryClientProvider>);
}

describe('DashboardPage', () => {
  afterEach(() => { vi.restoreAllMocks(); useSession.getState().clear(); });

  it('menampilkan KPI, antrean, anggaran, dan risiko dari server', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify(dashboard), { status: 200 }));
    renderPage();

    expect(screen.getByRole('status')).toHaveTextContent('Memuat indikator');
    expect(await screen.findByText('1.241 / 1.250')).toBeVisible();
    expect(screen.getByText('Pusat kendali dapur')).toBeVisible();
    expect(within(screen.getByLabelText('Briefing operasional')).getByText('Ada yang lewat tenggat')).toBeVisible();
    expect(screen.getByRole('navigation', { name: 'Bagian dashboard' })).toBeVisible();
    expect(screen.getByText('Tanggal operasional')).toBeVisible();
    expect(screen.getByText('Ketepatan suhu')).toBeVisible();
    const queue = screen.getByRole('region', { name: 'Yang perlu ditangani' });
    expect(within(queue).getByText('Mulai dari sini')).toBeVisible();
    expect(within(queue).getByText('Berikutnya')).toBeVisible();
    expect(within(queue).getAllByText('Menunggu persetujuan')).toHaveLength(4);
    expect(within(queue).getByText('Dampak stok')).toBeVisible();
    expect(within(queue).getByRole('link', { name: 'Buka PO: PO-001' })).toHaveAttribute('href', '/pengadaan/po?detail=po-1');
    expect(within(queue).getByRole('link', { name: 'Buka menu: Menu Senin' })).toHaveAttribute('href', '/perencanaan/menu?detail=menu-1');
    const recipeAction = screen.getByRole('link', { name: 'Buka resep: Resep Nasi Putih' });
    expect(recipeAction).toHaveAttribute('href', '/perencanaan/resep?detail=recipe-1');
    expect(recipeAction).toHaveTextContent('Buka');
    expect(screen.getByText(/2\.360\.000/)).toBeVisible();
    expect(screen.getByRole('link', { name: '2 PO belum diterima, buka daftar terfilter' })).toHaveAttribute('href', '/pengadaan/po?statusPenerimaan=BELUM');
    const operations = screen.getByRole('region', { name: 'Posisi operasional aktif' });
    expect(within(operations).getByRole('heading', { name: 'Alur penerimaan' })).toBeVisible();
    expect(within(operations).getByRole('heading', { name: 'Perlu perhatian' })).toBeVisible();
    expect(within(operations).getByText('1 dari 2 klaim terbuka telah lewat tenggat')).toBeVisible();
    expect(within(operations).getByText('Kondisi terkendali')).toBeVisible();
    expect(within(operations).getByRole('link', { name: '0 Koreksi QC menunggu KS, buka daftar terfilter' })).toBeVisible();
    expect(fetchMock.mock.calls[0]?.[0]).toContain('/monitoring/dashboard?tanggal=');
  });

  it('memfilter antrean tanpa membuat route atau data baru', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify(dashboard), { status: 200 }));
    renderPage();
    const queue = await screen.findByRole('region', { name: 'Yang perlu ditangani' });

    expect(within(queue).getByText('PO-001')).toBeVisible();
    expect(within(queue).getByText('Menu Senin')).toBeVisible();
    fireEvent.click(within(queue).getByRole('button', { name: 'Menu & resep, 2 item' }));

    await waitFor(() => expect(within(queue).queryByText('PO-001')).not.toBeInTheDocument());
    expect(within(queue).getByText('Menu Senin')).toBeVisible();
    expect(within(queue).getByText('Resep Nasi Putih')).toBeVisible();
    expect(within(queue).getByText('2 tindakan ditampilkan')).toBeInTheDocument();
  });

  it('memisahkan Keuangan, menyaring RAB, dan tidak menganggap jenis baru sebagai Pengadaan', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({
      ...dashboard,
      actionQueue: [
        ...dashboard.actionQueue,
        { id: 'credit-1', jenis: 'NOTA_KREDIT', ringkas: 'CN-001', peringatan: 'MENUNGGU_PERSETUJUAN', route: '/keuangan/nota-kredit' },
        { id: 'rab-1', jenis: 'RAB', ringkas: 'RAB Minggu 48', peringatan: 'MENUNGGU_PERSETUJUAN', route: '/keuangan/rab' },
        { id: 'new-1', jenis: 'TINDAKAN_BARU', ringkas: '30000004-0000-4000-8000-000000000002', peringatan: 'MENUNGGU', route: '/monitoring/tindakan-baru' },
      ],
    }), { status: 200 }));
    renderPage();
    const queue = await screen.findByRole('region', { name: 'Yang perlu ditangani' });

    expect(within(queue).getByText('6 item')).toBeVisible();
    expect(within(queue).queryByText('RAB Minggu 48')).not.toBeInTheDocument();
    expect(within(queue).queryByText('30000004-0000-4000-8000-000000000002')).not.toBeInTheDocument();
    expect(within(queue).getByText('Tindakan baru menunggu keputusan')).toBeVisible();
    expect(within(queue).getByRole('button', { name: 'Keuangan, 1 item' })).toBeVisible();

    fireEvent.click(within(queue).getByRole('button', { name: 'Pengadaan, 1 item' }));
    await waitFor(() => expect(within(queue).getByText('PO-001')).toBeVisible());
    expect(within(queue).queryByText('CN-001')).not.toBeInTheDocument();
    expect(within(queue).queryByText('Tindakan baru menunggu keputusan')).not.toBeInTheDocument();

    fireEvent.click(within(queue).getByRole('button', { name: 'Keuangan, 1 item' }));
    await waitFor(() => expect(within(queue).getByText('CN-001')).toBeVisible());
    expect(within(queue).getByRole('link', { name: 'Buka nota kredit: CN-001' })).toHaveAttribute('href', '/keuangan/nota-kredit?detail=credit-1');
  });

  it('membedakan empty section dari nilai risiko nol', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({ ...dashboard, indicators: [], actionQueue: [], budgetDays: [] }), { status: 200 }));
    renderPage();

    expect(await screen.findByText('Tidak ada indikator untuk peran ini')).toBeVisible();
    expect(screen.getByText('Tidak ada antrean')).toBeVisible();
    expect(screen.getByText('Anggaran mingguan belum tersedia.')).toBeVisible();
    expect(screen.getByRole('link', { name: '0 Koreksi QC menunggu KS, buka daftar terfilter' })).toBeVisible();
  });

  it('tetap menampilkan dashboard saat backend lama belum mengirim budgetDays', async () => {
    const { budgetDays: _budgetDays, ...legacyDashboard } = dashboard;
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify(legacyDashboard), { status: 200 }));
    renderPage();

    expect(await screen.findByText('Anggaran mingguan belum tersedia.')).toBeVisible();
    expect(screen.getByText('1.241 / 1.250')).toBeVisible();
    expect(screen.getByRole('region', { name: 'Yang perlu ditangani' })).toBeVisible();
  });

  it('mempersonalisasi pembuka tanpa menyimpulkan kewenangan dari label peran', async () => {
    useSession.getState().setSession('token', { id: 'pk-1', username: 'pk.demo', name: 'Rizky Pratama', role: 'PK' });
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify(dashboard), { status: 200 }));
    renderPage();

    expect(await screen.findByRole('heading', { name: 'Selamat datang, Rizky' })).toBeVisible();
    expect(screen.getByText('Ruang kerja Pengawas Keuangan')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Mulai pekerjaan' })).toHaveAttribute('href', '#dashboard-actions-title');
  });

  it('menampilkan kondisi terkendali saat tidak ada masalah yang perlu ditangani', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({
      ...dashboard,
      operationalIndicators: dashboard.operationalIndicators.map((item) => ({ ...item, value: 0 })),
    }), { status: 200 }));
    renderPage();

    const operations = await screen.findByRole('region', { name: 'Posisi operasional aktif' });
    expect(within(operations).getByText('Tidak ada masalah yang perlu ditangani')).toBeVisible();
    expect(within(operations).getByText('Terkendali')).toBeVisible();
    expect(within(operations).getByRole('link', { name: '0 PO belum diterima, buka daftar terfilter' })).toBeVisible();
    expect(within(operations).getByRole('link', { name: '0 Klaim lewat tenggat, buka daftar terfilter' })).toBeVisible();
  });

  it('menampilkan KPI tanpa data sebagai nol tanpa badge status', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify({
      ...dashboard,
      indicators: [{ key: 'portions', label: 'Porsi', value: null, status: 'BELUM_ADA_DATA', tone: 'neutral' }],
    }), { status: 200 }));
    renderPage();

    const indicators = await screen.findByRole('region', { name: 'Indikator operasional' });
    expect(within(indicators).getByText('0')).toBeVisible();
    expect(within(indicators).getByText('Belum ada data hari ini')).toBeVisible();
    expect(within(indicators).queryByText('Belum ada data')).not.toBeInTheDocument();
  });

  it('menampilkan error, trace, dan retry pada kegagalan awal', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(JSON.stringify({ statusCode: 503, code: 'LAYANAN_TIDAK_TERSEDIA', message: 'Layanan belum tersedia', traceId: 'trace-dashboard' }), { status: 503 }))
      .mockResolvedValueOnce(new Response(JSON.stringify(dashboard), { status: 200 }));
    renderPage();

    expect(await screen.findByText('Referensi dukungan: trace-dashboard')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Coba lagi' }));
    expect(await screen.findByText('1.241 / 1.250')).toBeVisible();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
