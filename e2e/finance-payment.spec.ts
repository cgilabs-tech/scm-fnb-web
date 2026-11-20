import { expect, test, type Page } from '@playwright/test';

const paymentId = '10000000-0000-4000-8000-000000000001';
const pairId = '20000000-0000-4000-8000-000000000001';
const cashSourceId = '30000000-0000-4000-8000-000000000001';
const componentId = '40000000-0000-4000-8000-000000000001';
const invoiceId = '50000000-0000-4000-8000-000000000001';
const categoryId = '60000000-0000-4000-8000-000000000001';
const today = '2026-10-31';

async function installSyntheticApi(page: Page) {
  const requests: Array<{ path: string; method: string; headers: Record<string, string>; body: unknown }> = [];
  const source = { id: cashSourceId, code: 'BANK_BROWSER', displayName: 'Bank Browser Sintetis', type: 'BANK', effectiveFrom: '2026-01-01', status: 'AKTIF', revision: 1 };
  const pair = { id: pairId, cashSourceId, fundComponentVersionId: componentId, effectiveFrom: '2026-01-01', status: 'AKTIF', revision: 1 };
  const component = { id: componentId, componentId: 'component-root', code: 'OPERASIONAL', version: 1, name: 'Dana Operasional', effectiveFrom: '2026-01-01', status: 'AKTIF', revision: 1 };
  const invoice = { id: invoiceId, poId: '70000000-0000-4000-8000-000000000001', nomor: 'INV-BROWSER-001', tanggal: today, nominalRupiah: 125000, totalKreditRupiah: 0, totalDibayarRupiah: 0, kewajibanBersihRupiah: 125000, sisaKewajibanRupiah: 125000, agingHari: 0, statusPembayaran: 'BELUM', status: 'TERCATAT', recordStatus: 'AKTIF' };
  const category = { id: categoryId, categoryId: 'category-root', code: 'BAHAN', name: 'Bahan', fundingProgram: 'BANPER', fundComponentVersionId: componentId, reportSection: 'Bahan', needsItem: false, needsQuantity: false, needsUom: false, needsUnitPrice: false, needsCounterparty: true, needsTax: false, needsServicePeriod: false, needsSourceReference: true, needsEvidence: true, effectiveFrom: '2026-01-01', status: 'AKTIF', version: 1, revision: 1, createdBy: 'pk-browser', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' };
  let payment: Record<string, unknown> | undefined;
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request(); const url = new URL(request.url()); const method = request.method();
    if (url.pathname.endsWith('/auth/login')) {
      await route.fulfill({
        json: {
          accessToken: 'browser-token',
          user: {
            id: 'pk-browser', name: 'PK Browser', username: 'pk.browser', role: 'PK',
            permissions: { dashboard: ['V'], paymentFinance: ['V', 'I', 'U'], sumberKasFinance: ['V'], komponenDanaFinance: ['V'], kategoriPengeluaran: ['V'] },
          },
        },
      });
      return;
    }
    if (url.pathname.endsWith('/keuangan/sumber-kas/pasangan')) { await route.fulfill({ json: { items: [pair], total: 1, limit: 50, offset: 0 } }); return; }
    if (url.pathname.endsWith('/keuangan/sumber-kas')) { await route.fulfill({ json: { items: [source], total: 1, limit: 50, offset: 0 } }); return; }
    if (url.pathname.endsWith('/keuangan/komponen-dana')) { await route.fulfill({ json: { items: [component], total: 1, limit: 50, offset: 0 } }); return; }
    if (url.pathname.endsWith('/keuangan/kategori-pengeluaran')) { await route.fulfill({ json: { items: [category], total: 1, limit: 50, offset: 0 } }); return; }
    if (url.pathname.endsWith('/keuangan/invoice')) { await route.fulfill({ json: { items: [invoice], total: 1, limit: 50, offset: 0 } }); return; }
    if (url.pathname.endsWith('/pengadaan/langsung')) { await route.fulfill({ json: { items: [], total: 0, limit: 50, offset: 0 } }); return; }
    if (url.pathname.includes('/keuangan/payment/kewajiban/')) {
      await route.fulfill({ json: { sourceKind: 'SUPPLIER_INVOICE', sourceId: invoiceId, grossObligationRupiah: 125000, approvedCreditRupiah: 0, pendingCreditReservationRupiah: 0, netObligationRupiah: 125000, legacyPaidRupiah: 0, normalizedPaidRupiah: 0, totalPaidRupiah: 0, outstandingRupiah: 125000, paymentReservationRupiah: 0, availableCapacityRupiah: 125000, legacyPaymentClassification: 'LEGACY_NON_LEDGER' } }); return;
    }
    if (url.pathname.endsWith('/keuangan/payment') && method === 'POST') {
      const body = request.postDataJSON(); requests.push({ path: url.pathname, method, headers: request.headers(), body });
      payment = { id: paymentId, periodId: '80000000-0000-4000-8000-000000000001', ...body, recipientKind: 'SUPPLIER', recipientIdentity: 'SUPPLIER:BROWSER', recipientNameSnapshot: 'Pemasok Browser Sintetis', status: 'DRAFT', revision: 1, allocationRevision: 1, calculationRuleSnapshot: [], calculationRuleFingerprint: 'a'.repeat(64), calculationReviewRequired: false, createdBy: 'pk-browser', createdAt: '2026-10-31T01:00:00.000Z', updatedAt: '2026-10-31T01:00:00.000Z', allocations: body.allocations.map((allocation: { sourceKind: string; sourceId: string; amountRupiah: number; classifications: Array<{ categoryVersionId: string; amountRupiah: number; description: string }> }, index: number) => ({ id: `90000000-0000-4000-8000-00000000000${index + 1}`, rootRevision: 1, sequence: index + 1, ...allocation, sourceDateSnapshot: today, sourceReferenceSnapshot: 'INV-BROWSER-001', recipientIdentitySnapshot: 'SUPPLIER:BROWSER', recipientNameSnapshot: 'Pemasok Browser Sintetis', classifications: allocation.classifications.map((line, lineIndex) => ({ id: `a0000000-0000-4000-8000-00000000000${lineIndex + 1}`, sequence: lineIndex + 1, ...line, calculationBasisExact: String(line.amountRupiah), nominalRiilRupiah: line.amountRupiah, nominalPembulatanRupiah: line.amountRupiah, selisihPembulatanRupiah: 0, roundingNotApplicableReason: 'NOT_APPLICABLE_PAYMENT_REALIZATION' })) })) };
      await route.fulfill({ status: 201, json: payment }); return;
    }
    if (url.pathname.endsWith(`/keuangan/payment/${paymentId}/ajukan`) && method === 'POST') {
      requests.push({ path: url.pathname, method, headers: request.headers(), body: request.postDataJSON() }); payment = { ...payment, status: 'DIAJUKAN', revision: 2, submittedBy: 'pk-browser', submittedAt: '2026-10-31T02:00:00.000Z' };
      await route.fulfill({ status: 201, json: payment }); return;
    }
    if (url.pathname.endsWith('/keuangan/payment')) { await route.fulfill({ json: { items: payment ? [payment] : [], total: payment ? 1 : 0, limit: 10, offset: 0 } }); return; }
    if (url.pathname.includes('/monitoring/')) { await route.fulfill({ json: {} }); return; }
    await route.fulfill({ json: { items: [], total: 0, limit: 10, offset: 0 } });
  });
  return requests;
}

