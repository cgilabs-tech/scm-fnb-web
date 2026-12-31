import { expect, test, type Page } from '@playwright/test';
import { chooseOption } from './choose-option';

const categoryId = '10000000-0000-4000-8000-000000000001';
const componentId = '20000000-0000-4000-8000-000000000001';
const evidenceTypeId = '30000000-0000-4000-8000-000000000001';
const cashSourceId = '40000000-0000-4000-8000-000000000001';
const externalId = '50000000-0000-4000-8000-000000000001';
const linkId = '60000000-0000-4000-8000-000000000001';

const category = {
  id: categoryId, categoryId: '10000000-0000-4000-8000-000000000002', code: 'BIAYA_LAINNYA', name: 'Biaya lainnya sintetis',
  fundingProgram: 'YAYASAN', fundComponentVersionId: componentId, reportSection: 'Biaya lainnya', needsItem: true, needsQuantity: false,
  needsUom: false, needsUnitPrice: false, needsCounterparty: true, needsTax: false, needsServicePeriod: false, needsSourceReference: true,
  needsEvidence: true, effectiveFrom: '2026-07-01', status: 'DRAFT', version: 1, revision: 1, createdBy: 'pk-browser',
  createdAt: '2026-07-01T00:00:00.000Z', updatedAt: '2026-07-01T00:00:00.000Z',
};
const evidenceType = {
  id: evidenceTypeId, evidenceTypeId: '30000000-0000-4000-8000-000000000002', code: 'BUKTI_TRANSFER', version: 1, name: 'Bukti Transfer',
  numberRequired: true, issuerRequired: true, evidenceDateRequired: true, attachmentRequired: true, allowedSourceKinds: ['CASH_SOURCE'],
  allowedTransactionDirections: ['PENGELUARAN'], minimumAttachments: 1, maximumAttachments: 20, inputGuidance: 'Gunakan bukti sintetis.',
  effectiveFrom: '2026-07-01', status: 'AKTIF', revision: 1,
};

async function installSyntheticApi(page: Page) {
  const sourceRequests: string[] = [];
  let uploadedFilename = '';
  let uploaded = false;
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request(); const url = new URL(request.url()); const method = request.method();
    if (url.pathname.endsWith('/auth/login')) {
      await route.fulfill({ json: {
        accessToken: 'browser-token',
        user: {
          id: 'pk-browser', name: 'PK Browser', username: 'pk.browser', role: 'PK',
          permissions: { kategoriPengeluaran: ['V', 'I', 'U'], komponenDanaFinance: ['V'], jenisBuktiFinance: ['V'], lampiranFinance: ['V', 'I', 'U'], dashboard: ['V'] },
        },
      } });
      return;
    }
    if (url.pathname.endsWith('/keuangan/kategori-pengeluaran')) { await route.fulfill({ json: { items: [category], total: 1, limit: 10, offset: 0 } }); return; }
    if (url.pathname.endsWith('/keuangan/komponen-dana')) { await route.fulfill({ json: { items: [{ id: componentId, componentId: 'component-root', code: 'YAYASAN', version: 1, name: 'Dana Yayasan', effectiveFrom: '2026-07-01', status: 'AKTIF', revision: 1 }], total: 1, limit: 50, offset: 0 } }); return; }
    if (url.pathname.endsWith('/keuangan/jenis-bukti')) { await route.fulfill({ json: { items: [evidenceType], total: 1, limit: 50, offset: 0 } }); return; }
    if (url.pathname.endsWith(`/lampiran/finance/EXPENDITURE_CATEGORY_VERSION/${categoryId}/sumber`)) {
      sourceRequests.push(url.search);
      const offset = Number(url.searchParams.get('offset') ?? 0); const q = url.searchParams.get('q') ?? '';
      await route.fulfill({ json: { items: [{ id: cashSourceId, sourceKind: 'CASH_SOURCE', label: `BANK_BROWSER_${offset} — Bank Sintetis`, description: q ? `Hasil pencarian ${q}` : 'Bank aktif' }], total: 11, limit: 10, offset } }); return;
    }
    if (url.pathname.endsWith('/lampiran/finance/eksternal') && method === 'POST') { await route.fulfill({ status: 201, json: { id: externalId, evidenceTypeId: 'type-root', evidenceTypeVersionId: evidenceTypeId, sourceKind: 'CASH_SOURCE', sourceId: cashSourceId, numberOriginal: 'TRF-BROWSER-001', numberCanonical: 'TRF-BROWSER-001', evidenceDate: '2026-07-14' } }); return; }
    if (url.pathname.endsWith(`/lampiran/finance/EXPENDITURE_CATEGORY_VERSION/${categoryId}`) && method === 'POST') {
      const contentType = request.headers()['content-type'] ?? ''; const body = request.postDataBuffer();
      expect(contentType).toContain('multipart/form-data'); expect(body?.includes(Buffer.from('%PDF-1.4'))).toBe(true); expect(body?.includes(Buffer.from('bukti-browser.pdf'))).toBe(true);
      uploadedFilename = 'bukti-browser.pdf'; uploaded = true;
      await route.fulfill({ status: 201, json: { id: linkId, parentKind: 'EXPENDITURE_CATEGORY_VERSION', parentId: categoryId, attachmentId: 'attachment-browser', evidenceTypeVersionId: evidenceTypeId, externalEvidenceId: externalId, sequence: 1, evidenceRole: 'BUKTI_UTAMA', filename: uploadedFilename, mimeType: 'application/pdf', size: 15, sha256: 'a'.repeat(64), createdBy: 'pk-browser', createdAt: '2026-07-14T01:00:00.000Z' } }); return;
    }
    if (url.pathname.endsWith(`/lampiran/finance/EXPENDITURE_CATEGORY_VERSION/${categoryId}`) && method === 'GET') {
      await route.fulfill({ json: uploaded ? [{ id: linkId, parentKind: 'EXPENDITURE_CATEGORY_VERSION', parentId: categoryId, attachmentId: 'attachment-browser', evidenceTypeVersionId: evidenceTypeId, externalEvidenceId: externalId, sequence: 1, evidenceRole: 'BUKTI_UTAMA', filename: uploadedFilename, mimeType: 'application/pdf', size: 15, sha256: 'a'.repeat(64), createdBy: 'pk-browser', createdAt: '2026-07-14T01:00:00.000Z' }] : [] }); return;
    }
    if (url.pathname.includes('/monitoring/')) { await route.fulfill({ json: {} }); return; }
    await route.fulfill({ json: { items: [], total: 0, limit: 10, offset: 0 } });
  });
  return { sourceRequests, wasUploaded: () => uploaded };
}

