import { expect, test, type Page } from '@playwright/test';
import type { WeeklyFoodCostReview } from '../src/lib/contract';

const proposalId = '20000000-0000-4000-8000-000000000001';
const reviewId = '10000000-0000-4000-8000-000000000001';
const publicationId = '60000000-0000-4000-8000-000000000001';

async function installSyntheticApi(page: Page) {
  const auth = {
    accessToken: 'food-cost-browser-token',
    user: { id: 'pk-browser', name: 'PK Browser', username: 'pk.browser', role: 'PK', permissions: { dashboard: ['V'], foodCostReview: ['V', 'K'], rab: ['V', 'K'] } },
  };
  const proposal = {
    id: proposalId, version: 2, status: 'DISETUJUI_FINANCE', snapshotKalkulasiId: '30000000-0000-4000-8000-000000000001',
    snapshotKalkulasiVersi: 1, jadwalMenuId: '40000000-0000-4000-8000-000000000001', jadwalMenuVersi: 1,
    tanggalLayanan: '2099-08-03', totalUsulanExactRupiah: '1000.000000', statusProposal: 'DIAJUKAN_KE_FINANCE',
    statusReview: 'DISETUJUI_FINANCE', aktif: true, dibuatOleh: 'pg-browser', dibuatOlehNama: 'Ahli Gizi Sintetis',
    dibuatPada: '2099-08-01T00:00:00Z',
    items: [{
      bahanId: '50000000-0000-4000-8000-000000000001', bahanVersi: 1, bahanNama: 'Beras sintetis',
      kebutuhanKotorGram: '50.000', kebutuhanBufferGram: '0.000', kebutuhanDenganBufferGram: '50.000',
      hargaUsulanRupiah: '20000', satuanHarga: 'kg', gramPerSatuan: '1000', sumberHarga: 'Pemasok sintetis',
      biayaUsulanExactRupiah: '1000.000000',
    }],
    reviewTerbaru: {
      id: reviewId, version: 1, status: 'SELESAI_DIPERIKSA', proposalId, totalUsulanExactRupiah: '1000.000000',
      totalDisetujuiExactRupiah: '1000.000000', selisihTotalExactRupiah: '0.000000', direviewOleh: 'pk-browser',
      direviewOlehNama: 'Finance Sintetis', direviewPada: '2099-08-02T00:00:00Z', items: [],
    },
  };
  const publication = {
    id: publicationId, reviewId, proposalId, tanggalLayanan: proposal.tanggalLayanan, awalMinggu: '2099-08-03',
    sourceFingerprint: 'a'.repeat(64), publishedBy: 'pk-browser', publishedAt: '2099-08-02T00:00:00Z',
    procurement: { status: 'DIPUBLIKASIKAN', jumlahBahan: 1 },
    rabFinal: {
      status: 'DIBLOKIR_PEMBULATAN', exactTotalRupiah: '1000.000000', realRupiah: null, roundedRupiah: null,
      roundingDifferenceRupiah: null, roundingRuleId: null, roundingRuleVersion: null,
    },
  };

  await page.route('**/api/v1/**', async (route) => {
    const request = route.request(); const url = new URL(request.url());
    if (url.pathname.endsWith('/auth/login') || url.pathname.endsWith('/auth/refresh')) {
      await route.fulfill({ json: auth });
      return;
    }
    if (url.pathname.endsWith('/keuangan/review-food-cost-mingguan')) {
      const week: WeeklyFoodCostReview = {
        id: `${proposal.jadwalMenuId}:1`, jadwalMenuId: proposal.jadwalMenuId, jadwalMenuVersi: 1,
        namaJadwal: 'Jadwal sintetis', tanggalMulai: proposal.tanggalLayanan, tanggalSelesai: proposal.tanggalLayanan,
        jumlahHariLayanan: 1, jumlahUsulan: 1, jumlahMenungguReview: 0, jumlahSelesaiDiperiksa: 1,
        jumlahPerluRevisi: 0, jumlahDisetujui: 1, statusKelengkapan: 'LENGKAP', statusReview: 'DISETUJUI_FINANCE',
        dapatDisetujui: false, totalRabUsulanExactRupiah: proposal.totalUsulanExactRupiah,
        totalPaguRupiah: null, selisihPaguExactRupiah: null, statusPagu: 'BELUM_LENGKAP',
        persetujuan: { id: '70000000-0000-4000-8000-000000000001', status: 'DISETUJUI_FINANCE',
          disetujuiOleh: 'pk-browser', disetujuiPada: publication.publishedAt },
        days: [{ tanggalLayanan: proposal.tanggalLayanan, proposalId, statusProposal: proposal.statusProposal,
          statusReview: 'SELESAI_DIPERIKSA', totalUsulanExactRupiah: proposal.totalUsulanExactRupiah,
          paguTotalRupiah: null, selisihExactRupiah: null, statusPagu: 'BELUM_LENGKAP' }],
      };
      await route.fulfill({ json: { items: [week], total: 1, limit: 50, offset: 0 } }); return;
    }
    if (url.pathname.endsWith('/keuangan/review-food-cost')) { await route.fulfill({ json: { items: [proposal], total: 1, limit: 50, offset: 0 } }); return; }
    if (url.pathname.endsWith(`/keuangan/review-food-cost/${proposalId}`)) { await route.fulfill({ json: proposal }); return; }
    if (url.pathname.endsWith('/keuangan/mapping-het')) { await route.fulfill({ json: { items: [], total: 0, limit: 50, offset: 0 } }); return; }
    if (url.pathname.endsWith('/keuangan/food-cost-publikasi')) { await route.fulfill({ json: { items: [publication], total: 1, limit: 50, offset: 0 } }); return; }
    if (url.pathname.includes('/monitoring/notifikasi')) { await route.fulfill({ json: { items: [], total: 0, limit: 1, offset: 0, belumDibaca: 0 } }); return; }
    if (url.pathname.includes('/monitoring/')) { await route.fulfill({ json: {} }); return; }
    await route.fulfill({ json: { items: [], total: 0, limit: 10, offset: 0 } });
  });
}

test('status publikasi dan RAB fail-closed responsif tanpa overflow', async ({ page }) => {
  await installSyntheticApi(page);
  await page.goto('/keuangan/review-food-cost');

  await expect(page.getByRole('heading', { name: 'Pemeriksaan RAB mingguan' })).toBeVisible();
  await expect(page.getByText(/Kebutuhan pengadaan: Diterbitkan \(1 bahan\)/)).toBeVisible();
  await expect(page.getByText(/RAB: Terblokir karena aturan pembulatan/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Bangun RAB final' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Unduh PDF' })).toHaveCount(0);

  const dimensions = await page.evaluate(() => ({ document: document.documentElement.scrollWidth, viewport: window.innerWidth }));
  expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport + 1);
  const workspace = await page.locator('.workspace').evaluate((element) => ({ document: element.scrollWidth, visible: element.clientWidth }));
  expect(workspace.document).toBeLessThanOrEqual(workspace.visible + 1);
});