test('maker membuat dan mengajukan payment tanpa overflow desktop/tablet', async ({ page }) => {
  const requests = await installSyntheticApi(page);
  await page.goto('/login');
  await page.getByLabel('Nama pengguna').fill('pk.browser'); await page.getByRole('textbox', { name: 'Kata sandi', exact: true }).fill('Demo-Scm-2026!'); await page.getByRole('button', { name: 'Masuk dengan akun' }).click();
  await page.evaluate(() => { window.history.pushState({}, '', '/keuangan/payment'); window.dispatchEvent(new PopStateEvent('popstate')); });
  await expect(page.getByRole('heading', { name: 'Payment kewajiban' })).toBeVisible(); await expect(page.getByText('Belum ada payment')).toBeVisible();
  await page.getByRole('button', { name: 'Buat draft payment' }).click(); const form = page.getByRole('dialog', { name: 'Draft payment baru' });
  await expect(form.getByText('Memuat referensi authoritative payment')).toBeHidden();
  await form.getByLabel('Tanggal payment *').fill(today); await form.getByLabel('Pasangan sumber kas–komponen *').selectOption(pairId); await form.getByLabel('Referensi bank *').fill('BANK-BROWSER-001');
  await form.getByLabel('Nominal root (Rp) *').fill('125000'); await form.getByLabel('Alasan *').fill('Payment sintetis browser'); await form.getByLabel('Sumber authoritative *').selectOption(invoiceId);
  await expect(form.getByText(/Kapasitas tersedia/)).toBeVisible(); await form.getByLabel('Nominal alokasi (Rp) *').fill('125000'); await form.getByLabel('Kategori aktif *').selectOption(categoryId); await form.getByLabel('Nominal klasifikasi (Rp) *').fill('125000'); await form.getByLabel('Deskripsi *').fill('Realisasi invoice browser');
  const modalDimensions = await form.evaluate((element) => ({ document: element.scrollWidth, visible: element.clientWidth })); expect(modalDimensions.document).toBeLessThanOrEqual(modalDimensions.visible + 1);
  await form.getByRole('button', { name: 'Simpan draft' }).click(); await expect(page.getByText('Pemasok Browser Sintetis')).toBeVisible();
  await page.getByRole('button', { name: 'Ajukan', exact: true }).click(); const action = page.getByRole('dialog', { name: 'Ajukan payment' }); await action.getByLabel('Alasan tindakan *').fill('Bukti telah lengkap'); await action.getByRole('button', { name: 'Ajukan payment' }).click();
  await expect(page.locator('.chip').getByText('Diajukan', { exact: true })).toBeVisible();
  expect(requests).toHaveLength(2); expect(requests[0].headers['idempotency-key']).toBeTruthy(); expect(requests[1].headers['if-match']).toBe('1'); expect(requests[1].headers['idempotency-key']).toBeTruthy();
  const dimensions = await page.locator('.workspace').evaluate((element) => ({ document: element.scrollWidth, visible: element.clientWidth })); expect(dimensions.document).toBeLessThanOrEqual(dimensions.visible + 1);
});