test('pencarian, pagination, dan upload PDF Finance berjalan di desktop/tablet', async ({ page }) => {
  const api = await installSyntheticApi(page);
  await page.goto('/login');
  await page.getByLabel('Nama pengguna').fill('pk.browser');
  await page.getByRole('textbox', { name: 'Kata sandi', exact: true }).fill('Demo-Scm-2026!');
  await page.getByRole('button', { name: 'Masuk dengan akun' }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.evaluate(() => { window.history.pushState({}, '', '/keuangan/kategori-pengeluaran'); window.dispatchEvent(new PopStateEvent('popstate')); });
  await expect(page.getByRole('heading', { name: 'Kategori pengeluaran' })).toBeVisible();
  const row = page.getByRole('row').filter({ hasText: 'BIAYA_LAINNYA' });
  await row.getByRole('button', { name: 'Bukti' }).click();
  const dialog = page.getByRole('dialog', { name: /Bukti keuangan/ });
  await chooseOption(dialog, 'Jenis dokumen bukti *', /BUKTI_TRANSFER/);
  await dialog.getByLabel('Cari sumber resmi').fill('Browser');
  await expect.poll(() => api.sourceRequests.some((query) => query.includes('q=Browser') && query.includes('offset=0'))).toBe(true);
  await dialog.getByRole('button', { name: 'Halaman berikutnya' }).click();
  await expect.poll(() => api.sourceRequests.some((query) => query.includes('q=Browser') && query.includes('offset=10'))).toBe(true);
  await chooseOption(dialog, 'Tempat penyimpanan dana resmi *', /BANK_BROWSER_10/);
  await dialog.getByLabel('Nomor bukti *').fill('TRF-BROWSER-001');
  await dialog.getByLabel(/File bukti/).setInputFiles({ name: 'bukti-browser.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%%EOF\n') });
  await dialog.getByRole('button', { name: 'Unggah 1 file' }).click();
  await expect.poll(api.wasUploaded).toBe(true);
  await expect(dialog.getByText(/#1 .*bukti-browser\.pdf/)).toBeVisible();
  const dimensions = await dialog.evaluate((element) => ({ document: element.scrollWidth, visible: element.clientWidth }));
  expect(dimensions.document).toBeLessThanOrEqual(dimensions.visible + 1);
  await expect(dialog.getByRole('heading', { name: 'Tambahkan bukti' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});
