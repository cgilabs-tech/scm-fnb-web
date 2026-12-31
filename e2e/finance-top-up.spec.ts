import { expect, test, type Page } from '@playwright/test';
import { chooseOption } from './choose-option';
import type { FinanceTopUp } from '../src/lib/contract';

const sourceId = '10000000-0000-4000-8000-000000000001';
const componentId = '20000000-0000-4000-8000-000000000001';
const pairId = '30000000-0000-4000-8000-000000000001';
const topUpId = '40000000-0000-4000-8000-000000000001';
const today = '2026-10-31';

async function installSyntheticApi(page: Page) {
  const requests: Array<{ path: string; method: string; headers: Record<string, string>; body: unknown }> = [];
  let topUp: FinanceTopUp = {
    id: topUpId, periodId: '50000000-0000-4000-8000-000000000001', destinationCashSourceId: sourceId, receivedDate: today,
    externalReference: 'TOPUP-BROWSER-001', nominalRupiah: 125000, reason: 'Dana sintetis browser', status: 'DRAFT', revision: 1, allocationRevision: 1,
    createdBy: 'pk-browser', createdAt: '2026-10-31T00:00:00.000Z', updatedAt: '2026-10-31T00:00:00.000Z',
    allocations: [{ id: '60000000-0000-4000-8000-000000000001', rootRevision: 1, sequence: 1, cashSourceComponentId: pairId, amountRupiah: 125000 }],
  };
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request(); const url = new URL(request.url()); const method = request.method();
    if (url.pathname.endsWith('/auth/login')) {
      await route.fulfill({
        json: {
          accessToken: 'browser-token',
          user: {
            id: 'pk-browser', name: 'PK Browser', username: 'pk.browser', role: 'PK',
            permissions: {
              dashboard: ['V'], topUpFinance: ['V', 'I', 'U'], sumberKasFinance: ['V'],
              komponenDanaFinance: ['V'], lampiranFinance: ['V', 'I', 'U'], jenisBuktiFinance: ['V'],
            },
          },
        },
      });
      return;
    }
    if (url.pathname.endsWith('/keuangan/sumber-kas/pasangan')) { await route.fulfill({ json: { items: [{ id: pairId, cashSourceId: sourceId, fundComponentVersionId: componentId, effectiveFrom: '2026-07-01', status: 'AKTIF', revision: 1 }], total: 1, limit: 50, offset: 0 } }); return; }
    if (url.pathname.endsWith('/keuangan/sumber-kas')) { await route.fulfill({ json: { items: [{ id: sourceId, code: 'BANK_BROWSER', displayName: 'Bank Browser Sintetis', type: 'BANK', status: 'AKTIF', effectiveFrom: '2026-07-01', revision: 1 }], total: 1, limit: 50, offset: 0 } }); return; }
    if (url.pathname.endsWith('/keuangan/komponen-dana')) { await route.fulfill({ json: { items: [{ id: componentId, componentId: 'component-root', code: 'OPERASIONAL', version: 1, name: 'Dana Operasional', effectiveFrom: '2026-07-01', status: 'AKTIF', revision: 1 }], total: 1, limit: 50, offset: 0 } }); return; }
    if (url.pathname.endsWith('/keuangan/top-up') && method === 'POST') {
      const body = request.postDataJSON(); requests.push({ path: url.pathname, method, headers: request.headers(), body });
      topUp = { ...topUp, ...body, allocations: body.allocations.map((item: { cashSourceComponentId: string; amountRupiah: number }, index: number) => ({ id: `60000000-0000-4000-8000-00000000000${index + 1}`, rootRevision: 1, sequence: index + 1, ...item })) };
      await route.fulfill({ status: 201, json: topUp }); return;
    }
    if (url.pathname.endsWith(`/keuangan/top-up/${topUpId}/ajukan`) && method === 'POST') {
      requests.push({ path: url.pathname, method, headers: request.headers(), body: request.postDataJSON() }); topUp = { ...topUp, status: 'DIAJUKAN', revision: 2, submittedBy: 'pk-browser', submittedAt: '2026-10-31T01:00:00.000Z' };
      await route.fulfill({ status: 201, json: topUp }); return;
    }
    if (url.pathname.endsWith('/keuangan/top-up')) { await route.fulfill({ json: { items: [topUp], total: 1, limit: 10, offset: 0 } }); return; }
    if (url.pathname.includes('/monitoring/')) { await route.fulfill({ json: {} }); return; }
    await route.fulfill({ json: { items: [], total: 0, limit: 10, offset: 0 } });
  });
  return requests;
}

test('maker membuat dan mengajukan top-up di desktop/tablet tanpa overflow', async ({ page }) => {
  await page.clock.setFixedTime(new Date(`${today}T12:00:00Z`));
  const requests = await installSyntheticApi(page);
  await page.goto('/login');
  await page.getByLabel('Nama pengguna').fill('pk.browser'); await page.getByRole('textbox', { name: 'Kata sandi', exact: true }).fill('Demo-Scm-2026!'); await page.getByRole('button', { name: 'Masuk dengan akun' }).click();
  await page.evaluate(() => { window.history.pushState({}, '', '/keuangan/top-up'); window.dispatchEvent(new PopStateEvent('popstate')); });
  await expect(page.getByRole('heading', { name: 'Penerimaan dana' })).toBeVisible();
  await page.getByRole('button', { name: 'Buat draf penerimaan dana' }).click(); const form = page.getByRole('dialog', { name: 'Draf penerimaan dana baru' });
  await form.getByLabel('Tanggal dana diterima *').fill(today); await chooseOption(form, 'Tempat penyimpanan dana tujuan *', /BANK_BROWSER/); await form.getByLabel('Referensi eksternal *').fill('TOPUP-BROWSER-001');
  await form.getByLabel('Total dana diterima (Rp) *').fill('125000'); await form.getByLabel('Alasan *').fill('Dana sintetis browser'); await chooseOption(form, 'Peruntukan per tempat dana *', /Dana Operasional/); await form.getByLabel('Nominal alokasi (Rp) *').fill('125000');
  await expect(form.getByText(/Nilai tidak dihitung ulang di browser/)).toBeVisible(); await form.getByRole('button', { name: 'Simpan draf' }).click();
  await expect(form).toBeHidden(); await expect(page.getByText('TOPUP-BROWSER-001')).toBeVisible(); await page.getByRole('button', { name: 'Ajukan', exact: true }).click();
  const action = page.getByRole('dialog', { name: 'Ajukan penerimaan dana' }); await action.getByLabel('Alasan tindakan *').fill('Bukti telah dilengkapi'); await action.getByRole('button', { name: 'Ajukan penerimaan dana' }).click();
  await expect(page.locator('.chip').getByText('Diajukan', { exact: true })).toBeVisible();
  expect(requests).toHaveLength(2); expect(requests[0].headers['idempotency-key']).toBeTruthy(); expect(requests[1].headers['if-match']).toBe('1'); expect(requests[1].headers['idempotency-key']).toBeTruthy();
  const dimensions = await page.locator('.workspace').evaluate((element) => ({ document: element.scrollWidth, visible: element.clientWidth })); expect(dimensions.document).toBeLessThanOrEqual(dimensions.visible + 1);
});
